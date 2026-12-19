/**
 * Workspace Services Registry
 *
 * 管理 workspace 级别的服务实例生命周期。
 * 每个 workspace 有独立的服务实例集合，用于隔离 workspace-scoped 服务。
 */

import type { EditorService } from './editor/EditorService';
import type { EditorGroupService } from './editor/EditorGroupService';
import type { EditorGroupStore } from '../models/editor/EditorGroupStore';
import type { AutoSaveService } from './editor/AutoSaveService';
import type { FileWatcherService } from './editor/FileWatcherService';

/**
 * Workspace 级别的服务集合
 */
export interface WorkspaceServices {
  editorService: EditorService;
  editorGroupService: EditorGroupService;
  editorGroupStore: EditorGroupStore;
  autoSaveService: AutoSaveService;
  fileWatcherService: FileWatcherService;
}

class WorkspaceServicesRegistry {
  private cache = new Map<string, WorkspaceServices>();

  // LRU 队列：记录 workspace 使用顺序（队尾 = 最近使用）
  private lruQueue: string[] = [];

  // 不参与 LRU 淘汰的常驻 workspace。Manager 的 standalone editor provider
  // 常驻在 Workbench 根节点，My Creations / feed 文件点击都依赖它；如果被
  // 普通 workspace 挤出缓存，后续打开文件会写入新的脱离 React tree 的
  // EditorService，表现为右侧仍然 No file open。
  private readonly PINNED_WORKSPACE_IDS = new Set(['manager-standalone']);

  // 最大缓存数量：保留最近使用的 5 个 workspace
  private readonly MAX_CACHED = 5;

  private serviceListeners = new Map<string, Set<(services: WorkspaceServices | undefined) => void>>();

