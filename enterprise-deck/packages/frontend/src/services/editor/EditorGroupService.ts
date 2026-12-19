/**
 * EditorGroupService - Service for editor group operations
 *
 * Handles business logic like saving files.
 * Dynamically gets EditorGroup from EditorService.
 *
 * 注意：此服务不使用 @Injectable 装饰器，而是在 WorkspaceEditorProvider 中手动创建实例
 */

import { BaseService } from '@verdent/service-store-sdk';
import type { EditorService } from './EditorService';
import type { EditorGroup } from './EditorGroup';
import type { EditorInput } from './EditorInput';
import { FileEditorInput } from './FileEditorInput';
import { SideBySideEditorInput } from './SideBySideEditorInput';
import { ChangesEditorInput } from './ChangesEditorInput';
import { CsvEditorInput } from './CsvEditorInput';
import { CsvEditorModel } from './CsvEditorModel';
import { XlsxEditorInput } from './XlsxEditorInput';
import { XlsxEditorModel } from './XlsxEditorModel';
import { EditorGroupStore } from '../../models/editor/EditorGroupStore';
import type { FileWatcherService } from './FileWatcherService';
import { diffViewerPersistenceService } from '../diffViewer';
import type { IFileService, IFileOperationEvent } from '../../platform/common/files';
import { FileOperation } from '../../platform/common/files';
import type { IDisposable } from '../../platform/common/events';
import { getRelativePath, toPosixPath, basename } from '../../platform/common/path';
import { URI } from '../../platform/common/uri';
import { normalizePathForComparison } from '../../utils/filePath';
import { TextEditorModel, SaveConflictResolution, type SaveConflictError } from './TextEditorModel';

export class EditorGroupService extends BaseService {
  private readonly saveHandlers = new Map<EditorInput, () => Promise<void>>();
  // 待处理的 DiffViewer 持久化清理定时器，用于在 dispose 时清理
  private _pendingClearStateTimers = new Map<string, ReturnType<typeof setTimeout>>();
  // 文件操作事件订阅
  private _fileOperationSubscription?: IDisposable;

  constructor(
    private editorService: EditorService,
    private store: EditorGroupStore,
  ) {
    super();
  }

  /**
   * Set the FileWatcherService instance
   * Called after both services are created to avoid circular dependency
   */
  setFileWatcherService(service: FileWatcherService): void {
    void service;
  }

  /**
   * 订阅 FileService 的文件操作事件
   * 用于响应文件重命名和删除操作，同步更新编辑器标签页
   */
  subscribeToFileOperations(fileService: IFileService): void {
    if (this._fileOperationSubscription) {
      return;
    }

    this._fileOperationSubscription = fileService.onDidRunOperation(e => {
      this.onDidRunFileOperation(e);
    });
  }

  /**
   * 处理文件操作事件
   */
  private onDidRunFileOperation(e: IFileOperationEvent): void {
    // 处理文件移动/重命名
    if (e.operation === FileOperation.MOVE && e.target) {
      this.handleMovedFile(e.resource, e.target);
    }

    // 处理文件删除（仅内部删除，外部删除由 FileWatcherService 处理）
    if (e.operation === FileOperation.DELETE) {
      this.handleDeletedFile(e.resource);
    }
  }

  /**
   * 处理文件移动/重命名
   * 遍历所有编辑器组，更新匹配的编辑器 input
   */
  private handleMovedFile(source: URI, target: URI): void {
    const workingDir = this.editorService.workingDir;
    const workingDirUri = URI.file(workingDir);

    // 计算源路径和目标路径的相对路径
    const sourceRelative = this.toRelativePath(source, workingDirUri);
    const targetRelative = this.toRelativePath(target, workingDirUri);

    if (!sourceRelative || !targetRelative) {
      return;
    }

    // 遍历所有编辑器组
    const group = this.editorService.getGroup('default');
    if (!group) {
      return;
    }

    // 收集需要替换的编辑器（避免在遍历过程中修改）
    const replacements: Array<{ oldInput: FileEditorInput; newFilePath: string }> = [];

    // 规范化路径用于比较（自动处理 Windows 大小写不敏感）
    const sourceNormalized = normalizePathForComparison(sourceRelative);
    const targetNormalized = normalizePathForComparison(targetRelative);

    for (const tab of group.tabs) {
      const input = tab.input;

      // 只处理 FileEditorInput（不处理 Git 虚拟文档）
      if (!(input instanceof FileEditorInput) || input.gitRef) {
        continue;
      }

      const inputFilePath = input.filePath;
      const inputPathNormalized = normalizePathForComparison(inputFilePath);

      // 精确匹配：文件本身被重命名
      if (inputPathNormalized === sourceNormalized) {
        replacements.push({ oldInput: input, newFilePath: targetRelative });
        continue;
      }

      // 子路径匹配：文件夹被重命名，其下的文件路径需要更新
      if (inputPathNormalized.startsWith(`${sourceNormalized}/`)) {
        const newFilePath = targetRelative + inputFilePath.slice(sourceRelative.length);
        replacements.push({ oldInput: input, newFilePath });
      }
    }

    // 执行替换
    for (const { oldInput, newFilePath } of replacements) {
      const newInput = oldInput.rename(newFilePath);
      group.replaceEditor(oldInput, newInput);
    }
  }

