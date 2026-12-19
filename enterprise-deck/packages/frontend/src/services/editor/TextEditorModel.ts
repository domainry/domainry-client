/**
 * TextEditorModel - Model for text file content
 */

import { isBinaryExtension } from '@verdent/shared/utils';
import { debounce } from 'lodash-es';
import { observable, runInAction } from 'mobx';
import * as monaco from 'monaco-editor';
import { isAbsolute, joinPath, normalizePath } from '../../platform/common/path';
import { monacoLspBridge } from '../lsp';
import { EditorModel } from './EditorModel';
import type { ModelTransport } from '../../models/modelTransport';
import { resolveEditorModelTransport, type EditorModelTransport } from './editorTransport';
import { logTransportTrace } from '../transportDebug';

/**
 * Document content change event (matches Monaco IModelContentChange)
 */
export interface DocumentContentChange {
  range: {
    start: { line: number; character: number };
    end: { line: number; character: number };
  };
  rangeOffset: number;
  rangeLength: number;
  text: string;
}

export enum SaveConflictResolution {
  Overwrite = 'overwrite',
  Revert = 'revert',
  Compare = 'compare',
}

export interface SaveConflictError extends Error {
  conflictType: 'external-modification';
  currentMtime: number;
  expectedMtime: number;
}

export interface ITextEditorModelOptions {
  resource: string;
  content?: string;
  projectId: number;
  filePath: string;
  workingDir: string;
  readonly?: boolean;
  // 是否为项目外的外部文件（filePath 为绝对路径）
  isExternalFile?: boolean;
  transport?: EditorModelTransport;
}

export class TextEditorModel extends EditorModel {
  // 使用 observable.box 管理状态，避免 makeObservable 的类型问题
  protected readonly contentState = observable.box('');
  protected readonly originalContentState = observable.box('');
  protected readonly versionIdState = observable.box(0);
  protected readonly unavailableState = observable.box(false);
  protected readonly isBinaryState = observable.box(false);
  protected lastModifiedTime = 0;

  // 标记文件是否被外部修改过（dirty 状态下），用于保存时提示用户确认
  private _hasExternalChanges = false;

  readonly resource: string;
  readonly projectId: number;
  readonly filePath: string;
  readonly workingDir: string;
  readonly isExternalFile: boolean;
  private readonly _readonly: boolean;
  private readonly transport: Pick<ModelTransport, 'file' | 'git' | 'lsp'>;

  // 内存模式标志：当构造时传入 content，则为内存模式，不从磁盘读取
  private readonly _isInMemoryMode: boolean;

  /**
   * Get full absolute path for this file
   * Handles both relative paths (within project) and absolute paths (external files like system libraries)
   */
  protected get fullPath(): string {
    return isAbsolute(this.filePath)
      ? normalizePath(this.filePath)
      : joinPath(this.workingDir, this.filePath);
  }

  // LSP document sync state
  private lspDocumentOpened = false;
  // Accumulate changes during debounce period for incremental sync
  private pendingChanges: DocumentContentChange[] = [];

  // Debounced LSP notification - sends accumulated changes or full content
  private notifyLspChange = debounce((content: string) => {
    if (!this.lspDocumentOpened) {
      this.pendingChanges = [];
      return;
    }
    // Send accumulated changes if available, otherwise send full content
    const changes = this.pendingChanges.length > 0 ? [...this.pendingChanges] : undefined;
    this.pendingChanges = [];
    this.transport.lsp.documentChanged(this.projectId, this.fullPath, content, changes).catch(err => {
      console.warn('[TextEditorModel] Failed to notify LSP of document change:', err);
    });
  }, 100);

  constructor(options: ITextEditorModelOptions) {
    super();
    this.resource = options.resource;
    this.projectId = options.projectId;
    this.filePath = options.filePath;
    this.workingDir = options.workingDir;
    this._readonly = options.readonly ?? false;
    this.isExternalFile = options.isExternalFile ?? false;
    this.transport = resolveEditorModelTransport(options.transport);
    this._isInMemoryMode = options.content !== undefined;

    if (options.content !== undefined) {
      this.contentState.set(options.content);
      this.originalContentState.set(options.content);
    }
  }

  override get readonly(): boolean {
    return this._readonly;
  }

  get content(): string {
    return this.contentState.get();
  }

