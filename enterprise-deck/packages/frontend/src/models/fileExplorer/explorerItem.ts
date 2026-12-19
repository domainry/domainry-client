/**
 * ExplorerItem - File/folder node in the file tree
 * Represents a single item with its metadata, children, and decorations
 */

import { action, computed, makeObservable, observable } from 'mobx';
import type { IDecoration } from '../../platform/common/decorations';
import type { URI } from '../../platform/common/uri';
import { normalizePathForComparison } from '../../utils/filePath';

export class ExplorerItem {
  // Core properties
  resource: URI;
  name: string;
  readonly isDirectory: boolean;

  // Tree structure
  parent: ExplorerItem | undefined;
  children = new Map<string, ExplorerItem>();

  // Metadata
  mtime?: number;
  ctime?: number;
  size?: number;
  readonly?: boolean;
  isSymbolicLink?: boolean;
  symlinkTarget?: string;

  // Lazy loading state
  isDirectoryResolved = false;

  // 虚拟节点标记（新建但未保存的临时项）
  isPending = false;

  // 操作中状态标记
  isPendingDelete = false;
  isPendingRename = false;

  // Nested folder support (VSCode-style compressed folders)
  nestedParent?: ExplorerItem;
  nestedChildren?: ExplorerItem[];

  // Decorations from providers (Git, errors, etc.)
  decorations = new Map<string, IDecoration>();

  constructor(
    resource: URI,
    name: string,
    isDirectory: boolean,
    parent?: ExplorerItem,
    mtime?: number,
    size?: number,
  ) {
    this.resource = resource;
    this.name = name;
    this.isDirectory = isDirectory;
    this.parent = parent;
    this.mtime = mtime;
    this.size = size;

    // 配置 MobX 响应式
    makeObservable(this, {
      // 可变属性标记为 observable
      parent: observable.ref, // 使用 ref 避免深度追踪父节点
      children: observable,
      mtime: observable,
      ctime: observable,
      size: observable,
      readonly: observable,
      isSymbolicLink: observable,
      symlinkTarget: observable,
      isDirectoryResolved: observable,
      isPending: observable,
      isPendingDelete: observable,
      isPendingRename: observable,
      nestedParent: observable.ref,
      nestedChildren: observable,
      decorations: observable,
      resource: observable.ref,
      name: observable,

      // 修改操作标记为 action
      addChild: action,
      removeChild: action,
      updateMetadata: action,
      setDecoration: action,
      removeDecoration: action,
      clearDecorations: action,
      setPending: action,
      setPendingDelete: action,
      setPendingRename: action,

      // 计算属性
      path: computed,
      isRoot: computed,
      hasChildren: computed,
      sortedChildren: computed,
    });
  }

  /**
   * Get the item's path (for convenience)
   */
  get path(): string {
    return this.resource.path;
  }

  /**
   * Check if this item is the root
   */
  get isRoot(): boolean {
    return !this.parent;
  }

  /**
   * Add a child item
   */
  addChild(child: ExplorerItem): void {
    if (!this.isDirectory) {
      throw new Error('Cannot add child to a file');
    }

    this.children.set(child.name, child);
    child.parent = this;
  }

  /**
   * Remove a child item
   */
  removeChild(name: string): void {
    const child = this.children.get(name);
    if (child) {
      child.parent = undefined;
      this.children.delete(name);
    }
  }

  /**
   * Update metadata (for incremental refresh)
   */
  updateMetadata(metadata: { mtime?: number; size?: number; ctime?: number }): void {
    if (metadata.mtime !== undefined) {
      this.mtime = metadata.mtime;
    }
    if (metadata.size !== undefined) {
      this.size = metadata.size;
    }
    if (metadata.ctime !== undefined) {
      this.ctime = metadata.ctime;
    }
  }

  /**
   * Get a child by name
   */
  getChild(name: string): ExplorerItem | undefined {
    return this.children.get(name);
  }

  /**
   * Check if this item has children
   */
  get hasChildren(): boolean {
    return this.children.size > 0;
  }

  /**
   * Get sorted children (directories first, then files, alphabetically within each group)
   */
  get sortedChildren(): ExplorerItem[] {
    return Array.from(this.children.values()).sort((a, b) => {
      // 1. 文件夹优先
      if (a.isDirectory !== b.isDirectory) {
        return a.isDirectory ? -1 : 1;
      }
      // 2. 同类型按名称排序（不区分大小写，支持数字智能排序）
      return a.name.localeCompare(b.name, undefined, {
        sensitivity: 'base',
        numeric: true,
      });
    });
  }

