/**
 * ConflictMarkerService - 管理冲突状态和解决
 *
 * 职责:
 * - 解析和追踪冲突区域
 * - 处理冲突解决操作
 * - 协调装饰控制器
 * - 提供冲突间导航
 * - 编辑器与 Model 双向同步
 * - Compare 视图打开
 */

import { reaction, type IReactionDisposer } from 'mobx';
import * as monaco from 'monaco-editor';

import { DiffEditorInput } from '../DiffEditorInput';
import type { EditorService } from '../EditorService';
import { FileEditorInput } from '../FileEditorInput';
import type { TextEditorModel } from '../TextEditorModel';
import { ConflictDecorationController } from './ConflictDecorationController';
import { ConflictParser } from './ConflictParser';
import type { ConflictAction, ConflictRegion } from './types';

export interface ConflictMarkerServiceOptions {
  filePath: string;
  model: TextEditorModel;
  editorService: EditorService;
}

export class ConflictMarkerService {
  private editor: monaco.editor.IStandaloneCodeEditor;
  private decorationController: ConflictDecorationController;
  private conflicts: ConflictRegion[] = [];
  private currentConflictIndex = 0;
  private currentConflictId: string | null = null;
  private disposables: monaco.IDisposable[] = [];
  private reactionDisposers: IReactionDisposer[] = [];
  private onIndexChangeCallback?: (index: number, total: number) => void;

  // 新增：用于同步的成员
  private model: TextEditorModel | null = null;
  private editorService: EditorService | null = null;
  private filePath = '';
  private isSyncing = false;

  constructor(editor: monaco.editor.IStandaloneCodeEditor) {
    this.editor = editor;
    this.decorationController = new ConflictDecorationController(editor);
  }

  /**
   * 初始化服务：解析冲突、设置装饰器和同步
   */
  initialize(options: ConflictMarkerServiceOptions): void {
    this.filePath = options.filePath;
    this.model = options.model;
    this.editorService = options.editorService;

    this.parseConflicts();
    this.updateDecorations();
    this.setupEditorToModelSync();
    this.setupModelToEditorSync();
  }

  /**
   * 跳转到第一个未解决冲突（供外部调用，用于首次打开时的自动跳转）
   */
  revealFirstConflict(): void {
    const unresolvedConflicts = this.conflicts.filter(c => !c.resolved);
    if (unresolvedConflicts.length > 0) {
      this.currentConflictIndex = 0;
      this.revealConflict(unresolvedConflicts[0]);
    }
  }

  /**
   * 设置编辑器内容变化时同步到 Model
   */
  private setupEditorToModelSync(): void {
    const disposable = this.editor.onDidChangeModelContent(() => {
      // 重新解析冲突
      this.parseConflicts();
      this.updateDecorations();

      // 通知索引变化
      this.notifyIndexChange();

      // 同步内容到 model（用于 dirty 状态和保存）
      const monacoModel = this.editor.getModel();
      if (!monacoModel || !this.model || this.isSyncing) return;

      const newContent = monacoModel.getValue();
      this.model.updateContent(newContent);
    });
    this.disposables.push(disposable);
  }

  /**
   * 设置 Model 变化时同步到编辑器（外部变更，如 AI Agent）
   */
  private setupModelToEditorSync(): void {
    if (!this.model) return;

    const model = this.model;
    const dispose = reaction(
      () => model.versionId,
      () => {
        const monacoModel = this.editor.getModel();
        if (!monacoModel) return;

        const currentContent = monacoModel.getValue();
        const newContent = model.content;

        // 仅当内容不同且不在同步过程中时更新
        if (currentContent !== newContent && !this.isSyncing) {
          this.isSyncing = true;

          // 使用 executeEdits 而非 setValue 以保留撤销栈
          const fullRange = monacoModel.getFullModelRange();
          this.editor.pushUndoStop();
          this.editor.executeEdits('external-sync', [
            {
              range: fullRange,
              text: newContent,
            },
          ]);
          this.editor.pushUndoStop();

          this.isSyncing = false;

          // 手动更新冲突数量（因为 isSyncing 阻止了 onDidChangeModelContent 的同步逻辑）
          this.notifyIndexChange();
        }
      },
    );
    this.reactionDisposers.push(dispose);
  }

  /**
   * 打开 Compare 视图
   */
  async openCompare(conflict: ConflictRegion): Promise<void> {
    if (!this.editorService) return;

    const monacoModel = this.editor.getModel();
    if (!monacoModel) return;

    const fullContent = monacoModel.getValue();

    // 生成全文件内容：所有冲突分别解决为 current/incoming
    const currentVersionContent = ConflictParser.resolveAllAsCurrent(fullContent);
    const incomingVersionContent = ConflictParser.resolveAllAsIncoming(fullContent);

    // 计算行偏移：统计此冲突前移除了多少标记行
    // 每个冲突移除：1 起始标记 + 1 分隔符 + 1 结束标记 = 3 行
    // 加上移除的 "对方" 内容行
    const allConflicts = ConflictParser.parse(fullContent);
    let lineOffset = 0;
    for (const c of allConflicts) {
      if (c.fullRange.startLine >= conflict.fullRange.startLine) break;
      const markerLines = 3;
      const incomingLines = c.incomingContent.split('\n').length;
      lineOffset += markerLines + incomingLines;
    }
    const targetLine = conflict.fullRange.startLine - lineOffset;

    const original = new FileEditorInput({
      filePath: this.filePath,
      workingDir: this.editorService.workingDir,
      projectId: this.editorService.projectId,
      content: currentVersionContent,
      readonly: true,
      uniqueId: `conflict-current-full`,
    });

    const modified = new FileEditorInput({
      filePath: this.filePath,
      workingDir: this.editorService.workingDir,
      projectId: this.editorService.projectId,
      content: incomingVersionContent,
      readonly: true,
      uniqueId: `conflict-incoming-full`,
    });

    const label = `Conflict: ${conflict.currentLabel} ↔ ${conflict.incomingLabel}`;
    const diffInput = new DiffEditorInput(label, undefined, original, modified);

    const group = this.editorService.getOrCreateGroup('default');

    const existingTab = group.tabs.find(tab => tab.input.matches(diffInput));

    await group.openEditor(diffInput, { pinned: false, lineNumber: targetLine });
  }

