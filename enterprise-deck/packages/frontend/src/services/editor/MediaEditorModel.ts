import { EditorModel } from './EditorModel';
import type { MediaType } from './MediaEditorInput';

export interface IMediaEditorModelOptions {
  resource: string;
  projectId: number;
  filePath: string;
  workingDir: string;
  mediaType: MediaType;
}

export class MediaEditorModel extends EditorModel {
  readonly resource: string;
  readonly projectId: number;
  readonly filePath: string;
  readonly workingDir: string;
  readonly mediaType: MediaType;

  constructor(options: IMediaEditorModelOptions) {
    super();
    this.resource = options.resource;
    this.projectId = options.projectId;
    this.filePath = options.filePath;
    this.workingDir = options.workingDir;
    this.mediaType = options.mediaType;
  }

  override get readonly(): boolean {
    return true;
  }
}
