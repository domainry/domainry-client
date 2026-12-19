import { EditorModel } from './EditorModel';

export interface ISubagentEditorModelOptions {
  toolReqId: string;
  sessionId: string;
  subagentName: string;
}

export class SubagentEditorModel extends EditorModel {
  readonly toolReqId: string;
  readonly sessionId: string;
  readonly subagentName: string;

  constructor(options: ISubagentEditorModelOptions) {
    super();
    this.toolReqId = options.toolReqId;
    this.sessionId = options.sessionId;
    this.subagentName = options.subagentName;
  }

  override get readonly(): boolean {
    return true;
  }

  override async resolve(): Promise<void> {
    if (this.isResolved()) {
      return;
    }
    await super.resolve();
  }
}
