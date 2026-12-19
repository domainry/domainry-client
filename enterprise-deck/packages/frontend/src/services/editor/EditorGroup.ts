/**
 * EditorGroup - Manages a group of editor tabs
 *
 * Similar to VS Code's EditorGroup, handles tab state and operations.
 */

import { makeAutoObservable, reaction, runInAction, type IReactionDisposer } from 'mobx';
import type * as monaco from 'monaco-editor';
import type { Event } from '../../platform/common/events';
import { Emitter } from '../../platform/common/events';
import type { EditorInput } from './EditorInput';

export interface IEditorOpenOptions {
  /**
   * Index where to insert the editor. If not provided, adds to the end or after active tab.
   */
  index?: number;

  /**
   * Whether to pin the tab.
   */
  pinned?: boolean;

  /**
   * Whether to preserve focus.
   */
  preserveFocus?: boolean;

  /**
   * Whether to force opening in a new tab even if already open.
   */
  forceNewTab?: boolean;

  /**
   * Initial line number to reveal when the editor opens.
   */
  lineNumber?: number;

  /**
   * Optional end line for range highlighting.
   */
  lineNumberEnd?: number;
}

export interface IEditorTabState {
  input: EditorInput;
  pinned: boolean;
  viewState?: monaco.editor.ICodeEditorViewState;
  position?: monaco.Position;
  initialLineNumber?: number;
  initialLineNumberEnd?: number;
}

export class EditorGroup {
  private _tabs: IEditorTabState[] = [];
  private _activeIndex = -1;
  private readonly MAX_TABS = 20;

  // Recently closed tabs for "reopen" functionality
  private _recentlyClosed: EditorInput[] = [];
  private readonly MAX_RECENTLY_CLOSED = 10;

  // MRU (Most Recently Used) order: resource strings, most recent first
  private _mruResources: string[] = [];

  // 待处理的延迟 dispose 定时器，用于取消和清理
  private _pendingDisposes = new Map<EditorInput, ReturnType<typeof setTimeout>>();

  // MobX reaction disposer，用于清理 activeInput 监听
  private _reactionDisposer?: IReactionDisposer;

  // Active editor change event
  private readonly _onDidActiveEditorChange = new Emitter<EditorInput | undefined>();
  readonly onDidActiveEditorChange: Event<EditorInput | undefined> =
    this._onDidActiveEditorChange.event;

  constructor() {
    makeAutoObservable(this);

    // 监听 activeInput 的变化并触发事件 + 维护 MRU
    this._reactionDisposer = reaction(
      () => this.activeInput,
      activeInput => {
        this._onDidActiveEditorChange.fire(activeInput);
        if (activeInput?.resource) {
          this.touchMru(activeInput.resource);
        }
      },
    );
  }

  get mruResources(): readonly string[] {
    return this._mruResources;
  }

  private touchMru(resource: string): void {
    const idx = this._mruResources.indexOf(resource);
    if (idx > 0) {
      this._mruResources.splice(idx, 1);
    }
    if (idx !== 0) {
      this._mruResources.unshift(resource);
    }
  }

  get tabs(): IEditorTabState[] {
    return this._tabs;
  }

  get activeTab(): IEditorTabState | undefined {
    return this._tabs[this._activeIndex];
  }

  get activeInput(): EditorInput | undefined {
    return this.activeTab?.input;
  }

  get count(): number {
    return this._tabs.length;
  }

  get isEmpty(): boolean {
    return this._tabs.length === 0;
  }

  /**
   * Open an editor input in this group.
   */
  async openEditor(input: EditorInput, options: IEditorOpenOptions = {}): Promise<EditorInput> {
    // Check if already open
    const existingIndex = this._tabs.findIndex(tab => tab.input.matches(input));
    if (existingIndex >= 0 && !options.forceNewTab) {
      // Already open, just activate it
      runInAction(() => {
        if (!options.preserveFocus) {
          this._activeIndex = existingIndex;
        }
        if (options.pinned !== undefined) {
          this._tabs[existingIndex].pinned = options.pinned;
        }
        // Update line number info to trigger re-positioning and highlighting
        if (options.lineNumber !== undefined) {
          this._tabs[existingIndex].initialLineNumber = options.lineNumber;
          this._tabs[existingIndex].initialLineNumberEnd = options.lineNumberEnd;
        }
      });
      return this._tabs[existingIndex].input;
    }

    // Check MAX_TABS limit
    if (this._tabs.length >= this.MAX_TABS) {
      // Close the oldest unpinned, clean tab
      const oldestUnpinnedIndex = this._tabs.findIndex(tab => !tab.pinned);
      if (oldestUnpinnedIndex >= 0) {
        this.closeEditor(oldestUnpinnedIndex);
      }
    }

    // Determine insertion index
    let insertIndex: number;
    if (options.index !== undefined) {
      insertIndex = Math.max(0, Math.min(options.index, this._tabs.length));
    } else if (this._activeIndex >= 0) {
      // Insert after active tab (VS Code behavior)
      insertIndex = this._activeIndex + 1;
    } else {
      // Append to end
      insertIndex = this._tabs.length;
    }

    // Create new tab state
    const newTabState: IEditorTabState = {
      input,
      pinned: options.pinned ?? false,
      initialLineNumber: options.lineNumber,
      initialLineNumberEnd: options.lineNumberEnd,
    };

    runInAction(() => {
      this._tabs.splice(insertIndex, 0, newTabState);
      if (!options.preserveFocus) {
        this._activeIndex = insertIndex;
      }
    });

    return input;
  }

