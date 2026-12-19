/**
 * Explorer Service
 * High-level business logic for file explorer operations
 * Coordinates FileService, FileExplorerStore, and decoration providers
 */

import { BaseService, Inject, Injectable } from '@verdent/service-store-sdk';
import { shouldFilterFile } from '@verdent/shared/utils';
import { debounce } from 'lodash-es';
import {
  ARBORIST_ADAPTER,
  type ArboristAdapter,
} from '../../adapters/fileExplorer/ArboristAdapter';

import { toastController } from '../../components/Toast';
import {
  EXPLORER_SERVICE,
  FILE_EXPLORER_CACHE_MANAGER,
  FILE_EXPLORER_INIT_SERVICE,
  FILE_EXPLORER_STORE,
  FILE_SERVICE,
} from '../../constants/fileExplorerTokens';
import { ExplorerItem } from '../../models/fileExplorer/explorerItem';
import { FileExplorerStore } from '../../models/fileExplorer/FileExplorerStore';
import type { ModelTransport } from '../../models/modelTransport';
import type { ProjectSourceKind } from '../../models/projectSource';
import type { Event, IDisposable } from '../../platform/common/events';
import { Emitter } from '../../platform/common/events';
import type { IFileService, IStat } from '../../platform/common/files';
import { FileType } from '../../platform/common/files';
import { joinPath as joinPathStrings, relativePath, toPosixPath } from '../../platform/common/path';
import { basename, dirname, joinPath, URI } from '../../platform/common/uri';
import { formatPathForClipboard, normalizePathForComparison } from '../../utils/filePath';
import type { PlatformShortcutModifiers } from '../../utils/platform';
import { isMac, isWindows } from '../../utils/platform';
import { safeExecuteAsync } from '../../utils/safeExecute';
import type { AddToChatService } from '../addToChat/AddToChatService';
import type { EditorInput } from '../editor/EditorInput';
import type { EditorService } from '../editor/EditorService';
import { ipcService } from '../IPCService';
import type { FileExplorerCacheManager } from './cacheManager';

import type { FileExplorerInitService } from './initService';

/**
 * 类型守卫：检查 EditorInput 是否包含 filePath 和 workingDir
 */
interface IFilePathInput {
  filePath: string;
  workingDir: string;
}

function hasFilePath(input: EditorInput): input is EditorInput & IFilePathInput {
  // 使用 unknown 中转，避免 TS2352 类型转换错误
  const maybeInput = input as unknown as IFilePathInput;
  return (
    'filePath' in input &&
    typeof maybeInput.filePath === 'string' &&
    'workingDir' in input &&
    typeof maybeInput.workingDir === 'string'
  );
}

function toPlatformPath(value: string, basePathHint?: string): string {
  return formatPathForClipboard(value, {
    isWindowsPlatform: isWindows(),
    basePathHint,
  });
}

function formatMultpath(items: ExplorerItem[], replace?: (item: ExplorerItem) => string): string {
  return items.map(item => (replace ? replace(item) : item.path)).join('\n');
}

/**
 * 类型守卫：检查 EditorInput 是否只有 filePath（没有 workingDir）
 */
interface IPartialFilePathInput {
  filePath: string;
}

function hasPartialFilePath(input: EditorInput): input is EditorInput & IPartialFilePathInput {
  // 使用 unknown 中转，避免 TS2352 类型转换错误
  const maybeInput = input as unknown as IPartialFilePathInput;
  return 'filePath' in input && typeof maybeInput.filePath === 'string';
}

/**
 * 类型守卫：检查是否为 DiffEditorInput（包含 modified 子输入）
 */
interface IDiffEditorInput {
  modified: EditorInput;
}

function isDiffEditor(input: EditorInput): input is EditorInput & IDiffEditorInput {
  // 使用 unknown 中转，避免 TS2352 类型转换错误
  const maybeInput = input as unknown as IDiffEditorInput;
  return 'modified' in input && maybeInput.modified instanceof Object;
}

@Injectable({ identifier: EXPLORER_SERVICE })
export class ExplorerService extends BaseService {
  // Reveal request event for View layer to scroll
  private readonly _onDidRequestReveal = new Emitter<ExplorerItem>();
  readonly onDidRequestReveal: Event<ExplorerItem> = this._onDidRequestReveal.event;

  // EditorService reference for auto-reveal feature (injected via setter)
  private editorService?: EditorService;
  private editorServiceDisposer?: IDisposable;

  // AddToChatService reference for adding files to chat (injected via setter)
  private addToChatService?: AddToChatService;
  private projectSource: ProjectSourceKind = 'local';
  private projectTransport: ModelTransport = ipcService;

  constructor(
    @Inject(FILE_SERVICE) private fileService: IFileService,
    @Inject(FILE_EXPLORER_STORE) private store: FileExplorerStore,
    @Inject(FILE_EXPLORER_INIT_SERVICE) private initService?: FileExplorerInitService,
    @Inject(ARBORIST_ADAPTER) private arboristAdapter?: ArboristAdapter,
    @Inject(FILE_EXPLORER_CACHE_MANAGER) private cacheManager?: FileExplorerCacheManager,
  ) {
    super();
  }

  /**
   * Set EditorService reference and subscribe to active editor changes
   * Called by FileExplorerInitService during initialization
   */
  setEditorService(editorService: EditorService | undefined): void {
    // 相同实例，直接返回
    if (this.editorService === editorService) {
      return;
    }

    this.handleActiveEditorChange.cancel();
    // 清理旧订阅
    if (this.editorServiceDisposer) {
      this.editorServiceDisposer.dispose();
    }

    this.editorService = editorService;
    this.editorServiceDisposer = editorService?.onDidActiveEditorChange(({ input }) => {
      this.handleActiveEditorChange(input);
    });
  }

  /**
   * Set AddToChatService reference for adding files to chat
   * Called by FileExplorer during initialization
   */
  setAddToChatService(service: AddToChatService): void {
    this.addToChatService = service;
  }

  setProjectContext(context: {
    projectSource: ProjectSourceKind;
    transport?: ModelTransport;
  }): void {
    this.projectSource = context.projectSource;
    this.projectTransport = context.transport ?? ipcService;
  }

  /**
   * 暴露 FileService 实例，供需要订阅文件操作事件的外部服务使用
   * 确保使用的是同一个 FileService 实例
   */
  get fileServiceInstance(): IFileService {
    return this.fileService;
  }

  /**
   * Load root directories
   */
  async loadRoots(rootPaths: string[]): Promise<void> {
    try {
      const state = this.store.getState();
      state.setLoading(true);
      state.setError(undefined);

      const model = state.model;
      if (!model) {
        throw new Error('Model not initialized');
      }

      const roots: ExplorerItem[] = [];

      // 构造所有 URIs
      const uris = rootPaths.map(path => URI.file(path));

      // 批量获取 stat 信息
      const statsMap = await this.fileService.batchStat(uris);

      // 创建 ExplorerItem
      for (let i = 0; i < rootPaths.length; i++) {
        const path = rootPaths[i];
        const uri = uris[i];
        const stat = statsMap.get(uri);

        if (!stat) {
          console.warn(`Failed to get stat for ${path}, skipping`);
          continue;
        }

        const root = new ExplorerItem(
          uri,
          basename(uri),
          stat.type === FileType.Directory,
          undefined,
          stat.mtime,
          stat.size,
        );

        root.isDirectoryResolved = false;
        roots.push(root);
      }

      model.setRoots(roots);
      // MobX 会自动追踪 model 内部变化，不需要手动 setModel
      state.setLoading(false);
    } catch (error) {
      const state = this.store.getState();
      state.setLoading(false);
      state.setError(error instanceof Error ? error.message : 'Failed to load roots');
      throw error;
    }
  }

