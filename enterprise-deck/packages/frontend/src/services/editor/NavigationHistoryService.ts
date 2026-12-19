/**
 * NavigationHistoryService - 编辑器导航历史管理
 *
 * 实现 VS Code 风格的 Go Back / Go Forward 功能：
 * - Ctrl+- 返回上一个位置
 * - Ctrl+Shift+- 前进到下一个位置
 *
 * 生命周期：
 * - 作为 EditorService 的成员，随 Workspace 生命周期自动管理
 * - dispose() 时清空历史数组
 */

import type * as monaco from 'monaco-editor';

export interface NavigationEntry {
  groupId: string;
  uri: string;
  position: { lineNumber: number; column: number };
  viewState?: monaco.editor.ICodeEditorViewState | null;
  timestamp: number;
}

const MAX_HISTORY = 50;
const SAME_LINE_THRESHOLD = 0;

export class NavigationHistoryService {
  private history: NavigationEntry[] = [];
  private currentIndex = -1;
  private isNavigating = false;

  /**
   * 记录导航事件
   * 在跳转到新位置**之前**调用，记录当前位置
   */
  recordNavigation(entry: Omit<NavigationEntry, 'timestamp'>): void {
    if (this.isNavigating) {
      return;
    }

    if (!entry.uri || !entry.position) {
      return;
    }

    const newEntry: NavigationEntry = {
      ...entry,
      timestamp: Date.now(),
    };

    if (this.isDuplicateEntry(newEntry)) {
      return;
    }

    // 如果当前不在栈顶，截断后续历史（浏览器行为）
    if (this.currentIndex < this.history.length - 1) {
      this.history = this.history.slice(0, this.currentIndex + 1);
    }

    this.history.push(newEntry);
    this.currentIndex = this.history.length - 1;

    // 限制历史条目数（FIFO）
    if (this.history.length > MAX_HISTORY) {
      this.history.shift();
      this.currentIndex--;
    }
  }

  /**
   * 返回上一个位置
   */
  goBack(): NavigationEntry | null {
    if (!this.canGoBack()) {
      return null;
    }

    this.currentIndex--;
    return this.history[this.currentIndex] ?? null;
  }

  /**
   * 前进到下一个位置
   */
  goForward(): NavigationEntry | null {
    if (!this.canGoForward()) {
      return null;
    }

    this.currentIndex++;
    return this.history[this.currentIndex] ?? null;
  }

  canGoBack(): boolean {
    return this.currentIndex > 0;
  }

  canGoForward(): boolean {
    return this.currentIndex < this.history.length - 1;
  }

  /**
   * 设置导航中状态，防止 goBack/goForward 时重复记录
   */
  setNavigating(navigating: boolean): void {
    this.isNavigating = navigating;
  }

  /**
   * 清空历史
   */
  clear(): void {
    this.history = [];
    this.currentIndex = -1;
  }

  /**
   * 释放资源
   */
  dispose(): void {
    this.clear();
  }

  /**
   * 获取当前历史状态（用于调试）
   */
  getDebugState(): {
    historyLength: number;
    currentIndex: number;
    canGoBack: boolean;
    canGoForward: boolean;
  } {
    return {
      historyLength: this.history.length,
      currentIndex: this.currentIndex,
      canGoBack: this.canGoBack(),
      canGoForward: this.canGoForward(),
    };
  }

  /**
   * 检查是否是重复条目（同文件 + 同行）
   */
  private isDuplicateEntry(newEntry: NavigationEntry): boolean {
    if (this.history.length === 0) {
      return false;
    }

    const lastEntry = this.history[this.currentIndex];
    if (!lastEntry) {
      return false;
    }

    if (lastEntry.uri !== newEntry.uri) {
      return false;
    }

    const lineDiff = Math.abs(lastEntry.position.lineNumber - newEntry.position.lineNumber);
    return lineDiff <= SAME_LINE_THRESHOLD;
  }
}
