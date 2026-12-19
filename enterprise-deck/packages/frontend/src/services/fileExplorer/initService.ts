import { workspaceContainerRegistry } from '../WorkspaceContainerRegistry';
/**
 * FileExplorer Initialization Service
 * Handles setup of file system providers, model initialization, and file watchers
 */

import type { FileChangeEvent } from '@verdent/main/types';
import { BaseService, Inject, Injectable } from '@verdent/service-store-sdk';
import { shouldFilterFile } from '@verdent/shared/utils';
import type { IpcRendererEvent } from 'electron';
import { isNull } from 'lodash-es';
import {
  EXPLORER_SERVICE,
  FILE_EXPLORER_CACHE_MANAGER,
  FILE_EXPLORER_INIT_SERVICE,
  FILE_EXPLORER_STORE,
  FILE_SERVICE,
} from '../../constants/fileExplorerTokens';
import { ExplorerModel } from '../../models/fileExplorer/explorerModel';
import { FileExplorerStore } from '../../models/fileExplorer/FileExplorerStore';
import type { ModelTransport } from '../../models/modelTransport';
import type { ProjectSourceKind } from '../../models/projectSource';
import { FileChangeType, type IFileChange } from '../../platform/common/files';
import { getRelativePath, normalizeAbsolutePath } from '../../platform/common/path';
import { basename, dirname, URI } from '../../platform/common/uri';
import { FileService } from '../../platform/services/fileService';
import { joinPathSegments, normalizePathForComparison, toPosixPath } from '../../utils/filePath';
import { ipcEvent } from '../IPCService';

import { FileExplorerCacheManager } from './cacheManager';
import { ExplorerService } from './explorerService';
import { IPCFileSystemProvider } from './ipcFileSystemProvider';

export interface FileExplorerInitParams {
  projectId: number;
  workingDir: string;
  workspaceId?: string; // 新增可选 workspaceId
  workspaceServicesKey?: string;
  transport?: ModelTransport;
  projectSource?: ProjectSourceKind;
  storageScope?: string;
}

@Injectable({ identifier: FILE_EXPLORER_INIT_SERVICE })
export class FileExplorerInitService extends BaseService {
  // ========== 类级静态属性：全局文件监听器 ==========

  // 全局监听器初始化标志
  private static globalWatcherInitialized = false;

  // 当前激活的 service 实例（只保存一个，用于 UI 刷新）
  private static currentActiveService: FileExplorerInitService | null = null;

  // 全局 cacheManager 引用（用于跨 worktree 标记缓存）
  private static globalCacheManager: FileExplorerCacheManager | null = null;

  // ========== 实例属性 ==========

  private provider: IPCFileSystemProvider | null = null;
  private disposeEditorBinding: (() => void) | undefined;
  private disposeProvider: (() => void) | null = null;
  // 注意：不再需要 disposeWatcher，因为全局监听器不随实例销毁

  // 忽略文件变更的路径集合（用于避免手动操作后的重复刷新）
  private ignoredChanges = new Set<string>();

  constructor(
    @Inject(FILE_SERVICE) private fileService: FileService,
    @Inject(FILE_EXPLORER_STORE) private store: FileExplorerStore,
    @Inject(EXPLORER_SERVICE) private explorerService: ExplorerService,
    @Inject(FILE_EXPLORER_CACHE_MANAGER) private cacheManager: FileExplorerCacheManager,
  ) {
    super();

    // 保存全局 cacheManager 引用（用于全局监听器）
    if (!FileExplorerInitService.globalCacheManager) {
      FileExplorerInitService.globalCacheManager = cacheManager;
    }
  }

  /**
   * Invalidate directory cache for a specific path to ensure fresh data on next readdir
   * @param absolutePath - Absolute file path of the directory
   */
  invalidateDirectoryCache(absolutePath: string): void {
    if (!this.provider) return;
    const state = this.store.getState();
    const { workingDir } = state;
    if (!workingDir) return;

    // Reuse the same relative path logic as ipcFileSystemProvider.toPath()
    // to ensure cache key consistency across platforms (including Windows)
    const relativePath = getRelativePath(workingDir, URI.file(absolutePath));
    this.provider.invalidateDirectoryCache(relativePath);
  }