  /**
   * Refresh an item (reload from file system)
   * @param item - 要刷新的节点，为空时刷新根节点
   * @param force - 是否强制刷新（绕过缓存，刷新所有展开目录）
   */
  async refresh(item?: ExplorerItem, force = false): Promise<void> {
    const state = this.store.getState();
    const model = state.model;
    if (!model) return;

    // 强制刷新模式：清空缓存并刷新所有展开目录
    if (force && !item) {
      const { projectId, workingDir, storageScope } = state;

      // 清空当前 worktree 的所有缓存
      if (projectId !== undefined && workingDir && this.cacheManager) {
        this.cacheManager.clearWorktreeCacheEntries(projectId, workingDir, storageScope);
      }

      // 收集根节点路径集合（用于后续跳过）
      const rootPaths = new Set(model.roots.map(r => normalizePathForComparison(r.path)));

      // 刷新根节点
      for (const root of model.roots) {
        await this.refreshItem(root);
      }

      // 按深度分组展开的目录路径（使用 toPosixPath 兼容 Windows）
      const pathsByDepth: string[][] = [];
      for (const path of Array.from(state.expandedPaths)) {
        if (rootPaths.has(normalizePathForComparison(path))) continue; // 跳过根节点
        const depth = toPosixPath(path).split('/').filter(Boolean).length;
        (pathsByDepth[depth] ??= []).push(path);
      }

      // 按文件树深度顺序刷新：相同深度并行，不同深度串行，自上而下刷新
      for (const paths of pathsByDepth) {
        if (!paths?.length) continue;
        const tasks = paths
          .map(p => model.findByPath(p))
          .filter((item): item is ExplorerItem => item?.isDirectory ?? false)
          .map(item => this.refreshItem(item));

        await Promise.all(tasks);
      }

      return;
    }

    // 普通刷新模式（原有逻辑）
    if (!item) {
      // Refresh all roots
      for (const root of model.roots) {
        await this.refreshItem(root);
      }
      // 清除所有根节点的缓存
      if (this.arboristAdapter) {
        this.arboristAdapter.clearCacheBatch(model.roots);
      }
    } else {
      await this.refreshItem(item);
      // 清除该节点的缓存
      if (this.arboristAdapter) {
        this.arboristAdapter.clearCache(item);
      }
    }

    // MobX 会自动追踪 model 和 item 内部变化，不需要手动 setModel
  }

  /**
   * Incremental update: only update specific child in parent directory
   * @param parentPath - Parent directory path
   * @param fileName - Child file/folder name
   * @param changeType - Type of change (added/updated/deleted)
   */
  async incrementalUpdate(
    parentPath: string,
    fileName: string,
    changeType: 'added' | 'updated' | 'deleted',
    isRetry = false,
  ): Promise<void> {
    const state = this.store.getState();
    const model = state.model;
    if (!model) return;

    const parentItem = model.findByPath(parentPath);
    if (!parentItem || !parentItem.isDirectory) {
      return;
    }

    // 只处理已展开的目录（使用规范化路径比较，确保 Windows 兼容性）
    const normalizedParentPath = normalizePathForComparison(parentPath);
    if (!state.expandedPaths.has(normalizedParentPath)) {
      // 未展开的目录：只标记为 dirty，等展开时再刷新
      parentItem.isDirectoryResolved = false;
      return;
    }

    const childUri = joinPath(parentItem.resource, fileName);
    const editingItem = state.editingItem;

    try {
      switch (changeType) {
        case 'added': {
          // 过滤系统文件和目录（与后端 listDirectory 保持一致）
          if (shouldFilterFile(fileName)) {
            return;
          }

          // 检查是否已存在（避免重复添加）
          if (parentItem.children.has(fileName)) {
            return;
          }

          // 如果正在编辑同名项，跳过（避免冲突）
          if (editingItem && editingItem.parent === parentItem && editingItem.name === fileName) {
            return;
          }

          // 获取文件元数据
          let stat;
          try {
            stat = await this.fileService.stat(childUri);
          } catch (error) {
            console.warn(
              `Unable to stat ${parentPath}/${fileName}, treating as deleted or ignored`,
            );
            // 如果文件不存在，尝试删除可能存在的旧节点
            parentItem.removeChild(fileName);
            return;
          }

          // 创建新节点
          const newChild = new ExplorerItem(
            childUri,
            fileName,
            stat.type === FileType.Directory,
            parentItem,
            stat.mtime,
            stat.size,
          );

          // 添加到父节点
          parentItem.addChild(newChild);

          // 应用 Git 装饰

          break;
        }

        case 'deleted': {
          // 如果正在编辑该项，不删除（避免编辑过程中删除）
          if (editingItem && editingItem.parent === parentItem && editingItem.name === fileName) {
            return;
          }

          // 从父节点删除
          parentItem.removeChild(fileName);
          break;
        }

        case 'updated': {
          const existingChild = parentItem.children.get(fileName);
          if (!existingChild) {
            // 子节点不存在，可能是新增的文件，按 added 处理
            if (!isRetry) {
              await this.incrementalUpdate(parentPath, fileName, 'added', true);
            }
            return;
          }

          // 更新元数据
          try {
            const stat = await this.fileService.stat(childUri);
            existingChild.updateMetadata({
              mtime: stat.mtime,
              size: stat.size,
              ctime: stat.ctime,
            });

            // 更新 Git 装饰
          } catch (error) {
            // 如果文件不存在了，按删除处理
            console.warn(
              `File ${parentPath}/${fileName} not found during update, treating as deleted`,
            );
            if (!isRetry) {
              await this.incrementalUpdate(parentPath, fileName, 'deleted', true);
            }
          }
          break;
        }
      }

      // 刷新父目录的 Git 装饰（可能包含子文件变更状态）

      // 清除 ArboristAdapter 缓存
      if (this.arboristAdapter) {
        this.arboristAdapter.clearCacheBatch([parentItem]);
      }
    } catch (error) {
      console.error(`Incremental update failed for ${fileName}:`, error);
      // 增量更新失败时回退到全量刷新
      await this.refreshItem(parentItem);
    }
  }

  private async refreshItem(item: ExplorerItem): Promise<void> {
    if (!item.isDirectory) {
      return;
    }

    const state = this.store.getState();
    const editingItem = state.editingItem;
    const editingChild = editingItem && editingItem.parent === item ? editingItem : undefined;

    try {
      const entries = await this.fileService.readdir(item.resource);

      item.children.clear();

      for (const [name, type] of entries) {
        const childUri = joinPath(item.resource, name);

        if (editingChild && editingChild.name === name) {
          item.addChild(editingChild);
          continue;
        }

        const child = new ExplorerItem(childUri, name, type === FileType.Directory, item);

        item.addChild(child);
      }

      if (editingChild && !item.children.has(editingChild.name)) {
        item.addChild(editingChild);
      }

      item.isDirectoryResolved = true;
    } catch (error) {
      console.error(`Failed to refresh item ${item.path}:`, error);
      throw error;
    }
  }

  /**
   * Expand a directory
   * @param item - 要展开的目录
   * @param addToExpandedSet - 是否添加到展开集合（默认 true）
   */
  async expand(item: ExplorerItem, addToExpandedSet = true): Promise<void> {
    if (!item.isDirectory) {
      return;
    }

    // Load children if not loaded
    if (!item.isDirectoryResolved) {
      await this.refreshItem(item);
    }

    // Add to expanded set (if requested)
    if (addToExpandedSet) {
      const state = this.store.getState();
      state.addExpandedPath(item.path);
    }
  }

  /**
   * Load the ancestor directories needed to render search result paths without
   * mutating the user's persisted expanded/collapsed tree state.
   */
  async ensurePathsLoaded(paths: string[]): Promise<void> {
    const state = this.store.getState();
    const model = state.model;
    const root = model?.roots[0];
    if (!model || !root || !root.isDirectory) return;

    const directoriesToLoad = new Set<string>();
    const normalizedRootPath = normalizePathForComparison(root.path);

    for (const path of paths) {
      const normalizedPath = normalizePathForComparison(path);
      if (
        normalizedPath !== normalizedRootPath &&
        !normalizedPath.startsWith(`${normalizedRootPath}/`)
      ) {
        continue;
      }

      let current = dirname(URI.file(path)).path;
      while (current && normalizePathForComparison(current).startsWith(normalizedRootPath)) {
        directoriesToLoad.add(current);
        if (normalizePathForComparison(current) === normalizedRootPath) {
          break;
        }
        current = dirname(URI.file(current)).path;
      }
    }

    const orderedDirectories = Array.from(directoriesToLoad).sort(
      (a, b) => toPosixPath(a).split('/').length - toPosixPath(b).split('/').length,
    );

    for (const directoryPath of orderedDirectories) {
      const item = model.findByPath(directoryPath);
      if (!item || !item.isDirectory || item.isDirectoryResolved) continue;
      await this.refreshItem(item);
      this.arboristAdapter?.clearCache(item);
    }
  }

