/**
 * ArboristAdapter
 * Adapter layer between react-arborist and ExplorerService
 * Isolates tree library dependencies from business logic
 */

import { Inject, Injectable } from '@verdent/service-store-sdk';
import { EXPLORER_SERVICE, FILE_EXPLORER_STORE } from '../../constants/fileExplorerTokens';
import type { ExplorerItem } from '../../models/fileExplorer/explorerItem';
import type { ExplorerModel } from '../../models/fileExplorer/explorerModel';
import type { FileExplorerStore } from '../../models/fileExplorer/FileExplorerStore';
import type { ExplorerService } from '../../services/fileExplorer/explorerService';
import { URI } from '../../platform/common/uri';
import { normalizePathForComparison } from '../../utils/filePath';
import type { SearchTreeOverlay } from './searchOverlay';
import type { TreeData } from './types';

export const ARBORIST_ADAPTER = Symbol.for('ArboristAdapter');

@Injectable({ identifier: ARBORIST_ADAPTER })
export class ArboristAdapter {
  // 缓存 TreeData 对象，通过引用稳定性优化渲染
  private treeDataCache = new WeakMap<ExplorerItem, TreeData>();

  constructor(
    @Inject(EXPLORER_SERVICE) private explorerService: ExplorerService,
    @Inject(FILE_EXPLORER_STORE) private store: FileExplorerStore,
  ) {}

  /**
   * 从 TreeData.id 中提取真实路径
   * 虚拟节点 ID 格式：__pending__:{path}:{timestamp}
   * 真实节点 ID 格式：{path}
   *
   * 注意：路径本身可能包含冒号（例如 Windows C:/path），所以需要正确解析
   */
  private extractRealPath(id: string): string {
    if (id.startsWith('__pending__:')) {
      // 移除前缀 '__pending__:'
      const withoutPrefix = id.substring('__pending__:'.length);
      // 找到最后一个冒号（时间戳之前的分隔符）
      const lastColonIndex = withoutPrefix.lastIndexOf(':');
      if (lastColonIndex !== -1) {
        // 提取路径部分（去除时间戳）
        return withoutPrefix.substring(0, lastColonIndex);
      }
      // 如果没有找到冒号，说明格式不对，返回原始 ID
      return withoutPrefix;
    }
    // 非虚拟节点，直接返回 ID（即路径）
    return id;
  }

  /**
   * Convert ExplorerModel to TreeData format for react-arborist
   *
   * 性能优化策略：
   * 1. 使用 WeakMap 缓存 TreeData 对象
   * 2. 只要 ExplorerItem 实例不变，就返回同一个 TreeData 对象
   * 3. react-arborist 通过引用相等性判断，避免不必要的重新渲染
   * 4. 当移动文件时，只有相关的几个节点会重新创建 TreeData
   */
  convertToTreeData(
    model: ExplorerModel | null,
    expandedPaths: Set<string>,
    searchKeyword = '',
    searchOverlay?: SearchTreeOverlay,
  ): TreeData[] {
    if (!model || model.roots.length === 0) {
      return [];
    }

    const normalizedSearchKeyword = searchKeyword.toLowerCase().trim();

    const convertItem = (item: ExplorerItem): TreeData => {
      // 检查缓存，如果存在则复用
      const cached = this.treeDataCache.get(item);

      if (cached) {
        // 检查children是否需要更新
        if (item.isDirectory) {
          // 使用规范化路径进行比较，确保 Windows 下的兼容性
          const normalizedPath = normalizePathForComparison(item.path);
          const isExpanded = expandedPaths.has(normalizedPath);
          const shouldShowSearchChildren =
            searchOverlay?.ancestorPaths.has(normalizedPath) ?? false;
          const shouldLoadChildren =
            (isExpanded || shouldShowSearchChildren) && item.isDirectoryResolved;

          if (shouldLoadChildren) {
            // 递归转换子节点
            const newChildren = item.sortedChildren
              .filter(child =>
                this.shouldIncludeItem(child, normalizedSearchKeyword, searchOverlay),
              )
              .map(convertItem);

            // 只有当children数组长度变化时才更新
            if (!cached.children || cached.children.length !== newChildren.length) {
              cached.children = newChildren;
            } else {
              // 检查children的引用是否变化
              let childrenChanged = false;
              for (let i = 0; i < newChildren.length; i++) {
                if (cached.children[i] !== newChildren[i]) {
                  childrenChanged = true;
                  break;
                }
              }
              if (childrenChanged) {
                cached.children = newChildren;
              }
            }
          } else {
            // 未展开或未解析，设置空数组
            if (cached.children && cached.children.length > 0) {
              cached.children = [];
            }
          }
        }

        return cached;
      }

      const data: TreeData = {
        id: item.isPending ? `__pending__:${item.path}:${Date.now()}` : item.path,
        name: item.name,
        item,
      };

      // For directories, always set children property
      if (item.isDirectory) {
        // 使用规范化路径进行比较，确保 Windows 下的兼容性
        const normalizedPath = normalizePathForComparison(item.path);
        const isExpanded = expandedPaths.has(normalizedPath);
        const shouldShowSearchChildren = searchOverlay?.ancestorPaths.has(normalizedPath) ?? false;
        if ((isExpanded || shouldShowSearchChildren) && item.isDirectoryResolved) {
          data.children = item.sortedChildren
            .filter(child => this.shouldIncludeItem(child, normalizedSearchKeyword, searchOverlay))
            .map(convertItem);
        } else {
          data.children = [];
        }
      }

      // 缓存
      this.treeDataCache.set(item, data);

      return data;
    };

    // 直接返回根目录的子节点
    const root = model.roots[0];
    if (!root || !root.isDirectoryResolved) {
      return [];
    }

    return root.sortedChildren
      .filter(item => this.shouldIncludeItem(item, normalizedSearchKeyword, searchOverlay))
      .map(convertItem);
  }

