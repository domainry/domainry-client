/**
 * PdfEditorInput - Input representation for PDF documents
 */

import { action, makeObservable, observable } from 'mobx';
import type { ProjectSourceKind } from '../../models/projectSource';
import { basename } from '../../platform/common/path';
import { EditorInput, EditorInputCapabilities, Verbosity } from './EditorInput';
import type { EditorModelCache } from './EditorModelCache';
import { PdfEditorModel } from './PdfEditorModel';

export interface IPdfEditorInputOptions {
  filePath: string;
  workingDir: string;
  projectId: number;
  modelCache?: EditorModelCache; // 保持接口一致性（PDF 不使用模型缓存）
  projectSource?: ProjectSourceKind;
}

export interface IUntypedPdfEditorInput {
  readonly resource: string;
  readonly workingDir: string;
  readonly projectId: number;
  readonly typeId: string;
}

export class PdfEditorInput extends EditorInput {
  static readonly ID = 'workbench.editors.pdfEditorInput';

  readonly filePath: string;
  readonly workingDir: string;
  readonly projectId: number;
  readonly projectSource: ProjectSourceKind;

  private _model: PdfEditorModel | null = null;
  private _previewRevision = 0;

  constructor(options: IPdfEditorInputOptions) {
    super();
    this.filePath = options.filePath;
    this.workingDir = options.workingDir;
    this.projectId = options.projectId;
    this.projectSource = options.projectSource ?? 'local';

    makeObservable<this, '_model' | '_previewRevision'>(this, {
      _model: observable,
      _previewRevision: observable,
      invalidatePreview: action,
    });
  }

  override get typeId(): string {
    return PdfEditorInput.ID;
  }

  override get capabilities(): EditorInputCapabilities {
    return EditorInputCapabilities.Readonly;
  }

  get model(): PdfEditorModel | null {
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

    if (!(otherInput instanceof PdfEditorInput)) {
      return false;
    }

    return (
      otherInput.filePath === this.filePath &&
      otherInput.workingDir === this.workingDir &&
      otherInput.projectId === this.projectId &&
      otherInput.projectSource === this.projectSource
    );
  }

  override async resolve(): Promise<PdfEditorModel> {
    if (!this._model) {
      this._model = new PdfEditorModel({
        resource: `${this.workingDir}/${this.filePath}`,
        projectId: this.projectId,
        filePath: this.filePath,
        workingDir: this.workingDir,
      });
    }

    return this._model;
  }

  override toUntyped(): IUntypedPdfEditorInput {
    return {
      resource: `${this.workingDir}/${this.filePath}`,
      workingDir: this.workingDir,
      projectId: this.projectId,
      typeId: PdfEditorInput.ID,
    };
  }
}