  /**
   * Collapse a directory
   */
  collapse(item: ExplorerItem): void {
    const state = this.store.getState();
    state.removeExpandedPath(item.path);
  }

  /**
   * Toggle expansion state
   */
  async toggleExpansion(item: ExplorerItem): Promise<void> {
    if (this.store.isItemExpanded(item.path)) {
      this.collapse(item);
    } else {
      await this.expand(item);
    }
  }

  /**
   * Check if item is expanded
   */
  isExpanded(item: ExplorerItem): boolean {
    return this.store.isItemExpanded(item.path);
  }

  /**
   * Collapse all directories except root and its first level children
   */
  collapseAll(): void {
    const state = this.store.getState();
    const model = state.model;

    if (!model || model.roots.length === 0) {
      state.clearExpandedPaths();
      return;
    }

    // 保留根目录路径
    const pathsToKeep = new Set<string>();

    for (const root of model.roots) {
      pathsToKeep.add(root.path);
    }

    state.setExpandedPaths(pathsToKeep);
  }

  /**
   * Set search keyword
   */
  setSearchKeyword(keyword: string): void {
    const state = this.store.getState();
    state.setSearchKeyword(keyword);
  }

  /**
   * Check if an item or its children match the search keyword
   */
  itemMatchesSearch(item: ExplorerItem, keyword: string): boolean {
    const matchesName = item.name.toLowerCase().includes(keyword);
    if (matchesName) return true;

    if (item.isDirectory && item.children.size > 0) {
      return Array.from(item.children.values()).some(child =>
        this.itemMatchesSearch(child, keyword),
      );
    }

    return false;
  }

  /**
   * Check if item should be visible based on search
   */
  shouldShowItem(item: ExplorerItem): boolean {
    const state = this.store.getState();
    const keyword = state.searchKeyword.toLowerCase().trim();

    if (!keyword) return true;

    return this.itemMatchesSearch(item, keyword);
  }

  /**
   * Select an item
   */
  select(item: ExplorerItem): void {
    const state = this.store.getState();
    // 避免重复选中同一节点，防止不必要的 MobX 状态更新和重新渲染
    if (state.selectedItem?.path === item.path) {
      return;
    }
    // 清除多选状态，确保单选时不残留旧的多选项
    this.store.setState({
      selectedItems: new Set<ExplorerItem>(),
      lastClickedItem: item,
    });
    state.setSelectedItem(item);
  }

  /**
   * Get selected item
   */
  getSelection(): ExplorerItem | undefined {
    return this.store.getState().selectedItem;
  }

  /**
   * Start editing an item
   */
  startEdit(item: ExplorerItem): void {
    const state = this.store.getState();
    state.setEditingItem(item);
  }

  /**
   * Cancel editing
   */
  cancelEdit(): void {
    const state = this.store.getState();
    state.clearEditingItem();
  }

  /**
   * Get editing item
   */
  getEditingItem(): ExplorerItem | undefined {
    return this.store.getState().editingItem;
  }

  /**
   * Rename an item
   */
  async rename(item: ExplorerItem, newName: string): Promise<void> {
    const parent = item.parent;
    if (!parent) {
      throw new Error('Cannot rename root item');
    }

    this.cancelEdit();

    item.setPendingRename(true);

    try {
      let finalName = newName;
      if (newName !== item.name && (await this.doesNameExist(parent, newName, item))) {
        finalName = await this.generateUniqueName(parent, newName);
      }

      const oldPath = item.path;
      const newUri = joinPath(parent.resource, finalName);

      this.initService?.ignoreFileChange(item.path);
      this.initService?.ignoreFileChange(newUri.path);

      await this.fileService.move(item.resource, newUri);

      // 先完成所有状态更新，最后再清除 pending 标志
      // 避免竞态条件：用户在状态更新过程中发起新操作
      parent.removeChild(item.name);
      const newItem = new ExplorerItem(
        newUri,
        finalName,
        item.isDirectory,
        parent,
        item.mtime,
        item.size,
      );

      if (item.isDirectory) {
        newItem.children = item.children;
        newItem.isDirectoryResolved = item.isDirectoryResolved;

        this.updateChildrenAfterMove(newItem, item.children);
      }

      parent.addChild(newItem);

      if (newItem.isDirectory && newItem.isDirectoryResolved) {
        const descendants = Array.from(newItem.children.values());
      }

      const state = this.store.getState();
      const normalizedOldPath = normalizePathForComparison(oldPath);
      if (state.expandedPaths.has(normalizedOldPath)) {
        state.removeExpandedPath(oldPath);
        state.addExpandedPath(newUri.path);

        if (item.isDirectory) {
          this.updateChildExpandedPaths(oldPath, newUri.path, state);
        }
      }

      if (state.selectedItem === item) {
        state.setSelectedItem(newItem);
      }

      this.cancelEdit();

      // 所有状态更新完成后，清除 pending 标志
      item.setPendingRename(false);
    } catch (error) {
      item.setPendingRename(false);
      throw error;
    }
  }

  /**
   * Delete an item
   */
  async delete(items: ExplorerItem | ExplorerItem[]): Promise<void> {
    if (!Array.isArray(items)) {
      items = [items];
    }

    if (items.length === 0) {
      return;
    }

    this.cancelEdit();

    const tasks: (() => Promise<void>)[] = [];

    for (const item of items) {
      tasks.push(async () => {
        item.setPendingDelete(true);
        try {
          this.initService?.ignoreFileChange(item.path);
          await this.fileService.delete(item.resource, { recursive: true });

          // 先完成所有状态更新，最后再清除 pending 标志
          // 避免竞态条件：用户在状态更新过程中发起新操作
          const state = this.store.getState();

          if (item.parent) {
            item.parent.removeChild(item.name);
          } else {
            const model = state.model;
            if (model) {
              model.removeRoot(item);
            }
          }

          if (state.selectedItem === item) {
            state.setSelectedItem(undefined);
          }
          // Remove from multi-selection set
          state.removeSelectedItem(item);

          state.removeExpandedPath(item.path);

          // 所有状态更新完成后，清除 pending 标志
          item.setPendingDelete(false);
        } catch (error) {
          item.setPendingDelete(false);
          throw error;
        }
      });
    }

    await Promise.all(tasks.map(task => task()));
  }

  /**
   * Copy an item
   */
  async copy(source: ExplorerItem, targetParent: ExplorerItem): Promise<void> {
    // 复制前清理可能残留的编辑状态
    this.cancelEdit();

    // 检查重名并自动生成唯一名称
    let finalName = source.name;
    if (await this.doesNameExist(targetParent, source.name)) {
      finalName = await this.generateUniqueName(targetParent, source.name);
    }

    const targetUri = joinPath(targetParent.resource, finalName);

    // 标记目标路径为忽略，避免文件监听器触发刷新
    this.initService?.ignoreFileChange(targetUri.path);

    await this.fileService.copy(source.resource, targetUri);

    // 获取复制后文件的 stat 信息
    let stat: IStat | null = null;
    try {
      stat = await this.fileService.stat(targetUri);
    } catch (error) {
      console.warn(`Failed to stat copied item ${targetUri.path}:`, error);
    }

    // 创建新的 ExplorerItem
    const copiedItem = new ExplorerItem(
      targetUri,
      finalName,
      source.isDirectory,
      targetParent,
      stat?.mtime ?? source.mtime,
      stat?.size ?? source.size,
    );

    // 如果源是目录且已解析，递归深拷贝子节点结构
    if (source.isDirectory && source.isDirectoryResolved) {
      copiedItem.isDirectoryResolved = true;
      this.deepCopyChildren(source, copiedItem);
    }

    // 添加到目标父节点
    targetParent.addChild(copiedItem);

    // 如果是目录，递归应用装饰到所有子节点
    if (copiedItem.isDirectory && copiedItem.isDirectoryResolved) {
      const descendants = Array.from(copiedItem.children.values());
    }

    // 确保目标父目录已展开（如果还没展开）（使用规范化路径比较，确保 Windows 兼容性）
    const state = this.store.getState();
    const normalizedTargetPath = normalizePathForComparison(targetParent.path);
    if (!state.expandedPaths.has(normalizedTargetPath)) {
      state.addExpandedPath(targetParent.path);
    }

    // MobX 会自动追踪 targetParent.children 的变化

    // 复制完成后清空编辑状态
    this.cancelEdit();
  }