  /**
   * 添加需要忽略的文件变更路径
   * @param path - 文件路径
   * @param duration - 忽略时长（毫秒），默认 500ms
   */
  ignoreFileChange(path: string, duration = 500): void {
    this.ignoredChanges.add(path);
    const timer = setTimeout(() => {
      this.ignoredChanges.delete(path);

      // 延迟验证：确保最终状态正确，捕获忽略期间的外部变更
      void this.verifyAndRefreshPath(path).catch(error => {
        console.debug(`[InitService] Path verification failed for ${path}:`, error);
      });
      clearTimeout(timer);
    }, duration);
  }

  /**
   * 验证路径状态并刷新（在 ignoredChanges 到期后调用）
   * 用于捕获忽略期间的外部变更
   */
  private async verifyAndRefreshPath(path: string): Promise<void> {
    const state = this.store.getState();
    const { workingDir, model } = state;

    // 只处理当前激活的 worktree
    if (!workingDir || !model || !path.startsWith(workingDir)) {
      return;
    }

    // 提取父目录和文件名
    const uri = URI.file(path);
    const parentUri = dirname(uri);
    const parentPath = parentUri.path;
    const fileName = basename(uri);

    // 检查父目录是否存在且已展开
    const parentItem = model.findByPath(parentPath);
    if (!parentItem || !parentItem.isDirectory) {
      return;
    }

    // 未展开的目录不需要验证（会在展开时刷新）（使用规范化路径比较，确保 Windows 兼容性）
    const normalizedParentPath = normalizePathForComparison(parentPath);
    if (!state.expandedPaths.has(normalizedParentPath)) {
      return;
    }

    // 检查文件系统状态 vs 树状态
    const fileExists = await this.fileService.exists(uri);
    const childExists = parentItem.children.has(fileName);

    // 状态不一致时触发增量更新
    if (fileExists && !childExists) {
      // 文件存在但树中缺失 → 添加
      await this.explorerService.incrementalUpdate(parentPath, fileName, 'added');
    } else if (!fileExists && childExists) {
      // 文件不存在但树中存在 → 删除
      await this.explorerService.incrementalUpdate(parentPath, fileName, 'deleted');
    } else if (fileExists && childExists) {
      // 都存在，检查元数据是否变化
      try {
        const stat = await this.fileService.stat(uri);
        const child = parentItem.children.get(fileName);
        if (child && child.mtime !== stat.mtime) {
          await this.explorerService.incrementalUpdate(parentPath, fileName, 'updated');
        }
      } catch (error) {
        // stat 失败，可能文件已被删除
        await this.explorerService.incrementalUpdate(parentPath, fileName, 'deleted');
      }
    }
  }

  /**
   * 设置全局文件监听器（类级静态方法，只初始化一次）
   */
  static async dispatchFileChange(data: FileChangeEvent, storageScope?: string): Promise<void> {
    if (!FileExplorerInitService.globalCacheManager) {
      return;
    }

    // 规范化后端事件的 workingPath，确保与前端存储的格式一致（Windows 兼容性）
    const normalizedEventPath = normalizeAbsolutePath(data.workingPath);

    // 1. 遍历所有 worktree 缓存，标记匹配的缓存为 dirty
    const allCaches = FileExplorerInitService.globalCacheManager.getAllWorktreeCaches();
    for (const cache of allCaches) {
      // 同时匹配 projectId 和 workingPath（使用规范化后的路径）
      if (
        cache.projectId === data.projectId &&
        cache.workingDir === normalizedEventPath &&
        (!storageScope || cache.storageScope === storageScope)
      ) {
        // 标记该 worktree 的缓存
        for (const change of data.changes) {
          const isDelete = change.type === 'unlink' || change.type === 'unlinkDir';
          FileExplorerInitService.globalCacheManager.markParentCacheDirty(
            cache.projectId,
            cache.workingDir,
            change.relativePath,
            isDelete, // 删除操作也标记该路径本身
            cache.storageScope,
          );
        }
      }
    }

    // 2. 只对当前激活的 service 进行 UI 刷新（使用规范化后的路径）
    if (
      FileExplorerInitService.currentActiveService &&
      FileExplorerInitService.currentActiveService.store.getState().projectId === data.projectId &&
      FileExplorerInitService.currentActiveService.store.getState().workingDir ===
        normalizedEventPath &&
      (!storageScope ||
        FileExplorerInitService.currentActiveService.store.getState().storageScope === storageScope)
    ) {
      await FileExplorerInitService.currentActiveService.handleUIRefresh({
        ...data,
        workingPath: normalizedEventPath,
      });
    }
  }

