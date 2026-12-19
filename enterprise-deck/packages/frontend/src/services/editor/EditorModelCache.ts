/**
 * EditorModelCache - Workspace-level cache for editor models
 *
 * 采用 VSCode 风格的两层架构：
 * 1. EditorModelCache - 确保同一资源只有一个模型实例（类似 TextFileEditorModelManager）
 * 2. FileEditorInput - 通过 modelCache 获取模型（类似 FileEditorInput）
 *
 * 核心机制：
 * - 使用 resource URI 作为缓存键
 * - 支持异步 factory 创建模型
 * - 并发控制：防止同时创建同一资源的多个模型
 * - 引用计数：引用归零后放入 LRU 缓存
 * - LRU 策略：无引用的模型按最近使用时间淘汰，超过 MAX_INACTIVE_MODELS 时清理最旧的
 *
 * 内存优化：
 * - release() 时调用 resetResolvedForCache()，标记模型需要重新加载
 * - 下次 getOrCreate() 复用时，调用方检查 isResolved() 并触发 resolve() 重新读取文件
 * - 这确保切换文件后再切回时能获取最新内容（处理外部修改）
 */

import { makeAutoObservable } from 'mobx';
import type { EditorModel } from './EditorModel';

/** Maximum number of inactive models (refCount=0) to keep in LRU cache */
const MAX_INACTIVE_MODELS = 20;

export class EditorModelCache {
  private _models = new Map<string, EditorModel>();
  private _refCounts = new Map<string, number>();
  private _pendingCreations = new Map<string, Promise<EditorModel>>();
  /** LRU order: oldest at front, newest at back */
  private _lruOrder: string[] = [];

  constructor() {
    makeAutoObservable(this);
  }

  /** Move key to end of LRU list (most recently used) */
  private _touchLru(key: string): void {
    const index = this._lruOrder.indexOf(key);
    if (index !== -1) {
      this._lruOrder.splice(index, 1);
    }
    this._lruOrder.push(key);
  }

  private _removeFromLru(key: string): void {
    const index = this._lruOrder.indexOf(key);
    if (index !== -1) {
      this._lruOrder.splice(index, 1);
    }
  }

  /**
   * Evict oldest inactive models when exceeding MAX_INACTIVE_MODELS.
   * Only models with refCount=0 are candidates for eviction.
   */
  private _evictInactiveModels(): void {
    const inactiveKeys = this._lruOrder.filter(key => (this._refCounts.get(key) ?? 0) === 0);

    while (inactiveKeys.length > MAX_INACTIVE_MODELS) {
      const keyToEvict = inactiveKeys.shift();
      if (!keyToEvict) break;

      const model = this._models.get(keyToEvict);
      if (model) {
        model.dispose();
        this._models.delete(keyToEvict);
      }
      this._refCounts.delete(keyToEvict);
      this._removeFromLru(keyToEvict);
    }
  }

  /**
   * Get existing model or create new one via factory.
   * Caller should check model.isResolved() and call resolve() if needed.
   */
  async getOrCreate(
    key: string,
    factory: () => EditorModel | Promise<EditorModel>,
  ): Promise<EditorModel> {
    let model = this._models.get(key);
    if (model && !model.isDisposed) {
      const refCount = this._refCounts.get(key) ?? 0;
      this._refCounts.set(key, refCount + 1);
      this._touchLru(key);
      return model;
    }

    const pending = this._pendingCreations.get(key);
    if (pending) {
      model = await pending;
      const refCount = this._refCounts.get(key) ?? 0;
      this._refCounts.set(key, refCount + 1);
      this._touchLru(key);
      return model;
    }

    const creation = Promise.resolve(factory());
    this._pendingCreations.set(key, creation);

    try {
      model = await creation;
      this._models.set(key, model);
      this._refCounts.set(key, 1);
      this._touchLru(key);
      return model;
    } finally {
      this._pendingCreations.delete(key);
    }
  }

  get(key: string): EditorModel | undefined {
    return this._models.get(key);
  }

  /**
   * Release a reference to the model.
   * When refCount reaches 0, mark model as needing re-resolve and trigger LRU eviction.
   */
  release(key: string): void {
    const refCount = this._refCounts.get(key) ?? 0;

    if (refCount <= 1) {
      this._refCounts.set(key, 0);
      const model = this._models.get(key);
      if (model) {
        // Mark as needing re-resolve to ensure fresh content on next use
        model.resetResolvedForCache();
      }
      this._evictInactiveModels();
    } else {
      this._refCounts.set(key, refCount - 1);
    }
  }

  clear(): void {
    for (const model of this._models.values()) {
      model.dispose();
    }
    this._models.clear();
    this._refCounts.clear();
    this._pendingCreations.clear();
    this._lruOrder = [];
  }

  get stats(): { count: number; keys: string[] } {
    return {
      count: this._models.size,
      keys: Array.from(this._models.keys()),
    };
  }
}