  get modelTransport(): Pick<ModelTransport, 'file' | 'git' | 'lsp'> {
    return this.transport;
  }

  get originalContent(): string {
    return this.originalContentState.get();
  }

  get isDirty(): boolean {
    return this.contentState.get() !== this.originalContentState.get();
  }

  get versionId(): number {
    return this.versionIdState.get();
  }

  get isUnavailable(): boolean {
    return this.unavailableState.get();
  }

  get isBinary(): boolean {
    return this.isBinaryState.get();
  }

  get hasExternalChanges(): boolean {
    return this._hasExternalChanges;
  }

  markExternallyModified(): void {
    this._hasExternalChanges = true;
  }

  clearExternalModifiedMark(): void {
    this._hasExternalChanges = false;
  }

  /**
   * Override resetResolvedForCache to preserve dirty state
   * Prevent loss of unsaved changes when switching files
   */
  override resetResolvedForCache(): void {
    // Only reset if file is not dirty (no unsaved changes)
    // This prevents reloading from disk and losing user's edits
    if (!this.isDirty) {
      super.resetResolvedForCache();
    }
  }

  override async resolve(): Promise<void> {
    if (this.isResolved()) {
      return;
    }

    // 内存模式：已有初始内容，直接标记为已解析，不从磁盘读取
    if (this._isInMemoryMode) {
      await super.resolve();
      return;
    }

    try {
      // 提前检测二进制文件，跳过内容读取
      if (isBinaryExtension(this.filePath)) {
        runInAction(() => {
          this.isBinaryState.set(true);
          this.contentState.set('');
          this.originalContentState.set('');
          this.versionIdState.set(1);
        });
        await super.resolve();
        return;
      }

      logTransportTrace('TextEditorModel.resolve.readFile', {
        projectId: this.projectId,
        resource: this.resource,
        filePath: this.filePath,
        fullPath: this.fullPath,
        workingDir: this.workingDir,
        transport: this.transport,
      });
      const content = await this.transport.file.readFile(this.projectId, this.fullPath);

      // 获取文件 mtime (non-critical: stat failure should not block content display)
      let mtime = 0;
      try {
        const stat = await this.transport.file.getFileStat(this.projectId, this.fullPath);
        mtime = stat?.mtime || 0;
      } catch (statError) {
        console.warn('Failed to get file stat:', this.resource, statError);
      }

      runInAction(() => {
        this.contentState.set(content);
        this.originalContentState.set(content);
        this.versionIdState.set(this.versionIdState.get() + 1);
        this.lastModifiedTime = mtime;
      });
    } catch (error) {
      console.warn('Failed to load file:', this.resource, error);
      runInAction(() => {
        this.unavailableState.set(true);
      });
    }

    await super.resolve();

    // Notify LSP that document is opened (after successful resolve)
    if (!this.unavailableState.get() && !this.isBinaryState.get()) {
      this.notifyLspDocumentOpened();
    }
  }

  /**
   * Notify LSP service that this document is opened
   */
  private notifyLspDocumentOpened(): void {
    // Use the same URI format as Monaco: file:///path (triple slash on Unix, file:///C: on Windows)
    // This matches monaco.Uri.file(path).toString()
    const fileUri = this.pathToMonacoUri(this.fullPath);

    // Register file with MonacoLspBridge for provider routing
    monacoLspBridge.registerFile(fileUri, this.projectId);

    this.transport.lsp
      .documentOpened(this.projectId, this.fullPath, this.contentState.get())
      .then(() => {
        this.lspDocumentOpened = true;
      })
      .catch(err => {
        console.warn('[TextEditorModel] Failed to notify LSP of document open:', err);
      });
  }

  /**
   * Convert a file path to Monaco URI string format
   * Uses monaco.Uri.file to ensure proper encoding of special characters
   */
  private pathToMonacoUri(filePath: string): string {
    return monaco.Uri.file(filePath).toString();
  }

  /**
   * Update content with incremental changes for LSP sync
   * Changes are accumulated during debounce period and sent together
   */
  updateContent(newContent: string, changes?: DocumentContentChange[]): void {
    if (this.contentState.get() === newContent) return;

    this.contentState.set(newContent);
    this.versionIdState.set(this.versionIdState.get() + 1);
    this.unavailableState.set(false);

    // Accumulate changes for incremental sync
    if (changes && changes.length > 0) {
      this.pendingChanges.push(...changes);
    }

    // Notify LSP of document change (debounced, will send accumulated changes)
    this.notifyLspChange(newContent);
  }

