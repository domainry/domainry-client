import { EditorModel } from './EditorModel';
import type { OfficeType } from './OfficeEditorInput';

export interface IOfficeEditorModelOptions {
  resource: string;
  projectId: number;
  filePath: string;
  workingDir: string;
  officeType: OfficeType;
}

export class OfficeEditorModel extends EditorModel {
  readonly resource: string;
  readonly projectId: number;
  readonly filePath: string;
  readonly workingDir: string;
  readonly officeType: OfficeType;

  constructor(options: IOfficeEditorModelOptions) {
    super();
    this.resource = options.resource;
    this.projectId = options.projectId;
    this.filePath = options.filePath;
    this.workingDir = options.workingDir;
    this.officeType = options.officeType;
  }

  override get readonly(): boolean {
    return true;
  }
}
