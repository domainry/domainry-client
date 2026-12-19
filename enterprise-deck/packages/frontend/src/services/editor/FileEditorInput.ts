/**
 * FileEditorInput - Represents a file opened in the editor
 *
 * 参考 VSCode 的 FileEditorInput：
 * - 不直接创建模型，通过 modelCache 获取
 * - 确保同一文件在不同编辑器中共享同一个模型
 */

import { computed, makeObservable } from 'mobx';
import type * as monaco from 'monaco-editor';
import { basename, dirname, resolveFilePath } from '../../platform/common/path';
import { EditorInput, EditorInputCapabilities, type Verbosity } from './EditorInput';
import type { EditorModelCache } from './EditorModelCache';
import { TextEditorModel } from './TextEditorModel';
import type { ModelTransport } from '../../models/modelTransport';
import { resolveEditorModelTransport, type EditorModelTransport } from './editorTransport';

export interface IFileEditorInputOptions {
  filePath: string;
  content?: string;
  workingDir: string;
  projectId: number;
  // Git virtual document support
  gitRef?: string; // HEAD | INDEX
  workspaceId?: string; // workspace identifier
  // Model cache for sharing models across editors
  modelCache?: EditorModelCache;
  // 是否只读
  readonly?: boolean;
  // Unique identifier for distinguishing inputs with same filePath but different content
  uniqueId?: string;
  // 是否为项目外的外部文件（filePath 为绝对路径）
  isExternalFile?: boolean;
  transport?: EditorModelTransport;
}

export interface IUntypedFileEditorInput {
  resource: string;
  options?: {
    pinned?: boolean;
    preserveFocus?: boolean;
  };
}

export class FileEditorInput extends EditorInput {
  static readonly ID = 'workbench.editors.fileEditorInput';

  readonly filePath: string;
  readonly workingDir: string;
  readonly projectId: number;
  readonly gitRef?: string;
  readonly workspaceId?: string;
  readonly modelCache?: EditorModelCache;
  readonly uniqueId?: string;
  readonly isExternalFile: boolean;
  private readonly transport: Pick<ModelTransport, 'file' | 'git' | 'lsp'>;

  private _initialContent: string | undefined;
  private readonly _readonly: boolean;
  private _localRefCount = 0; // 本地引用计数，追踪 resolve() 调用次数

  /**
   * 标记此文件曾经包含冲突（用于保持冲突编辑器模式）
   * 一旦以冲突模式打开，在当前会话中保持使用冲突编辑器，避免编辑过程中切换导致闪烁
   */
  private _wasConflictFile = false;

  // UI state
  viewState: monaco.editor.ICodeEditorViewState | null = null;
  position: monaco.Position | null = null;

  constructor(options: IFileEditorInputOptions) {
    super();
    this.filePath = options.filePath;
    this.workingDir = options.workingDir;
    this.projectId = options.projectId;
    this.gitRef = options.gitRef;
    this.workspaceId = options.workspaceId;
    this.modelCache = options.modelCache;
    this.uniqueId = options.uniqueId;
    this._initialContent = options.content;
    this._readonly = options.readonly ?? false;
    this.isExternalFile = options.isExternalFile ?? false;
    this.transport = resolveEditorModelTransport(options.transport);

    // 使用 makeObservable 明确指定可观察属性,以支持继承
    makeObservable(this, {
      model: computed,
      isDirty: computed,
      viewState: false,
      position: false,
    });
  }

  override get typeId(): string {
    return FileEditorInput.ID;
  }

  override get capabilities(): EditorInputCapabilities {
    return EditorInputCapabilities.CanSplitInGroup;
  }