  /** Observe availability and replacement without changing service ownership. */
  subscribe(workspaceId: string, listener: (services: WorkspaceServices | undefined) => void): () => void {
    let listeners = this.serviceListeners.get(workspaceId);
    if (!listeners) {
      listeners = new Set();
      this.serviceListeners.set(workspaceId, listeners);
    }
    listeners.add(listener);
    listener(this.cache.get(workspaceId));
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) this.serviceListeners.delete(workspaceId);
    };
  }

  private notifyServices(workspaceId: string, services: WorkspaceServices | undefined): void {
    for (const listener of this.serviceListeners.get(workspaceId) ?? []) {
      listener(services);
    }
  }

  // Pending resolvers for waitForServices
  private pendingResolvers = new Map<string, Array<(services: WorkspaceServices) => void>>();

  /**
   * 获取或创建 workspace 服务集合（LRU 缓存策略）
   * @param workspaceId workspace 唯一标识
   * @param factory 服务创建工厂函数
   * @returns workspace 专属的服务集合
   */
  getOrCreate(workspaceId: string, factory: () => WorkspaceServices): WorkspaceServices {
    // 1. 检查缓存
    if (this.cache.has(workspaceId)) {
      // 缓存命中：更新 LRU 位置（移到队尾）
      this.updateLRU(workspaceId);
      return this.cache.get(workspaceId)!;
    }

    const services = factory();
    this.cache.set(workspaceId, services);
    this.notifyServices(workspaceId, services);
    this.lruQueue.push(workspaceId);

    // Resolve any pending waiters
    const resolvers = this.pendingResolvers.get(workspaceId);
    if (resolvers) {
      this.pendingResolvers.delete(workspaceId);
      for (const resolve of resolvers) {
        resolve(services);
      }
    }

    // 3. LRU 淘汰：如果超过限制，清理最久未使用的非常驻 workspace
    while (this.lruQueue.length > this.MAX_CACHED) {
      const evictId = this.lruQueue.find(id => !this.PINNED_WORKSPACE_IDS.has(id));
      if (!evictId) break;
      const evictIndex = this.lruQueue.indexOf(evictId);
      this.lruQueue.splice(evictIndex, 1);

      console.warn('[WorkspaceServicesRegistry] LRU eviction:', {
        evictedWorkspaceId: evictId,
        cacheSize: this.cache.size,
        lruQueue: this.lruQueue,
      });

      this.close(evictId);
    }

    return services;
  }

  /**
   * 更新 LRU 队列：将指定 workspace 移到队尾（最近使用）
   */
  private updateLRU(workspaceId: string): void {
    const index = this.lruQueue.indexOf(workspaceId);
    if (index >= 0) {
      this.lruQueue.splice(index, 1); // 从原位置移除
    }
    this.lruQueue.push(workspaceId); // 添加到队尾
  }

  forceSet(workspaceId: string, services: WorkspaceServices): void {
    const existing = this.cache.get(workspaceId);
    if (existing && existing !== services) {
      this.notifyServices(workspaceId, undefined);
      try {
        existing.fileWatcherService.dispose();
        existing.autoSaveService.dispose();
        existing.editorService.dispose();
      } catch (error) {
        console.error('[WorkspaceServicesRegistry] Error replacing workspace services:', {
          workspaceId,
          error,
        });
      }
    }
    this.cache.set(workspaceId, services);
    this.notifyServices(workspaceId, services);
    this.updateLRU(workspaceId);

    const resolvers = this.pendingResolvers.get(workspaceId);
    if (resolvers) {
      this.pendingResolvers.delete(workspaceId);
      for (const resolve of resolvers) {
        resolve(services);
      }
    }
  }

  /**
   * 获取已存在的 workspace 服务集合
   * @param workspaceId workspace 唯一标识
   * @returns workspace 专属的服务集合，如果不存在则返回 undefined
   */
  get(workspaceId: string): WorkspaceServices | undefined {
    return this.cache.get(workspaceId);
  }

  /**
   * Wait for workspace services to become available.
   * Resolves immediately if already created, otherwise waits until getOrCreate is called.
   */
  waitForServices(workspaceId: string): Promise<WorkspaceServices> {
    const existing = this.cache.get(workspaceId);
    if (existing) return Promise.resolve(existing);
    return new Promise(resolve => {
      let resolvers = this.pendingResolvers.get(workspaceId);
      if (!resolvers) {
        resolvers = [];
        this.pendingResolvers.set(workspaceId, resolvers);
      }
      resolvers.push(services => {
        resolve(services);
      });
    });
  }

  /**
   * 关闭并清理 workspace 服务
   * 应该在业务逻辑中显式调用（如关闭 workspace 标签）
   * 或由 LRU 淘汰机制自动调用
   * @param workspaceId workspace 唯一标识
   */
  close(workspaceId: string): void {
    const services = this.cache.get(workspaceId);
    if (!services) {
      return;
    }
    this.notifyServices(workspaceId, undefined);

    try {
      // 1. 停止文件监听（取消 IPC 事件监听）
      services.fileWatcherService.dispose();
      // 2. 停止自动保存（清理 MobX autorun 和定时器）
      services.autoSaveService.dispose();
      // 3. 释放编辑器资源（清理所有 EditorGroup 和 ModelCache）
      services.editorService.dispose();

      // 4. 从缓存移除
      this.cache.delete(workspaceId);

      // 5. 从 LRU 队列移除
      const index = this.lruQueue.indexOf(workspaceId);
      if (index >= 0) {
        this.lruQueue.splice(index, 1);
      }
    } catch (error) {
      console.error('[WorkspaceServicesRegistry] Error closing workspace:', {
        workspaceId,
        error,
      });
    }
  }

  /**
   * 清理所有服务
   * 用于应用退出时的全局清理
   */
  disposeAll(): void {
    for (const key of this.cache.keys()) this.notifyServices(key, undefined);
    for (const services of this.cache.values()) {
      services.editorService.dispose();
    }
    this.cache.clear();
    this.lruQueue = [];
  }

  /**
   * 获取缓存统计信息（用于调试）
   */
  getStats(): {
    cacheSize: number;
    maxCached: number;
    lruQueue: string[];
    workspaces: string[];
  } {
    return {
      cacheSize: this.cache.size,
      maxCached: this.MAX_CACHED,
      lruQueue: [...this.lruQueue],
      workspaces: Array.from(this.cache.keys()),
    };
  }
}

export const workspaceServicesRegistry = new WorkspaceServicesRegistry();

// 保留旧的导出名称以兼容其他代码
export const workspaceContainerRegistry = workspaceServicesRegistry;