  /**
   * Close an editor at the given index.
   */
  closeEditor(index: number, _force = false): boolean {
    if (index < 0 || index >= this._tabs.length) {
      return false;
    }

    const tab = this._tabs[index];

    // TODO: Check for unsaved changes if not forcing
    // For now, just close

    runInAction(() => {
      // Add to recently closed (不包含已 dispose 的 input)
      this._recentlyClosed.unshift(tab.input);
      if (this._recentlyClosed.length > this.MAX_RECENTLY_CLOSED) {
        const removed = this._recentlyClosed.pop();
        // Dispose 被移除的 input
        if (removed && !removed.isDisposed) {
          removed.dispose();
        }
      }

      // Remove from MRU
      if (tab.input.resource) {
        const mruIdx = this._mruResources.indexOf(tab.input.resource);
        if (mruIdx >= 0) {
          this._mruResources.splice(mruIdx, 1);
        }
      }

      // Remove from tabs
      this._tabs.splice(index, 1);

      // Update active index
      if (this._activeIndex === index) {
        // Closing active tab, select next or previous
        if (this._tabs.length > 0) {
          this._activeIndex = Math.min(index, this._tabs.length - 1);
        } else {
          this._activeIndex = -1;
        }
      } else if (this._activeIndex > index) {
        // Active tab is after closed tab, adjust index
        this._activeIndex--;
      }
    });

    // 注意：不在这里调用 releaseResources()
    // FileEditorPane unmount 时会自动释放引用计数（精确配对）

    // 立即 dispose input（无需延迟）
    if (!tab.input.isDisposed) {
      tab.input.dispose();
    }

    return true;
  }

  /**
   * Close all editors.
   */
  closeAllEditors(_force = false): boolean {
    // TODO: Check for unsaved changes if not forcing
    runInAction(() => {
      this._tabs = [];
      this._activeIndex = -1;
    });
    return true;
  }

  /**
   * Close all editors except the one at the given index.
   */
  closeOtherEditors(keepIndex: number, _force = false): boolean {
    if (keepIndex < 0 || keepIndex >= this._tabs.length) {
      return false;
    }

    const keepTab = this._tabs[keepIndex];

    runInAction(() => {
      this._tabs = [keepTab];
      this._activeIndex = 0;
    });

    return true;
  }

  /**
   * Close all saved (non-dirty) editors.
   */
  closeSavedEditors(): boolean {
    const savedTabs = this._tabs.filter(tab => !tab.input.isDirty);
    if (savedTabs.length === 0) {
      return true;
    }

    const activeTab = this._tabs[this._activeIndex];
    const remainingTabs = this._tabs.filter(tab => tab.input.isDirty);

    runInAction(() => {
      this._tabs = remainingTabs;
      if (remainingTabs.length === 0) {
        this._activeIndex = -1;
      } else if (activeTab?.input.isDirty) {
        this._activeIndex = remainingTabs.indexOf(activeTab);
      } else {
        this._activeIndex = 0;
      }
    });

    return true;
  }

  /**
   * Set the active editor by index.
   */
  setActiveEditor(index: number): boolean {
    if (index < 0 || index >= this._tabs.length) {
      return false;
    }

    this._activeIndex = index;
    return true;
  }

  /**
   * Set the active editor by input.
   */
  setActiveEditorByInput(input: EditorInput): boolean {
    const index = this._tabs.findIndex(tab => tab.input.matches(input));
    if (index < 0) return false;

    this._activeIndex = index;
    return true;
  }

  /**
   * Reopen the last closed tab.
   */
  async reopenLastClosed(options: IEditorOpenOptions = {}): Promise<EditorInput | undefined> {
    const input = this._recentlyClosed.shift();
    if (!input) return undefined;

    return this.openEditor(input, options);
  }

