/**
 * FileExplorerStore - State management for file explorer
 * Uses service-store-sdk's StoreBase with MobX adapter
 */

import { Injectable, StoreBase } from '@verdent/service-store-sdk';
import debug from 'debug';
import { FILE_EXPLORER_STORE } from '../../constants/fileExplorerTokens';
import { normalizePathForComparison } from '../../utils/filePath';
import type { ExplorerItem } from './explorerItem';
import type { ExplorerModel } from './explorerModel';

// localStorage 配置常量
const STORAGE_VERSION = 1; // 存储格式版本号
const EXPIRY_DAYS = 30; // 过期时间（天）

// State type
export type FileExplorerState = {
  // Model
  model: ExplorerModel | null;

  // Project context
  projectId: number | undefined;
  workingDir: string | undefined;
  workspaceId: string | undefined;
  storageScope: string | undefined;

  // UI State
  expandedPaths: Set<string>;
  scrollOffset: number; // 文件树滚动位置
  selectedItem: ExplorerItem | undefined;
  selectedItems: Set<ExplorerItem>; // 多选项
  lastClickedItem: ExplorerItem | undefined; // 用于 Shift 多选的锚点
  editingItem: ExplorerItem | undefined;
  searchKeyword: string;

  // Clipboard (supports multi-selection copy/cut)
  clipboard: { items: ExplorerItem[]; operation: 'copy' | 'cut' } | undefined;

  // 拖拽状态
  draggedItem: ExplorerItem | undefined;
  dragOverItem: ExplorerItem | undefined;
  forbiddenDropTargets: Set<string> | null;

  // Pending reveal request with expiry (for scroll-to-new-file)
  pendingReveal: { path: string; timestamp: number } | undefined;

  // Loading states
  isLoading: boolean;
  isSwitching: boolean; // 是否正在切换 worktree
  error: string | undefined;
};

// Actions type
export type FileExplorerActions = {
  // Model actions
  setModel: (model: ExplorerModel | null) => void;

  // Project actions
  setProjectId: (projectId: number | undefined) => void;
  setWorkingDir: (workingDir: string | undefined) => void;
  setWorkspaceId: (workspaceId: string | undefined) => void;
  setStorageScope: (storageScope: string | undefined) => void;

  // Expansion actions
  setExpandedPaths: (paths: Set<string>) => void;
  addExpandedPath: (path: string) => void;
  removeExpandedPath: (path: string) => void;
  clearExpandedPaths: () => void;

  // Scroll actions
  setScrollOffset: (offset: number) => void;

  // Selection actions
  setSelectedItem: (item: ExplorerItem | undefined) => void;
  setSelectedItems: (items: Set<ExplorerItem>) => void;
  addSelectedItem: (item: ExplorerItem) => void;
  removeSelectedItem: (item: ExplorerItem) => void;
  clearSelectedItems: () => void;
  setLastClickedItem: (item: ExplorerItem | undefined) => void;

  // Editing actions
  setEditingItem: (item: ExplorerItem | undefined) => void;
  clearEditingItem: () => void;

  // Search actions
  setSearchKeyword: (keyword: string) => void;

  // Clipboard actions
  setClipboard: (
    clipboard: { items: ExplorerItem[]; operation: 'copy' | 'cut' } | undefined,
  ) => void;
  clearClipboard: () => void;

  // 拖拽操作
  setDraggedItem: (item: ExplorerItem | undefined) => void;
  setDragOverItem: (item: ExplorerItem | undefined) => void;
  setForbiddenDropTargets: (targets: Set<string> | null) => void;
  clearDragState: () => void;

  // Loading actions
  setLoading: (isLoading: boolean) => void;
  setIsSwitching: (isSwitching: boolean) => void;
  setError: (error: string | undefined) => void;

  // Reset UI state (for workspace switching)
  resetUIState: () => void;
};

const log = debug('verdent:FileExplorerStore');

@Injectable({ identifier: FILE_EXPLORER_STORE })
export class FileExplorerStore extends StoreBase<FileExplorerState, FileExplorerActions> {
  constructor() {
    super(
      {
        model: null,
        projectId: undefined,
        workingDir: undefined,
        workspaceId: undefined,
        storageScope: undefined,
        expandedPaths: new Set<string>(),
        scrollOffset: 0,
        selectedItem: undefined,
        selectedItems: new Set<ExplorerItem>(),
        lastClickedItem: undefined,
        editingItem: undefined,
        searchKeyword: '',
        clipboard: undefined,
        draggedItem: undefined,
        dragOverItem: undefined,
        forbiddenDropTargets: null,
        pendingReveal: undefined,
        isLoading: false,
        isSwitching: false,
        error: undefined,
      },
      {
        // Note: MobX adapter will be configured globally via setGlobalStoreFactory
        // No need to specify persist here, we'll handle it manually
      },
    );

    // 应用启动时清理过期的 localStorage 数据
    const cleaned = FileExplorerStore.cleanupExpiredStorage();
    if (cleaned > 0) {
      log(`[FileExplorerStore] 清理了 ${cleaned} 个过期/无效的 localStorage 项`);
    }
  }