  /**
   * Find an item by URI via path-segment walk (O(depth) instead of O(n))
   * 使用规范化路径比较以支持 Windows 大小写不敏感匹配
   */
  find(resource: URI): ExplorerItem | undefined {
    const targetPath = normalizePathForComparison(resource.path);
    const thisPath = normalizePathForComparison(this.resource.path);

    if (targetPath === thisPath) {
      return this;
    }

    if (!targetPath.startsWith(`${thisPath}/`)) {
      return undefined;
    }

    const remainingPath = targetPath.slice(thisPath.length + 1);
    const segments = remainingPath.split('/');

    return segments.reduce<ExplorerItem | undefined>((node, segment) => {
      if (!node) {
        return undefined;
      }
      return node.children.get(segment) ?? ExplorerItem._findChildCaseInsensitive(node, segment);
    }, this);
  }

  private static _findChildCaseInsensitive(
    parent: ExplorerItem,
    segment: string,
  ): ExplorerItem | undefined {
    const lower = segment.toLowerCase();
    for (const [name, child] of parent.children) {
      if (name.toLowerCase() === lower) {
        return child;
      }
    }
    return undefined;
  }

  /**
   * Get all descendants (flattened)
   */
  getDescendants(): ExplorerItem[] {
    const descendants: ExplorerItem[] = [];

    const addDescendants = (item: ExplorerItem) => {
      for (const child of item.children.values()) {
        descendants.push(child);
        addDescendants(child);
      }
    };

    addDescendants(this);
    return descendants;
  }

  /**
   * Set decoration for a provider
   */
  setDecoration(providerId: string, decoration: IDecoration): void {
    this.decorations.set(providerId, decoration);
  }

  /**
   * Remove decoration for a provider
   */
  removeDecoration(providerId: string): void {
    this.decorations.delete(providerId);
  }

  /**
   * Get decoration for a provider
   */
  getDecoration(providerId: string): IDecoration | undefined {
    return this.decorations.get(providerId);
  }

  /**
   * Get all decorations, sorted by weight (highest first)
   */
  getAllDecorations(): IDecoration[] {
    const decorations = Array.from(this.decorations.values());
    return decorations.sort((a, b) => {
      const weightA = a.weight ?? 0;
      const weightB = b.weight ?? 0;
      return weightB - weightA;
    });
  }

  /**
   * Get the most important decoration (highest weight)
   */
  getPrimaryDecoration(): IDecoration | undefined {
    const decorations = this.getAllDecorations();
    return decorations.length > 0 ? decorations[0] : undefined;
  }

  /**
   * Clear all decorations
   */
  clearDecorations(): void {
    this.decorations.clear();
  }

  /**
   * Set pending state (for virtual nodes that haven't been saved yet)
   */
  setPending(value: boolean): void {
    this.isPending = value;
  }

  /**
   * Set pending delete state
   */
  setPendingDelete(value: boolean): void {
    this.isPendingDelete = value;
  }

  /**
   * Set pending rename state
   */
  setPendingRename(value: boolean): void {
    this.isPendingRename = value;
  }

  /**
   * Clone this item (shallow copy, no children)
   */
  clone(): ExplorerItem {
    const clone = new ExplorerItem(
      this.resource,
      this.name,
      this.isDirectory,
      this.parent,
      this.mtime,
      this.size,
    );

    clone.ctime = this.ctime;
    clone.readonly = this.readonly;
    clone.isSymbolicLink = this.isSymbolicLink;
    clone.symlinkTarget = this.symlinkTarget;
    clone.isDirectoryResolved = this.isDirectoryResolved;
    clone.decorations = new Map(this.decorations);

    return clone;
  }

  /**
   * Get display name (with nested parent names if applicable)
   */
  getDisplayName(): string {
    if (this.nestedParent) {
      const parts: string[] = [this.name];
      let current: ExplorerItem | undefined = this.nestedParent;
      while (current) {
        parts.unshift(current.name);
        current = current.nestedParent;
      }
      return parts.join('/');
    }
    return this.name;
  }

  /**
   * Debug string representation
   */
  toString(): string {
    return `ExplorerItem(${this.resource.toString()}, dir=${this.isDirectory}, children=${this.children.size})`;
  }
}
