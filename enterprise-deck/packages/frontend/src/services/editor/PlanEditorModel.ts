/**
 * PlanEditorModel - Model for plan editor input
 */

import { computed, makeObservable, observable } from 'mobx';
import { EditorModel } from './EditorModel';

export interface IPlanEditorModelOptions {
  toolReqId: string;
  sessionId: string;
  markdown: string;
  editable: boolean;
  title: string;
  projectId: number;
  workingDir: string;
}

export class PlanEditorModel extends EditorModel {
  readonly toolReqId: string;
  readonly sessionId: string;
  readonly editable: boolean;
  readonly title: string;
  readonly projectId: number;
  readonly workingDir: string;

  private _markdown: string;

  constructor(options: IPlanEditorModelOptions) {
    super();
    this.toolReqId = options.toolReqId;
    this.sessionId = options.sessionId;
    this.editable = options.editable;
    this.title = options.title;
    this.projectId = options.projectId;
    this.workingDir = options.workingDir;
    this._markdown = options.markdown;

    makeObservable<this, '_markdown'>(this, {
      _markdown: observable,
      markdown: computed,
    });
  }

  get markdown(): string {
    return this._markdown;
  }

  override get readonly(): boolean {
    return !this.editable;
  }

  override async resolve(): Promise<void> {
    if (this.isResolved()) {
      return;
    }
    await super.resolve();
  }
}