  protected createActions(
    set: (partial: Partial<FileExplorerState & FileExplorerActions>) => void,
    get: () => FileExplorerState & FileExplorerActions,
  ): Partial<FileExplorerActions> {
    return {
      // Model actions
      setModel: (model: ExplorerModel | null) => {
        set({ model });
      },

      // Project actions
      setProjectId: (projectId: number | undefined) => {
        set({ projectId });
      },

      setWorkingDir: (workingDir: string | undefined) => {
        set({ workingDir });
      },

      setWorkspaceId: (workspaceId: string | undefined) => {
        set({ workspaceId });
      },

      setStorageScope: (storageScope: string | undefined) => {
        set({ storageScope });
      },

      // Expansion actions
      setExpandedPaths: (paths: Set<string>) => {
        // 规范化所有路径，确保 Windows 下的兼容性
        const normalizedPaths = new Set(Array.from(paths).map(FileExplorerStore.normalizePath));
        set({ expandedPaths: normalizedPaths });
        const { projectId, workingDir, storageScope } = get();
        FileExplorerStore.persistExpandedPaths(normalizedPaths, projectId, workingDir, storageScope);
      },

      addExpandedPath: (path: string) => {
        // 规范化路径，确保 Windows 下的兼容性
        const normalizedPath = FileExplorerStore.normalizePath(path);
        const current = get().expandedPaths;
        const newSet = new Set(current);
        newSet.add(normalizedPath);
        set({ expandedPaths: newSet });
        const { projectId, workingDir, storageScope } = get();
        FileExplorerStore.persistExpandedPaths(newSet, projectId, workingDir, storageScope);
      },

      removeExpandedPath: (path: string) => {
        // 规范化路径，确保 Windows 下的兼容性
        const normalizedPath = FileExplorerStore.normalizePath(path);
        const current = get().expandedPaths;
        const newSet = new Set(current);
        newSet.delete(normalizedPath);
        set({ expandedPaths: newSet });
        const { projectId, workingDir, storageScope } = get();
        FileExplorerStore.persistExpandedPaths(newSet, projectId, workingDir, storageScope);
      },

      clearExpandedPaths: () => {
        set({ expandedPaths: new Set<string>() });
        const { projectId, workingDir, storageScope } = get();
        FileExplorerStore.persistExpandedPaths(new Set(), projectId, workingDir, storageScope);
      },

      // Scroll actions
      setScrollOffset: (offset: number) => {
        set({ scrollOffset: offset });
        const { projectId, workingDir, expandedPaths, storageScope } = get();
        FileExplorerStore.persistState(expandedPaths, offset, projectId, workingDir, storageScope);
      },

      // Selection actions
      setSelectedItem: (item: ExplorerItem | undefined) => {
        set({ selectedItem: item });
      },

      setSelectedItems: (items: Set<ExplorerItem>) => {
        set({ selectedItems: items });
      },

      addSelectedItem: (item: ExplorerItem) => {
        const current = get().selectedItems;
        const newSet = new Set(current);
        newSet.add(item);
        set({ selectedItems: newSet });
      },

      removeSelectedItem: (item: ExplorerItem) => {
        const current = get().selectedItems;
        const newSet = new Set(current);
        newSet.delete(item);
        set({ selectedItems: newSet });
      },

      clearSelectedItems: () => {
        set({ selectedItems: new Set<ExplorerItem>() });
      },

      setLastClickedItem: (item: ExplorerItem | undefined) => {
        set({ lastClickedItem: item });
      },

      // Editing actions
      setEditingItem: (item: ExplorerItem | undefined) => {
        set({ editingItem: item });
      },

      clearEditingItem: () => {
        set({ editingItem: undefined });
      },

      // Search actions
      setSearchKeyword: (keyword: string) => {
        set({ searchKeyword: keyword });
      },

      // Clipboard actions
      setClipboard: (
        clipboard: { items: ExplorerItem[]; operation: 'copy' | 'cut' } | undefined,
      ) => {
        set({ clipboard });
      },

      clearClipboard: () => {
        set({ clipboard: undefined });
      },

      // 拖拽操作
      setDraggedItem: (draggedItem: ExplorerItem | undefined) => {
        set({ draggedItem });
      },

      setDragOverItem: (dragOverItem: ExplorerItem | undefined) => {
        set({ dragOverItem });
      },

      setForbiddenDropTargets: (forbiddenDropTargets: Set<string> | null) => {
        set({ forbiddenDropTargets });
      },

      clearDragState: () => {
        set({ draggedItem: undefined, dragOverItem: undefined, forbiddenDropTargets: null });
      },

      // Loading actions
      setLoading: (isLoading: boolean) => {
        set({ isLoading });
      },

      setIsSwitching: (isSwitching: boolean) => {
        set({ isSwitching });
      },

      setError: (error: string | undefined) => {
        set({ error });
      },

      // Reset UI state (for workspace switching)
      resetUIState: () => {
        set({
          selectedItem: undefined,
          selectedItems: new Set<ExplorerItem>(),
          lastClickedItem: undefined,
          editingItem: undefined,
          clipboard: undefined,
          draggedItem: undefined,
          dragOverItem: undefined,
          forbiddenDropTargets: null,
          searchKeyword: '',
        });
      },
    };
  }