  private static setupGlobalFileWatcher(): void {
    // 如果已初始化，直接返回
    if (FileExplorerInitService.globalWatcherInitialized) {
      return;
    }

    // 全局文件变化处理器
    const handleFileChange = async (_event: IpcRendererEvent, data: FileChangeEvent) => {
      await FileExplorerInitService.dispatchFileChange(data);
    };

    // 注册全局监听器
    ipcEvent.on('file:changed', handleFileChange);
    FileExplorerInitService.globalWatcherInitialized = true;
  }

  /**
   * 处理 UI 刷新（由全局监听器调用，只处理当前激活的 worktree）
   */
  private async handleUIRefresh(data: FileChangeEvent): Promise<void> {
    const state = this.store.getState();
    const { workingDir, projectId } = state;

    if (!workingDir || projectId !== data.projectId || workingDir !== data.workingPath) {
      return;
    }

    // Fire change event through provider（触发 FileService 事件）
    if (this.provider) {
      const fileChanges = data.changes
        .map(change => {
          const mappedType = this.mapToFileChangeType(change.type);
          if (isNull(mappedType)) {
            return null;
          }

          const absolutePath = toPosixPath(joinPathSegments(workingDir, change.relativePath));
          const uri = URI.file(absolutePath);

          return {
            type: mappedType,
            resource: uri,
          };
        })
        .filter((change): change is IFileChange => change !== null);
      if (fileChanges.length > 0) {
        this.provider.fireFileChanges(fileChanges);
      }
    }

    // 增量更新受影响的节点（替代全量刷新）
    const model = state.model;
    if (model) {
      for (const change of data.changes) {
        const absolutePath = toPosixPath(joinPathSegments(workingDir, change.relativePath));

        // 跳过被忽略的 UI 刷新（手动操作已更新 UI，避免重复）
        if (this.ignoredChanges.has(absolutePath)) {
          continue;
        }

        // 提取文件名和父目录路径
        const parentUri = dirname(URI.file(absolutePath));
        const parentPath = parentUri.path;
        const fileName = basename(URI.file(absolutePath));

        // 过滤系统文件和目录（与后端 listDirectory 保持一致）
        if (shouldFilterFile(fileName)) {
          continue;
        }

        // 如果父目录也被忽略，则跳过 UI 刷新
        if (this.ignoredChanges.has(parentPath)) {
          continue;
        }

        // 映射变更类型
        const changeType = mapToIncrementalUpdateType(change.type);
        if (!changeType) {
          continue;
        }

        // 执行增量更新（只更新单个文件/文件夹节点）
        try {
          await this.explorerService.incrementalUpdate(parentPath, fileName, changeType);
        } catch (error) {
          console.error(`Incremental update failed for ${absolutePath}:`, error);
        }
      }
    }
  }

