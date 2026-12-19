import {
  AgentWorkingTreeData,
  AgentWorkingTreeToolCallMessage,
  ChatTurnData,
  ConversationMessageMetadata,
  DiffStatusMeta,
  StatusMessageCode,
  TurnBoundaryId,
} from '@verdent/shared';
import { BUILTIN_SUBAGENT_NAMES } from '@verdent/shared/constants';
import { makeAutoObservable, observable, runInAction } from 'mobx';
import { nanoid } from 'nanoid';
import { appViewModel } from '@/components/AppViewModel';
import { toastController } from '@/components/Toast';
import { appController } from '@/models/AppController';
import type { ProjectModel } from '@/models/ProjectModel';
import { SessionModel } from '@/models/SessionModel';
import { LogEntry } from '@/services/LogEntry';
import { telemetryService } from '@/services/TelemetryService';
import { getSimpleTelemetryExt, type TelemetryContext } from '@/utils/telemetryUtils';
import { logReviewChangesError } from './logReviewChanges';
import { isReviewerReportText } from './parseReviewerReport';

function parseTimestamp(value: string | undefined): number | null {
  if (!value) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

export type CodeReviewProcessStatus =
  | 'idle'
  | 'running'
  | 'success'
  | 'pending'
  | 'error'
  | 'stopped';

export const CODE_REVIEW_INITIAL_CONTENT_TIMEOUT_MS = 2 * 60 * 1000;

declare global {
  interface Window {
    praxisReview?: {
      available(): boolean;
      rules(content?: string): Promise<string>;
      start(session: string, user: TurnBoundaryId, status: TurnBoundaryId, signal: AbortSignal): Promise<string>;
    };
  }
}

export class DiffSummaryViewModel {
  isActive = false;
  isGenerating = false;
  wasStoppedByUser = false;
  reviewProcessStatus: CodeReviewProcessStatus = 'idle';
  reviewErrorDetail: string | null = null;
  turnData: ChatTurnData | null = null;
  hydratedDiffStatus: DiffStatusMeta | null = null;
  hydratedDiffStatusTurnKey: string | null = null;
  reviewModelOverride: string | null = null;
  private localReport = '';
  private localReview: AbortController | null = null;
  private subscribingLock = false;
  private disposed = false;
  private codeReviewSessionId: string | null = null;
  private codeReviewCleanup: (() => void) | null = null;
  private codeReviewInitialContentTimeout: ReturnType<typeof setTimeout> | null = null;
  private codeReviewStartTime: number | null = null;
  codeReviewStartedAt: number | null = null;
  codeReviewEndedAt: number | null = null;

  private get telemetryContext(): TelemetryContext {
    return {
      session: this.session,
      project: this.project,
      workspace:
        this.project.findWorkspaceBySessionId(this.session.id) ?? this.project.activeWorkspace,
    };
  }

  get reviewerToolCall(): AgentWorkingTreeToolCallMessage<'spawn_subagent'> | null {
    const tree = this.turnData?.agentWorkingTree;
    if (!tree) return null;

    for (const msg of tree.messages) {
      if (
        msg.type === 'toolCall' &&
        msg.toolName === 'spawn_subagent' &&
        msg.toolInput &&
        'subagent_type' in msg.toolInput &&
        msg.toolInput.subagent_type === BUILTIN_SUBAGENT_NAMES.REVIEWER &&
        msg.childTree
      ) {
        return msg as AgentWorkingTreeToolCallMessage<'spawn_subagent'>;
      }
    }

    return null;
  }

  get workingTree(): AgentWorkingTreeData | null {
    return this.reviewerToolCall?.childTree ?? null;
  }

  get workingTreeToolReqId(): string | null {
    return this.reviewerToolCall?.id ?? null;
  }

  get reviewStartTimestamp(): number | null {
    return parseTimestamp(this.reviewerToolCall?.startAt) ?? this.codeReviewStartedAt;
  }

  get reviewEndTimestamp(): number | null {
    return parseTimestamp(this.reviewerToolCall?.endAt) ?? this.codeReviewEndedAt;
  }

  get submitReviewData(): AgentWorkingTreeToolCallMessage<'submit_code_review'> | null {
    const tree = this.turnData?.agentWorkingTree;
    if (!tree) return null;

    for (const msg of tree.messages) {
      if (msg.type === 'toolCall' && msg.toolName === 'submit_code_review') {
        return msg as AgentWorkingTreeToolCallMessage<'submit_code_review'>;
      }
    }

    return null;
  }

  /**
   * A finished review is only meaningful when the sub-chat actually produced
   * review output: a Reviewer subagent tree, a submit_code_review call, or a
   * recognizable report. The coordinator model can occasionally go off-script
   * (e.g. spawn a different subagent) and end the turn "successfully" with
   * nothing to show; surfacing that as success renders an empty card.
   */
  get hasReviewOutput(): boolean {
    return Boolean(this.workingTree || this.submitReviewData || this.reviewerReport);
  }

  get reviewerReport(): string {
    if (this.localReport) return this.localReport;
    const messages = this.workingTree?.messages;
    if (!messages) return '';

    for (let index = messages.length - 1; index >= 0; index--) {
      const message = messages[index];
      if (
        message.type === 'view' &&
        message.textType === 'text' &&
        message.status === 'finished' &&
        isReviewerReportText(message.text)
      ) {
        return message.text;
      }
    }

    return '';
  }

  constructor(
    private readonly session: SessionModel,
    private readonly project: ProjectModel,
    private readonly statusMessageId: TurnBoundaryId | null,
    private readonly userMessageId: TurnBoundaryId | null,
    metadata?: ConversationMessageMetadata | null,
  ) {
    makeAutoObservable(this, {
      turnData: observable.ref,
      hydratedDiffStatus: observable.ref,
      isActive: observable,
      isGenerating: observable,
      wasStoppedByUser: observable,
    });

    const stepChangesCodeReview = metadata?.stepChangesCodeReview;
    this.localReport = stepChangesCodeReview?.localReport ?? '';
    this.wasStoppedByUser = stepChangesCodeReview?.stoppedByUser === true;
    this.codeReviewStartedAt = stepChangesCodeReview?.startedAt ?? null;
    this.codeReviewEndedAt =
      stepChangesCodeReview?.generatedAt && stepChangesCodeReview.generatedAt > 0
        ? stepChangesCodeReview.generatedAt
        : null;
    if (this.codeReviewEndedAt !== null) {
      const persistedStatusCode = stepChangesCodeReview?.statusCode;
      if (
        this.wasStoppedByUser ||
        persistedStatusCode === 'stop' ||
        persistedStatusCode === 'interrupt'
      ) {
        this.reviewProcessStatus = 'stopped';
      } else if (persistedStatusCode === 'pending') {
        this.reviewProcessStatus = 'pending';
      } else if (!persistedStatusCode || persistedStatusCode === 'success') {
        this.reviewProcessStatus = 'success';
      } else {
        this.reviewProcessStatus = 'error';
        this.reviewErrorDetail = stepChangesCodeReview?.errorDetail?.trim() || null;
      }
    }
    if (stepChangesCodeReview?.subSessionId && stepChangesCodeReview.generatedAt === 0) {
      this.resumeCodeReviewListening(stepChangesCodeReview.subSessionId);
    }
  }

  private resumeCodeReviewListening(subSessionId: string) {
    if (this.disposed || this.subscribingLock) return;
    this.subscribingLock = true;

    this.codeReviewSessionId = subSessionId;
    this.codeReviewStartedAt ??= Date.now();
    this.codeReviewEndedAt = null;
    this.isGenerating = true;
    this.isActive = true;
    this.reviewProcessStatus = 'running';
    this.reviewErrorDetail = null;
    this.startCodeReviewInitialContentTimeout();

    const offTurnUpdate = this.project.eventSource.on(
      'stepChangesCodeReview:turnUpdate',
      (sessionId, turnData, seq) => {
        if (sessionId === this.codeReviewSessionId) {
          runInAction(() => {
            this.isGenerating = true;
            this.turnData = turnData;
            if (this.workingTree) this.clearCodeReviewInitialContentTimeout();
          });
        }
      },
    );

    const offEnd = this.project.eventSource.on(
      'stepChangesCodeReview:end',
      (sessionId, code, detail) => this.handleCodeReviewEnd(sessionId, code, detail),
    );

    this.codeReviewCleanup = () => {
      offTurnUpdate();
      offEnd();
    };

    this.subscribingLock = false;
  }

  stopCodeReview() {
    this.localReview?.abort();
    if (this.codeReviewSessionId) {
      this.project.transport.stepChangesCodeReview.stop(this.codeReviewSessionId);
    }
    this.codeReviewEndedAt = Date.now();
    this.logCodeReviewDuration('codereview_stop');
    this.wasStoppedByUser = true;
    this.isGenerating = false;
    this.isActive = false;
    this.reviewProcessStatus = 'stopped';
    this.reviewErrorDetail = null;
    this.cleanupCodeReview();
  }

  private cleanupCodeReview() {
    this.clearCodeReviewInitialContentTimeout();
    if (this.codeReviewCleanup) {
      this.codeReviewCleanup();
      this.codeReviewCleanup = null;
    }
    this.codeReviewSessionId = null;
  }

  private startCodeReviewInitialContentTimeout() {
    this.clearCodeReviewInitialContentTimeout();
    this.codeReviewInitialContentTimeout = setTimeout(() => {
      const subSessionId = this.codeReviewSessionId;
      if (!subSessionId || !this.isGenerating || this.workingTree) return;

      const error = new Error('Reviewer did not return any progress within 2 minutes.');
      this.cleanupCodeReview();
      this.project.transport.stepChangesCodeReview.stop(subSessionId);
      logReviewChangesError(this.telemetryContext, 'codereview_generate', error, {
        session_id: this.session.id,
        sub_session_id: subSessionId,
        error_code: 'INITIAL_CONTENT_TIMEOUT',
      });
      toastController.error({ title: 'Failed to generate code review', error });

      runInAction(() => {
        this.codeReviewEndedAt = Date.now();
        this.codeReviewStartTime = null;
        this.isGenerating = false;
        this.isActive = false;
        this.wasStoppedByUser = false;
        this.reviewProcessStatus = 'error';
        this.reviewErrorDetail = error.message;
      });
    }, CODE_REVIEW_INITIAL_CONTENT_TIMEOUT_MS);
  }

  private clearCodeReviewInitialContentTimeout() {
    if (this.codeReviewInitialContentTimeout === null) return;
    clearTimeout(this.codeReviewInitialContentTimeout);
    this.codeReviewInitialContentTimeout = null;
  }

  private handleCodeReviewEnd(
    sessionId: string,
    code: StatusMessageCode,
    detail?: string,
  ): void {
    if (sessionId !== this.codeReviewSessionId) return;

    this.codeReviewEndedAt = Date.now();

    if (code === 'success') {
      if (this.hasReviewOutput) {
        this.reviewProcessStatus = 'success';
        this.reviewErrorDetail = null;
        this.logCodeReviewDuration('codereview_success');
      } else {
        // The sub-chat finished without producing any review output; showing
        // success would render an empty card that looks stuck. Treat it as a
        // retriable failure instead.
        this.codeReviewStartTime = null;
        const error = new Error('Reviewer finished without producing a review report.');
        this.reviewProcessStatus = 'error';
        this.reviewErrorDetail = error.message;
        logReviewChangesError(this.telemetryContext, 'codereview_generate', error, {
          session_id: this.session.id,
          sub_session_id: sessionId,
          error_code: 'EMPTY_REVIEW_OUTPUT',
        });
        toastController.error({ title: 'Failed to generate code review', error });
      }
    } else if (code === 'stop' || code === 'interrupt') {
      this.reviewProcessStatus = 'stopped';
      this.reviewErrorDetail = null;
      this.logCodeReviewDuration('codereview_stop');
    } else if (code === 'pending') {
      this.reviewProcessStatus = 'pending';
      this.reviewErrorDetail = detail?.trim() || null;
    } else {
      this.codeReviewStartTime = null;
      const error = new Error(detail?.trim() || `Code review failed (${code})`);
      this.reviewProcessStatus = 'error';
      this.reviewErrorDetail = error.message;
      logReviewChangesError(this.telemetryContext, 'codereview_generate', error, {
        session_id: this.session.id,
        sub_session_id: sessionId,
        error_code: code,
      });
      toastController.error({ title: 'Failed to generate code review', error });
    }

    runInAction(() => {
      this.isGenerating = false;
      this.isActive = false;
    });
    this.cleanupCodeReview();
  }

  private logCodeReviewDuration(target: 'codereview_success' | 'codereview_stop') {
    if (!this.codeReviewStartTime) return;
    const endTime = Date.now();
    const startTime = this.codeReviewStartTime;
    const durationMs = endTime - startTime;
    this.codeReviewStartTime = null;
    telemetryService.log(LogEntry.chatDuration, {
      from: 'home',
      page: 'chat',
      type: 'duration',
      target,
      duration: durationMs * 1000,
      ext: {
        ...getSimpleTelemetryExt(),
        start_time: startTime,
        end_time: endTime,
      },
    });
  }

  async generateCodeReview() {
    if (this.disposed) return;
    if (this.subscribingLock) return;
    if (!this.statusMessageId || !this.userMessageId) return;
    this.subscribingLock = true;

    try {
      this.turnData = null;
      this.wasStoppedByUser = false;
      this.codeReviewStartTime = Date.now();
      this.codeReviewStartedAt = this.codeReviewStartTime;
      this.codeReviewEndedAt = null;
      this.isGenerating = true;
      this.isActive = true;
      this.reviewProcessStatus = 'running';
      this.reviewErrorDetail = null;

      if (window.praxisReview?.available()) {
        const control = new AbortController();
        this.localReview = control;
        try {
          const report = await window.praxisReview.start(
            this.session.id, this.userMessageId, this.statusMessageId, control.signal,
          );
          if (!control.signal.aborted && !this.disposed) {
            runInAction(() => {
              this.localReport = report;
              this.reviewProcessStatus = 'success';
              this.logCodeReviewDuration('codereview_success');
            });
          }
        } catch (error) {
          if (!control.signal.aborted) throw error;
        } finally {
          runInAction(() => {
            this.localReview = null;
            this.codeReviewEndedAt = Date.now();
            this.isGenerating = false;
            this.isActive = false;
          });
        }
        return;
      }
      const offTurnUpdate = this.project.eventSource.on(
        'stepChangesCodeReview:turnUpdate',
        (sessionId, turnData, seq) => {
          if (sessionId === this.codeReviewSessionId) {
            runInAction(() => {
              this.isGenerating = true;
              this.turnData = turnData;
              if (this.workingTree) this.clearCodeReviewInitialContentTimeout();
            });
          }
        },
      );

      const offEnd = this.project.eventSource.on(
        'stepChangesCodeReview:end',
        (sessionId, code, detail) => this.handleCodeReviewEnd(sessionId, code, detail),
      );

      this.codeReviewCleanup = () => {
        offTurnUpdate();
        offEnd();
      };

      const subSessionId = nanoid();
      this.codeReviewSessionId = subSessionId;
      this.startCodeReviewInitialContentTimeout();

      const chatboxData = this.session.getCodeReviewChatboxData();
      await this.project.transport.stepChangesCodeReview.start({
        subSessionId,
        sessionId: this.session.id,
        userMessageId: this.userMessageId,
        statusMessageId: this.statusMessageId,
        thinkLevel: chatboxData.thinkLevel,
        agentModel: chatboxData.agentModel,
        planModel: chatboxData.planModel,
        reviewModel: this.reviewModelOverride ?? chatboxData.reviewModel,
        multiModelEnabled: appController.reviewerConfig.multiModel,
      });
    } catch (error) {
      const normalizedError = error instanceof Error ? error : new Error(String(error));
      logReviewChangesError(this.telemetryContext, 'codereview_generate', error, {
        session_id: this.session.id,
      });
      toastController.error({ title: 'Failed to generate code review', error });
      runInAction(() => {
        this.codeReviewEndedAt = Date.now();
        this.codeReviewStartTime = null;
        this.isGenerating = false;
        this.isActive = false;
        this.reviewProcessStatus = 'error';
        this.reviewErrorDetail = normalizedError.message;
      });
      this.cleanupCodeReview();
    } finally {
      this.subscribingLock = false;
    }
  }

  handleClick() {
    this.isActive = true;
    if (this.isGenerating) {
      this.stopCodeReview();
      return;
    }
    if (this.workingTree) {
      this.generateCodeReview();
      return;
    }
    this.generateCodeReview();
  }

  async restoreFromHistory(subSessionId: string) {
    if (this.localReport || this.turnData || this.disposed) return;

    try {
      const history = await this.project.transport.stepChangesCodeReview.getHistory(
        this.session.id,
        subSessionId,
      );
      if (history?.turns?.length) {
        const latestTurn = history.turns[history.turns.length - 1];
        runInAction(() => {
          this.turnData = latestTurn;
          if (this.workingTree) this.clearCodeReviewInitialContentTimeout();
        });
      }
    } catch (error) {
      logReviewChangesError(this.telemetryContext, 'codereview_restore_history', error, {
        session_id: this.session.id,
        sub_session_id: subSessionId,
      });
    }
  }

  setHydratedDiffStatus(diffStatus: DiffStatusMeta | null) {
    this.hydratedDiffStatus = diffStatus;
  }

  setHydratedDiffStatusForTurn(diffStatus: DiffStatusMeta | null, turnKey: string | null) {
    this.hydratedDiffStatus = diffStatus;
    this.hydratedDiffStatusTurnKey = diffStatus ? turnKey : null;
  }

  dispose() {
    this.disposed = true;
    this.localReview?.abort();
    this.cleanupCodeReview();
  }
}
