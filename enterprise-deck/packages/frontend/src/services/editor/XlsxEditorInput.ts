import type { IWorkbookData } from '@univerjs/core';
import { t } from '@lingui/core/macro';
import { computed, makeObservable, observable } from 'mobx';
import type { ModelTransport } from '../../models/modelTransport';
import { basename, resolveFilePath } from '../../platform/common/path';
import { ipcService } from '../IPCService';
import { EditorInput, EditorInputCapabilities, Verbosity } from './EditorInput';
import type { EditorModelCache } from './EditorModelCache';
import { resolveFileTransport } from './editorTransport';
import type { XlsxLossyReason } from './xlsxCodec';
import { XlsxEditorModel } from './XlsxEditorModel';
import { translateXlsxLossyReason } from './xlsxLocalization';

export interface IXlsxEditorInputOptions {
  filePath: string;
  workingDir: string;
  projectId: number;
  modelCache?: EditorModelCache;
  transport?: Pick<ModelTransport, 'file'>;
  initialSnapshot?: IWorkbookData;
}

export class XlsxEditorInput extends EditorInput {
  static readonly ID = 'workbench.editors.xlsxEditorInput';

  readonly filePath: string;
  readonly workingDir: string;
  readonly projectId: number;
  readonly modelCache?: EditorModelCache;
  readonly fileTransport: Pick<ModelTransport, 'file'>['file'];
  private readonly transport: Pick<ModelTransport, 'file'>;
  private initialSnapshot?: IWorkbookData;
  private resolvedRefHeld = false;
  private modelState: XlsxEditorModel | null = null;

  constructor(options: IXlsxEditorInputOptions) {
    super();
    this.filePath = options.filePath;
    this.workingDir = options.workingDir;
    this.projectId = options.projectId;
    this.modelCache = options.modelCache;
    this.transport = resolveFileTransport(options.transport);
    this.fileTransport = this.transport.file;
    this.initialSnapshot = options.initialSnapshot;
    makeObservable<this, 'modelState'>(this, {
      modelState: observable.ref,
      isDirty: computed,
    });
  }

  override get typeId(): string {
    return XlsxEditorInput.ID;
  }

  override get capabilities(): EditorInputCapabilities {
    return this.modelState?.readonly
      ? EditorInputCapabilities.Readonly
      : EditorInputCapabilities.CanSplitInGroup;
  }

  get resource(): string {
    return resolveFilePath(this.workingDir, this.filePath);
  }

  private get modelCacheKey(): string {
    return `xlsx-editor:${this.projectId}:${this.resource}`;
  }

  get model(): XlsxEditorModel | null {
    return this.modelState;
  }

  get isDirty(): boolean {
    return this.modelState?.isDirty ?? false;
  }

  override getName(): string {
    return basename(this.filePath) || this.filePath;
  }

  override getDescription(verbosity?: Verbosity): string | undefined {
    return verbosity === Verbosity.SHORT ? undefined : this.filePath;
  }

  override matches(other: EditorInput): boolean {
    return (
      other instanceof XlsxEditorInput &&
      other.filePath === this.filePath &&
      other.workingDir === this.workingDir &&
      other.projectId === this.projectId
    );
  }

  override async resolve(): Promise<XlsxEditorModel> {
    if (!this.resolvedRefHeld) {
      this.resolvedRefHeld = true;
    }
    const createModel = () =>
      new XlsxEditorModel({
        resource: this.resource,
        projectId: this.projectId,
        filePath: this.filePath,
        fullPath: this.resource,
        transport: this.transport,
        initialSnapshot: this.initialSnapshot,
      });
    const model = this.modelCache
      ? await this.modelCache.getOrCreate(this.modelCacheKey, createModel)
      : createModel();
    if (!(model instanceof XlsxEditorModel)) {
      throw new Error(`Unexpected XLSX model: ${model.constructor?.name ?? 'unknown'}`);
    }
    this.modelState = model;
    await model.resolve();
    this.initialSnapshot = undefined;
    return model;
  }

  override toUntyped(): { resource: string; typeId: string } {
    return { resource: this.resource, typeId: XlsxEditorInput.ID };
  }

  override releaseResources(): void {
    if (!this.resolvedRefHeld) return;
    this.resolvedRefHeld = false;
    if (this.modelCache) {
      this.modelCache.release(this.modelCacheKey);
    } else {
      this.modelState?.dispose();
    }
  }

  async showSaveCopyDialog(lossyReasons: XlsxLossyReason[]): Promise<'save-copy' | 'cancel'> {
    const translatedReasons = lossyReasons.map(translateXlsxLossyReason).join(', ');
    const result = await ipcService.client.showDialog({
      type: 'warning',
      title: t`Save a Copy`,
      message: t`This workbook contains features that cannot be preserved.`,
      detail: `${t`A new XLSX copy will be created. The original file will not be changed. The copy may remove:`} ${translatedReasons}.`,
      buttons: [t`Save a Copy`, t`Cancel`],
      cancelId: 1,
      defaultId: 0,
    });
    return result.response === 0 ? 'save-copy' : 'cancel';
  }
}