  /**
   * 处理文件删除（内部删除）
   * 遍历所有编辑器组，关闭匹配的编辑器
   */
  private handleDeletedFile(resource: URI): void {
    const workingDir = this.editorService.workingDir;
    const workingDirUri = URI.file(workingDir);

    const deletedRelative = this.toRelativePath(resource, workingDirUri);
    if (!deletedRelative) {
      return;
    }

    const group = this.editorService.getGroup('default');
    if (!group) {
      return;
    }

    // 收集需要关闭的编辑器索引（从后往前关闭，避免索引偏移）
    const indicesToClose: number[] = [];

    for (let i = 0; i < group.tabs.length; i++) {
      const input = group.tabs[i].input;

      // 只处理 FileEditorInput（不处理 Git 虚拟文档）
      if (!(input instanceof FileEditorInput) || input.gitRef) {
        continue;
      }

      const inputFilePath = input.filePath;

      // 精确匹配或子路径匹配
      if (inputFilePath === deletedRelative || inputFilePath.startsWith(`${deletedRelative}/`)) {
        indicesToClose.push(i);
      }
    }

    // 从后往前关闭，避免索引偏移问题
    for (let i = indicesToClose.length - 1; i >= 0; i--) {
      const index = indicesToClose[i];
      const tab = group.tabs[index];
      if (tab) {
        this.onEditorClosed(tab.input);
      }
      group.closeEditor(index, true);
    }
  }

  /**
   * 将 URI 转换为相对于工作目录的路径
   */
  private toRelativePath(uri: URI, workingDirUri: URI): string | undefined {
    const relative = getRelativePath(workingDirUri, uri);
    if (!relative) {
      return undefined;
    }
    // 规范化为 POSIX 格式：
    // 1. 统一转换反斜杠为正斜杠
    // 2. 移除开头的斜杠
    // 3. 确保结果一致性（Windows 和 Unix 都使用 /）
    const normalized = toPosixPath(relative).replace(/^\/+/, '');
    // 额外保障：再次移除可能残留的反斜杠（双重保险）
    return normalized.replace(/\\/g, '/');
  }

  /**
   * Get EditorGroup by ID
   */
  private getGroup(groupId = 'default'): EditorGroup {
    const group = this.editorService.getGroup(groupId);
    if (!group) {
      throw new Error(`EditorGroup "${groupId}" not found`);
    }
    return group;
  }

  /**
   * Save a specific file
   */
  async saveFile(index: number, groupId = 'default', force = false): Promise<void> {
    const group = this.getGroup(groupId);
    const tab = group.tabs[index];
    if (!tab) return;

    let input = tab.input;

    // 如果是 SideBySideEditorInput，保存 primary 侧
    if (input instanceof SideBySideEditorInput) {
      input = input.primary;
    }

    const saveHandler = this.saveHandlers.get(input);
    if (saveHandler) {
      await saveHandler();
      return;
    }

    if (
      !(input instanceof FileEditorInput || input instanceof CsvEditorInput || input instanceof XlsxEditorInput)
    ) {
      return;
    }

    await this.saveInput(input, groupId, force);
  }

  registerSaveHandler(input: EditorInput, handler: () => Promise<void>): void {
    this.saveHandlers.set(input, handler);
  }

  unregisterSaveHandler(input: EditorInput): void {
    this.saveHandlers.delete(input);
  }

  async saveInputDirect(
    input: FileEditorInput | CsvEditorInput | XlsxEditorInput,
    groupId = 'default',
    force = false,
  ): Promise<void> {
    await this.saveInput(input, groupId, force);
  }

