/**
 * BrowserEditorModel - Browser editor model
 * Stores the initial URL for the embedded browser tab.
 */

import { EditorModel } from './EditorModel';

export interface IBrowserEditorModelOptions {
  url: string;
}

export class BrowserEditorModel extends EditorModel {
  readonly url: string;

  constructor(options: IBrowserEditorModelOptions) {
    super();
    this.url = options.url;
  }

  override get readonly(): boolean {
    return true;
  }
}
