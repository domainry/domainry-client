/**
 * ChangesEditorInput - 表示查看多个文件 changes 的编辑器输入
 *
 * 用于 EditorV2 架构中的 "Review All Changes" 功能
 */

import { t } from '@lingui/core/macro';
import { messageSerializer } from '@verdent/shared/functions';
import { makeObservable, observable } from 'mobx';
import type { ModelTransport } from '../../models/modelTransport';
import { appController } from '../../models/AppController';
import type { ChangesEditorModel } from './ChangesEditorModel';
import { EditorInput, EditorInputCapabilities, type Verbosity } from './EditorInput';

export interface IUntypedChangesEditorInput {
  sessionId: string;
  fromCheckpointId?: string;
  toCheckpointId?: string;
  commitHash?: string;
  projectId?: number;
  label?: string;
  options?: {
    pinned?: boolean;
    preserveFocus?: boolean;
  };
}

export class ChangesEditorInput extends EditorInput {
  private cachedModel: ChangesEditorModel | undefined;

  readonly sessionId?: string;
  readonly fromCheckpointId?: string;
  readonly toCheckpointId?: string;
  readonly commitHash?: string;
  readonly commitMessage?: string;
  readonly projectId?: number;
  readonly workingDir?: string;
  readonly breadcrumbPath?: string;
  private readonly transport?: ModelTransport;

  // 定位参数 - 用于滚动到指定文件和行号
  targetFile?: string;
  targetLine?: number;
  targetLineEnd?: number;
  revealIntent = 0; // 跳转意图计数器，用于确保重复定位也会触发

  constructor(
    sessionId?: string,
    fromCheckpointId?: string,
    toCheckpointId?: string,
    commitHash?: string,
    projectId?: number,
    workingDir?: string,
    breadcrumbPath?: string,
    commitMessage?: string,
    transport?: ModelTransport,
  ) {
    super();
    this.sessionId = sessionId;
    this.fromCheckpointId = fromCheckpointId;
    this.toCheckpointId = toCheckpointId;
    this.commitHash = commitHash;
    this.commitMessage = commitMessage;
    this.projectId = projectId;
    this.workingDir = workingDir;
    this.breadcrumbPath = breadcrumbPath;
    this.transport = transport;

    // 标记定位参数为 observable
    makeObservable(this, {
      targetFile: observable,
      targetLine: observable,
      targetLineEnd: observable,
      revealIntent: observable,
    });
  }

  /**
   * 设置定位目标 - 用于滚动到指定文件和行号
   */
  setRevealTarget(targetFile?: string, targetLine?: number, targetLineEnd?: number): void {
    this.targetFile = targetFile;
    this.targetLine = targetLine;
    this.targetLineEnd = targetLineEnd;
    this.revealIntent += 1;
  }

  override get typeId(): string {
    return 'workbench.editors.changesEditorInput';
  }

  override get editorId(): string | undefined {
    return 'workbench.editors.changesEditor';
  }

  override get capabilities(): EditorInputCapabilities {
    return EditorInputCapabilities.Readonly;
  }

  override getName(_?: Verbosity): string {
    // Commit diff 模式：显示 shortHash 和 commitMessage
    if (this.commitHash) {
      const shortHash = this.commitHash.substring(0, 7);
      if (this.commitMessage) {
        const firstLine = this.commitMessage.split('\n')[0];
        const truncatedMessage = firstLine.length > 20 ? `${firstLine.slice(0, 20)}...` : firstLine;
        return `${shortHash} - ${truncatedMessage}`;
      }
      return shortHash;
    }

    // Session changes 模式：显示 checkpoint 信息并尝试提取用户消息预览
    if (this.sessionId && this.fromCheckpointId && this.toCheckpointId) {
      if (this.projectId) {
        const project = appController.getProject(this.projectId);
        if (project) {
          const session = project.getSession(this.sessionId);
          if (session) {
            const targetTurn = session.chatTurns.find(
              turn =>
                turn.userCheckpointId === this.fromCheckpointId &&
                turn.statusCheckpointId === this.toCheckpointId,
            );
            if (targetTurn?.userMessage) {
              const text = messageSerializer.userMessageToText(targetTurn.userMessage);
              const preview = text.length > 25 ? `${text.slice(0, 25)}...` : text;

              return t`Step Changes: ${preview}`;
            }
          }
        }
      }
      // 降级策略：无法获取消息时使用简短格式
      return t`Step Changes`;
    }

    // 全量 changes 模式：动态查找 session name
    if (this.sessionId) {
      if (this.projectId) {
        const project = appController.getProject(this.projectId);
        if (project) {
          const session = project.getSession(this.sessionId);
          if (session?.name) {
            return t`Task Changes: ${session.name}`;
          }
        }
      }
      return t`Task Changes`;
    }

    return t`Changes`;
  }

  override async resolve(): Promise<ChangesEditorModel> {
    if (this.cachedModel) {
      return this.cachedModel;
    }

    // 动态导入避免循环依赖
    const { ChangesEditorModel } = await import('./ChangesEditorModel');

    const model = new ChangesEditorModel(
      this.sessionId,
      this.fromCheckpointId,
      this.toCheckpointId,
      this.commitHash,
      this.projectId,
      this.workingDir,
      this.transport,
    );

    await model.load();
    this.cachedModel = model;
    return model;
  }

  override matches(other: EditorInput): boolean {
    if (!(other instanceof ChangesEditorInput)) {
      return false;
    }

    return (
      this.sessionId === other.sessionId &&
      this.fromCheckpointId === other.fromCheckpointId &&
      this.toCheckpointId === other.toCheckpointId &&
      this.commitHash === other.commitHash &&
      this.commitMessage === other.commitMessage &&
      this.projectId === other.projectId &&
      this.workingDir === other.workingDir &&
      this.breadcrumbPath === other.breadcrumbPath &&
      this.transport === other.transport
    );
  }

  override toUntyped(): IUntypedChangesEditorInput | undefined {
    if (!this.sessionId && !this.commitHash) {
      return undefined;
    }

    return {
      sessionId: this.sessionId!,
      fromCheckpointId: this.fromCheckpointId,
      toCheckpointId: this.toCheckpointId,
      commitHash: this.commitHash,
      projectId: this.projectId,
    };
  }

  override dispose(): void {
    super.dispose();
    this.cachedModel?.dispose();
    this.cachedModel = undefined;
  }
}
