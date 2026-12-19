import type { AgentWorkingTreeData, ToolCallStatus } from '@verdent/shared';
import { computed, makeObservable, observable } from 'mobx';
import type { AgentWorkingTreeScene } from '../../components/ChatMessage/context/AgentWorkingTreeContext';
import { EditorInput, EditorInputCapabilities, type Verbosity } from './EditorInput';
import { SubagentEditorModel } from './SubagentEditorModel';

export const SUBAGENT_EDITOR_GROUP_ID = 'subagent';

export interface ISubagentEditorInputOptions {
  toolReqId: string;
  parentToolReqId?: string;
  subagentIndex?: number;
  sessionId: string;
  subagentName: string;
  workingTree?: AgentWorkingTreeData;
  scene?: AgentWorkingTreeScene;
  toolStatus?: ToolCallStatus;
}

export class SubagentEditorInput extends EditorInput {
  static readonly ID = 'workbench.editors.subagentEditorInput';

  readonly toolReqId: string;
  readonly parentToolReqId?: string;
  readonly subagentIndex?: number;
  readonly sessionId: string;
  readonly subagentName: string;
  readonly workingTree?: AgentWorkingTreeData;
  readonly scene: AgentWorkingTreeScene;
  readonly toolStatus?: ToolCallStatus;

  private _model: SubagentEditorModel | null = null;

  constructor(options: ISubagentEditorInputOptions) {
    super();
    this.toolReqId = options.toolReqId;
    this.parentToolReqId = options.parentToolReqId;
    this.subagentIndex = options.subagentIndex;
    this.sessionId = options.sessionId;
    this.subagentName = options.subagentName;
    this.workingTree = options.workingTree;
    this.scene = options.scene ?? '';
    this.toolStatus = options.toolStatus;

    makeObservable<this, '_model'>(this, {
      _model: observable.ref,
      model: computed,
    });
  }

  override get typeId(): string {
    return SubagentEditorInput.ID;
  }

  override get capabilities(): EditorInputCapabilities {
    return EditorInputCapabilities.Readonly;
  }

  override get resource(): string {
    return `subagent:${this.sessionId}:${this.toolReqId}`;
  }

  get model(): SubagentEditorModel | null {
    return this._model;
  }

  override getName(): string {
    return this.subagentName;
  }

  override getDescription(_verbosity?: Verbosity): string | undefined {
    return 'Subagent';
  }

  override async resolve(): Promise<SubagentEditorModel> {
    if (!this._model) {
      this._model = new SubagentEditorModel({
        toolReqId: this.toolReqId,
        sessionId: this.sessionId,
        subagentName: this.subagentName,
      });
    }

    await this._model.resolve();
    return this._model;
  }

  override matches(other: EditorInput | unknown): boolean {
    if (this === other) return true;

    if (other instanceof SubagentEditorInput) {
      return this.sessionId === other.sessionId && this.toolReqId === other.toolReqId;
    }

    return false;
  }

  override toUntyped(): null {
    return null;
  }
}
