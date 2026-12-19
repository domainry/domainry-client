/**
 * ExplorerModel - Container for the file tree
 * Manages root items and provides search functionality
 */

import { makeObservable, observable, action, computed } from 'mobx';
import { Emitter } from '../../platform/common/events';
import type { URI } from '../../platform/common/uri';
import { normalizePathForComparison } from '../../utils/filePath';
import type { ExplorerItem } from './explorerItem';

export class ExplorerModel {
  _roots: ExplorerItem[] = [];

  private readonly _onDidChangeRoots = new Emitter<void>();
  readonly onDidChangeRoots = this._onDidChangeRoots.event;

  constructor() {
    // 配置 MobX 响应式
    makeObservable(this, {
      _roots: observable,
      setRoots: action,
      addRoot: action,
      removeRoot: action,
      clear: action,
      roots: computed,
      isEmpty: computed,
      totalItemCount: computed,
    });
  }

  /**
   * Get all root items
   */
  get roots(): ExplorerItem[] {
    return this._roots;
  }

  /**
   * Set root items
   */
  setRoots(roots: ExplorerItem[]): void {
    this._roots = roots;
    this._onDidChangeRoots.fire();
  }

  /**
   * Add a root item
   */
  addRoot(root: ExplorerItem): void {
    if (!this._roots.includes(root)) {
      this._roots.push(root);
      this._onDidChangeRoots.fire();
    }
  }

  /**
   * Remove a root item
   */
  removeRoot(root: ExplorerItem): void {
    const index = this._roots.indexOf(root);
    if (index !== -1) {
      this._roots.splice(index, 1);
      this._onDidChangeRoots.fire();
    }
  }

  /**
   * Find all items matching a URI (across all roots)
   */
  findAll(resource: URI): ExplorerItem[] {
    const results: ExplorerItem[] = [];

    for (const root of this._roots) {
      const found = root.find(resource);
      if (found) {
        results.push(found);
      }
    }

    return results;
  }

  /**
   * Find the first item matching a URI
   */
  findClosest(resource: URI): ExplorerItem | undefined {
    for (const root of this._roots) {
      const found = root.find(resource);
      if (found) {
        return found;
      }
    }

    return undefined;
  }

  /**
   * Find an item by exact path match
   * 使用规范化路径比较以支持 Windows 大小写不敏感匹配
   */
  findByPath(path: string): ExplorerItem | undefined {
    const normalizedSearchPath = normalizePathForComparison(path);

    // 递归搜索根节点及其子节点
    const searchInItem = (item: ExplorerItem): ExplorerItem | undefined => {
      if (normalizePathForComparison(item.path) === normalizedSearchPath) {
        return item;
      }

      for (const child of item.children.values()) {
        const found = searchInItem(child);
        if (found) {
          return found;
        }
      }

      return undefined;
    };

    for (const root of this._roots) {
      // 检查根节点本身
      if (normalizePathForComparison(root.path) === normalizedSearchPath) {
        return root;
      }

      // 搜索子节点
      const found = searchInItem(root);
      if (found) {
        return found;
      }
    }

    return undefined;
  }

  /**
   * Get all items (flattened tree)
   */
  getAllItems(): ExplorerItem[] {
    const items: ExplorerItem[] = [];

    for (const root of this._roots) {
      items.push(root);
      items.push(...root.getDescendants());
    }

    return items;
  }

  /**
   * Clear all roots
   */
  clear(): void {
    this._roots = [];
    this._onDidChangeRoots.fire();
  }

  /**
   * Check if model is empty
   */
  get isEmpty(): boolean {
    return this._roots.length === 0;
  }

  /**
   * Get total number of items (including all descendants)
   */
  get totalItemCount(): number {
    let count = this._roots.length;
    for (const root of this._roots) {
      count += root.getDescendants().length;
    }
    return count;
  }

  /**
   * Dispose the model
   */
  dispose(): void {
    this._roots = [];
    this._onDidChangeRoots.dispose();
  }
}
