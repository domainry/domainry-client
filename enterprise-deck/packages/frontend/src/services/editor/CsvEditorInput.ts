import { computed, makeObservable, observable } from 'mobx';
import type { ModelTransport } from '../../models/modelTransport';
import { basename } from '../../platform/common/path';
import { ipcService } from '../IPCService';
import { type CsvDocument, parseCsv } from './csvCodec';
import { CsvEditorModel } from './CsvEditorModel';
import { EditorInput, Verbosity } from './EditorInput';
import { type CachedFilePreview, FilePreviewCache } from './FilePreviewCache';

export type CachedCsvResource = CachedFilePreview<CsvDocument['rows']>;

export interface ICsvEditorInputOptions {
  filePath: string;
  workingDir: string;
  projectId: number;
  modelCache?: unknown;
  transport?: ModelTransport;
}

export interface IUntypedCsvEditorInput {
  resource: string;
  workingDir: string;
  projectId: number;
  typeId: string;
}

export class CsvEditorInput extends EditorInput {
  static readonly ID = 'workbench.editors.csvEditorInput';

  readonly filePath: string;
  readonly workingDir: string;
  readonly projectId: number;
  readonly transport: Pick<ModelTransport, 'file'>;
  readonly fileTransport: Pick<ModelTransport, 'file'>['file'];

  private _model: CsvEditorModel | null = null;
  private readonly previewCache = new FilePreviewCache<CsvDocument['rows']>();

  constructor(options: ICsvEditorInputOptions) {
    super();
    this.filePath = options.filePath;
    this.workingDir = options.workingDir;
    this.projectId = options.projectId;
    this.transport = options.transport ?? ipcService;
    this.fileTransport = this.transport.file;

    makeObservable<this, '_model'>(this, {
      _model: observable,
      model: computed,
      isDirty: computed,
    });
  }

  override get typeId(): string {
    return CsvEditorInput.ID;
  }

  get model(): CsvEditorModel | null {
    return this._model;
  }

  get isDirty(): boolean {
    return this._model?.isDirty ?? false;
  }

  get cachedCsvResource(): CachedCsvResource | null {
    return this.previewCache.cachedResource;
  }

  get previewCacheRevision(): number {
    return this.previewCache.revision;
  }

  loadCsvResource(fullPath: string): Promise<CachedCsvResource | null> {
    return this.previewCache.load(fullPath, async () => {
      const content = await this.fileTransport.readFile(this.projectId, fullPath);
      return parseCsv(content).rows;
    });
  }

  invalidatePreviewCache(): void {
    this.previewCache.invalidate();
  }

  override get resource(): string {
    return `${this.workingDir}/${this.filePath}`;
  }

  override getName(): string {
    return basename(this.filePath);
  }

  override getDescription(verbosity?: Verbosity): string | undefined {
    if (verbosity === Verbosity.SHORT) return undefined;
    return this.filePath;
  }

  override matches(otherInput: EditorInput): boolean {
    if (otherInput === this) return true;
    if (!(otherInput instanceof CsvEditorInput)) return false;

    return (
      otherInput.filePath === this.filePath &&
      otherInput.workingDir === this.workingDir &&
      otherInput.projectId === this.projectId &&
      otherInput.transport === this.transport
    );
  }

  override async resolve(): Promise<CsvEditorModel> {
    if (!this._model) {
      this._model = new CsvEditorModel({
        resource: this.resource,
        projectId: this.projectId,
        filePath: this.filePath,
        workingDir: this.workingDir,
        transport: this.transport,
      });
      await this._model.resolve();
    }
    return this._model;
  }

  override toUntyped(): IUntypedCsvEditorInput {
    return {
      resource: this.resource,
      workingDir: this.workingDir,
      projectId: this.projectId,
      typeId: CsvEditorInput.ID,
    };
  }

  override dispose(): void {
    this.previewCache.dispose();
    this._model?.dispose();
    this._model = null;
    super.dispose();
  }
}