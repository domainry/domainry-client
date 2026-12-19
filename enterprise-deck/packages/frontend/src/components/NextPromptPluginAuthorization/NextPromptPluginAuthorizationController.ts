import type {
  ComposioActivationScope,
  ComposioAuthorizeRequest,
  ComposioAuthorizeResult,
  ComposioIntegrationItem,
} from '@verdent/shared';
import { makeAutoObservable, observable, runInAction } from 'mobx';

const BANNER_TIMEOUT_MS = 5_000;

export type NextPromptPluginAuthorizationStatus = 'idle' | 'authenticating' | 'failed';

export interface PendingNextPromptPluginAuthorization {
  requestId: string;
  sessionId: string;
  projectId?: number;
  prompt: string;
  plugin: ComposioIntegrationItem;
  status: NextPromptPluginAuthorizationStatus;
  error?: unknown;
  onSend: () => void;
}

export interface NextPromptSendRequest {
  sessionId: string;
  projectId?: number;
  prompt: string;
  pluginId?: string;
  onSend: () => void;
}

export interface NextPromptPluginAuthorizationDependencies {
  findPlugin: (pluginId: string) => Promise<ComposioIntegrationItem | undefined>;
  activateAndRefresh: (
    pluginId: string,
    activationScope?: ComposioActivationScope,
  ) => Promise<unknown>;
  connect: (input: ComposioAuthorizeRequest) => Promise<ComposioAuthorizeResult>;
  waitForConnected: (
    pluginId: string,
    expiresAt: string,
    signal: AbortSignal,
  ) => Promise<ComposioIntegrationItem>;
  reportError: (error: unknown) => void;
  createRequestId: () => string;
}

export function isNextPromptPluginUsable(plugin: ComposioIntegrationItem): boolean {
  return plugin.authStatus === 'connected' || (!plugin.authRequired && plugin.enabled);
}

export class NextPromptPluginAuthorizationController {
  private readonly pendingBySession = observable.map<
    string,
    PendingNextPromptPluginAuthorization
  >({}, { deep: false });
  private readonly latestRequestIds = new Map<string, string>();
  private readonly expiryTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly authenticationControllers = new Map<string, AbortController>();

  constructor(
    private readonly dependencies: NextPromptPluginAuthorizationDependencies,
  ) {
    makeAutoObservable<
      this,
      | 'dependencies'
      | 'latestRequestIds'
      | 'expiryTimers'
      | 'authenticationControllers'
    >(
      this,
      {
        dependencies: false,
        latestRequestIds: false,
        expiryTimers: false,
        authenticationControllers: false,
      },
      { autoBind: true },
    );
  }

  getPending(sessionId: string): PendingNextPromptPluginAuthorization | undefined {
    return this.pendingBySession.get(sessionId);
  }

  async requestSend(request: NextPromptSendRequest): Promise<void> {
    const requestId = this.beginRequest(request.sessionId);
    if (!request.pluginId) {
      if (this.isCurrent(request.sessionId, requestId)) request.onSend();
      return;
    }

    try {
      const plugin = await this.dependencies.findPlugin(request.pluginId);
      if (!this.isCurrent(request.sessionId, requestId)) return;
      if (!plugin) throw new Error(`Unknown plugin recommendation: ${request.pluginId}`);

      if (isNextPromptPluginUsable(plugin) && plugin.enabled && plugin.available) {
        request.onSend();
        return;
      }

      if (isNextPromptPluginUsable(plugin)) {
        await this.activateForProject(plugin.toolkitSlug, request.projectId);
        if (this.isCurrent(request.sessionId, requestId)) request.onSend();
        return;
      }

      runInAction(() => {
        this.pendingBySession.set(request.sessionId, {
          requestId,
          sessionId: request.sessionId,
          ...(request.projectId !== undefined ? { projectId: request.projectId } : {}),
          prompt: request.prompt,
          plugin,
          status: 'idle',
          onSend: request.onSend,
        });
      });
      this.startExpiryTimer(request.sessionId, requestId);
    } catch (error) {
      if (this.isCurrent(request.sessionId, requestId)) this.dependencies.reportError(error);
    }
  }

