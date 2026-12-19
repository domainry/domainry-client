import type {
  ChangesEditorTab,
  DiffEditorTab,
  EditorTab as EditorTabType,
  FileEditorTab,
  MarkdownPreviewTab,
  PdfViewerTab,
  PlanTab,
} from '@verdent/shared';
import { makeAutoObservable, observable } from 'mobx';
import * as monaco from 'monaco-editor';
import type { TabContext } from '../components/FileEditor/registry';
import { tabRegistry } from '../components/FileEditor/registry';

import { tabTypeRegistry } from '../services/TabTypeRegistry';

export type {
  ChangesEditorTab,
  DiffEditorTab,
  FileEditorTab,
  MarkdownPreviewTab,
  PdfViewerTab,
  PlanTab,
};

export type EditorTab = EditorTabType;

export class EditorTabModel {
  tabs: EditorTab[] = [];
  activeTabId: string | null = null;
  private readonly MAX_TABS = 20; // 限制最大标签数
  private tempMarkdownPreviewCounter = 0; // 临时 markdown preview 标签计数器

  constructor() {
    makeAutoObservable(this, {
      tabs: observable.ref,
      activeTabId: observable,
    });
  }

  get activeTab(): EditorTab | null {
    return this.tabs.find(tab => tab.id === this.activeTabId) || null;
  }

  get hasUnsavedChanges(): boolean {
    return this.tabs.some(tab => tab.type === 'file' && tab.isDirty);
  }

  get dirtyTabs(): FileEditorTab[] {
    return this.tabs.filter((tab): tab is FileEditorTab => tab.type === 'file' && tab.isDirty);
  }

  /**
   * 通用的标签打开逻辑，处理去重、限制和插入
   * @param tabId 标签唯一标识
   * @param onDuplicateFound 发现重复时的处理函数，返回 tab 则直接返回，返回 undefined 则继续创建新标签
   * @param createTab 创建新标签的函数
   * @param cleanupPredicate 清理旧标签的判断条件（默认：非脏的 file 标签）
   */
  private async openTabWithDeduplication<T extends EditorTab>(
    tabId: string,
    onDuplicateFound: (existingTab: EditorTab) => T | undefined,
    createTab: () => Promise<T>,
    cleanupPredicate?: (tab: EditorTab) => boolean,
  ): Promise<T> {
    // 检查是否已经打开
    const existingTab = this.tabs.find(tab => tab.id === tabId);
    if (existingTab) {
      const result = onDuplicateFound(existingTab);
      if (result) {
        this.activeTabId = tabId;
        return result;
      }
    }

    // 如果达到最大标签数，关闭最老的非脏标签
    if (this.tabs.length >= this.MAX_TABS) {
      const predicate =
        cleanupPredicate ?? ((tab: EditorTab) => tab.type === 'file' && !tab.isDirty);
      const oldestCleanTab = this.tabs.find(predicate);
      if (oldestCleanTab) {
        this.closeTab(oldestCleanTab.id);
      }
    }

    // 创建新标签
    const newTab = await createTab();

    // 插入到当前活动标签的右侧（VSCode 行为），若无活动标签则追加到末尾
    const activeIndex = this.tabs.findIndex(t => t.id === this.activeTabId);
    if (activeIndex >= 0) {
      const nextIndex = Math.min(activeIndex + 1, this.tabs.length);
      const newTabs = [...this.tabs];
      newTabs.splice(nextIndex, 0, newTab);
      this.tabs = newTabs;
    } else {
      this.tabs = [...this.tabs, newTab];
    }
    this.activeTabId = tabId;

    return newTab;
  }

  async openFile(
    filePath: string,
    content: string | undefined,
    context: TabContext,
  ): Promise<FileEditorTab | PdfViewerTab> {
    const tabType = tabTypeRegistry.getTabTypeForFile(filePath);
    const tabId = tabRegistry.getId(tabType, { path: filePath });

    return this.openTabWithDeduplication(
      tabId,
      existingTab => {
        // 已打开则直接返回
        if (existingTab.type === 'file' || existingTab.type === 'pdf') {
          return existingTab;
        }
        return undefined;
      },
      async () => {
        // 创建新标签 - 类型安全，根据 tabType 分支
        if (tabType === 'pdf') {
          return await tabRegistry.createTab('pdf', { path: filePath }, context);
        } else {
          return await tabRegistry.createTab('file', { path: filePath, content }, context);
        }
      },
    );
  }

  focusFileTab(filePath: string): FileEditorTab | undefined {
    const tab = this.tabs.find(
      (candidate): candidate is FileEditorTab =>
        candidate.type === 'file' && candidate.filePath === filePath,
    );
    if (!tab) return undefined;

    this.switchTab(tab.id);
    return tab;
  }