  async saveFileByInput(resource: string, groupId = 'default'): Promise<void> {
    const group = this.getGroup(groupId);

    // 查找匹配的 tab
    const tabState = group.tabs.find(tab => {
      let input = tab.input;

      // 如果是 SideBySideEditorInput，检查 primary 的 resource
      if (input instanceof SideBySideEditorInput) {
        input = input.primary;
      }

      return input.resource === resource;
    });

    if (!tabState) return;

    // 获取实际的 input
    let input = tabState.input;
    if (input instanceof SideBySideEditorInput) {
      input = input.primary;
    }

    if (
      !(input instanceof FileEditorInput || input instanceof CsvEditorInput || input instanceof XlsxEditorInput)
    ) {
      return;
    }

    await this.saveInput(input, groupId);
  }

  private async saveInput(
    input: FileEditorInput | CsvEditorInput | XlsxEditorInput,
    groupId: string,
    force = false,
  ): Promise<void> {
    try {
      const state = this.store.getState();
      state.setEditorSaving(input.id, true);
      state.setEditorError(input.id, null);
      state.setSaveConflict(input.id, null); // Clear old conflict

      const model = await input.resolve();

      if (
        force &&
        (model instanceof TextEditorModel ||
          model instanceof CsvEditorModel ||
          model instanceof XlsxEditorModel)
      ) {
        // force mode: skip conflict checks, directly overwrite
        model.clearExternalModifiedMark();
        await model.forceSave();
        return;
      }

      // Check if file was externally modified while user was editing
      if (
        (model instanceof TextEditorModel ||
          model instanceof CsvEditorModel ||
          model instanceof XlsxEditorModel) &&
        model.hasExternalChanges
      ) {
        // Trigger conflict dialog for user to choose
        state.setSaveConflict(input.id, {
          currentMtime: Date.now(),
          expectedMtime: 0,
        });
        console.warn('[EditorGroupService] External changes detected:', input.filePath);
        return; // Wait for user choice
      }

      if ('save' in model && typeof model.save === 'function') {
        await model.save();
      }
    } catch (error) {
      const state = this.store.getState();

      // Check if it's a save conflict error (mtime mismatch)
      if (error && typeof error === 'object' && 'conflictType' in error) {
        const conflictError = error as SaveConflictError;
        if (conflictError.conflictType === 'external-modification') {
          // Set conflict state to trigger UI display
          state.setSaveConflict(input.id, {
            currentMtime: conflictError.currentMtime,
            expectedMtime: conflictError.expectedMtime,
          });
          console.warn('[EditorGroupService] Save conflict detected:', input.filePath);
          return; // Don't throw error, wait for user choice
        }
      }

      // Handle other errors normally
      const errorMessage = error instanceof Error ? error.message : 'Failed to save file';
      state.setEditorError(input.id, errorMessage);
      console.error('Failed to save file:', error);
      throw error;
    } finally {
      this.store.getState().setEditorSaving(input.id, false);
    }
  }

  /**
   * Save all dirty files
   */
  async saveAll(groupId = 'default', force = false): Promise<void> {
    const group = this.getGroup(groupId);
    const saveTasks = group.tabs.map(async (tab, index) => {
      try {
        await this.saveFile(index, groupId, force);
      } catch {
        // Errors are already logged in saveFile
      }
    });

    await Promise.all(saveTasks);
  }

