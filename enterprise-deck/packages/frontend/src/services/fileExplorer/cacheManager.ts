/**
 * File Explorer Cache Manager
 * Manages directory caches across different worktrees to enable instant switching
 */

import { Injectable } from '@verdent/service-store-sdk';
import debug from 'debug';
import { FILE_EXPLORER_CACHE_MANAGER } from '../../constants/fileExplorerTokens';
import { FileExplorerStore } from '../../models/fileExplorer/FileExplorerStore';
import type { IDisposable } from '../../platform/common/events';
import { normalizeAbsolutePath } from '../../platform/common/path';
import type { DirectoryCacheEntry, StatCacheEntry } from './ipcFileSystemProvider';
import type { WorkspaceDeletedEvent } from './workspaceEventBus';
import { workspaceEventBus } from './workspaceEventBus';

type DirectoryCache = Map<string, DirectoryCacheEntry>;
type StatCache = Map<string, StatCacheEntry>;

// 完整的 worktree 缓存结构
interface WorktreeCache {
  projectId: number;
  workingDir: string;
  storageScope?: string;
  directoryCache: DirectoryCache;
  statCache: StatCache;
}

const log = debug('verdent:FileExplorerCacheManager');

@Injectable({ identifier: FILE_EXPLORER_CACHE_MANAGER })
export class FileExplorerCacheManager {
  // 缓存池：key = "storageScope-or-projectId:normalizedWorkingDir"
  private cachePool = new Map<string, WorktreeCache>();
  // workspace 删除事件监听器
  private workspaceDeletedDisposer: IDisposable | null = null;
  private readonly workspaceDeletedListeners = new Set<(event: WorkspaceDeletedEvent) => void>();
  // 全局配置
  private readonly MAX_TOTAL_ENTRIES = 1000; // 全局最大缓存条目数
  private readonly MAX_WORKTREES = 10; // 最多保留多少个 worktree 的缓存

  constructor() {
    this.workspaceDeletedDisposer = workspaceEventBus.onWorkspaceDeleted(event => {
      this.handleWorkspaceDeleted(event);
    });
  }

  /**
   * 生成缓存键
   * 使用 normalizeAbsolutePath 确保驱动器字母大写，与 initService 保持一致
   */
  private getCacheKey(projectId: number, workingDir: string, storageScope?: string): string {
    const normalized = normalizeAbsolutePath(workingDir);
    return `${storageScope ?? `project:${projectId}`}:${normalized}`;
  }

  /**
   * 获取或创建指定 worktree 的缓存
   */
  getOrCreateCache(projectId: number, workingDir: string, storageScope?: string): WorktreeCache {
    const normalizedWorkingDir = normalizeAbsolutePath(workingDir);
    const key = this.getCacheKey(projectId, normalizedWorkingDir, storageScope);

    const existingCache = this.cachePool.get(key);
    if (existingCache) {
      log(`[CacheManager] Reusing cache for: ${key}`);
      // 检查全局条目数（复用缓存时也需要检查）
      this.checkGlobalLimit();
      return existingCache;
    }

    // 创建新缓存前先淘汰，避免新缓存被误淘汰
    // （新缓存的 timestamp 为 0，可能被认为是"最旧的"）
    if (this.cachePool.size >= this.MAX_WORKTREES) {
      this.evictOldestWorktree();
    }

    log(`[CacheManager] Creating new cache for: ${key}`);
    const newCache: WorktreeCache = {
      projectId,
      workingDir: normalizedWorkingDir,
      storageScope,
      directoryCache: new Map(),
      statCache: new Map(),
    };
    this.cachePool.set(key, newCache);

    // 检查全局条目数
    this.checkGlobalLimit();

    return newCache;
  }

  /**
   * 删除指定 worktree 的缓存
   */
  deleteCache(projectId: number, workingDir: string, storageScope?: string): void {
    const normalizedWorkingDir = normalizeAbsolutePath(workingDir);
    if (!storageScope) {
      for (const [key, cache] of this.cachePool.entries()) {
        if (cache.projectId === projectId && cache.workingDir === normalizedWorkingDir) {
          this.cachePool.delete(key);
          log(`[CacheManager] Deleted cache for: ${key}`);
        }
      }
      return;
    }
    const key = this.getCacheKey(projectId, normalizedWorkingDir, storageScope);
    if (this.cachePool.delete(key)) {
      log(`[CacheManager] Deleted cache for: ${key}`);
    }
    log('delete cache', this.cachePool);
  }