  async openDiff(filePath: string, staged: boolean, context: TabContext): Promise<DiffEditorTab> {
    const tabId = tabRegistry.getId('diff', { path: filePath, staged });

    return this.openTabWithDeduplication(
      tabId,
      existingTab => {
        // 已打开则直接返回
        if (existingTab.type === 'diff') {
          return existingTab;
        }
        return undefined;
      },
      () => tabRegistry.createTab('diff', { path: filePath, staged }, context),
      // diff 标签和非脏 file 标签都可以被清理
      tab => tab.type === 'diff' || (tab.type === 'file' && !tab.isDirty),
    );
  }

  async openChanges(
    sessionId: string,
    context: TabContext,
    fromCheckpointId?: string,
    toCheckpointId?: string,
    targetFile?: string,
    targetLine?: number,
    displayName?: string,
    targetLineEnd?: number,
  ): Promise<ChangesEditorTab> {
    const params = {
      sessionId,
      fromCheckpointId,
      toCheckpointId,
      targetFile,
      targetLine,
      targetLineEnd,
      displayName,
    };
    const tabId = tabRegistry.getId('changes', params);

    return this.openTabWithDeduplication(
      tabId,
      existingTab => {
        if (existingTab.type === 'changes') {
          // 更新目标文件和行号（即使标签已存在，也要更新定位）
          this.tabs = this.tabs.map(t =>
            t.id === tabId && t.type === 'changes'
              ? {
                  ...t,
                  targetFile,
                  targetLine,
                  targetLineEnd,
                }
              : t,
          );
          const updatedTab = this.tabs.find(t => t.id === tabId);
          if (updatedTab && updatedTab.type === 'changes') {
            return updatedTab;
          }
        }
        return undefined;
      },
      () => tabRegistry.createTab('changes', params, context),
      // changes/diff 标签和非脏 file 标签都可以被清理
      tab => tab.type === 'changes' || tab.type === 'diff' || (tab.type === 'file' && !tab.isDirty),
    );
  }

  async openCommitDiff(
    projectId: number,
    commitHash: string,
    commitMessage: string,
    context: TabContext,
  ): Promise<ChangesEditorTab> {
    const params = { projectId, commitHash, commitMessage };
    const tabId = tabRegistry.getId('changes', params);

    return this.openTabWithDeduplication(
      tabId,
      existingTab => {
        // 已打开则直接返回
        if (existingTab.type === 'changes') {
          return existingTab;
        }
        return undefined;
      },
      () => tabRegistry.createTab('changes', params, context),
      // changes/diff 标签和非脏 file 标签都可以被清理
      tab => tab.type === 'changes' || tab.type === 'diff' || (tab.type === 'file' && !tab.isDirty),
    );
  }

  closeTab(tabId: string, force = false): true | undefined {
    const tab = this.tabs.find(t => t.id === tabId);
    if (!tab) return;

    // 如果有未保存的修改且不是强制关闭，返回 false 让调用者处理
    if (tab.type === 'file' && tab.isDirty && !force) {
      return;
    }

    // 记录关闭前索引，用于选择相邻标签
    const closingIndex = this.tabs.findIndex(t => t.id === tabId);
    this.tabs = this.tabs.filter(t => t.id !== tabId);

    // 如果关闭的是活动标签，切换到相邻标签（优先右侧，否则左侧）
    if (this.activeTabId === tabId) {
      if (this.tabs.length > 0) {
        const nextIndex = closingIndex < this.tabs.length ? closingIndex : this.tabs.length - 1;
        const nextTab = this.tabs[nextIndex];
        this.activeTabId = nextTab.id;
      } else {
        this.activeTabId = null;
      }
    }

    if (this.activeTabId === null) {
      return true;
    }
  }

  closeAllTabs(force = false): boolean {
    if (!force && this.hasUnsavedChanges) {
      return false;
    }

    this.tabs = [];
    this.activeTabId = null;
    return true;
  }

  closeOtherTabs(keepTabId: string, force = false): boolean {
    const keepTab = this.tabs.find(t => t.id === keepTabId);
    if (!keepTab) return false;

    const otherDirtyTabs = this.tabs.filter(
      t => t.id !== keepTabId && t.type === 'file' && t.isDirty,
    );
    if (!force && otherDirtyTabs.length > 0) {
      return false;
    }

    this.tabs = [keepTab];
    this.activeTabId = keepTabId;
    return true;
  }

  switchTab(tabId: string): boolean {
    const tab = this.tabs.find(t => t.id === tabId);
    if (!tab) return false;

    this.activeTabId = tabId;
    return true;
  }

  updateTabContent(tabId: string, content: string): void {
    const tab = this.tabs.find(t => t.id === tabId);
    if (!tab || tab.type !== 'file') return;

    const isDirty = content !== tab.originalContent;
    // 替换标签对象以便响应式系统检测到引用更新
    this.tabs = this.tabs.map(t =>
      t.id === tabId && t.type === 'file'
        ? {
            ...t,
            content,
            isDirty,
            isUnavailable: false,
          }
        : t,
    );
  }