  /**
   * Move a tab from one index to another.
   */
  moveTab(fromIndex: number, toIndex: number): boolean {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      fromIndex >= this._tabs.length ||
      toIndex < 0 ||
      toIndex >= this._tabs.length
    ) {
      return false;
    }

    runInAction(() => {
      const [tab] = this._tabs.splice(fromIndex, 1);
      this._tabs.splice(toIndex, 0, tab);

      // Update active index
      if (this._activeIndex === fromIndex) {
        this._activeIndex = toIndex;
      } else if (this._activeIndex > fromIndex && this._activeIndex <= toIndex) {
        this._activeIndex--;
      } else if (this._activeIndex < fromIndex && this._activeIndex >= toIndex) {
        this._activeIndex++;
      }
    });

    return true;
  }

  /**
   * Pin/unpin a tab.
   */
  setPinned(index: number, pinned: boolean): boolean {
    if (index < 0 || index >= this._tabs.length) {
      return false;
    }

    this._tabs[index].pinned = pinned;
    return true;
  }

  /**
   * Update view state for a tab.
   */
  updateViewState(input: EditorInput, viewState: monaco.editor.ICodeEditorViewState): void {
    const tab = this._tabs.find(t => t.input.matches(input));
    if (tab) {
      tab.viewState = viewState;
    }
  }

  /**
   * Update cursor position for a tab.
   */
  updatePosition(input: EditorInput, position: monaco.Position): void {
    const tab = this._tabs.find(t => t.input.matches(input));
    if (tab) {
      tab.position = position;
    }
  }

  /**
   * 替换编辑器 input，保留位置、pinned 状态和 viewState
   * 用于文件重命名场景
   */
  replaceEditor(oldInput: EditorInput, newInput: EditorInput): boolean {
    const index = this._tabs.findIndex(tab => tab.input.matches(oldInput));
    if (index < 0) {
      return false;
    }

    const tab = this._tabs[index];

    runInAction(() => {
      // 保留原有状态，替换 input
      this._tabs[index] = {
        input: newInput,
        pinned: tab.pinned,
        viewState: tab.viewState,
        position: tab.position,
        initialLineNumber: tab.initialLineNumber,
        initialLineNumberEnd: tab.initialLineNumberEnd,
      };
    });

    // 延迟 dispose 旧 input
    const existingTimer = this._pendingDisposes.get(oldInput);
    if (existingTimer) {
      clearTimeout(existingTimer);
      this._pendingDisposes.delete(oldInput);
    }

    const timer = setTimeout(() => {
      this._pendingDisposes.delete(oldInput);
      if (!oldInput.isDisposed) {
        oldInput.dispose();
      }
    }, 0);
    this._pendingDisposes.set(oldInput, timer);

    return true;
  }

  /**
   * 根据 resource 查找编辑器索引
   */
  findEditorIndexByResource(resource: string): number {
    return this._tabs.findIndex(tab => tab.input.resource === resource);
  }

  /**
   * 检查 resource 是否匹配或是其子路径
   */
  isResourceOrChild(tabResource: string, targetResource: string): boolean {
    // 精确匹配
    if (tabResource === targetResource) {
      return true;
    }
    // 子路径匹配（文件夹重命名场景）
    if (tabResource.startsWith(`${targetResource}/`)) {
      return true;
    }
    return false;
  }

  /**
   * Clear all editors and reset state.
   */
  clear(): void {
    // 取消所有待处理的延迟 dispose
    for (const timer of this._pendingDisposes.values()) {
      clearTimeout(timer);
    }
    this._pendingDisposes.clear();

    // dispose 所有当前 tabs 中的 input
    for (const tab of this._tabs) {
      if (!tab.input.isDisposed) {
        tab.input.dispose();
      }
    }

    // dispose 所有 recentlyClosed 中的 input
    for (const input of this._recentlyClosed) {
      if (!input.isDisposed) {
        input.dispose();
      }
    }

    runInAction(() => {
      this._tabs = [];
      this._activeIndex = -1;
      this._recentlyClosed = [];
      this._mruResources = [];
    });

    // Dispose MobX reaction
    this._reactionDisposer?.();

    // Dispose event emitter
    this._onDidActiveEditorChange.dispose();
  }

  /**
   * Clear initial line number to prevent re-highlighting on tab switch
   */
  clearInitialLineNumber(input: EditorInput): void {
    const tabIndex = this._tabs.findIndex(tab => tab.input.matches(input));
    if (tabIndex >= 0) {
      runInAction(() => {
        this._tabs[tabIndex].initialLineNumber = undefined;
        this._tabs[tabIndex].initialLineNumberEnd = undefined;
      });
    }
  }
}
