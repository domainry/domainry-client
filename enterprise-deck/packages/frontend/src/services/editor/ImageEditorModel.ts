/**
 * ImageEditorModel - 图片编辑器模型
 */

import { EditorModel } from './EditorModel';

export interface IImageEditorModelOptions {
  resource: string;
  projectId: number;
  filePath: string;
  workingDir: string;
}

export class ImageEditorModel extends EditorModel {
  readonly resource: string;
  readonly projectId: number;
  readonly filePath: string;
  readonly workingDir: string;

  constructor(options: IImageEditorModelOptions) {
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