  /**
   * Move an item
   */
  async move(source: ExplorerItem, targetParent: ExplorerItem): Promise<void> {
    // 移动操作前先清理编辑状态，避免拖动过程中被标记为编辑
    this.cancelEdit();

    // 检查是否移动到同一个父目录（没有实际移动）
    if (source.parent === targetParent) {
      // 没有移动，直接返回，不报错
      return;
    }

    // 检查重名并自动生成唯一名称
    let finalName = source.name;
    if (await this.doesNameExist(targetParent, source.name)) {
      finalName = await this.generateUniqueName(targetParent, source.name);
    }

    const oldPath = source.path;
    const targetUri = joinPath(targetParent.resource, finalName);

    // 标记旧路径和新路径为忽略，避免文件监听器触发刷新
    this.initService?.ignoreFileChange(source.path);
    this.initService?.ignoreFileChange(targetUri.path);

    // Save source parent reference before removeChild() clears it
    const sourceParent = source.parent;

    // 同时忽略源父目录和目标父目录，避免目录刷新
    if (sourceParent) {
      this.initService?.ignoreFileChange(sourceParent.path, 1000);
    }
    this.initService?.ignoreFileChange(targetParent.path, 1000);

    await this.fileService.move(source.resource, targetUri);

    // Remove from source parent
    if (sourceParent) {
      sourceParent.removeChild(source.name);
    }

    // 创建新的 ExplorerItem 替换旧的（保留子节点状态）
    const movedItem = new ExplorerItem(
      targetUri,
      finalName,
      source.isDirectory,
      targetParent,
      source.mtime,
      source.size,
    );

    // 保留子节点和状态（如果是目录）
    if (source.isDirectory) {
      movedItem.children = source.children;
      movedItem.isDirectoryResolved = source.isDirectoryResolved;

      // 递归更新所有子节点的 URI 和父引用
      this.updateChildrenAfterMove(movedItem, source.children);
    }

    // 添加到目标父节点
    targetParent.addChild(movedItem);

    // 如果是目录，递归应用装饰到所有子节点
    if (movedItem.isDirectory && movedItem.isDirectoryResolved) {
      const descendants = Array.from(movedItem.children.values());
    }

    // 确保目标文件夹已展开（使用规范化路径比较，确保 Windows 兼容性）
    const state = this.store.getState();
    const normalizedTargetPath = normalizePathForComparison(targetParent.path);
    if (!state.expandedPaths.has(normalizedTargetPath)) {
      await this.expand(targetParent);
    }

    // 更新展开路径（如果移动的是已展开的目录）（使用规范化路径比较）
    const normalizedOldPath = normalizePathForComparison(oldPath);
    if (source.isDirectory && state.expandedPaths.has(normalizedOldPath)) {
      state.removeExpandedPath(oldPath);
      state.addExpandedPath(targetUri.path);

      // 递归更新所有子目录的展开路径
      this.updateChildExpandedPaths(oldPath, targetUri.path, state);
    }

    // 如果移动的项是当前选中项，更新选中状态
    if (state.selectedItem === source) {
      state.setSelectedItem(movedItem);
    }

    // Clear ArboristAdapter TreeData cache for affected nodes to ensure UI update
    if (this.arboristAdapter) {
      const affectedItems: ExplorerItem[] = [targetParent, movedItem];
      if (sourceParent) {
        affectedItems.push(sourceParent);
      }
      this.arboristAdapter.clearCacheBatch(affectedItems);
    }

    // 移动完成后清空编辑状态
    this.cancelEdit();
  }

  /**
   * 递归更新移动后的子节点的 URI 和父引用
   */
  private updateChildrenAfterMove(
    newParent: ExplorerItem,
    children: Map<string, ExplorerItem>,
  ): void {
    children.forEach(child => {
      // 更新父引用
      child.parent = newParent;

      // 更新 resource URI
      const newChildUri = joinPath(newParent.resource, child.name);
      child.resource = newChildUri;

      // 递归更新子节点的子节点
      if (child.isDirectory && child.children.size > 0) {
        this.updateChildrenAfterMove(child, child.children);
      }
    });
  }

  /**
   * 递归更新子目录的展开路径
   * 注意：expandedPaths 中的路径已经是规范化的，所以这里的比较也需要规范化
   */
  private updateChildExpandedPaths(
    oldBasePath: string,
    newBasePath: string,
    state: ReturnType<FileExplorerStore['getState']>,
  ): void {
    const expandedPaths = Array.from(state.expandedPaths);
    // 规范化基础路径用于比较（确保 Windows 下的兼容性）
    const normalizedOldBase = normalizePathForComparison(oldBasePath);
    const normalizedOldBaseWithSlash = normalizedOldBase.endsWith('/')
      ? normalizedOldBase
      : `${normalizedOldBase}/`;

    for (const path of expandedPaths) {
      // path 已经是规范化的（在存储时规范化），直接比较
      if (path.startsWith(normalizedOldBaseWithSlash)) {
        const relativePath = path.substring(normalizedOldBaseWithSlash.length);
        const newPath = newBasePath.endsWith('/')
          ? newBasePath + relativePath
          : `${newBasePath}/${relativePath}`;
        state.removeExpandedPath(path);
        state.addExpandedPath(newPath);
      }
    }
  }

  /**
   * 递归深拷贝子节点（用于 copy 操作）
   */
  private deepCopyChildren(source: ExplorerItem, target: ExplorerItem): void {
    source.children.forEach(sourceChild => {
      // 为每个子节点创建新的 URI
      const childUri = joinPath(target.resource, sourceChild.name);

      // 创建新的 ExplorerItem 实例
      const copiedChild = new ExplorerItem(
        childUri,
        sourceChild.name,
        sourceChild.isDirectory,
        target,
        sourceChild.mtime,
        sourceChild.size,
      );

      // 如果子节点是目录且已解析，递归深拷贝其子节点
      if (sourceChild.isDirectory && sourceChild.isDirectoryResolved) {
        copiedChild.isDirectoryResolved = true;
        this.deepCopyChildren(sourceChild, copiedChild);
      }

      // 添加到目标父节点
      target.addChild(copiedChild);

      // 应用 Git 装饰
    });
  }

  /**
   * Create a new file
   */
  async createFile(parent: ExplorerItem, name: string): Promise<ExplorerItem> {
    if (!parent.isDirectory) {
      throw new Error('Cannot create file in a non-directory');
    }

    // 确保父目录已展开并加载（若初次创建时目录处于折叠状态）
    await this.ensureExpanded(parent);

    const uniqueName = await this.generateUniqueName(parent, name);
    const uri = joinPath(parent.resource, uniqueName);

    // 创建虚拟节点（不创建物理文件）
    const item = new ExplorerItem(uri, uniqueName, false, parent);
    item.setPending(true); // 标记为虚拟节点

    const state = this.store.getState();
    state.setEditingItem(item);

    // 直接添加到树中（只触发一次渲染）
    parent.addChild(item);

    return item;
  }

  /**
   * Create a new directory
   */
  async createDirectory(parent: ExplorerItem, name: string): Promise<ExplorerItem> {
    if (!parent.isDirectory) {
      throw new Error('Cannot create directory in a non-directory');
    }

    // 确保父目录已展开并加载（若初次创建时目录处于折叠状态）
    await this.ensureExpanded(parent);

    const uniqueName = await this.generateUniqueName(parent, name);
    const uri = joinPath(parent.resource, uniqueName);

    // 创建虚拟节点（不创建物理目录）
    const item = new ExplorerItem(uri, uniqueName, true, parent);
    item.setPending(true); // 标记为虚拟节点

    const state = this.store.getState();
    state.setEditingItem(item);

    // 直接添加到树中（只触发一次渲染）
    parent.addChild(item);

    return item;
  }

  /**
   * Set clipboard (supports multiple items)
   */
  setClipboard(items: ExplorerItem[], operation: 'copy' | 'cut'): void {
    const state = this.store.getState();
    state.setClipboard({ items, operation });
  }

