import type { MCPAuthState, MCPCheckItem } from '@/types/localSettings';
import { makeAutoObservable, runInAction } from 'mobx';
import { logger } from '../utils/logger';
import { loadMCPConfig, getEnabledServers } from '../utils/mcpConfigLoader';
import { ipcEvent, ipcService } from './IPCService';
import { toastController } from '../components/Toast';
import { t } from '@lingui/core/macro';

function isAuthState(value: unknown, name: string): value is MCPAuthState {
  if (!value || typeof value !== 'object') return false;
  const state = value as Partial<MCPAuthState>;
  return state.serverName === name && typeof state.configSignature === 'string' &&
    typeof state.updatedAt === 'number' && typeof state.supportsAuth === 'boolean' &&
    ['none', 'httpOAuth', 'httpStaticToken', 'custom'].includes(state.authKind ?? '') &&
    ['unsupported', 'available', 'awaiting_callback', 'pending', 'authenticated', 'failed', 'timed_out'].includes(state.status ?? '') &&
    (state.message === undefined || typeof state.message === 'string');
}

// 全局MCP缓存服务
class MCPCacheService {
  private static instance: MCPCacheService;

  private mcpStatus = new Map<string, MCPCheckItem>();
  private mcpAuthStatus = new Map<string, MCPAuthState>();
  private loadingTools = new Set<string>();
  private pendingInit = new Set<string>();
  private loadingAuth = new Set<string>();
  private inflightStatusRequests = new Map<string, Promise<void>>();
  /** Server names currently being probed by the daemon. */
  private probingServerNames = new Set<string>();

  private constructor() {
    makeAutoObservable(this);
    this.setupMCPChangeListener();
  }

  static getInstance(): MCPCacheService {
    if (!MCPCacheService.instance) {
      MCPCacheService.instance = new MCPCacheService();
    }
    return MCPCacheService.instance;
  }

  private setupMCPChangeListener(): void {
    // Guard for test environment where ipcEvent may be undefined
    if (!ipcEvent?.on) return;

    ipcEvent.on('mcp:changed', async () => {
      try {
        await this.syncStatusFromMain();
      } catch (error) {
        console.error('Failed to handle MCP change:', error);
      }
    });

    ipcEvent.on('mcp:auth-changed', (_, serverName, state) => {
      if (typeof serverName !== 'string' || !isAuthState(state, serverName)) return;
      this.applyAuthState(serverName, state);
      this.loadingAuth.delete(serverName);
    });
  }

  async initializeOnStartup(): Promise<void> {
    try {
      const mcpConfig = await loadMCPConfig();
      const enabledServers = getEnabledServers(mcpConfig);

      if (enabledServers.length === 0) return;

      enabledServers.forEach(name => this.pendingInit.add(name));

      await this.syncStatusFromMain();
      enabledServers.forEach(name => this.pendingInit.delete(name));
    } catch (error) {
      console.error('Failed to initialize MCP cache:', error);
    }
  }

  // 刷新MCP状态
  async refreshMCPStatus(names: string[], options?: { silent?: boolean }): Promise<void> {
    const silent = options?.silent ?? false;

    const tasks = names.map(name => this.refreshSingleServer(name, silent));
    await Promise.allSettled(tasks);
  }

  // 获取MCP状态
  getMCPStatus(name: string): MCPCheckItem | null {
    return this.mcpStatus.get(name) || null;
  }

  getMCPAuthState(name: string): MCPAuthState | null {
    return this.mcpAuthStatus.get(name) || null;
  }

  // 检查是否正在加载
  isLoadingTools(name: string): boolean {
    return this.loadingTools.has(name) || this.pendingInit.has(name);
  }

  // 获取工具数量
  getToolsCount(name: string): number {
    const status = this.getMCPStatus(name);
    if (!status) {
      return 0;
    }

    // Frontend fallback uses the actual count of non-disabled tools first.
    const actualToolsCount = Object.values(status.tools || {}).filter(
      tool => !tool.disabled,
    ).length;

    // 如果 status 是 success，但 summary.loaded_tools 为 0，且实际有工具，
    // 则使用实际的 tools 长度（容错机制，确保显示不会不一致）
    if (status.status === 'success' && status.summary.loaded_tools === 0 && actualToolsCount > 0) {
      return actualToolsCount;
    }

    return status.summary.loaded_tools || 0;
  }

  async refreshServer(name: string): Promise<void> {
    await this.refreshMCPStatus([name]);
  }

  isAuthenticating(name: string): boolean {
    return this.loadingAuth.has(name);
  }

  isServerBeingProbed(name: string): boolean {
    return this.probingServerNames.has(name);
  }

  async startAuth(name: string): Promise<void> {
    try {
      logger.info('MCP auth requested from renderer', {
        serverName: name,
      });
      this.loadingAuth.add(name);
      const result = await ipcService.mcp.startAuth(name);
      logger.info('MCP auth start result received in renderer', {
        serverName: name,
        started: result.started,
        hasAuthUrl: Boolean(result.authUrl),
        authKind: result.state.authKind,
        status: result.state.status,
        supportsAuth: result.state.supportsAuth,
        message: result.state.message,
      });
      this.applyAuthState(name, result.state);

    } catch (error) {
      logger.error('Failed to start MCP auth in renderer', {
        serverName: name,
        error: error instanceof Error ? error.message : String(error),
      });
      console.error('Failed to start MCP auth:', error);
    } finally {
      this.loadingAuth.delete(name);
    }
  }