  /**
   * 获取所有冲突区域
   */
  getConflicts(): ConflictRegion[] {
    return this.conflicts;
  }

  /**
   * 获取未解决冲突数量
   */
  getUnresolvedCount(): number {
    return this.conflicts.filter(c => !c.resolved).length;
  }

  /**
   * 检查是否所有冲突都已解决
   */
  isAllResolved(): boolean {
    return this.conflicts.length === 0 || this.conflicts.every(c => c.resolved);
  }

  /**
   * 获取当前冲突索引（1-based）
   */
  getCurrentConflictIndex(): number {
    const unresolvedCount = this.getUnresolvedCount();
    if (unresolvedCount === 0) return 0;
    return Math.min(this.currentConflictIndex + 1, unresolvedCount);
  }

  /**
   * 注册索引变化回调
   */
  onIndexChange(callback: (index: number, total: number) => void): void {
    this.onIndexChangeCallback = callback;
  }

  /**
   * 通知索引变化给监听器
   */
  private notifyIndexChange(): void {
    if (this.onIndexChangeCallback) {
      const total = this.getUnresolvedCount();
      const index = this.getCurrentConflictIndex();
      this.onIndexChangeCallback(index, total);
    }
  }

  /**
   * 使用指定操作解决冲突
   */
  resolveConflict(id: string, action: ConflictAction): void {
    const conflict = this.conflicts.find(c => c.id === id);
    if (!conflict || conflict.resolved) return;

    const model = this.editor.getModel();
    if (!model) return;

    let newContent: string;
    const eol = model.getEOL();

    switch (action) {
      case 'accept-current':
        newContent = conflict.currentContent;
        break;
      case 'accept-incoming':
        newContent = conflict.incomingContent;
        break;
      case 'accept-both':
        newContent = conflict.currentContent + eol + conflict.incomingContent;
        break;
    }

    if (newContent && !newContent.endsWith(eol)) {
      newContent += eol;
    }

    const range = new monaco.Range(
      conflict.fullRange.startLine,
      1,
      conflict.fullRange.endLine + 1,
      1,
    );

    this.editor.pushUndoStop();
    this.editor.executeEdits('conflict-resolve', [
      {
        range,
        text: newContent,
      },
    ]);
    this.editor.pushUndoStop();

    this.editor.focus();
    this.editor.setPosition({
      lineNumber: conflict.fullRange.startLine,
      column: 1,
    });
  }

  /**
   * 导航到下一个未解决冲突
   */
  goToNextConflict(): void {
    const unresolvedConflicts = this.conflicts.filter(c => !c.resolved);
    if (unresolvedConflicts.length === 0) return;

    this.currentConflictIndex = (this.currentConflictIndex + 1) % unresolvedConflicts.length;
    this.revealConflict(unresolvedConflicts[this.currentConflictIndex]);
    this.notifyIndexChange();
  }

  /**
   * 导航到上一个未解决冲突
   */
  goToPreviousConflict(): void {
    const unresolvedConflicts = this.conflicts.filter(c => !c.resolved);
    if (unresolvedConflicts.length === 0) return;

    this.currentConflictIndex =
      (this.currentConflictIndex - 1 + unresolvedConflicts.length) % unresolvedConflicts.length;
    this.revealConflict(unresolvedConflicts[this.currentConflictIndex]);
    this.notifyIndexChange();
  }

  /**
   * 滚动到并高亮指定冲突
   */
  private revealConflict(conflict: ConflictRegion): void {
    this.currentConflictId = conflict.id;
    this.editor.revealLineInCenter(conflict.fullRange.startLine);
    this.editor.setPosition({
      lineNumber: conflict.fullRange.startLine,
      column: 1,
    });
    this.updateDecorations();
    this.decorationController.highlightConflict(conflict.id);
  }

  /**
   * 从当前编辑器内容解析冲突
   */
  private parseConflicts(): void {
    const model = this.editor.getModel();
    if (!model) {
      this.conflicts = [];
      return;
    }

    this.conflicts = ConflictParser.parse(model.getValue());
  }

  /**
   * 更新装饰器和 view zones
   */
  private updateDecorations(): void {
    this.decorationController.updateDecorations(this.conflicts);
    this.decorationController.updateViewZones(
      this.conflicts,
      (id, action) => {
        this.resolveConflict(id, action);
      },
      (conflict: ConflictRegion) => {
        void this.openCompare(conflict);
      },
      this.currentConflictId,
    );
  }

  /**
   * 清理资源
   */
  dispose(): void {
    for (const disposable of this.disposables) {
      disposable.dispose();
    }
    this.disposables = [];

    for (const dispose of this.reactionDisposers) {
      dispose();
    }
    this.reactionDisposers = [];

    this.decorationController.dispose();
    this.conflicts = [];
    this.model = null;
    this.editorService = null;
  }
}
