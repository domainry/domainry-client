/**
 * DiffEditorModel - Model for diff editor
 *
 * Wraps original and modified models for side-by-side comparison.
 */

import { EditorModel } from './EditorModel';

export class DiffEditorModel extends EditorModel {
  protected readonly _originalModel: EditorModel | undefined;
  protected readonly _modifiedModel: EditorModel | undefined;

  get originalModel(): EditorModel | undefined {
    return this._originalModel;
  }

  get modifiedModel(): EditorModel | undefined {
    return this._modifiedModel;
  }

  constructor(originalModel: EditorModel | undefined, modifiedModel: EditorModel | undefined) {
    super();
    this._originalModel = originalModel;
    this._modifiedModel = modifiedModel;
  }

  override async resolve(): Promise<void> {
    await Promise.all([this._originalModel?.resolve(), this._modifiedModel?.resolve()]);
    await super.resolve();
  }

  override isResolved(): boolean {
    return !!(this._originalModel?.isResolved() && this._modifiedModel?.isResolved());
  }

  override dispose(): void {
    // Do not propagate dispose to child models
    // They are managed independently by their inputs
    super.dispose();
  }
}