  /**
   * 允许上层在缓存清理完成后执行额外逻辑
   */
  onWorkspaceDeleted(listener: (event: WorkspaceDeletedEvent) => void): IDisposable {
    this.workspaceDeletedListeners.add(listener);
    return {
      dispose: () => {
        this.workspaceDeletedListeners.delete(listener);
      },
    };
  }

  private handleWorkspaceDeleted(event: WorkspaceDeletedEvent): void {
    // 1. 清理内存缓存
    this.deleteCache(event.projectId, event.workingDir);

    // 2. 清理 localStorage 中的持久化数据
    FileExplorerStore.clearPersistedState(event.projectId, event.workingDir);

    // 3. 通知其他监听器
    for (const listener of this.workspaceDeletedListeners) {
      try {
        listener(event);
      } catch (error) {
        console.error('[CacheManager] Workspace deleted listener failed:', error);
      }
    }

    log(
      `[CacheManager] Workspace deleted cleanup finished: project ${event.projectId}, worktree ${event.workingDir}`,
    );
  }

  /**
   * 清空所有缓存
   */
  clearAll(): void {
    this.cachePool.clear();
    log('[CacheManager] Cleared all caches');
  }

  /**
   * 检查全局条目数限制
   */
  private checkGlobalLimit(): void {
    const totalEntries = this.getTotalEntryCount();

    if (totalEntries > this.MAX_TOTAL_ENTRIES) {
      log(
        `[CacheManager] Total entries (${totalEntries}) exceeds limit (${this.MAX_TOTAL_ENTRIES}), evicting oldest entries`,
      );
      this.evictOldestEntries(totalEntries - this.MAX_TOTAL_ENTRIES);
    }
  }

  /**
   * 获取全局缓存条目总数
   */
  private getTotalEntryCount(): number {
    let total = 0;
    for (const cache of this.cachePool.values()) {
      total += cache.directoryCache.size;
      total += cache.statCache.size;
    }
    return total;
  }