  /**
   * Get clipboard
   */
  getClipboard(): { items: ExplorerItem[]; operation: 'copy' | 'cut' } | undefined {
    return this.store.getState().clipboard;
  }

  /**
   * Clear clipboard
   */
  clearClipboard(): void {
    const state = this.store.getState();
    state.clearClipboard();
  }

  /**
   * Paste from clipboard (supports multiple items)
   */
  async paste(targetParent: ExplorerItem): Promise<void> {
    const state = this.store.getState();
    const clipboard = state.clipboard;
    if (!clipboard) {
      return;
    }

    const { items, operation } = clipboard;

    // Process each item in clipboard sequentially
    // 这里需要串行执行，否则会有竞争态，或者前后状态不一致的问题（命名重复等可能）
    for (const item of items) {
      await safeExecuteAsync(
        async () => {
          if (operation === 'copy') {
            await this.copy(item, targetParent);
          } else {
            await this.move(item, targetParent);
          }
        },
        {
          onError: error => {
            toastController.error({
              title: `Failed to ${operation} "${item.name}"`,
              description: error instanceof Error ? error.message : 'Unknown error',
            });
          },
        },
      );
    }

    // Clear clipboard after cut operation (copy allows multiple pastes)
    // Always clear for cut even if some items failed
    if (operation === 'cut') {
      state.clearClipboard();
    }
  }

  async hasSystemClipboardFiles(): Promise<boolean> {
    try {
      return await ipcService.clipboard.hasFiles();
    } catch {
      return false;
    }
  }

