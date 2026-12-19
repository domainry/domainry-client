import type * as monaco from 'monaco-editor';

export type DiffEditorRef = monaco.editor.IStandaloneDiffEditor;

interface PooledEditor {
  editor: DiffEditorRef;
  container: HTMLDivElement;
  lastUsed: number;
}

/**
 * DiffEditor 对象池服务
 * 管理 Monaco DiffEditor 实例，通过 LRU 策略复用编辑器，减少内存占用
 * 驱逐策略：优先驱逐不在视口内的编辑器，其次按 LRU 驱逐
 */
export class DiffEditorPoolService {
  private pool: Map<string, PooledEditor> = new Map();
  private maxSize: number;
  private onRecycled?: (filePath: string) => void;
  // 当前视口内可见的文件集合，用于优化驱逐策略
  private visibleFiles: Set<string> = new Set();

  constructor(maxSize = 10, onRecycled?: (filePath: string) => void) {
    this.maxSize = maxSize;
    this.onRecycled = onRecycled;
  }

  /**
   * 更新视口内可见的文件集合
   */
  updateVisibleFiles(visibleFiles: Set<string>): void {
    this.visibleFiles = visibleFiles;
  }

  has(filePath: string): boolean {
    return this.pool.has(filePath);
  }

  get(filePath: string): PooledEditor | undefined {
    const entry = this.pool.get(filePath);
    if (entry) {
      entry.lastUsed = Date.now();
    }
    return entry;
  }

  acquire(filePath: string, editor: DiffEditorRef, container: HTMLDivElement): void {
    if (this.pool.size >= this.maxSize && !this.pool.has(filePath)) {
      this.evictLRU();
    }

    this.pool.set(filePath, {
      editor,
      container,
      lastUsed: Date.now(),
    });
  }

  release(filePath: string): void {
    const entry = this.pool.get(filePath);
    if (entry) {
      try {
        const model = entry.editor.getModel();
        entry.editor.dispose();
        if (model) {
          if (model.original && !model.original.isDisposed()) {
            model.original.dispose();
          }
          if (model.modified && !model.modified.isDisposed()) {
            model.modified.dispose();
          }
        }
      } catch (e) {
        console.warn('[DiffEditorPoolService] Error disposing editor:', e);
      }
      this.pool.delete(filePath);
    }
  }

  /**
   * 驱逐策略：优先驱逐不在视口内的编辑器，其次按 LRU 驱逐
   */
  private evictLRU(): void {
    let candidate: { path: string; time: number; isVisible: boolean } | null = null;

    for (const [path, entry] of this.pool) {
      const isVisible = this.visibleFiles.has(path);

      if (!candidate) {
        candidate = { path, time: entry.lastUsed, isVisible };
        continue;
      }

      // 优先驱逐不可见的编辑器
      if (!isVisible && candidate.isVisible) {
        // 当前不可见，候选可见 → 选择当前
        candidate = { path, time: entry.lastUsed, isVisible };
      } else if (isVisible === candidate.isVisible) {
        // 可见性相同时，按 LRU 选择
        if (entry.lastUsed < candidate.time) {
          candidate = { path, time: entry.lastUsed, isVisible };
        }
      }
      // 当前可见，候选不可见 → 保持候选
    }

    if (candidate) {
      this.release(candidate.path);
      this.onRecycled?.(candidate.path);
    }
  }

  size(): number {
    return this.pool.size;
  }

  dispose(): void {
    for (const [path] of this.pool) {
      this.release(path);
    }
    this.pool.clear();
  }
}