  // Computed properties
  public hasSelection(): boolean {
    return this.getComputed(s => !!s.selectedItem);
  }

  public hasClipboard(): boolean {
    return this.getComputed(s => !!s.clipboard);
  }

  public isEditing(): boolean {
    return this.getComputed(s => !!s.editingItem);
  }

  public isItemExpanded(path: string): boolean {
    // 使用规范化路径进行比较，确保 Windows 下的兼容性
    const normalizedPath = normalizePathForComparison(path);
    return this.getComputed(s => s.expandedPaths.has(normalizedPath));
  }

  // Persistence helpers

  /**
   * 规范化路径用于存储和比较
   * - 统一分隔符为 /
   * - Windows 下统一大小写（不区分大小写）
   * - Linux/Mac 保持原始大小写（区分大小写）
   */
  private static normalizePath(path: string): string {
    return normalizePathForComparison(path);
  }

  /**
   * 从路径中提取项目名称（最后一个目录名）
   */
  private static getProjectNameFromPath(workingDir?: string): string {
    if (!workingDir) return '';

    // 去除末尾的斜杠
    const normalizedPath = workingDir.replace(/[/\\]+$/, '');

    // 提取最后一个目录名
    const segments = normalizedPath.split(/[/\\]/);
    const projectName = segments[segments.length - 1] || '';

    return projectName;
  }

  /**
   * 获取 localStorage 的 key，格式：FileExplorerStore_{storageScope}_{projectName}
   */
  private static getStorageKey(
    projectId?: number,
    workingDir?: string,
    storageScope?: string,
  ): string {
    const scope = storageScope ?? (projectId !== undefined ? String(projectId) : undefined);
    if (!scope) {
      return 'FileExplorerStore';
    }

    const projectName = FileExplorerStore.getProjectNameFromPath(workingDir);

    // 如果有项目名称，加到 key 中便于调试
    if (projectName) {
      return `FileExplorerStore_${scope}_${projectName}`;
    }

    return `FileExplorerStore_${scope}`;
  }

  /**
   * 加载指定项目的持久化状态(包括展开路径和滚动位置)
   */
  static loadPersistedState(
    projectId?: number,
    workingDir?: string,
    storageScope?: string,
  ): { expandedPaths: Set<string>; scrollOffset: number } {
    try {
      const key = FileExplorerStore.getStorageKey(projectId, workingDir, storageScope);
      const data = localStorage.getItem(key);
      if (!data) {
        return { expandedPaths: new Set<string>(), scrollOffset: 0 };
      }

      const parsed = JSON.parse(data);

      // 检查1：没有 timestamp 字段（旧格式数据）→ 直接删除
      if (!parsed.timestamp) {
        localStorage.removeItem(key);
        return { expandedPaths: new Set<string>(), scrollOffset: 0 };
      }

      // 检查2：版本号不匹配 → 删除
      if (parsed.version !== STORAGE_VERSION) {
        localStorage.removeItem(key);
        return { expandedPaths: new Set<string>(), scrollOffset: 0 };
      }

      // 检查3：是否过期（超过 EXPIRY_DAYS 天）
      const isExpired = Date.now() - parsed.timestamp > EXPIRY_DAYS * 24 * 60 * 60 * 1000;
      if (isExpired) {
        localStorage.removeItem(key);
        return { expandedPaths: new Set<string>(), scrollOffset: 0 };
      }

      // 检查4：数据格式正确
      if (parsed.expandedPaths && Array.isArray(parsed.expandedPaths)) {
        // 规范化加载的路径，确保 Windows 下的兼容性
        const normalizedPaths = parsed.expandedPaths.map((p: string) =>
          FileExplorerStore.normalizePath(p),
        );
        const scrollOffset = parsed.scrollOffset || 0; // 读取滚动位置
        return { expandedPaths: new Set(normalizedPaths), scrollOffset };
      }

      // 数据格式错误，删除
      localStorage.removeItem(key);
      return { expandedPaths: new Set<string>(), scrollOffset: 0 };
    } catch (error) {
      console.error('[FileExplorerStore] loading persistedState error:', error);
      // 解析失败，尝试删除该项
      try {
        const key = FileExplorerStore.getStorageKey(projectId, workingDir, storageScope);
        localStorage.removeItem(key);
      } catch {
        // 忽略删除失败
      }
      return { expandedPaths: new Set<string>(), scrollOffset: 0 };
    }
  }