  override get resource(): string {
    let base: string;
    // Git virtual document: git:HEAD:ws1:file.ts or git:INDEX:ws1:file.ts
    if (this.gitRef && this.workspaceId) {
      base = `git:${this.gitRef}:${this.workspaceId}:${this.filePath}`;
    } else if (this.isExternalFile) {
      // External file: use absolute path directly
      base = this.filePath;
    } else {
      // Normal file: /workingDir/file.ts
      base = resolveFilePath(this.workingDir, this.filePath);
    }

    // uniqueId 参与缓存键生成，确保不同内容的增量 diff 使用不同缓存
    if (this.uniqueId) {
      return `${base}#${this.uniqueId}`;
    }
    return base;
  }

  /**
   * 获取解析后的模型（如果可用）
   *
   * 参考 VSCode：从 modelCache 获取，而非内部持有
   */
  get model(): TextEditorModel | null {
    if (!this.modelCache) {
      return null;
    }
    const model = this.modelCache.get(this.resource);
    return model instanceof TextEditorModel ? model : null;
  }

  /**
   * 检查文件是否有未保存的更改
   */
  get isDirty(): boolean {
    const model = this.model;
    return model?.isDirty ?? false;
  }

  /**
   * 检查此文件是否曾经包含冲突
   * 用于保持冲突编辑器模式，避免在编辑过程中切换编辑器导致闪烁
   */
  get wasConflictFile(): boolean {
    return this._wasConflictFile;
  }

  /**
   * 标记此文件曾经包含冲突
   */
  markAsConflictFile(): void {
    this._wasConflictFile = true;
  }

  /**
   * 清除冲突文件标记（例如保存后）
   */
  clearConflictMark(): void {
    this._wasConflictFile = false;
  }

  override getName(): string {
    return basename(this.filePath) || 'untitled';
  }

  override getDescription(verbosity: Verbosity = 1): string | undefined {
    // External file: always show parent folder name
    if (this.isExternalFile) {
      const dir = dirname(this.filePath);
      return dir ? basename(dir) : undefined;
    }

    if (verbosity === 0) {
      // SHORT: 父文件夹名
      const dir = dirname(this.filePath);
      return dir ? basename(dir) : undefined;
    } else if (verbosity === 2) {
      // LONG: 完整相对路径
      return this.filePath;
    }
    // MEDIUM: 文件夹路径(不含文件名)
    return dirname(this.filePath) || undefined;
  }

  /**
   * 解析并返回模型
   *
   * 参考 VSCode 的 FileEditorInput.resolve()：
   * 1. 通过 modelCache.getOrCreate() 获取共享模型
   * 2. 如果缓存中已有，直接返回（实现跨编辑器共享）
   * 3. 如果没有，通过 factory 创建新模型
   * 4. 调用 model.resolve() 加载内容
   *
   * 注意：每次调用会增加本地引用计数，需要配对调用 releaseResources()
   */
  override async resolve(): Promise<TextEditorModel> {
    // 追踪本地引用计数
    this._localRefCount++;

    // 如果没有 modelCache，回退到旧行为
    if (!this.modelCache) {
      console.warn('[FileEditorInput] No modelCache provided, model sharing disabled');
      // 直接创建模型（不共享）
      let model: TextEditorModel;
      if (this.gitRef && this.workspaceId) {
        const { GitTextEditorModel } = await import('./GitTextEditorModel');
        model = new GitTextEditorModel({
          resource: this.resource,
          gitRef: this.gitRef,
          workspaceId: this.workspaceId,
          projectId: this.projectId,
          filePath: this.filePath,
          workingDir: this.workingDir,
          transport: this.transport,
        });
      } else {
        model = new TextEditorModel({
          resource: this.resource,
          content: this._initialContent,
          projectId: this.projectId,
          filePath: this.filePath,
          workingDir: this.workingDir,
          readonly: this._readonly,
          isExternalFile: this.isExternalFile,
          transport: this.transport,
        });
      }
      await model.resolve();
      this._initialContent = undefined;
      return model;
    }

    // 通过 modelCache 获取或创建模型（核心：实现共享）
    const model = await this.modelCache.getOrCreate(this.resource, async () => {
      let newModel: TextEditorModel;

      // Git virtual document
      if (this.gitRef && this.workspaceId) {
        const { GitTextEditorModel } = await import('./GitTextEditorModel');
        newModel = new GitTextEditorModel({
          resource: this.resource,
          gitRef: this.gitRef,
          workspaceId: this.workspaceId,
          projectId: this.projectId,
          filePath: this.filePath,
          workingDir: this.workingDir,
          transport: this.transport,
        });
      }
      // Normal file
      else {
        newModel = new TextEditorModel({
          resource: this.resource,
          content: this._initialContent,
          projectId: this.projectId,
          filePath: this.filePath,
          workingDir: this.workingDir,
          readonly: this._readonly,
          isExternalFile: this.isExternalFile,
          transport: this.transport,
        });
      }

      return newModel;
    });

    if (!(model instanceof TextEditorModel)) {
      throw new Error(
        `[FileEditorInput] Unexpected model type: ${model.constructor?.name ?? 'unknown'}`,
      );
    }

    // Git 虚拟文档：每次打开都 reload，确保内容是最新的
    // 参考 VS Code TextDocumentContentProvider 的设计：
    // - 缓存内容，但通过事件/打开时刷新
    // - 因为 stage/unstage/commit 会改变 INDEX/HEAD 内容
    if (this.gitRef && this.workspaceId) {
      if (!model.isResolved()) {
        await model.resolve();
      } else {
        await model.reload();
      }
    } else {
      if (!model.isResolved()) {
        await model.resolve();
      }
    }

    this._initialContent = undefined; // 清除初始内容，仅首次加载使用
    return model;
  }