  async pasteFromSystemClipboard(destination: ExplorerItem): Promise<void> {
    let fsPaths: string[] = [];
    let isCut = false;

    // Try verdent-file-copy format first
    try {
      const text = await ipcService.clipboard.readText();
      const data = JSON.parse(text);
      if (
        data?.type === 'verdent-file-copy' &&
        Array.isArray(data.paths) &&
        data.paths.length > 0
      ) {
        fsPaths = data.paths.map((p: string) => (/^\/[A-Za-z]:/.test(p) ? p.substring(1) : p));
        isCut = data.operation === 'cut';
      }
    } catch {
      // not verdent format
    }

    // Fallback: read native file paths (Windows CF_HDROP / macOS public.file-url)
    if (fsPaths.length === 0) {
      try {
        fsPaths = await ipcService.clipboard.readFilePaths();
      } catch {
        // ignore
      }
    }

    if (fsPaths.length === 0) {
      return;
    }

    const state = this.store.getState();
    const { projectId, workingDir, workspaceId } = state;
    if (!projectId || !workingDir) {
      return;
    }

    const targetParentPath = destination.resource.fsPath;
    this.initService?.ignoreFileChange(destination.resource.path, 1000);

    // Split paths into internal (within project) and external
    const normalizedWorkingDir = workingDir.replace(/\\/g, '/').toLowerCase();
    const internalPaths: string[] = [];
    const externalPaths: string[] = [];
    for (const p of fsPaths) {
      const normalized = p.replace(/\\/g, '/').toLowerCase();
      if (
        normalized.startsWith(`${normalizedWorkingDir}/`) ||
        normalized === normalizedWorkingDir
      ) {
        internalPaths.push(p);
      } else {
        externalPaths.push(p);
      }
    }

    try {
      // Handle internal files via fileService.copy
      for (const srcPath of internalPaths) {
        const model = this.store.getState().model;
        const srcItem = model?.findByPath(URI.file(srcPath).path);
        if (srcItem) {
          if (isCut) {
            await this.move(srcItem, destination);
          } else {
            await this.copy(srcItem, destination);
          }
        }
      }

      // Handle external files via importExternalItems
      if (externalPaths.length > 0) {
        const importResults =
          await ipcService.file.importExternalItems(
                projectId,
                externalPaths,
                targetParentPath,
                false,
                { ignore: ['.git/**', 'node_modules/**', '.DS_Store', 'Thumbs.db'] },
                workspaceId,
              );

        const failedItems = importResults.filter(r => !r.success);
        if (failedItems.length > 0) {
          for (const item of failedItems) {
            toastController.error({
              title: `Failed to paste "${item.source.split(/[/\\]/).pop()}"`,
              description: item.error || 'Unknown error',
            });
          }
        }
      }

      await new Promise(resolve => setTimeout(resolve, 500));
      this.initService?.invalidateDirectoryCache(targetParentPath);
      // 只刷新目标文件夹本身，而不是重建整棵树：
      // - 非强制全量刷新会重建根节点，导致目标文件夹被替换成未解析节点而视觉收起；
      // - 强制全量刷新会重建所有节点，react-arborist 整列表重新挂载导致「跳动」。
      // 粘贴的外部文件都落在 destination 下，定向刷新它即可显示新文件，
      // 同时保留节点身份与展开状态，避免跳动。
      const refreshedModel = this.store.getState().model;
      const refreshTarget = refreshedModel?.findByPath(destination.path) ?? destination;
      await this.refresh(refreshTarget);

      if (isCut) {
        await ipcService.clipboard.writeText('');
      }
    } catch (error) {
      toastController.error({
        title: 'Paste failed',
        description: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  /**
   * Generate a unique name within the parent directory
   */
  private async generateUniqueName(parent: ExplorerItem, desiredName: string): Promise<string> {
    // 如果名称为空，使用默认名称
    if (!desiredName || desiredName.trim() === '') {
      desiredName = 'untitled';
    }

    const { baseName, extension } = this.splitName(desiredName);

    let candidate = desiredName;
    let counter = 1;

    while (await this.doesNameExist(parent, candidate)) {
      counter += 1;
      candidate = extension ? `${baseName} ${counter}${extension}` : `${baseName} ${counter}`;
    }

    return candidate;
  }

  private splitName(name: string): { baseName: string; extension: string } {
    const lastDot = name.lastIndexOf('.');
    if (lastDot > 0 && lastDot < name.length - 1) {
      return {
        baseName: name.slice(0, lastDot),
        extension: name.slice(lastDot),
      };
    }
    return {
      baseName: name,
      extension: '',
    };
  }

  private async doesNameExist(
    parent: ExplorerItem,
    name: string,
    ignoreItem?: ExplorerItem,
  ): Promise<boolean> {
    const existingChild = parent.children.get(name);
    if (existingChild) {
      if (existingChild.isPendingDelete || existingChild.isPendingRename) {
        return false;
      }
      if (ignoreItem && existingChild === ignoreItem) {
        return false;
      }
      return true;
    }

    const targetPath = joinPath(parent.resource, name);
    const exists = await this.fileService.exists(targetPath);
    if (!exists) {
      return false;
    }

    if (
      ignoreItem &&
      normalizePathForComparison(targetPath.path) === normalizePathForComparison(ignoreItem.path)
    ) {
      return false;
    }

    return true;
  }

  /**
   * Resolve parent directory for creating new items
   * - If no target: return first root
   * - If target is directory: return target
   * - If target is file: return its parent
   */
  resolveParent(target?: ExplorerItem): ExplorerItem | undefined {
    const state = this.store.getState();
    const model = state.model;

    if (!model || model.roots.length === 0) {
      return undefined;
    }

    if (!target) {
      return model.roots[0];
    }

    // 虚拟节点（正在编辑的新建项）不能作为父目录，使用其父目录
    if (target.isPending) {
      return target.parent ?? model.roots[0];
    }

    if (target.isDirectory) {
      return target;
    }

    const parent = target.parent ?? model.roots[0];
    return parent;
  }

  /**
   * Ensure a directory is expanded and its children are loaded
   */
  async ensureExpanded(item: ExplorerItem): Promise<void> {
    if (!item.isDirectory) {
      return;
    }

    const state = this.store.getState();
    // 使用规范化路径比较，确保 Windows 兼容性
    const normalizedPath = normalizePathForComparison(item.path);
    const needsExpand = !state.expandedPaths.has(normalizedPath);
    const needsResolve = !item.isDirectoryResolved;

    if (needsExpand || needsResolve) {
      await this.expand(item);
    }
  }

  /**
   * Create a new file and immediately enter edit mode
   */
  async createFileWithEdit(parent: ExplorerItem): Promise<ExplorerItem> {
    // Cancel any existing inline edit (discard pending node if empty) before starting a new one
    const existingEdit = this.store.getState().editingItem;
    if (existingEdit) {
      await this.cancelEditWithDelete(existingEdit);
    }
    await this.ensureExpanded(parent);
    const newItem = await this.createFile(parent, '');
    this.select(newItem);
    this.startEdit(newItem);
    // Use state-driven reveal: the tree re-renders with the new node,
    // then useEffect picks up pendingReveal and scrolls to it.
    this.store.setState({ pendingReveal: { path: newItem.path, timestamp: Date.now() } });
    return newItem;
  }

  /**
   * Create a new directory and immediately enter edit mode
   */
  async createDirectoryWithEdit(parent: ExplorerItem): Promise<ExplorerItem> {
    // Cancel any existing inline edit (discard pending node if empty) before starting a new one
    const existingEdit = this.store.getState().editingItem;
    if (existingEdit) {
      await this.cancelEditWithDelete(existingEdit);
    }
    await this.ensureExpanded(parent);
    const newItem = await this.createDirectory(parent, '');
    this.select(newItem);
    this.startEdit(newItem);
    this.store.setState({ pendingReveal: { path: newItem.path, timestamp: Date.now() } });
    return newItem;
  }

  /**
   * Finish editing an item
   * - 新建文件/目录：空名称时删除虚拟节点，否则创建物理文件
   * - 已存在文件：空名称时保留原名，否则执行重命名
   */
  async finishEdit(item: ExplorerItem, newName: string): Promise<void> {
    const trimmedName = newName.trim();

    if (item.isPending) {
      // 虚拟节点，需要创建物理文件/目录
      if (!trimmedName) {
        // 空名称，删除虚拟节点
        item.parent?.removeChild(item.name);
      } else {
        // 创建物理文件/目录
        await this.createPhysicalFile(item, trimmedName);
      }
    } else {
      // 已存在的文件
      if (!trimmedName) {
        // 空名称时保留原文件名，不做任何操作
      } else if (trimmedName !== item.name) {
        await this.rename(item, trimmedName);
      }
    }

    this.cancelEdit();
  }

  /**
   * 为虚拟节点创建物理文件/目录
   */
  private async createPhysicalFile(item: ExplorerItem, newName: string): Promise<void> {
    const parent = item.parent;
    if (!parent) {
      throw new Error('Cannot create physical file without parent');
    }

    // 检查重名并生成唯一名称，避免创建物理文件时冲突
    let finalName = newName;
    if (await this.doesNameExist(parent, newName)) {
      finalName = await this.generateUniqueName(parent, newName);
    }

    // 更新 URI 和名称（如有变化）
    const newUri = joinPath(parent.resource, finalName);
    const oldName = item.name;

    item.resource = newUri;
    item.name = finalName;

    if (oldName !== finalName) {
      parent.children.delete(oldName);
      parent.children.set(finalName, item);
    }

    // 忽略文件变化事件，避免后端监听器触发刷新
    this.initService?.ignoreFileChange(item.resource.path);
    this.initService?.ignoreFileChange(parent.path, 1000);

    // 创建物理文件/目录
    if (item.isDirectory) {
      await this.fileService.createFolder(item.resource);
    } else {
      await this.fileService.createFile(item.resource);
    }

    // 清除虚拟节点标记
    item.setPending(false);

    // 清除 TreeData 缓存，强制重新生成（因为 id、name 和 path 都变化了）
    if (this.arboristAdapter) {
      this.arboristAdapter.clearCache(item);
    }

    // 文件夹创建后标记为已解析（空文件夹，无需从文件系统加载）
    if (item.isDirectory) {
      item.isDirectoryResolved = true;

      // 新创建的文件夹自动展开
      const state = this.store.getState();
      state.addExpandedPath(item.path);
    }

    // 选中新创建的文件/文件夹并通知 UI 滚动
    this.select(item);
    this._onDidRequestReveal.fire(item);
  }

  /**
   * Cancel editing and remove temporary item if pending
   */
  async cancelEditWithDelete(item: ExplorerItem): Promise<void> {
    if (item.isPending) {
      // 虚拟节点（新建未保存），从树中移除
      item.parent?.removeChild(item.name);
    }
    // 真实文件：仅取消编辑状态，不做任何删除操作
    this.cancelEdit();
  }

  /**
   * Execute a context menu action
   */
  async executeContextMenuAction(action: string, target?: ExplorerItem): Promise<void> {
    const state = this.store.getState();
    const model = state.model;

    if (!model || model.roots.length === 0) {
      throw new Error('No model available');
    }

    switch (action) {
      case 'create-file': {
        const parent = this.resolveParent(target);
        if (!parent) {
          throw new Error('No parent directory found');
        }
        await this.createFileWithEdit(parent);
        break;
      }

      case 'create-directory': {
        const parent = this.resolveParent(target);
        if (!parent) {
          throw new Error('No parent directory found');
        }
        await this.createDirectoryWithEdit(parent);
        break;
      }

      case 'rename': {
        if (!target || !target.parent) {
          throw new Error('Cannot rename root directory');
        }
        this.startEdit(target);
        break;
      }

      case 'delete': {
        if (!target || !target.parent) {
          throw new Error('Cannot delete root directory');
        }

        // 过滤掉根目录的项，因为根目录无法删除
        const targets = this.resolveActionTargets(target, item => item.parent !== undefined);
        // If a directory is selected, skip its descendants to avoid partial failures
        // (e.g. parent deleted recursively, then child path no longer exists).
        const dedupedTargets = this.filterOutDescendants(targets);
        if (dedupedTargets.length === 0) break;

        const hasDirectory = dedupedTargets.some(t => t.isDirectory);
        const hasFile = dedupedTargets.some(t => !t.isDirectory);
        const itemType: 'file' | 'directory' | 'mixed' =
          hasDirectory && hasFile ? 'mixed' : hasDirectory ? 'directory' : 'file';
        const confirmed = await ipcService.fileExplorer.confirmDelete({
          itemType,
          itemNames: dedupedTargets.map(t => t.name),
          projectId: state.projectId,
        });
        if (!confirmed) break;

        await this.delete(dedupedTargets);
        break;
      }

      case 'copy': {
        if (!target) {
          throw new Error('No item to copy');
        }
        // Resolve multi-selection: if target is in selectedItems, use all selected items
        const copyTargets = this.resolveActionTargets(target);
        // Filter out descendants to avoid copying both parent and child
        const dedupedCopyTargets = this.filterOutDescendants(copyTargets);
        this.setClipboard(dedupedCopyTargets, 'copy');
        try {
          const paths = dedupedCopyTargets.map(item => item.resource.fsPath);
          await ipcService.clipboard.writeText(
            JSON.stringify({ type: 'verdent-file-copy', operation: 'copy', paths }),
          );
        } catch {
          // ignore clipboard write failure
        }
        break;
      }

      case 'cut': {
        if (!target) {
          throw new Error('No item to cut');
        }
        // Resolve multi-selection, filter out root directories (cannot be cut)
        const cutTargets = this.resolveActionTargets(target, item => item.parent !== undefined);
        // Filter out descendants to avoid cutting both parent and child
        const dedupedCutTargets = this.filterOutDescendants(cutTargets);
        this.setClipboard(dedupedCutTargets, 'cut');
        try {
          const paths = dedupedCutTargets.map(item => item.resource.fsPath);
          await ipcService.clipboard.writeText(
            JSON.stringify({ type: 'verdent-file-copy', operation: 'cut', paths }),
          );
        } catch {
          // ignore clipboard write failure
        }
        break;
      }

      case 'paste': {
        const destination = this.resolveParent(target);
        if (!destination) {
          throw new Error('No valid destination directory');
        }
        await this.ensureExpanded(destination);

        const internalClipboard = this.getClipboard();
        const hasSystemFiles = await this.hasSystemClipboardFiles();
        if (hasSystemFiles) {
          await this.pasteFromSystemClipboard(destination);
        } else if (internalClipboard) {
          await this.paste(destination);
        }
        break;
      }

      case 'copy-path': {
        if (!target) {
          throw new Error('No item to copy path');
        }

        const targets = this.resolveActionTargets(target);
        await navigator.clipboard.writeText(
          formatMultpath(targets, item => toPlatformPath(item.resource.fsPath)),
        );
        break;
      }

      case 'copy-relative-path': {
        if (!target) {
          throw new Error('No item to copy relative path');
        }
        const workingDir = state.workingDir;
        if (!workingDir) {
          throw new Error('No working directory available');
        }

        const items = this.resolveActionTargets(target);
        // 使用项目统一的 relativePath 工具函数，确保跨平台兼容
        const content = formatMultpath(items, item =>
          toPlatformPath(relativePath(workingDir, item.resource.fsPath), workingDir),
        );
        await navigator.clipboard.writeText(content);
        break;
      }

      case 'reveal-in-finder': {
        const pathToReveal = target?.resource.fsPath ?? state.workingDir;
        if (!pathToReveal) {
          throw new Error('No path to reveal');
        }

        await ipcService.fileExplorer.revealInFinder(pathToReveal);
        break;
      }

      case 'add-to-deck': {
        if (!this.addToChatService) {
          console.warn('[ExplorerService] AddToChatService not registered');
          return;
        }
        const { selectedItems } = state;
        if (selectedItems.size > 0) {
          for (const item of selectedItems) {
            this.addToChatService.sendCodeToChat({
              filePath: item.resource.fsPath,
              isDirectory: item.isDirectory,
            });
          }
        } else if (target) {
          this.addToChatService.sendCodeToChat({
            filePath: target.resource.fsPath,
            isDirectory: target.isDirectory,
          });
        } else {
          throw new Error('No item to add to deck');
        }
        break;
      }

      default:
        console.warn(`Unknown context menu action: ${action}`);
    }
  }

  /**
   * 解析操作目标：根据当前点击项和多选状态，确定真正要操作的目标项
   * 如果当前点击项不在多选中，返回单个目标；否则返回所有多选项
   * @param target 当前点选的项
   * @param filter 可选的过滤函数，用于过滤多选项
   * @returns 解析后的操作目标数组
   */
  private resolveActionTargets(
    target: ExplorerItem,
    filter?: (item: ExplorerItem) => boolean,
  ): ExplorerItem[] {
    const state = this.store.getState();
    // 获取用户当前选中的多条类目
    const selectedItems = state.selectedItems;
    // 选中类目不包含当前操作类目，说明用户先多选后单选别的文件，则真正操作的文件是当前点选的文件
    if (!selectedItems.has(target)) {
      return [target].filter(filter ?? (() => true));
    } else {
      // 支持进行按需过滤
      const selected = Array.from(selectedItems);
      return selected.filter(filter ?? (() => true));
    }
  }

  /**
   * Filter out descendants: when deleting/moving multiple items, if a directory is selected,
   * skip its descendants to avoid ENOENT errors (parent operated recursively).
   * Exposed publicly so multi-drag handlers can reuse the same dedup semantics
   * as delete/copy/cut.
   */
  filterOutDescendants(items: ExplorerItem[]): ExplorerItem[] {
    // Dedupe by path
    const unique = Array.from(
      new Map(items.map(item => [normalizePathForComparison(item.path), item])).values(),
    );

    // Collect directory prefixes (with trailing slash)
    const dirPrefixes = unique
      .filter(item => item.isDirectory)
      .map(item => {
        const path = normalizePathForComparison(item.path);
        return path.endsWith('/') ? path : `${path}/`;
      });

    // Keep items that aren't descendants of any directory
    return unique.filter(item => {
      const path = normalizePathForComparison(item.path);
      const itemPrefix = path.endsWith('/') ? path : `${path}/`;
      return !dirPrefixes.some(prefix => itemPrefix !== prefix && itemPrefix.startsWith(prefix));
    });
  }

  /**
   * 处理键盘快捷键
   * @param key - 按键名称
   * @param modifiers - 修饰键状态 { ctrl, meta, shift }
   * @returns 是否处理了该快捷键
   */
  handleKeyboardShortcut(key: string, modifiers: PlatformShortcutModifiers): boolean {
    const state = this.store.getState();
    const { selectedItem, editingItem, isSwitching, isLoading } = state;

    // 条件检查：编辑中、切换中、加载中时不处理
    if (editingItem || isSwitching || isLoading) {
      return false;
    }

    // 没有选中项时不处理（粘贴除外）
    if (!selectedItem && key !== 'v') {
      return false;
    }

    const macPlatform = isMac();
    const modifierKey = macPlatform ? modifiers.meta : modifiers.ctrl;

    // Enter → 重命名
    if (key === 'Enter') {
      if (selectedItem) {
        void this.executeContextMenuAction('rename', selectedItem);
        return true;
      }
      return false;
    }

    // Delete / Cmd+Backspace (macOS) → 删除
    if (
      (macPlatform && key === 'Backspace' && modifiers.meta) ||
      (!macPlatform && (key === 'Delete' || (key === 'Backspace' && modifiers.shift)))
    ) {
      if (selectedItem) {
        void this.executeContextMenuAction('delete', selectedItem);
      }
      return true;
    }

    // Cmd/Ctrl+C → 复制
    if (key === 'c' && modifierKey) {
      if (selectedItem) {
        void this.executeContextMenuAction('copy', selectedItem);
      }
      return true;
    }

    // Cmd/Ctrl+X → 剪切
    if (key === 'x' && modifierKey) {
      if (selectedItem) {
        void this.executeContextMenuAction('cut', selectedItem);
      }
      return true;
    }

    // Cmd/Ctrl+V → 粘贴
    if (key === 'v' && modifierKey) {
      void this.executeContextMenuAction('paste', selectedItem);
      return true;
    }

    return false; // 未处理的按键
  }

  /**
   * 在文件浏览器中定位并展开到指定文件
   * 参考 VSCode 的 ExplorerService.select() 实现
   * @param filePath 文件路径（相对或绝对）
   */
  async revealInExplorer(filePath: string): Promise<void> {
    const state = this.store.getState();
    const model = state.model;
    if (!model || model.roots.length === 0) {
      return;
    }

    // 规范化路径
    const normalizedPath = normalizePathForComparison(filePath);

    // 先尝试直接查找（已展开的情况）
    let item = model.findByPath(normalizedPath);

    // 如果找不到，逐级展开父目录后再查找
    if (!item) {
      item = await this.findAndExpandToPath(normalizedPath);
    }

    if (!item) {
      return;
    }

    // 避免重复操作
    if (state.selectedItem?.path === item.path) {
      return;
    }

    // 展开所有父目录（确保 UI 状态正确）
    await this.expandParents(item);

    // 选中节点
    this.select(item);

    // 触发 UI 滚动（通知 View 层）
    this._onDidRequestReveal.fire(item);
  }

  /**
   * 逐级展开目录并查找目标路径的节点
   * 参考 VSCode ExplorerService.findClosest + expandParents
   */
  private async findAndExpandToPath(targetPath: string): Promise<ExplorerItem | undefined> {
    const state = this.store.getState();
    const model = state.model;
    if (!model) return undefined;

    // 找到包含目标路径的根节点
    const root = model.roots.find(r => targetPath.startsWith(normalizePathForComparison(r.path)));
    if (!root) {
      return undefined;
    }

    // 计算从根到目标的相对路径段
    const rootPath = normalizePathForComparison(root.path);
    const relativePath = targetPath.slice(rootPath.length).replace(/^\//, '');
    if (!relativePath) return root;

    const segments = relativePath.split('/').filter(s => s);

    // 逐级展开并查找
    let current: ExplorerItem = root;
    for (const segment of segments) {
      // 确保当前目录已展开（加载子节点）
      if (current.isDirectory && !current.isDirectoryResolved) {
        await this.expand(current, false);
      }

      // 查找下一级节点
      const child = current.children.get(segment);
      if (!child) {
        return undefined;
      }
      current = child;
    }

    return current;
  }

  /**
   * 展开节点的所有父目录
   */
  private async expandParents(item: ExplorerItem): Promise<void> {
    const parents: ExplorerItem[] = [];
    let current = item.parent;
    while (current) {
      parents.unshift(current);
      current = current.parent;
    }

    for (const parent of parents) {
      if (!this.isExpanded(parent)) {
        await this.expand(parent);
      }
    }
  }

  /**
   * Handle active editor change event from EditorService
   * 参考 VSCode ExplorerView.selectActiveFile()
   * 使用 debounce 防止快速切换标签页时的性能问题
   */
  private handleActiveEditorChange = debounce(
    (input: EditorInput | undefined): void => {
      if (!input) return;

      const filePath = this.extractFilePathFromInput(input);
      if (!filePath) return;

      void this.revealInExplorer(filePath);
    },
    150,
    { leading: false, trailing: true },
  );

  /**
   * 从 EditorInput 中提取文件路径
   * 支持多种 Input 类型：FileEditorInput, ImageEditorInput, PdfEditorInput, DiffEditorInput 等
   */
  private extractFilePathFromInput(input: EditorInput): string | undefined {
    // 1. 优先从 resource getter 获取（FileEditorInput 重写了此 getter）
    if (typeof input.resource === 'string' && input.resource) {
      return input.resource;
    }

    // 2. 直接从 filePath + workingDir 属性获取（ImageEditorInput, PdfEditorInput 等）
    if (hasFilePath(input)) {
      return joinPathStrings(input.workingDir, input.filePath);
    }

    // 3. 只有 filePath 没有 workingDir 时，尝试从根路径拼接
    if (hasPartialFilePath(input)) {
      const state = this.store.getState();
      const rootPath = state.model?.roots[0]?.path;
      if (rootPath) {
        return joinPathStrings(rootPath, input.filePath);
      }
      return input.filePath;
    }

    // 4. 从 DiffEditorInput 的 modified 子输入获取
    if (isDiffEditor(input)) {
      return this.extractFilePathFromInput(input.modified);
    }

    return undefined;
  }

  /**
   * 导入外部文件到项目中
   * 将拖拽的外部文件/目录复制到项目指定目录
   * @returns 导入结果，包含成功/失败数量和错误信息
   */
  async importExternalFiles(params: {
    files: File[];
    uriList: string;
    targetNodeId?: string;
    projectType?: 'local' | 'remote';
  }): Promise<{
    success: boolean;
    imported: number;
    failed: number;
    error?: string;
    skipped?: boolean;
    importedPaths?: string[];
  }> {
    const { files, uriList, targetNodeId, projectType } = params;
    const state = this.store.getState();
    const { projectId, workingDir, workspaceId, model } = state;

    // 基础校验
    if (!projectId || !workingDir) {
      return { success: false, imported: 0, failed: 0, error: 'Project not initialized' };
    }

    // 远程项目不支持外部文件导入
    if (projectType === 'remote') {
      return {
        success: false,
        imported: 0,
        failed: 0,
        error: 'Importing files from external sources is only supported for local projects',
      };
    }

    // 检查 Electron 环境
    if (!window.verdentBridge?.getPathForFile) {
      const isUriOnly = uriList.trim() && files.length === 0;
      return {
        success: false,
        imported: 0,
        failed: 0,
        error: isUriOnly
          ? 'Directory drag and drop is only supported in the desktop application'
          : 'External file import is only available in the desktop application',
      };
    }

    // 确定目标目录
    let targetParent = model?.roots[0];
    if (targetNodeId && model) {
      const targetItem = model.findByPath(targetNodeId);
      if (targetItem) {
        targetParent = targetItem.isDirectory ? targetItem : targetItem.parent;
      }
    }
    const targetParentPath = targetParent?.path ?? '';

    // 收集外部文件路径
    const externalPaths: string[] = [];
    const externalFilesByPath = new Map<string, File>();
    const normalizedWorkingDir = workingDir.replace(/\\/g, '/');

    // 处理 File 对象
    for (const file of files) {
      try {
        const filePath = window.verdentBridge.getPathForFile(file);
        if (filePath && typeof filePath === 'string') {
          const normalizedFilePath = filePath.replace(/\\/g, '/');
          // 过滤项目内文件（确保路径边界正确，避免 /foo/bar2 被误判为 /foo/bar 的子路径）
          const workingDirWithSlash = normalizedWorkingDir.endsWith('/')
            ? normalizedWorkingDir
            : `${normalizedWorkingDir}/`;
          const isInsideProject =
            normalizedFilePath.startsWith(workingDirWithSlash) ||
            normalizedFilePath === normalizedWorkingDir;
          if (!isInsideProject) {
            externalPaths.push(filePath);
            externalFilesByPath.set(normalizePathForComparison(filePath), file);
          }
        }
      } catch (error) {
        console.error('Failed to get file path:', error);
      }
    }

    // 处理 text/uri-list（目录拖拽）
    if (uriList.trim() && files.length === 0) {
      const uriPaths = uriList
        .trim()
        .split('\n')
        .map(uri => {
          try {
            const decoded = decodeURIComponent(uri.trim());
            return decoded.startsWith('file://') ? decoded.substring(7) : decoded;
          } catch {
            return null;
          }
        })
        .filter(Boolean) as string[];

      for (const path of uriPaths) {
        const normalizedPath = path.replace(/\\/g, '/');
        if (!normalizedPath.startsWith(normalizedWorkingDir)) {
          externalPaths.push(path);
        }
      }
    }

    // 无可导入的文件
    if (externalPaths.length === 0) {
      return {
        success: true,
        imported: 0,
        failed: 0,
        skipped: true,
        error: 'All files are already within the project or cannot be processed',
      };
    }

    // 标记目标目录为忽略，避免 file watcher 触发重复刷新
    if (targetParentPath) {
      this.initService?.ignoreFileChange(targetParentPath, 1000);
    } else {
      // 导入到根目录时，忽略 workingDir
      this.initService?.ignoreFileChange(workingDir, 1000);
    }

    // 执行导入
    try {
      let importResults: Awaited<ReturnType<typeof ipcService.file.importExternalItems>>;
        importResults = await ipcService.file.importExternalItems(
          projectId,
          externalPaths,
          targetParentPath,
          false,
          { ignore: ['.git/**', 'node_modules/**', '.DS_Store', 'Thumbs.db'] },
          workspaceId,
        );

      const successCount = importResults.filter(r => r.success).length;
      const failedCount = importResults.filter(r => !r.success).length;

      // 提取成功导入的目标路径
      const importedPaths = importResults.filter(r => r.success).map(r => r.target);

      // 导入成功后刷新目标目录
      if (successCount > 0) {
        // 等待文件系统同步（macOS 上可能需要更长时间）
        await new Promise(resolve => setTimeout(resolve, 500));

        // Proactively invalidate directory cache before refresh
        // File watcher event may not have arrived yet, causing readdir() to return stale data
        const cacheTargetPath = targetParentPath || workingDir;
        this.initService?.invalidateDirectoryCache(cacheTargetPath);

        // 重新获取最新的 model 引用（导入过程中可能有更新）
        const currentState = this.store.getState();
        const currentModel = currentState.model;

        if (targetParentPath && currentModel) {
          const targetItem = currentModel.findByPath(targetParentPath);

          if (targetItem) {
            await this.refresh(targetItem);

            // 再次获取刷新后的节点（refresh 可能替换了节点实例）
            const postRefreshState = this.store.getState();
            const postRefreshModel = postRefreshState.model;
            const refreshedTargetItem = postRefreshModel?.findByPath(targetParentPath);

            // 使用刷新后的节点来 expand
            if (refreshedTargetItem) {
              await this.expand(refreshedTargetItem);
            }
          } else {
            // 找不到目标节点，回退到全量刷新
            await this.refresh();
          }
        } else {
          // 导入到根目录，刷新整个树
          await this.refresh();
        }

        // 选中第一个导入的文件/文件夹（使用刷新后的 model）
        if (importedPaths.length > 0) {
          const refreshedState = this.store.getState();
          const refreshedModel = refreshedState.model;
          if (refreshedModel) {
            const firstImportedPath = importedPaths[0];
            const importedItem = refreshedModel.findByPath(firstImportedPath);

            if (importedItem) {
              this.select(importedItem);
            }
          }
        }
      }

      // 返回结果供 View 层显示 toast 和滚动定位
      if (failedCount > 0 && successCount === 0) {
        const firstError = importResults.find(r => !r.success)?.error || 'Unknown error';
        return {
          success: false,
          imported: successCount,
          failed: failedCount,
          error:
            failedCount === 1 ? firstError : `${failedCount} items failed to import: ${firstError}`,
          importedPaths,
        };
      }

      return { success: true, imported: successCount, failed: failedCount, importedPaths };
    } catch (error) {
      return {
        success: false,
        imported: 0,
        failed: externalPaths.length,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }
}
