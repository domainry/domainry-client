/**
 * PlanEditorInput - Represents a plan document opened in the editor
 */

import {
  formatLegacyPlanFileName,
  formatPlanFileName,
  sanitizeFileName,
} from '@verdent/shared/utils';
import { computed, makeObservable, observable } from 'mobx';
import type { ProjectSourceKind } from '../../models/projectSource';
import { joinPath } from '../../platform/common/path';
import { EditorInput, EditorInputCapabilities, type Verbosity } from './EditorInput';
import { PlanEditorModel } from './PlanEditorModel';

export interface IPlanEditorInputOptions {
  toolReqId: string;
  sessionId: string;
  markdown: string;
  editable: boolean;
  title?: string;
  workspaceId: string;
  projectId: number;
  projectSource?: ProjectSourceKind;
  workingDir: string;
  sourcePath?: string;
}

export { formatLegacyPlanFileName, formatPlanFileName, sanitizeFileName };

export class PlanEditorInput extends EditorInput {
  static readonly ID = 'workbench.editors.planEditorInput';

  readonly toolReqId: string;
  readonly sessionId: string;
  readonly markdown: string;
  readonly editable: boolean;
  readonly title: string;
  readonly projectId: number;
  readonly projectSource: ProjectSourceKind;
  readonly workingDir: string;
  readonly workspaceId: string;
  readonly sourcePath?: string;

  private _model: PlanEditorModel | null = null;

  constructor(options: IPlanEditorInputOptions) {
    super();
    this.toolReqId = options.toolReqId;
    this.sessionId = options.sessionId;
    this.markdown = options.markdown;
    this.editable = options.editable;
    this.title = options.title || this.extractTitle(options.markdown) || 'Plan';
    this.projectId = options.projectId;
    this.projectSource = options.projectSource ?? 'local';
    this.workingDir = options.workingDir;
    this.workspaceId = options.workspaceId;
    this.sourcePath = options.sourcePath;

    makeObservable<this, '_model'>(this, {
      _model: observable.ref,
      model: computed,
    });
  }

  private extractTitle(markdown: string): string | null {
    const match = markdown.match(/^#\s+(.+)$/m);
    return match ? match[1].trim() : null;
  }

  override get typeId(): string {
    return PlanEditorInput.ID;
  }

  override get capabilities(): EditorInputCapabilities {
    return this.editable ? EditorInputCapabilities.None : EditorInputCapabilities.Readonly;
  }

  override get resource(): string {
    return `plan:${this.projectSource}:${this.projectId}:${this.sessionId}:${this.toolReqId}`;
  }

  get model(): PlanEditorModel | null {
    return this._model;
  }

  /**
   * 获取plan文件路径，非绝对路径，按需执行
   * 实例化plan文件的时候，需要传入对应的projectId和workspaceId
   * 这是plan的实际路径地址，参考了PlanEditorPane.tsx内容
   */
  get filePath(): string {
    const sanitizedTitle = sanitizeFileName(this.title || 'plan');
    const fileName = formatPlanFileName(this.sessionId, this.toolReqId, sanitizedTitle);
    return joinPath(`${this.projectId}`, this.workspaceId, fileName);
  }

  override getName(): string {
    return sanitizeFileName(this.title) || 'plan';
  }

  override getDescription(_verbosity?: Verbosity): string | undefined {
    return 'Plan';
  }

  override async resolve(): Promise<PlanEditorModel> {
    if (!this._model) {
      this._model = new PlanEditorModel({
        toolReqId: this.toolReqId,
        sessionId: this.sessionId,
        markdown: this.markdown,
        editable: this.editable,
        title: this.title,
        projectId: this.projectId,
        workingDir: this.workingDir,
      });
    }

    await this._model.resolve();
    return this._model;
  }

  override matches(other: EditorInput | unknown): boolean {
    if (this === other) return true;

    if (other instanceof PlanEditorInput) {
      return (
        this.projectSource === other.projectSource &&
        this.projectId === other.projectId &&
        this.sessionId === other.sessionId &&
        this.toolReqId === other.toolReqId
      );
    }

    return false;
  }

  override toUntyped(): null {
    // Plan tabs are not persisted
    return null;
  }
}
