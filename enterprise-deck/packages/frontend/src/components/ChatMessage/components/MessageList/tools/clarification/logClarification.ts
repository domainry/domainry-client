import { buildChatTelemetryAction } from '@/components/ChatMessage/utils/chatTelemetryAction';
import type { ProjectModel } from '@/models/ProjectModel';
import type { SessionModel } from '@/models/SessionModel';
import type { WorkspaceModel } from '@/models/WorkspaceModel';
import { telemetryService } from '@/services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';

export type ClarificationClickTarget =
  | 'clarification_submit'
  | 'clarification_skip'
  | 'clarification_resubmit'
  | 'clarification_resubmit_cancel'
  | 'clarification_resubmit_click'
  | 'clarification_panel_modify'
  | 'clarification_panel_add_more'
  | 'clarification_panel_add_info';

export type ClarificationDisplayTarget = 'clarification' | 'clarification_resubmit_show';

export interface ClarificationLogContext {
  session: SessionModel | null;
  project?: ProjectModel;
  workspace?: WorkspaceModel;
}

export interface ClarificationClickParams {
  questionNum?: number;
  answerNum?: number;
}

export const logClarificationDisplay = async (
  ctx: ClarificationLogContext,
  targetOrQuestionNum: ClarificationDisplayTarget | number,
  questionNum?: number,
) => {
  try {
    const target = typeof targetOrQuestionNum === 'string' ? targetOrQuestionNum : 'clarification';
    const qNum = typeof targetOrQuestionNum === 'number' ? targetOrQuestionNum : questionNum;

    telemetryService.log(
      LogEntry.clarification,
      await buildChatTelemetryAction(ctx, 'display', target, {
        ...(qNum !== undefined && { question_num: qNum }),
      }),
    );
  } catch (error) {
    console.warn('Clarification display telemetry error:', error);
  }
};

export const logClarificationClick = async (
  ctx: ClarificationLogContext,
  target: ClarificationClickTarget,
  params?: ClarificationClickParams,
) => {
  try {
    telemetryService.log(
      LogEntry.clarification,
      await buildChatTelemetryAction(ctx, 'click', target, {
        ...(params?.questionNum !== undefined && { question_num: params.questionNum }),
        ...(params?.answerNum !== undefined && { answer_num: params.answerNum }),
      }),
    );
  } catch (error) {
    console.warn('Clarification click telemetry error:', error);
  }
};
