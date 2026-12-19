/**
 * IPC File System Provider
 * Bridges the IFileSystemProvider interface with Electron IPC calls
 */

import debug from 'debug';
import { Emitter } from '../../platform/common/events';
import type {
  IFileChange,
  IFileDeleteOptions,
  IFileOverwriteOptions,
  IFileSystemProvider,
  IStat,
} from '../../platform/common/files';
import {
  FileChangeType,
  FileSystemProviderCapabilities,
  FileType,
} from '../../platform/common/files';
import type { ModelTransport } from '../../models/modelTransport';
import { getRelativePath } from '../../platform/common/path';
import type { URI } from '../../platform/common/uri';
import { ipcService } from '../IPCService';

export interface DirectoryCacheEntry {
  items: [string, FileType][];
  timestamp: number;
  dirty: boolean;
}

export interface StatCacheEntry {
  stat: IStat;
  timestamp: number;
}

const log = debug('verdent:IPCFileSystemProvider');

export class IPCFileSystemProvider implements IFileSystemProvider {
  readonly capabilities =
    FileSystemProviderCapabilities.FileReadWrite | FileSystemProviderCapabilities.FileFolderCopy;

  private readonly _onDidChangeFile = new Emitter<IFileChange[]>();
  readonly onDidChangeFile = this._onDidChangeFile.event;

  private readonly directoryCache: Map<string, DirectoryCacheEntry>;
  private readonly statCache: Map<string, StatCacheEntry>;

  // 条件化 TTL 策略
  private readonly CACHE_TTL_WITH_WATCHER = 24 * 60 * 60 * 1000; // 24 小时（有监听时，几乎永久缓存）
  private readonly MAX_CACHE_SIZE = 300; // Maximum cached directories per worktree

  constructor(
    private readonly projectId: number,
    private readonly workingDir: string,
    existingDirectoryCache?: Map<string, DirectoryCacheEntry>,
    existingStatCache?: Map<string, StatCacheEntry>,
    private readonly workspaceId?: string,
    private readonly fileTransport: ModelTransport['file'] = ipcService.file,
  ) {
    // 使用外部传入的缓存或创建新的
    this.directoryCache = existingDirectoryCache || new Map();
    this.statCache = existingStatCache || new Map();
  }

  /**
   * 获取当前有效的 TTL
   */
  private getCurrentTTL(): number {
    return this.CACHE_TTL_WITH_WATCHER;
  }

  /**
   * Convert URI to file system path
   * 将绝对路径转换为相对于 workingDir 的相对路径。
   *
   * 当 resource 并不在 workingDir 下时，sharedRelativePath 会退化成返回
   * resource 的绝对路径。历史上这种情况通常来自两次 explorer 初始化交错（前
   * 一次主 workspace 的节点还在，后一次 sub-worktree 已经换了 workingDir），
   * 绝对路径会被主进程 path.join(workingPath, absolute) 直接拼接成形如
   * `<subWorktree>/<mainProjectPath>` 的荒唐路径，最终 ENOENT 崩到控制台。
   *
   * 这里把这种越界情况一次性拦下来：直接抛 FileNotFound，调用方（stat / readdir
   * 等）通过现有的 try/catch 会优雅地忽略这个节点，而不会把畸形路径发到主进程。
   */
  toPath(resource: URI): string {
    const relative = getRelativePath(this.workingDir, resource);
    if (relative.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(relative)) {
      throw new Error(
        `Resource ${resource.toString()} is not under workingDir ${this.workingDir}`,
      );
    }
    return relative;
  }