  saveTab(tabId: string): void {
    const tab = this.tabs.find(t => t.id === tabId);
    if (!tab || tab.type !== 'file') return;

    this.tabs = this.tabs.map(t =>
      t.id === tabId && t.type === 'file'
        ? {
            ...t,
            originalContent: t.content,
            isDirty: false,
          }
        : t,
    );
  }

  updateTabViewState(tabId: string, viewState: monaco.editor.ICodeEditorViewState): void {
    const tab = this.tabs.find(t => t.id === tabId);
    if (!tab || tab.type !== 'file') return;

    this.tabs = this.tabs.map(t =>
      t.id === tabId && t.type === 'file'
        ? {
            ...t,
            viewState,
          }
        : t,
    );
    // 视图状态变化不需要立即持久化
  }

  markTabUnavailable(tabId: string): void {
    const tab = this.tabs.find(t => t.id === tabId);
    if (!tab || tab.type !== 'file') return;

    this.tabs = this.tabs.map(t =>
      t.id === tabId && t.type === 'file'
        ? {
            ...t,
            isUnavailable: true,
          }
        : t,
    );
  }

  updateTabPosition(tabId: string, position: monaco.Position): void {
    const tab = this.tabs.find(t => t.id === tabId);
    if (!tab || tab.type !== 'file') return;

    this.tabs = this.tabs.map(t =>
      t.id === tabId && t.type === 'file'
        ? {
            ...t,
            position,
          }
        : t,
    );
    // 光标位置变化不需要立即持久化
  }

  reorderTabs(fromIndex: number, toIndex: number): void {
    if (fromIndex === toIndex || fromIndex < 0 || fromIndex >= this.tabs.length) return;
    if (toIndex < 0 || toIndex >= this.tabs.length) return;

    const reorderedTabs = [...this.tabs];
    const [movedTab] = reorderedTabs.splice(fromIndex, 1);
    reorderedTabs.splice(toIndex, 0, movedTab);

    this.tabs = reorderedTabs;
  }

  moveTab(activeId: string, overId: string): void {
    const activeIndex = this.tabs.findIndex(tab => tab.id === activeId);
    const overIndex = this.tabs.findIndex(tab => tab.id === overId);

    if (activeIndex !== -1 && overIndex !== -1) {
      this.reorderTabs(activeIndex, overIndex);
    }
  }

  async openMarkdownPreview(params: {
    filePath?: string;
    content?: string;
    displayName?: string;
    context: TabContext;
  }): Promise<MarkdownPreviewTab> {
    let tabId: string;
    let createParams: { path: string } | { content?: string; tempId: number; displayName?: string };

    if (params.filePath) {
      tabId = tabRegistry.getId('markdown-preview', { path: params.filePath });
      createParams = { path: params.filePath };
    } else {
      this.tempMarkdownPreviewCounter++;
      createParams = {
        content: params.content,
        tempId: this.tempMarkdownPreviewCounter,
        displayName: params.displayName,
      };
      tabId = tabRegistry.getId('markdown-preview', createParams);
    }

    return this.openTabWithDeduplication(
      tabId,
      existingTab => {
        if (existingTab.type === 'markdown-preview') return existingTab;
        return undefined;
      },
      () => tabRegistry.createTab('markdown-preview', createParams, params.context),
      tab =>
        tab.type === 'markdown-preview' ||
        tab.type === 'changes' ||
        tab.type === 'diff' ||
        (tab.type === 'file' && !tab.isDirty),
    );
  }

  async openPlan(params: {
    toolReqId: string;
    sessionId: string;
    markdown: string;
    editable: boolean;
    title?: string;
    context: TabContext;
  }): Promise<PlanTab> {
    const createParams = {
      toolReqId: params.toolReqId,
      sessionId: params.sessionId,
      markdown: params.markdown,
      editable: params.editable,
      title: params.title,
    };
    const tabId = tabRegistry.getId('plan', createParams);

    return this.openTabWithDeduplication(
      tabId,
      existingTab => {
        if (existingTab.type === 'plan') {
          // Update editable state if needed
          if (existingTab.editable !== params.editable) {
            this.tabs = this.tabs.map(t =>
              t.id === tabId && t.type === 'plan' ? { ...t, editable: params.editable } : t,
            );
            const updatedTab = this.tabs.find(t => t.id === tabId);
            if (updatedTab && updatedTab.type === 'plan') {
              return updatedTab;
            }
          }
          return existingTab;
        }
        return undefined;
      },
      () => tabRegistry.createTab('plan', createParams, params.context),
      tab =>
        tab.type === 'plan' ||
        tab.type === 'markdown-preview' ||
        tab.type === 'changes' ||
        tab.type === 'diff' ||
        (tab.type === 'file' && !tab.isDirty),
    );
  }
}