  /**
   * Initialize the file explorer with project info
   */
  async initialize(params: FileExplorerInitParams): Promise<void> {
    const {
      projectId,
      workingDir,
      workspaceId,
      workspaceServicesKey,
      transport,
      projectSource,
      storageScope,
    } = params;

    this.explorerService.setProjectContext({
      projectSource: projectSource ?? 'local',
      transport,
    });

    // ========== 场景判断：切换 vs 首次加载 ==========
    const state = this.store.getState();

    // 规范化 workingDir 以确保与后端事件路径格式一致（Windows 路径统一为 POSIX 格式）
    const normalizedWorkingDir = normalizeAbsolutePath(workingDir);

    const isSwitching =
      !!state.model && (state.projectId !== projectId || state.workingDir !== normalizedWorkingDir);

    if (isSwitching) {
      // === 场景：切换 worktree ===
      // 1. 设置切换状态（禁用用户操作）
      state.setIsSwitching(true);

      // 2. 只清理 provider（不清理 Model）
      this.cleanupProvider();
    } else {
      // === 场景：首次加载 ===
      // 完全清理（包括 Model）
      this.cleanup();
      state.setLoading(true);
    }

    this.disposeEditorBinding?.();
    this.explorerService.setEditorService(undefined);
    this.disposeEditorBinding = workspaceId
      ? workspaceContainerRegistry.subscribe(workspaceServicesKey ?? workspaceId, services => {
          this.explorerService.setEditorService(services?.editorService);
        })
      : undefined;

    // 设置项目上下文（projectId、workingDir 和 workspaceId）
    this.store.setState({ projectId, workingDir: normalizedWorkingDir, workspaceId, storageScope });

    // 加载该项目的持久化状态(展开路径和滚动位置)
    const { expandedPaths: persistedExpandedPaths, scrollOffset: persistedScrollOffset } =
      FileExplorerStore.loadPersistedState(projectId, normalizedWorkingDir, storageScope);
    this.store.setState({
      expandedPaths: persistedExpandedPaths,
      scrollOffset: persistedScrollOffset,
    });

    // 从缓存池获取或创建该 worktree 的缓存
    const cache = this.cacheManager.getOrCreateCache(projectId, normalizedWorkingDir, storageScope);

    // Create and register file system provider with existing cache (传递 workspaceId)
    this.provider = new IPCFileSystemProvider(
      projectId,
      normalizedWorkingDir,
      cache.directoryCache,
      cache.statCache,
      workspaceId,
      transport?.file,
    );
    this.disposeProvider = this.fileService.registerProvider('file', this.provider).dispose;

    // 设置当前实例为激活状态（用于 UI 刷新）
    FileExplorerInitService.currentActiveService = this;

    // 启动全局文件监听器（仅首次调用时初始化）
    FileExplorerInitService.setupGlobalFileWatcher();

    // ========== 以下逻辑保持不变 ==========

    // Initialize model
    const model = new ExplorerModel();
    this.store.setState({ model });

    // Load root directory
    await this.explorerService.loadRoots([normalizedWorkingDir]);

    // 始终展开根目录（首次打开或再次打开都需要）
    const roots = model.roots;
    if (roots.length > 0) {
      await this.explorerService.expand(roots[0]);
    }

    // 恢复持久化的展开状态（子目录）
    await this.restoreExpandedState(model);

    // ========== 清除加载/切换状态 ==========
    if (isSwitching) {
      state.setIsSwitching(false);
    } else {
      state.setLoading(false);
    }
  }