  private shouldIncludeItem(
    item: ExplorerItem,
    normalizedSearchKeyword: string,
    searchOverlay?: SearchTreeOverlay,
  ): boolean {
    if (searchOverlay) {
      return searchOverlay.visiblePaths.has(normalizePathForComparison(item.path));
    }

    if (!normalizedSearchKeyword) return true;
    return this.explorerService.itemMatchesSearch(item, normalizedSearchKeyword);
  }

  /**
   * Handle node toggle (expand/collapse)
   * @param nodeId - The TreeData.id (may contain __pending__ prefix)
   * @param isOpen - Whether the node is being opened (true) or closed (false)
   */
  async handleToggle(nodeId: string, isOpen: boolean): Promise<void> {
    // 提取真实路径（去除虚拟节点的时间戳后缀）
    const realPath = this.extractRealPath(nodeId);

    const state = this.store.getState();
    // Use URI for proper cross-platform and remote file system support
    const uri = URI.file(realPath);
    const item = state.model?.findClosest(uri);

    if (!item || !item.isDirectory) {
      return;
    }

    if (isOpen) {
      // Node is expanding, ensure data is loaded
      if (!item.isDirectoryResolved) {
        await this.explorerService.expand(item, false); // Load data but don't modify expandedPaths yet
      }
      // Sync to store (for persistence) - 存储真实路径，不包含虚拟节点标记
      state.addExpandedPath(realPath);
    } else {
      // Node is collapsing, remove from store
      state.removeExpandedPath(realPath);
    }
  }

  /**
   * Handle node selection
   * @param nodePath - The TreeData.id (may contain __pending__ prefix)
   * @param onFileSelect - Callback for file selection
   */
  async handleSelect(nodePath: string, onFileSelect?: (filePath: string) => void): Promise<void> {
    // 提取真实路径（去除虚拟节点的时间戳后缀）
    const realPath = this.extractRealPath(nodePath);

    const state = this.store.getState();
    // Use URI for proper cross-platform and remote file system support
    const uri = URI.file(realPath);
    const item = state.model?.findClosest(uri);

    if (!item) {
      return;
    }

    this.explorerService.select(item);

    // 如果正在编辑该项，不打开文件，避免打断编辑状态
    const editingItem = state.editingItem;
    if (!item.isDirectory && onFileSelect && item !== editingItem) {
      onFileSelect(item.resource.fsPath);
    }
  }