  async skipAuth(name: string): Promise<void> {
    try {
      logger.info('MCP auth skipped from renderer', {
        serverName: name,
      });
      await ipcService.mcp.skipAuth(name);
    } catch (error) {
      logger.error('Failed to skip MCP auth in renderer', {
        serverName: name,
        error: error instanceof Error ? error.message : String(error),
      });
      console.error('Failed to skip MCP auth:', error);
    }
  }

  async logout(name: string): Promise<void> {
    try {
      this.loadingAuth.add(name);
      const state = await ipcService.mcp.logout(name);
      this.applyAuthState(name, state);
      this.mcpStatus.delete(name);
    } catch (error) {
      console.error('Failed to logout MCP server:', error);
    } finally {
      this.loadingAuth.delete(name);
    }
  }

  clearServerCache(name: string): void {
    this.mcpStatus.delete(name);
    this.mcpAuthStatus.delete(name);
    this.loadingTools.delete(name);
    this.pendingInit.delete(name);
    this.loadingAuth.delete(name);
  }

  private reportZeroLoadCount(serverName: string, status: MCPCheckItem): void {
    if (status.status !== 'success') {
      return;
    }

    const loadCount = status.summary?.loaded_tools ?? 0;
    if (loadCount !== 0) {
      return;
    }

    logger.warn(`MCP server ${serverName} reported load_count=0`, {
      status,
    });
  }

  private refreshSingleServer(name: string, silent: boolean): Promise<void> {
    const existing = this.inflightStatusRequests.get(name);
    if (existing) {
      return existing;
    }

    if (!silent) {
      this.loadingTools.add(name);
    }

    const task = (async () => {
      try {
        const [result, authStates] = await Promise.all([
          ipcService.mcp.refreshStatus([name]),
          ipcService.mcp.getAuthStates([name]),
        ]);
        this.applyServerSnapshot(name, result[name], authStates[name]);
      } catch (error) {
        console.error(`Failed to refresh MCP status for ${name}:`, error);
      } finally {
        if (!silent) {
          this.loadingTools.delete(name);
        }
        this.inflightStatusRequests.delete(name);
      }
    })();

    this.inflightStatusRequests.set(name, task);
    return task;
  }

  private async syncFromMain(names: string[]): Promise<void> {
    const uniqueNames = Array.from(new Set(names));
    const [result, authStates, probingNames] = await Promise.all([
      ipcService.mcp.checkStatus(uniqueNames),
      ipcService.mcp.getAuthStates(uniqueNames),
      ipcService.mcp.getProbingServerNames(),
    ]);
    runInAction(() => {
      this.probingServerNames = new Set(probingNames);
    });

    for (const name of uniqueNames) {
      this.applyServerSnapshot(name, result[name], authStates[name]);
    }
  }

  async syncStatusFromMain(): Promise<void> {
    const [result, authStates, probingNames] = await Promise.all([
      ipcService.mcp.checkStatus(),
      ipcService.mcp.getAuthStates(),
      ipcService.mcp.getProbingServerNames(),
    ]);
    runInAction(() => {
      this.probingServerNames = new Set(probingNames);
    });

    for (const name of new Set([...Object.keys(result), ...Object.keys(authStates)])) {
      this.applyServerSnapshot(name, result[name], authStates[name]);
    }
  }

  private applyServerSnapshot(
    name: string,
    status: MCPCheckItem | undefined,
    authState: MCPAuthState | undefined,
  ): void {
    if (status) {
      if (status.status === 'success' && (status.summary?.loaded_tools ?? 0) === 0) {
        this.reportZeroLoadCount(name, status);
      }

      this.mcpStatus.set(name, status);
    }

    if (authState) {
      this.applyAuthState(name, authState);
    }
  }

  private applyAuthState(name: string, nextState: MCPAuthState): void {
    const currentState = this.mcpAuthStatus.get(name);
    if (!this.shouldReplaceAuthState(currentState, nextState)) {
      return;
    }

    this.mcpAuthStatus.set(name, nextState);

    if (nextState.status === 'failed' && currentState?.status !== 'failed') {
      toastController.error({
        title: t`MCP authorization failed`,
        description:
          nextState.message?.trim() || t`Authorization for "${name}" failed. Please try again.`,
        timeout: 8000,
      });
    }

    if (nextState.status === 'timed_out' && currentState?.status !== 'timed_out') {
      // Main process timed out the auth — show a warning toast so the user knows to retry.
      toastController.warn({
        title: t`MCP authorization timed out`,
        description: t`Authorization for "${name}" timed out. Please try again.`,
        timeout: 8000,
      });
    }
  }

  private shouldReplaceAuthState(
    currentState: MCPAuthState | undefined,
    nextState: MCPAuthState,
  ): boolean {
    if (!currentState) {
      return true;
    }

    if (nextState.updatedAt !== currentState.updatedAt) {
      return nextState.updatedAt > currentState.updatedAt;
    }

    if (nextState.configSignature !== currentState.configSignature) {
      return nextState.configSignature !== currentState.configSignature;
    }

    return nextState.status !== currentState.status || nextState.message !== currentState.message;
  }
}

// 导出全局实例
export const mcpCacheService = MCPCacheService.getInstance();