  /**
   * 恢复持久化的展开状态（加载子节点）
   */
  private async restoreExpandedState(model: ExplorerModel): Promise<void> {
    const state = this.store.getState();
    const expandedPaths = Array.from(state.expandedPaths);
    if (expandedPaths.length === 0) {
      return;
    }

    // 限制最大恢复数量，避免性能问题
    const MAX_RESTORE_COUNT = 30;

    // 按照路径深度排序（浅到深），确保先展开父目录
    const sortedPaths = expandedPaths
      .sort((a, b) => {
        const depthA = a.split('/').length;
        const depthB = b.split('/').length;
        return depthA - depthB;
      })
      .slice(0, MAX_RESTORE_COUNT);

    // 批量恢复展开状态
    for (const path of sortedPaths) {
      try {
        // 查找对应的节点
        const item = model.findByPath(path);
        if (item && item.isDirectory) {
          // 只加载子节点，不修改 expandedPaths（已经在 state 中了）
          if (!item.isDirectoryResolved) {
            await this.explorerService.expand(item, false);
          }
        } else {
          // 节点不存在（可能被删除了），从展开集合中移除
          state.removeExpandedPath(path);
        }
      } catch (error) {
        // 如果恢复失败，从 expandedPaths 中移除这个路径
        state.removeExpandedPath(path);
      }
    }

    // 如果路径数量超过限制，清理多余的
    if (expandedPaths.length > MAX_RESTORE_COUNT) {
      const excessPaths = expandedPaths.slice(MAX_RESTORE_COUNT);
      excessPaths.forEach(path => state.removeExpandedPath(path));
    }
  }

  /**
   * 只清理 provider 相关资源（用于切换场景）
   * 不清理 Model，避免 UI 闪动
   */
  private cleanupProvider(): void {
    const state = this.store.getState();

    // 重置所有 UI 状态，避免引用旧 workspace 的对象
    state.resetUIState();

    // 清理 provider
    if (this.disposeProvider) {
      this.disposeProvider();
      this.disposeProvider = null;
    }

    if (this.provider) {
      this.provider.dispose();
      this.provider = null;
    }
  }

  /**
   * Cleanup all resources
   */
  private cleanup(): void {
    this.disposeEditorBinding?.();
    this.disposeEditorBinding = undefined;
    this.explorerService.setEditorService(undefined);
    // 如果当前实例是激活实例，清除引用
    if (FileExplorerInitService.currentActiveService === this) {
      FileExplorerInitService.currentActiveService = null;
    }

    if (this.disposeProvider) {
      this.disposeProvider();
      this.disposeProvider = null;
    }

    // 注意：不再处理 disposeWatcher，因为全局监听器不随实例销毁
    // 全局监听器在整个应用生命周期内保持活跃

    if (this.provider) {
      // Provider dispose 时不会清空缓存，缓存由 cacheManager 管理
      this.provider.dispose();
      this.provider = null;
    }
  }

  /**
   * 清除指定 worktree 的缓存（当项目/工作区关闭时调用）
   */
  clearWorktreeCache(projectId: number, workingDir: string, storageScope?: string): void {
    this.cacheManager.deleteCache(projectId, workingDir, storageScope);
  }

  /**
   * 获取缓存统计信息
   */
  getCacheStats() {
    return this.cacheManager.getStats();
  }

  /**
   * Dispose the service
   */
  dispose(): void {
    this.cleanup();
    super.dispose();
  }

  /**
   * 将主进程返回的变更类型映射为前端文件系统的枚举值
   */
  private mapToFileChangeType(
    changeType: FileChangeEvent['changes'][number]['type'],
  ): FileChangeType | null {
    switch (changeType) {
      case 'add':
      case 'addDir':
        return FileChangeType.ADDED;
      case 'change':
        return FileChangeType.UPDATED;
      case 'unlink':
      case 'unlinkDir':
        return FileChangeType.DELETED;
      default:
        return null;
    }
  }
}

/**
 * Utility for mapping file change types
 */

/**
 * File change type from main process (chokidar events)
 */
export type MainProcessChangeType = 'add' | 'addDir' | 'change' | 'unlink' | 'unlinkDir';

/**
 * Incremental update type for file explorer
 */
export type IncrementalUpdateType = 'added' | 'updated' | 'deleted';

/**
 * Map main process change type to incremental update type
 */
export function mapToIncrementalUpdateType(
  changeType: MainProcessChangeType,
): IncrementalUpdateType | null {
  switch (changeType) {
    case 'add':
    case 'addDir':
      return 'added';
    case 'change':
      return 'updated';
    case 'unlink':
    case 'unlinkDir':
      return 'deleted';
    default:
      return null;
  }
}