  /**
   * Handle drag and drop move operation
   * @param dragPath - The TreeData.id of dragged item (may contain __pending__ prefix)
   * @param targetPath - The TreeData.id of drop target (may contain __pending__ prefix, null for root)
   */
  async handleMove(dragPath: string, targetPath: string | null): Promise<void> {
    if (dragPath.startsWith('__pending__:')) {
      console.warn('[ArboristAdapter] skip move for pending item', {
        dragPath,
        targetPath,
      });
      return;
    }

    // 提取真实路径（去除虚拟节点的时间戳后缀）
    const realDragPath = this.extractRealPath(dragPath);
    const realTargetPath = targetPath ? this.extractRealPath(targetPath) : null;

    const state = this.store.getState();
    // Use URI for proper cross-platform and remote file system support
    const sourceUri = URI.file(realDragPath);
    const sourceItem = state.model?.findClosest(sourceUri);

    if (!sourceItem) {
      throw new Error(`Source item not found: ${realDragPath}`);
    }

    // Determine target parent directory
    let targetParent: ExplorerItem | undefined;
    if (realTargetPath) {
      const targetUri = URI.file(realTargetPath);
      const targetItem = state.model?.findClosest(targetUri);

      // 如果拖拽到文件上，使用文件的父目录作为目标
      if (targetItem) {
        if (targetItem.isDirectory) {
          targetParent = targetItem;
        } else {
          targetParent = targetItem.parent;
        }
      }
    } else {
      targetParent = state.model?.roots[0];
    }

    if (!targetParent) {
      return; // 静默返回，不报错
    }

    if (!targetParent.isDirectory) {
      throw new Error('Target must be a directory');
    }

    // 检查是否移动到同一个父目录（包括排序操作）
    if (sourceItem.parent === targetParent) {
      this.store.setState({ draggedItem: undefined, forbiddenDropTargets: null });
      return;
    }

    // 执行移动操作（会保留子节点和状态）
    await this.explorerService.move(sourceItem, targetParent);
  }

  /**
   * 检查是否允许拖拽到目标位置
   * 使用预计算的禁止目标集合，性能优化至 O(1)
   *
   * @param dragId - 拖拽项 TreeData.id（预留参数用于未来多选支持，当前从 state.draggedItem 读取）
   * @param dropTargetId - 目标位置 TreeData.id（null 表示拖拽到根节点，可能包含 __pending__ 前缀）
   * @returns true 允许拖拽，false 禁止拖拽
   */
  canDrop(dragId: string, dropTargetId: string | null): boolean {
    const state = this.store.getState();
    const forbiddenTargets = state.forbiddenDropTargets;

    // 如果没有预计算集合，默认允许（兜底逻辑）
    if (!forbiddenTargets) {
      return true;
    }

    // 拖拽到根节点（dropTargetId === null）
    if (!dropTargetId) {
      const rootPath = state.model?.roots[0]?.path;
      // 根节点不存在时禁止，存在时检查是否被禁止
      return rootPath ? !forbiddenTargets.has(rootPath) : false;
    }

    // 提取真实路径（去除虚拟节点的时间戳后缀）
    const realTargetPath = this.extractRealPath(dropTargetId);

    // 查找目标项
    const targetUri = URI.file(realTargetPath);
    const targetItem = state.model?.findClosest(targetUri);

    if (!targetItem) {
      return false;
    }

    // 确定实际的目标父目录
    const targetParent = targetItem.isDirectory ? targetItem : targetItem.parent;

    if (!targetParent) {
      return false;
    }

    // O(1) 查询：检查目标是否在禁止集合中
    return !forbiddenTargets.has(targetParent.path);
  }

  /**
   * Get expanded paths from store
   */
  getExpandedPaths(): Set<string> {
    return this.store.getState().expandedPaths;
  }

  /**
   * Clear TreeData cache for specific items
   * Called when decorations (like Git status) change to force re-render
   *
   * @param item - The item whose cache should be cleared
   */
  clearCache(item: ExplorerItem): void {
    this.treeDataCache.delete(item);
  }

  /**
   * Clear TreeData cache for multiple items
   * Batch version for better performance
   *
   * @param items - Array of items whose cache should be cleared
   */
  clearCacheBatch(items: ExplorerItem[]): void {
    items.forEach(item => this.treeDataCache.delete(item));
  }
}
