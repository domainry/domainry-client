/**
 * MarkdownPreviewInput - Input representation for markdown preview
 */

import { observable, makeObservable, computed } from 'mobx';
import { EditorInput, EditorInputCapabilities, Verbosity } from './EditorInput';
import { MarkdownPreviewModel } from './MarkdownPreviewModel';
import { extractFirstH1 } from '../../utils/planHelpers';
import { basename } from '../../platform/common/path';
import type { MarkdownReadTransport } from './markdownSourceContext';

export interface IMarkdownPreviewInputOptions {
  sourceId?: string;
  workingDir: string;
  projectId: number;
  filePath?: string;
  content?: string;
  displayName?: string;
  transport?: MarkdownReadTransport;
}

export interface IUntypedMarkdownPreviewInput {
  readonly typeId: string;
  readonly sourceId?: string;
  readonly workingDir: string;
  readonly projectId: number;
  readonly filePath?: string;
  readonly content?: string;
  readonly displayName?: string;
}

export class MarkdownPreviewInput extends EditorInput {
  static readonly ID = 'workbench.editors.markdownPreviewInput';

  readonly sourceId?: string;
  readonly workingDir: string;
  readonly projectId: number;
  readonly filePath?: string;
  readonly content?: string;
  readonly displayName?: string;
  private readonly transport?: MarkdownReadTransport;

  private _model: MarkdownPreviewModel | null = null;

  constructor(options: IMarkdownPreviewInputOptions) {
    super();
    this.sourceId = options.sourceId;
    this.workingDir = options.workingDir;
    this.projectId = options.projectId;
    this.filePath = options.filePath;
    this.content = options.content;
    this.displayName = options.displayName;
    this.transport = options.transport;

    makeObservable<this, '_model'>(this, {
      _model: observable.ref,
      model: computed,
    });
  }

  override get typeId(): string {
    return MarkdownPreviewInput.ID;
  }

  override get capabilities(): EditorInputCapabilities {
    return EditorInputCapabilities.Readonly;
  }

  get model(): MarkdownPreviewModel | null {
    return this._model;
  }

  override getName(): string {
    if (this.filePath) {
      return basename(this.filePath) || this.filePath;
    }
    if (this.displayName) {
      return this.displayName;
    }
    if (this.content) {
      return extractFirstH1(this.content) ?? 'Untitled';
    }
    return 'Untitled';
  }

  override getDescription(verbosity?: Verbosity): string | undefined {
    if (!this.filePath) {
      return undefined;
    }

    if (verbosity === Verbosity.SHORT) {
      return undefined;
    }

    return this.filePath;
  }

  override matches(otherInput: EditorInput): boolean {
    if (otherInput === this) {
      return true;
    }

    if (!(otherInput instanceof MarkdownPreviewInput)) {
      return false;
    }

    if (this.filePath && otherInput.filePath) {
      return (
        this.filePath === otherInput.filePath &&
        this.sourceId === otherInput.sourceId &&
        this.projectId === otherInput.projectId &&
        this.workingDir === otherInput.workingDir
      );
    }

    return this.content === otherInput.content && this.displayName === otherInput.displayName;
  }

  override async resolve(): Promise<MarkdownPreviewModel> {
    if (!this._model) {
      this._model = new MarkdownPreviewModel({
        workingDir: this.workingDir,
        projectId: this.projectId,
        filePath: this.filePath,
        content: this.content,
        displayName: this.displayName,
        transport: this.transport,
      });
    }

    await this._model.resolve();
    return this._model;
  }

  override toUntyped(): IUntypedMarkdownPreviewInput {
    return {
      typeId: MarkdownPreviewInput.ID,
      sourceId: this.sourceId,
      workingDir: this.workingDir,
      projectId: this.projectId,
      filePath: this.filePath,
      content: this.content,
      displayName: this.displayName,
    };
  }
}