  /**
   * Resolve save conflict with user choice
   */
  async resolveSaveConflict(
    input: FileEditorInput | CsvEditorInput | XlsxEditorInput,
    resolution: SaveConflictResolution,
    groupId = 'default',
  ): Promise<void> {
    const state = this.store.getState();

    try {
      state.setEditorSaving(input.id, true);
      state.setSaveConflict(input.id, null);

      const model = await input.resolve();
      if (
        !(
          model instanceof TextEditorModel ||
          model instanceof CsvEditorModel ||
          model instanceof XlsxEditorModel
        )
      ) {
        throw new Error('Model is not a saveable text model');
      }

      switch (resolution) {
        case SaveConflictResolution.Overwrite:
          // Clear external changes mark and force save
          model.clearExternalModifiedMark();
          await model.forceSave();
          break;

        case SaveConflictResolution.Revert:
          // Clear external changes mark and reload disk content
          model.clearExternalModifiedMark();
          await model.reload();
          break;

        case SaveConflictResolution.Compare: {
          if (model instanceof XlsxEditorModel) {
            throw new Error('Binary workbooks cannot be compared as text.');
          }
          const unsavedContent = model.content;
          const diskContent = await model.readDiskContent();

          await this.editorService.openIncrementalDiff({
            filePath: model.filePath,
            original: diskContent,
            modified: unsavedContent,
            label: `${basename(model.filePath)} (Disk ↔ Your Changes)`,
            uniqueId: `saveconflict:${input.id}:${Date.now()}`,
            saveConflictContext: {
              sourceInputId: input.id,
              filePath: input.filePath,
              projectId: input.projectId,
              workingDir: model.workingDir,
            },
          });
          break;
        }
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to resolve conflict';
      state.setEditorError(input.id, errorMessage);
      console.error('Failed to resolve save conflict:', error);
      throw error;
    } finally {
      state.setEditorSaving(input.id, false);
    }
  }

  /**
   * Check if there are any dirty (unsaved) files
   */
  hasDirtyFiles(groupId = 'default'): boolean {
    const group = this.getGroup(groupId);
    return group.tabs.some(tab => {
      // SideBySideEditorInput 的 isDirty 已经委托给 primary
      return tab.input.isDirty ?? false;
    });
  }

  /**
   * Get count of dirty files
   */
  dirtyFileCount(groupId = 'default'): number {
    const group = this.getGroup(groupId);
    return group.tabs.filter(tab => {
      return tab.input.isDirty ?? false;
    }).length;
  }

  /**
   * Clean up store state when editor is closed
   * 注意：必须在 editorGroup.closeEditor() 之前调用，因为 closeEditor 会移除 tab
   */
  onEditorClosed(input: EditorInput): void {
    this.store.getState().clearEditorState(input.id);

    // 如果是 ChangesEditorInput，延迟清理对应的 DiffViewer 持久化数据
    // 延迟是为了确保在 React 组件卸载的 cleanup（会执行 saveState）之后再清理
    if (input instanceof ChangesEditorInput) {
      const viewStateId = this.generateDiffViewerStateId(input);
      if (viewStateId) {
        // 取消之前可能存在的同一 viewStateId 的定时器
        const existingTimer = this._pendingClearStateTimers.get(viewStateId);
        if (existingTimer) {
          clearTimeout(existingTimer);
        }

        // 延迟 100ms 执行清理，确保在 useViewStatePersistence cleanup 的 saveState 之后
        const timer = setTimeout(() => {
          this._pendingClearStateTimers.delete(viewStateId);
          diffViewerPersistenceService.clearState(viewStateId).catch(err => {
            console.error(
              '[EditorGroupService] Failed to clear diff viewer state:',
              viewStateId,
              err,
            );
          });
        }, 100);

        this._pendingClearStateTimers.set(viewStateId, timer);
      } else {
      }
    }
  }

  /**
   * 清理所有待处理的定时器，在 Service dispose 时调用
   */
  override dispose(): void {
    this.saveHandlers.clear();
    // 清理文件操作事件订阅
    if (this._fileOperationSubscription) {
      this._fileOperationSubscription.dispose();
      this._fileOperationSubscription = undefined;
    }

    for (const timer of this._pendingClearStateTimers.values()) {
      clearTimeout(timer);
    }
    this._pendingClearStateTimers.clear();
    super.dispose();
  }

  /**
   * 生成 DiffViewer 持久化状态的唯一标识
   * 与 ChangesEditorPane 中的 generateViewStateId 保持一致
   */
  private generateDiffViewerStateId(input: ChangesEditorInput): string | undefined {
    if (input.sessionId && input.fromCheckpointId && input.toCheckpointId) {
      return `step:${input.sessionId}:${input.fromCheckpointId}:${input.toCheckpointId}`;
    } else if (input.sessionId) {
      return `task:${input.sessionId}`;
    } else if (input.commitHash && input.projectId) {
      return `commit:${input.projectId}:${input.commitHash}`;
    }
    return undefined;
  }

  /**
   * Preview markdown file in current active tab
   * 预览当前激活标签中的 Markdown 文件
   */
  async previewMarkdown(groupId = 'default'): Promise<void> {
    const group = this.getGroup(groupId);
    const activeTab = group.activeTab;
    if (!activeTab) return;

    let input = activeTab.input;

    // 如果是 SideBySideEditorInput，获取 primary 侧
    if (input instanceof SideBySideEditorInput) {
      input = input.primary;
    }

    // 检查是否为 FileEditorInput 且是 markdown 文件
    if (!(input instanceof FileEditorInput)) return;
    if (!input.filePath.toLowerCase().endsWith('.md')) return;

    // 调用 EditorService 打开 Markdown 预览
    await this.editorService.openMarkdownPreview({ filePath: input.filePath }, groupId);
  }
}
