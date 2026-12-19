import { makeObservable, observable } from 'mobx';
import type { ModelTransport } from '../../models/modelTransport';
import { basename } from '../../platform/common/path';
import { EditorInput, EditorInputCapabilities, Verbosity } from './EditorInput';
import type { EditorModelCache } from './EditorModelCache';
import { resolveFileTransport } from './editorTransport';
import { type CachedFilePreview, FilePreviewCache } from './FilePreviewCache';
import { OfficeEditorModel } from './OfficeEditorModel';

export type CachedOfficeResource = CachedFilePreview<Uint8Array>;

export type OfficeType = 'docx' | 'xlsx' | 'pptx';

export interface IOfficeEditorInputOptions {
  filePath: string;
  workingDir: string;
  projectId: number;
  officeType: OfficeType;
  modelCache?: EditorModelCache;
  transport?: Pick<ModelTransport, 'file'>;
}

export interface IUntypedOfficeEditorInput {
  readonly resource: string;
  readonly workingDir: string;
  readonly projectId: number;
  readonly officeType: OfficeType;
  readonly typeId: string;
}

export class OfficeEditorInput extends EditorInput {
  static readonly ID = 'workbench.editors.officeEditorInput';

  readonly filePath: string;
  readonly workingDir: string;
  readonly projectId: number;
  readonly officeType: OfficeType;
  readonly fileTransport: Pick<ModelTransport, 'file'>['file'];

  private _model: OfficeEditorModel | null = null;
  private readonly previewCache = new FilePreviewCache<Uint8Array>();

  constructor(options: IOfficeEditorInputOptions) {
    super();
    this.filePath = options.filePath;
    this.workingDir = options.workingDir;
    this.projectId = options.projectId;
    this.officeType = options.officeType;
    this.fileTransport = resolveFileTransport(options.transport).file;

    makeObservable<this, '_model'>(this, {
      _model: observable,
    });
  }

  override get typeId(): string {
    return OfficeEditorInput.ID;
  }

  override get capabilities(): EditorInputCapabilities {
    return EditorInputCapabilities.Readonly;
  }

  get model(): OfficeEditorModel | null {
    return this._model;
  }

  get cachedOfficeResource(): CachedOfficeResource | null {
    return this.previewCache.cachedResource;
  }

  get previewCacheRevision(): number {
    return this.previewCache.revision;
  }

  loadOfficeResource(fullPath: string): Promise<CachedOfficeResource | null> {
    return this.previewCache.load(fullPath, async () => {
      return this.fileTransport.readFileBuffer(this.projectId, fullPath);
    });
  }

  invalidatePreviewCache(): void {
    this.previewCache.invalidate();
  }

  override getName(): string {
    return basename(this.filePath) || this.filePath;
  }

  override getDescription(verbosity?: Verbosity): string | undefined {
    if (verbosity === Verbosity.SHORT) {
      return undefined;
    }
    return this.filePath;
  }

  override matches(otherInput: EditorInput): boolean {
    if (otherInput === this) {
      return true;
    }

    if (!(otherInput instanceof OfficeEditorInput)) {
      return false;
    }

    return (
      otherInput.filePath === this.filePath &&
      otherInput.workingDir === this.workingDir &&
      otherInput.projectId === this.projectId &&
      otherInput.fileTransport === this.fileTransport
    );
  }

  override async resolve(): Promise<OfficeEditorModel> {
    if (!this._model) {
      this._model = new OfficeEditorModel({
        resource: `${this.workingDir}/${this.filePath}`,
        projectId: this.projectId,
        filePath: this.filePath,
        workingDir: this.workingDir,
        officeType: this.officeType,
      });
    }

    return this._model;
  }

  override toUntyped(): IUntypedOfficeEditorInput {
    return {
      resource: `${this.workingDir}/${this.filePath}`,
      workingDir: this.workingDir,
      projectId: this.projectId,
      officeType: this.officeType,
      typeId: OfficeEditorInput.ID,
    };
  }

  override dispose(): void {
    this.previewCache.dispose();
    super.dispose();
  }
}