  skip(sessionId: string): void {
    this.clearSession(sessionId);
  }

  cancel(sessionId: string, requestId: string): void {
    if (!this.isCurrent(sessionId, requestId)) return;
    this.clearSession(sessionId);
  }

  async authenticate(sessionId: string): Promise<void> {
    const pending = this.pendingBySession.get(sessionId);
    if (!pending || pending.status === 'authenticating') return;

    const { requestId, plugin } = pending;
    this.clearExpiryTimer(sessionId);
    const controller = new AbortController();
    this.authenticationControllers.get(sessionId)?.abort();
    this.authenticationControllers.set(sessionId, controller);
    runInAction(() => {
      this.pendingBySession.set(sessionId, {
        ...pending,
        status: 'authenticating',
        error: undefined,
      });
    });

    try {
      const latestPlugin = await this.dependencies.findPlugin(plugin.toolkitSlug);
      if (!this.isCurrent(sessionId, requestId)) return;

      if (!latestPlugin || !isNextPromptPluginUsable(latestPlugin)) {
        const activationScope = this.projectScope(pending.projectId);
        const result = await this.dependencies.connect({
          toolkitSlug: plugin.toolkitSlug,
          ...(activationScope ? { activationScope } : {}),
        });
        if (result.requiresAuthorization) {
          await this.dependencies.waitForConnected(
            plugin.toolkitSlug,
            result.expiresAt,
            controller.signal,
          );
        }
      }
      if (!this.isCurrent(sessionId, requestId)) return;

      await this.activateForProject(plugin.toolkitSlug, pending.projectId);
      if (!this.isCurrent(sessionId, requestId)) return;

      const current = this.pendingBySession.get(sessionId);
      if (!current || current.requestId !== requestId) return;
      runInAction(() => {
        this.pendingBySession.delete(sessionId);
      });
      current.onSend();
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      const current = this.pendingBySession.get(sessionId);
      if (!current || current.requestId !== requestId) return;
      runInAction(() => {
        this.pendingBySession.set(sessionId, {
          ...current,
          status: 'failed',
          error,
        });
      });
      this.dependencies.reportError(error);
    } finally {
      if (this.authenticationControllers.get(sessionId) === controller) {
        this.authenticationControllers.delete(sessionId);
      }
    }
  }

  private beginRequest(sessionId: string): string {
    this.clearSession(sessionId);
    const requestId = this.dependencies.createRequestId();
    this.latestRequestIds.set(sessionId, requestId);
    return requestId;
  }

  private projectScope(projectId: number | undefined): ComposioActivationScope | undefined {
    return projectId === undefined ? undefined : { type: 'project', projectId };
  }

  private activateForProject(pluginId: string, projectId: number | undefined): Promise<unknown> {
    const activationScope = this.projectScope(projectId);
    return activationScope
      ? this.dependencies.activateAndRefresh(pluginId, activationScope)
      : this.dependencies.activateAndRefresh(pluginId);
  }

  private isCurrent(sessionId: string, requestId: string): boolean {
    return this.latestRequestIds.get(sessionId) === requestId;
  }

  private startExpiryTimer(sessionId: string, requestId: string): void {
    this.clearExpiryTimer(sessionId);
    this.expiryTimers.set(
      sessionId,
      setTimeout(() => {
        const pending = this.pendingBySession.get(sessionId);
        if (pending?.requestId !== requestId || pending.status !== 'idle') return;
        runInAction(() => {
          this.pendingBySession.delete(sessionId);
        });
        this.expiryTimers.delete(sessionId);
      }, BANNER_TIMEOUT_MS),
    );
  }

  private clearExpiryTimer(sessionId: string): void {
    const timer = this.expiryTimers.get(sessionId);
    if (timer) clearTimeout(timer);
    this.expiryTimers.delete(sessionId);
  }

  private clearSession(sessionId: string): void {
    this.clearExpiryTimer(sessionId);
    this.authenticationControllers.get(sessionId)?.abort();
    this.authenticationControllers.delete(sessionId);
    this.latestRequestIds.delete(sessionId);
    runInAction(() => {
      this.pendingBySession.delete(sessionId);
    });
  }
}