  override matches(other: EditorInput | unknown): boolean {
    if (this === other) return true;

    if (other instanceof FileEditorInput) {
      // External files: match by absolute path only
      if (this.isExternalFile && other.isExternalFile) {
        return this.filePath === other.filePath && this.uniqueId === other.uniqueId;
      }

      // Project files: match by all fields
      return (
        this.filePath === other.filePath &&
        this.workingDir === other.workingDir &&
        this.projectId === other.projectId &&
        this.gitRef === other.gitRef &&
        this.workspaceId === other.workspaceId &&
        this.uniqueId === other.uniqueId &&
        this.isExternalFile === other.isExternalFile
      );
    }

    // Match untyped input
    if (typeof other === 'object' && other !== null && 'resource' in other) {
      return this.resource === (other as { resource: string }).resource;
    }

    return false;
  }

  override toUntyped(): IUntypedFileEditorInput {
    return {
      resource: this.resource,
      options: {
        pinned: true,
      },
    };
  }

  /**
   * 重命名文件后创建新的 FileEditorInput
   * 参考 VSCode 的 FileEditorInput.rename() 方法
   *
   * @param newFilePath 新的文件路径（相对路径）
   * @returns 新的 FileEditorInput 实例
   */
  rename(newFilePath: string): FileEditorInput {
    return new FileEditorInput({
      filePath: newFilePath,
      workingDir: this.workingDir,
      projectId: this.projectId,
      gitRef: this.gitRef,
      workspaceId: this.workspaceId,
      modelCache: this.modelCache,
      readonly: this._readonly,
      transport: this.transport,
    });
  }

  /**
   * 立即释放 model 引用
   * FileEditorPane unmount 时调用，降低引用计数
   */
  override releaseResources(): void {
    if (this.modelCache && this._localRefCount > 0) {
      this._localRefCount--;
      this.modelCache.release(this.resource);
    }
  }

  /**
   * 清理资源
   * 立即释放所有剩余引用
   */
  override dispose(): void {
    if (this.modelCache && this._localRefCount > 0) {
      // 释放所有剩余引用
      while (this._localRefCount > 0) {
        this.modelCache.release(this.resource);
        this._localRefCount--;
      }
    }
    super.dispose();
  }
}