  /**
   * Get file statistics
   */
  async stat(resource: URI): Promise<IStat> {
    const path = this.toPath(resource);
    const now = Date.now();
    const currentTTL = this.getCurrentTTL();

    // 检查 statCache
    const cached = this.statCache.get(path);
    if (cached && now - cached.timestamp < currentTTL) {
      return cached.stat;
    }

    try {
      // 使用 checkPathType 判断当前资源类型（文件 / 目录 / 不存在）
      const pathType = await this.fileTransport.checkPathType(this.projectId, path, this.workspaceId);

      if (pathType === null) {
        // Drag/drop 或创建流程中，可能出现"查询时机早于实际落盘"的情况
        // 返回 FileType.Unknown，交由上层再做一次验证或等待后续刷新
        return {
          type: FileType.Unknown,
          mtime: Date.now(),
          size: 0,
        };
      }

      // 暂时没有其它元数据，通过类型区分文件 / 目录
      const stat: IStat = {
        type: pathType === 'directory' ? FileType.Directory : FileType.File,
        mtime: Date.now(),
        size: 0,
      };

      // 更新缓存
      this.statCache.set(path, {
        stat,
        timestamp: now,
      });

      return stat;
    } catch (error) {
      console.error('[IPCFileSystemProvider] stat failed:', error);
      throw new Error(
        `Failed to stat ${path}: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  /**
   * Read directory contents with caching
   */
  async readdir(resource: URI): Promise<[string, FileType][]> {
    const path = this.toPath(resource);
    const now = Date.now();
    const currentTTL = this.getCurrentTTL();

    // Check cache
    const cached = this.directoryCache.get(path);
    if (cached && !cached.dirty && now - cached.timestamp < currentTTL) {
      log(
        `[FileSystemCache] Cache HIT: ${path} (TTL: ${currentTTL / 1000}s, age: ${Math.floor((now - cached.timestamp) / 1000)}s)`,
      );
      return cached.items;
    }

    try {
      // Cache miss or dirty - fetch from IPC
      const items = await this.fileTransport.listDirectory(
        this.projectId,
        this.workingDir,
        path,
        this.workspaceId,
      );

      const result: [string, FileType][] = items.map(item => [
        item.name,
        item.isDirectory ? FileType.Directory : FileType.File,
      ]);

      // Update cache
      this.directoryCache.set(path, {
        items: result,
        timestamp: now,
        dirty: false,
      });

      // 同时缓存子项的 stat 信息（来自 listDirectory 返回的元数据）
      for (const item of items) {
        if (item.mtime !== undefined && item.size !== undefined) {
          const childPath = path ? `${path}/${item.name}` : item.name;
          this.statCache.set(childPath, {
            stat: {
              type: item.isDirectory ? FileType.Directory : FileType.File,
              mtime: item.mtime,
              size: item.size,
              ctime: item.ctime,
            },
            timestamp: now,
          });
        }
      }

      // Evict old entries if cache is too large
      if (this.directoryCache.size > this.MAX_CACHE_SIZE) {
        this.evictOldestCacheEntry();
      }

      const reason = cached?.dirty ? 'dirty' : !cached ? 'not cached' : 'expired';
      log(
        `[FileSystemCache] Cache MISS: ${path} (reason: ${reason}, cached ${result.length} items)`,
      );
      return result;
    } catch (error) {
      throw new Error(
        `Failed to read directory ${path}: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  /**
   * Create a file
   */
  async createFile(resource: URI): Promise<void> {
    const path = this.toPath(resource);

    try {
      await this.fileTransport.createFile(this.projectId, path, '', this.workspaceId);

      log('[IPCFileSystemProvider] File created successfully via IPC');

      // Invalidate parent directory cache
      this.invalidateParentCache(path);

      // Fire change event
      this._onDidChangeFile.fire([{ type: FileChangeType.ADDED, resource }]);
    } catch (error) {
      console.error('[IPCFileSystemProvider] createFile failed:', error);
      throw new Error(
        `Failed to create file ${path}: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  /**
   * Create a directory
   */
  async createDirectory(resource: URI): Promise<void> {
    const path = this.toPath(resource);

    try {
      await this.fileTransport.createDirectory(this.projectId, path, this.workspaceId);

      // Invalidate parent directory cache
      this.invalidateParentCache(path);

      // Fire change event
      this._onDidChangeFile.fire([{ type: FileChangeType.ADDED, resource }]);
    } catch (error) {
      throw new Error(
        `Failed to create directory ${path}: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  /**
   * Delete a file or directory
   */
  async delete(resource: URI, options: IFileDeleteOptions): Promise<void> {
    const path = this.toPath(resource);

    log('[IPCFileSystemProvider.delete] delete debug info:', {
      workingDir: this.workingDir,
      projectId: this.projectId,
      resourceFsPath: resource.fsPath,
      resourcePath: resource.path,
      relativePath: path,
    });

    try {
      await this.fileTransport.deleteItem(this.projectId, path, this.workspaceId);

      // Invalidate parent directory cache
      this.invalidateParentCache(path);
      // Clear the path itself and all child paths
      this.directoryCache.delete(path);
      this.statCache.delete(path);
      this.clearChildCaches(path);

      // Fire change event
      this._onDidChangeFile.fire([{ type: FileChangeType.DELETED, resource }]);
    } catch (error) {
      console.error('[IPCFileSystemProvider.delete] delete error:', {
        workingDir: this.workingDir,
        projectId: this.projectId,
        relativePath: path,
        error: error instanceof Error ? error.message : error,
      });
      throw new Error(
        `Failed to delete ${path}: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  /**
   * Rename a file or directory
   */
  async rename(from: URI, to: URI, options: IFileOverwriteOptions): Promise<void> {
    const fromPath = this.toPath(from);
    const toPath = this.toPath(to);

    try {
      await this.fileTransport.renameItem(
        this.projectId,
        fromPath,
        toPath,
        options.overwrite || false,
        this.workspaceId,
      );

      // Invalidate both parent directories
      this.invalidateParentCache(fromPath);
      this.invalidateParentCache(toPath);
      // Invalidate the source path if it's a directory
      this.directoryCache.delete(fromPath);
      // Clear stat cache for both paths
      this.statCache.delete(fromPath);
      this.statCache.delete(toPath);

      // Fire change events
      this._onDidChangeFile.fire([
        { type: FileChangeType.DELETED, resource: from },
        { type: FileChangeType.ADDED, resource: to },
      ]);
    } catch (error) {
      throw new Error(
        `Failed to rename ${fromPath} to ${toPath}: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  /**
   * Copy a file or directory
   */
  async copy(from: URI, to: URI, options: IFileOverwriteOptions): Promise<void> {
    const fromPath = this.toPath(from);
    const toPath = this.toPath(to);

    try {
      await this.fileTransport.copyItem(
        this.projectId,
        fromPath,
        toPath,
        options.overwrite || false,
        this.workspaceId,
      );

      // Invalidate target parent directory cache
      this.invalidateParentCache(toPath);

      // Fire change event
      this._onDidChangeFile.fire([{ type: FileChangeType.ADDED, resource: to }]);
    } catch (error) {
      throw new Error(
        `Failed to copy ${fromPath} to ${toPath}: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  /**
   * Manually fire change events (for external file watcher integration)
   */
  fireFileChanges(changes: IFileChange[]): void {
    // Invalidate cache for affected paths
    for (const change of changes) {
      const path = this.toPath(change.resource);

      // Invalidate parent directory
      this.invalidateParentCache(path);

      // If deleted, also invalidate the path itself and all child paths
      if (change.type === FileChangeType.DELETED) {
        this.directoryCache.delete(path);
        this.statCache.delete(path);

        // 清除所有子路径的缓存
        this.clearChildCaches(path);
      } else {
        // For ADDED/UPDATED, clear stat cache to force refresh
        this.statCache.delete(path);
      }
    }

    this._onDidChangeFile.fire(changes);
  }

  /**
   * Invalidate directory cache for a specific path (public for manual cache control)
   * Used when file operations need immediate refresh without waiting for watcher events
   */
  invalidateDirectoryCache(relativePath: string): void {
    const entry = this.directoryCache.get(relativePath);
    if (entry) {
      entry.dirty = true;
      log(`[FileSystemCache] Manually invalidated: ${relativePath}`);
    }
    this.statCache.delete(relativePath);
  }

  /**
   * Invalidate parent directory cache
   */
  private invalidateParentCache(path: string): void {
    const parentPath = this.getParentPath(path);
    // 使用 !== null 显式判断,允许空字符串 '' (代表根目录) 通过
    if (parentPath !== null && this.directoryCache.has(parentPath)) {
      const entry = this.directoryCache.get(parentPath)!;
      entry.dirty = true;
      log(`[FileSystemCache] Invalidated: ${parentPath}`);
    }
  }

  /**
   * Clear all child caches for a given path
   */
  private clearChildCaches(path: string): void {
    // 移除 !path 判断,允许处理空字符串(根目录)
    if (this.directoryCache.size === 0 && this.statCache.size === 0) {
      // 无需清理时直接返回,提升深层目录场景性能
      return;
    }

    // 当 path 为空字符串(根目录)时,清空所有缓存
    const pathPrefix = path ? `${path}/` : '';

    // 先收集需要删除的 key,避免在遍历 Map 时直接删除导致迭代性能下降
    const directoryKeysToDelete: string[] = [];
    for (const cachedPath of this.directoryCache.keys()) {
      // path 为 '' 时清空所有,否则匹配 path 自身和子路径
      if (!path || cachedPath === path || cachedPath.startsWith(pathPrefix)) {
        directoryKeysToDelete.push(cachedPath);
      }
    }
    directoryKeysToDelete.forEach(key => this.directoryCache.delete(key));

    const statKeysToDelete: string[] = [];
    for (const cachedPath of this.statCache.keys()) {
      // path 为 '' 时清空所有,否则匹配 path 自身和子路径
      if (!path || cachedPath === path || cachedPath.startsWith(pathPrefix)) {
        statKeysToDelete.push(cachedPath);
      }
    }
    statKeysToDelete.forEach(key => this.statCache.delete(key));
  }

  /**
   * Get parent directory path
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
   * Evict oldest cache entry (LRU-style)
   */
  private evictOldestCacheEntry(): void {
    let oldestKey: string | null = null;
    let oldestTime = Infinity;

    for (const [key, value] of this.directoryCache.entries()) {
      if (value.timestamp < oldestTime) {
        oldestTime = value.timestamp;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.directoryCache.delete(oldestKey);
      log(`[FileSystemCache] Evicted: ${oldestKey}`);
    }
  }

  /**
   * 批量获取文件 stat 信息（优化 loadRoots 等场景）
   */
  async batchStat(resources: URI[]): Promise<Map<string, IStat>> {
    const paths = resources.map(r => this.toPath(r));
    const now = Date.now();
    const currentTTL = this.getCurrentTTL();

    // 先检查缓存,只请求未缓存的路径
    const uncachedPaths: string[] = [];
    const result = new Map<string, IStat>();

    for (let i = 0; i < paths.length; i++) {
      const path = paths[i];
      const cached = this.statCache.get(path);

      if (cached && now - cached.timestamp < currentTTL) {
        result.set(path, cached.stat);
      } else {
        uncachedPaths.push(path);
      }
    }

    if (uncachedPaths.length === 0) {
      log('[FileSystemCache] batchStat: all cached');
      return result;
    }

    log(
      `[IPCFileSystemProvider] batchStat: ${uncachedPaths.length}/${paths.length} paths need IPC`,
    );

    try {
      const batchResults = await this.fileTransport.batchCheckPathType(
        this.projectId,
        uncachedPaths,
        this.workspaceId,
      );

      for (const item of batchResults) {
        if (item.type === null) {
          // 文件不存在或访问失败
          const stat: IStat = {
            type: FileType.Unknown,
            mtime: Date.now(),
            size: 0,
          };
          result.set(item.path, stat);
          continue;
        }

        const stat: IStat = {
          type: item.type === 'directory' ? FileType.Directory : FileType.File,
          mtime: item.mtime ?? Date.now(),
          size: item.size ?? 0,
          ctime: item.ctime,
        };

        result.set(item.path, stat);

        // 更新缓存
        this.statCache.set(item.path, {
          stat,
          timestamp: now,
        });
      }

      return result;
    } catch (error) {
      console.warn('[IPCFileSystemProvider] batchStat failed, falling back to stat:', error);
      const fallbackResults = await Promise.all(
        resources.map(async resource => {
          const path = this.toPath(resource);
          return [path, await this.stat(resource)] as const;
        }),
      );
      return new Map(fallbackResults);
    }
  }

  /**
   * Clear all cache (useful for worktree switches)
   */
  clearCache(): void {
    this.directoryCache.clear();
    this.statCache.clear();
    log('[FileSystemCache] All caches cleared');
  }

  /**
   * Dispose the provider
   * Note: Cache is NOT cleared on dispose to allow reuse across worktree switches
   */
  dispose(): void {
    // 不再清空缓存，让缓存池管理生命周期
    // this.directoryCache.clear();
    this._onDidChangeFile.dispose();
  }
}