  /**
   * 加载指定项目的持久化展开路径(兼容旧代码)
   */
  static loadPersistedExpandedPaths(
    projectId?: number,
    workingDir?: string,
    storageScope?: string,
  ): Set<string> {
    const { expandedPaths } = FileExplorerStore.loadPersistedState(
      projectId,
      workingDir,
      storageScope,
    );
    return expandedPaths;
  }

  /**
   * 持久化状态到 localStorage (包括展开路径和滚动位置)
   */
  private static persistState(
    paths: Set<string>,
    scrollOffset: number,
    projectId?: number,
    workingDir?: string,
    storageScope?: string,
  ): void {
    try {
      const key = FileExplorerStore.getStorageKey(projectId, workingDir, storageScope);
      // 路径已在上层规范化，这里直接存储
      const data = {
        expandedPaths: Array.from(paths),
        scrollOffset, // 添加滚动位置
        timestamp: Date.now(), // 添加时间戳
        version: STORAGE_VERSION, // 添加版本号
      };
      localStorage.setItem(key, JSON.stringify(data));
    } catch (error) {
      console.error('[FileExplorerStore] 持久化状态失败:', error);
    }
  }

  /**
   * 持久化展开路径到 localStorage (兼容旧代码)
   */
  private static persistExpandedPaths(
    paths: Set<string>,
    projectId?: number,
    workingDir?: string,
    storageScope?: string,
  ): void {
    // 读取当前的 scrollOffset,如果没有则默认为 0
    const key = FileExplorerStore.getStorageKey(projectId, workingDir, storageScope);
    let scrollOffset = 0;
    try {
      const data = localStorage.getItem(key);
      if (data) {
        const parsed = JSON.parse(data);
        scrollOffset = parsed.scrollOffset || 0;
      }
    } catch {
      // 忽略解析错误
    }
    // 调用新的 persistState 方法
    FileExplorerStore.persistState(paths, scrollOffset, projectId, workingDir, storageScope);
  }

  /**
   * 清理指定项目的持久化状态
   */
  static clearPersistedState(projectId: number, workingDir: string, storageScope?: string): void {
    try {
      const key = FileExplorerStore.getStorageKey(projectId, workingDir, storageScope);
      localStorage.removeItem(key);
    } catch (error) {
      console.error('[FileExplorerStore] clear persistedState error:', error);
    }
  }

  /**
   * 清理所有过期的 localStorage 数据
   * @returns 清理的项目数量
   */
  static cleanupExpiredStorage(): number {
    let cleanedCount = 0;

    try {
      const keys = Object.keys(localStorage);

      for (const key of keys) {
        // 只处理 FileExplorerStore 相关的数据
        if (key.startsWith('FileExplorerStore_')) {
          try {
            const data = localStorage.getItem(key);
            if (!data) {
              continue;
            }

            const parsed = JSON.parse(data);

            // 条件1：没有 timestamp（旧格式数据）→ 直接删除
            if (!parsed.timestamp) {
              localStorage.removeItem(key);
              cleanedCount++;
              continue;
            }

            // 条件2：版本不匹配 → 删除
            if (parsed.version !== STORAGE_VERSION) {
              localStorage.removeItem(key);
              cleanedCount++;
              continue;
            }

            // 条件3：是否过期
            const isExpired = Date.now() - parsed.timestamp > EXPIRY_DAYS * 24 * 60 * 60 * 1000;
            if (isExpired) {
              localStorage.removeItem(key);
              cleanedCount++;
            }
          } catch (error) {
            // 解析失败，删除该项
            localStorage.removeItem(key);
            cleanedCount++;
          }
        }
      }
    } catch (error) {
      console.error('[FileExplorerStore] clear expired storage error:', error);
    }

    return cleanedCount;
  }
}
