import { action, makeObservable, observable } from 'mobx';
import type { ProjectSourceKind } from '../../models/projectSource';
import { basename } from '../../platform/common/path';
import { EditorInput, EditorInputCapabilities, Verbosity } from './EditorInput';
import type { EditorModelCache } from './EditorModelCache';
import { MediaEditorModel } from './MediaEditorModel';

export type MediaType = 'video' | 'audio';

export interface IMediaEditorInputOptions {
  filePath: string;
  workingDir: string;
  projectId: number;
  mediaType: MediaType;
  modelCache?: EditorModelCache;
  projectSource?: ProjectSourceKind;
}

export interface IUntypedMediaEditorInput {
  readonly resource: string;
  readonly workingDir: string;
  readonly projectId: number;
  readonly mediaType: MediaType;
  readonly typeId: string;
}

export class MediaEditorInput extends EditorInput {
  static readonly ID = 'workbench.editors.mediaEditorInput';

  readonly filePath: string;
  readonly workingDir: string;
  readonly projectId: number;
  readonly mediaType: MediaType;
  readonly projectSource: ProjectSourceKind;

  private _model: MediaEditorModel | null = null;
  private _previewRevision = 0;

  constructor(options: IMediaEditorInputOptions) {
    super();
    this.filePath = options.filePath;
    this.workingDir = options.workingDir;
    this.projectId = options.projectId;
    this.mediaType = options.mediaType;
    this.projectSource = options.projectSource ?? 'local';

    makeObservable<this, '_model' | '_previewRevision'>(this, {
      _model: observable,
      _previewRevision: observable,
      invalidatePreview: action,
    });
  }

  override get typeId(): string {
    return MediaEditorInput.ID;
  }

  override get capabilities(): EditorInputCapabilities {
    return EditorInputCapabilities.Readonly;
  }

  get model(): MediaEditorModel | null {
    return this._model;
  }

  get previewRevision(): number {
    return this._previewRevision;
  }

  invalidatePreview(): void {
    this._previewRevision++;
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

    if (!(otherInput instanceof MediaEditorInput)) {
      return false;
    }

    return (
      otherInput.filePath === this.filePath &&
      otherInput.workingDir === this.workingDir &&
      otherInput.projectId === this.projectId &&
      otherInput.mediaType === this.mediaType &&
      otherInput.projectSource === this.projectSource
    );
  }

  override async resolve(): Promise<MediaEditorModel> {
    if (!this._model) {
      this._model = new MediaEditorModel({
        resource: `${this.workingDir}/${this.filePath}`,
        projectId: this.projectId,
        filePath: this.filePath,
        workingDir: this.workingDir,
        mediaType: this.mediaType,
      });
    }

    return this._model;
  }

  override toUntyped(): IUntypedMediaEditorInput {
    return {
      resource: `${this.workingDir}/${this.filePath}`,
      workingDir: this.workingDir,
      projectId: this.projectId,
      mediaType: this.mediaType,
      typeId: MediaEditorInput.ID,
    };
  }
}