  async save(): Promise<void> {
    if (!this.isDirty) return;

    // Check if file was externally modified before saving
    const currentStat = await this.transport.file.getFileStat(this.projectId, this.fullPath);

    if (currentStat && currentStat.mtime > this.lastModifiedTime) {
      const error = new Error('File has been modified externally.') as SaveConflictError;
      error.conflictType = 'external-modification';
      error.currentMtime = currentStat.mtime;
      error.expectedMtime = this.lastModifiedTime;
      throw error;
    }

    await this.transport.file.writeFile(this.projectId, this.fullPath, this.contentState.get());

    // Get new mtime after save, fallback to Date.now() if getFileStat fails
    let newMtime = Date.now();
    try {
      const newStat = await this.transport.file.getFileStat(this.projectId, this.fullPath);
      newMtime = newStat?.mtime || Date.now();
    } catch (error) {
      console.warn('Failed to get file stat after save, using Date.now() as fallback:', error);
    }

    // Always update state after successful write to ensure isDirty becomes false
    runInAction(() => {
      this.originalContentState.set(this.contentState.get());
      this.versionIdState.set(this.versionIdState.get() + 1);
      this.unavailableState.set(false);
      this.lastModifiedTime = newMtime;
      this.clearExternalModifiedMark();
    });
  }

  async reload(): Promise<void> {
    try {
      const content = await this.transport.file.readFile(this.projectId, this.fullPath);

      // 重新加载时更新 mtime
      const stat = await this.transport.file.getFileStat(this.projectId, this.fullPath);

      runInAction(() => {
        this.contentState.set(content);
        this.originalContentState.set(content);
        this.versionIdState.set(this.versionIdState.get() + 1);
        this.unavailableState.set(false);
        this.lastModifiedTime = stat?.mtime || 0;
        this.clearExternalModifiedMark();
      });
    } catch (error) {
      console.warn('Failed to reload file:', this.resource, error);
      runInAction(() => {
        this.unavailableState.set(true);
      });
    }
  }

  async readDiskContent(): Promise<string> {
    return this.transport.file.readFile(this.projectId, this.fullPath);
  }

  /**
   * Update file last modified time without reloading content
   * Used when external changes are detected for dirty files to avoid save conflict false positives
   */
  async updateLastModifiedTime(): Promise<void> {
    try {
      const stat = await this.transport.file.getFileStat(this.projectId, this.fullPath);
      if (stat) {
        runInAction(() => {
          this.lastModifiedTime = stat.mtime;
        });
      }
    } catch (error) {
      console.warn('[TextEditorModel] Failed to update mtime:', error);
    }
  }

  /**
   * Force save without checking external modification
   * Used to overwrite disk content when user explicitly chooses to resolve conflict
   */
  async forceSave(): Promise<void> {
    if (!this.isDirty) return;

    await this.transport.file.writeFile(this.projectId, this.fullPath, this.contentState.get());

    let newMtime = Date.now();
    try {
      const newStat = await this.transport.file.getFileStat(this.projectId, this.fullPath);
      newMtime = newStat?.mtime || Date.now();
    } catch (error) {
      console.warn('Failed to get file stat after force save:', error);
    }

    runInAction(() => {
      this.originalContentState.set(this.contentState.get());
      this.versionIdState.set(this.versionIdState.get() + 1);
      this.unavailableState.set(false);
      this.lastModifiedTime = newMtime;
      this.clearExternalModifiedMark();
    });
  }

  markUnavailable(): void {
    if (this.unavailableState.get()) {
      return;
    }
    this.unavailableState.set(true);
  }

  override dispose(): void {
    // Cancel pending LSP notifications and clear accumulated changes
    this.notifyLspChange.cancel();
    this.pendingChanges = [];

    // Notify LSP that document is closed
    if (this.lspDocumentOpened) {
      const fileUri = this.pathToMonacoUri(this.fullPath);

      // Unregister file from MonacoLspBridge
      monacoLspBridge.unregisterFile(fileUri);

      this.transport.lsp.documentClosed(this.projectId, this.fullPath).catch(err => {
        console.warn('[TextEditorModel] Failed to notify LSP of document close:', err);
      });
      this.lspDocumentOpened = false;
    }

    super.dispose();
  }
}
