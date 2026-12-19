/**
 * PdfEditorModel - Model for PDF editor input
 */

import { EditorModel } from './EditorModel';

export interface IPdfEditorModelOptions {
  resource: string;
  projectId: number;
  filePath: string;
  workingDir: string;
}

export class PdfEditorModel extends EditorModel {
  readonly resource: string;
  readonly projectId: number;
  readonly filePath: string;
  readonly workingDir: string;

  constructor(options: IPdfEditorModelOptions) {
    super();
    this.resource = options.resource;
    this.projectId = options.projectId;
    this.filePath = options.filePath;
    this.workingDir = options.workingDir;
  }

  override get readonly(): boolean {
    return true;
  }
}