  /**
   * 淘汰最旧的 worktree（基于最后访问时间）
   */
  private evictOldestWorktree(): void {
    let oldestKey: string | null = null;
    let oldestTime = Infinity;

    for (const [key, cache] of this.cachePool.entries()) {
      // 找到该 worktree 中最新的 timestamp (检查 directoryCache 和 statCache)
      let maxTimestamp = 0;

      for (const entry of cache.directoryCache.values()) {
        if (entry.timestamp > maxTimestamp) {
          maxTimestamp = entry.timestamp;
        }
      }

      for (const entry of cache.statCache.values()) {
        if (entry.timestamp > maxTimestamp) {
          maxTimestamp = entry.timestamp;
        }
      }

      if (maxTimestamp < oldestTime) {
        oldestTime = maxTimestamp;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.cachePool.delete(oldestKey);
      log(`[CacheManager] Evicted worktree cache: ${oldestKey}`);
    }
  }

  /**
   * 淘汰最旧的若干条目（跨所有 worktree）
   */
  private evictOldestEntries(count: number): void {
    // 收集所有条目及其时间戳
    const allEntries: Array<{
      worktreeKey: string;
      path: string;
      timestamp: number;
      type: 'directory' | 'stat';
    }> = [];

    for (const [worktreeKey, cache] of this.cachePool.entries()) {
      for (const [path, entry] of cache.directoryCache.entries()) {
        allEntries.push({ worktreeKey, path, timestamp: entry.timestamp, type: 'directory' });
      }
      for (const [path, entry] of cache.statCache.entries()) {
        allEntries.push({ worktreeKey, path, timestamp: entry.timestamp, type: 'stat' });
      }
    }

    // 按时间戳排序
    allEntries.sort((a, b) => a.timestamp - b.timestamp);

    // 删除最旧的 count 个
    for (let i = 0; i < Math.min(count, allEntries.length); i++) {
      const { worktreeKey, path, type } = allEntries[i];
      const cache = this.cachePool.get(worktreeKey);
      if (cache) {
        if (type === 'directory') {
          cache.directoryCache.delete(path);
        } else {
          cache.statCache.delete(path);
        }
        log(`[CacheManager] Evicted ${type} entry: ${worktreeKey}/${path}`);
      }
    }
  }

  /**
   * 标记指定路径的父目录缓存为 dirty(文件系统变化时调用)
   * @param projectId 项目 ID
   * @param workingDir 工作目录
   * @param changedPath 变化的文件/目录路径(相对路径)
   * @param alsoMarkSelf 是否也标记该路径本身(用于目录删除场景)
   */
  markParentCacheDirty(
    projectId: number,
    workingDir: string,
    changedPath: string,
    alsoMarkSelf = false,
    storageScope?: string,
  ): void {
    const key = this.getCacheKey(projectId, workingDir, storageScope);
    const cache = this.cachePool.get(key);

    if (!cache) {
      // 该 worktree 没有缓存,无需处理
      return;
    }

    // 标记父目录
    const parentPath = this.getParentPath(changedPath);
    if (parentPath !== null) {
      const entry = cache.directoryCache.get(parentPath);
      if (entry) {
        entry.dirty = true;
        log(`[CacheManager] Marked dirty: ${key}/${parentPath} (triggered by: ${changedPath})`);
      }
    }

    // 如果是删除操作,也标记该路径本身(如果是目录)
    if (alsoMarkSelf) {
      cache.directoryCache.delete(changedPath);
      log(`[CacheManager] Deleted cache: ${key}/${changedPath}`);
    }

    // 清除该路径及其子路径的 statCache
    cache.statCache.delete(changedPath);
    // 同时清除父路径的 statCache (因为文件变更可能影响父目录的 stat)
    if (parentPath !== null) {
      cache.statCache.delete(parentPath);
    }
  }

  /**
   * 获取父目录路径
   */
  private getParentPath(path: string): string | null {
    if (!path || path === '.' || path === '/') {
      return null;
    }
    const parts = path.split('/').filter(p => p.length > 0);
    if (parts.length === 0) {
      return '';
    }
    return parts.slice(0, -1).join('/');
  }

  /**
   * 清空指定 worktree 的所有缓存条目（保留缓存对象引用）
   * 用于手动强制刷新时绕过缓存
   */
  clearWorktreeCacheEntries(projectId: number, workingDir: string, storageScope?: string): void {
    const key = this.getCacheKey(projectId, workingDir, storageScope);
    const cache = this.cachePool.get(key);

    if (!cache) {
      // 该 worktree 没有缓存,无需处理
      log(`[CacheManager] No cache found for: ${key}, skipping clear`);
      return;
    }

    const beforeDir = cache.directoryCache.size;
    const beforeStat = cache.statCache.size;

    // 清空缓存条目，但保留 Map 引用
    cache.directoryCache.clear();
    cache.statCache.clear();

    log(
      `[CacheManager] Cleared cache for: ${key} (${beforeDir} directory entries, ${beforeStat} stat entries)`,
    );
  }

  /**
   * 获取所有 worktree 缓存的信息（用于全局文件监听器遍历）
   * 返回所有 cache 的 source-aware metadata，避免从 cache key 字符串反解析路径。
   */
  getAllWorktreeCaches(): Array<{
    key: string;
    projectId: number;
    workingDir: string;
    storageScope?: string;
  }> {
    return Array.from(this.cachePool.entries()).map(([key, cache]) => ({
      key,
      projectId: cache.projectId,
      workingDir: cache.workingDir,
      storageScope: cache.storageScope,
    }));
  }

  /**
   * 获取缓存统计信息
   */
  getStats(): {
    worktreeCount: number;
    totalEntries: number;
    worktrees: Array<{ key: string; directoryEntries: number; statEntries: number }>;
  } {
    const worktrees = Array.from(this.cachePool.entries()).map(([key, cache]) => ({
      key,
      directoryEntries: cache.directoryCache.size,
      statEntries: cache.statCache.size,
    }));

    return {
      worktreeCount: this.cachePool.size,
      totalEntries: this.getTotalEntryCount(),
      worktrees,
    };
  }

  dispose(): void {
    this.workspaceDeletedDisposer?.dispose();
    this.workspaceDeletedDisposer = null;
    this.workspaceDeletedListeners.clear();
    this.cachePool.clear();
  }
}
