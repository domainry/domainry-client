import { buildChatTelemetryAction } from '@/components/ChatMessage/utils/chatTelemetryAction';
import type { TurnBoundaryId } from '@verdent/shared';
import type { ProjectModel } from '@/models/ProjectModel';
import type { SessionModel } from '@/models/SessionModel';
import type { WorkspaceModel } from '@/models/WorkspaceModel';
import { telemetryService } from '@/services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';
import { TelemetryContext } from '@/utils/telemetryUtils';
import { useEffect, useRef } from 'react';

export type ReviewChangesDisplayTarget =
  | 'review_changes'
  | 'review_changes_codereview'
  | 'codereview';

export type ReviewChangesClickTarget =
  | 'codereview'
  | 'codereview_refresh'
  | 'codereview_stop'
  | 'codereview_expand'
  | 'codereview_process_expand'
  | 'codereview_fullwindow'
  | 'codereview_view'
  | 'codereview_fix'
  | 'codereview_rollback'
  | 'codereview_model_click'
  | 'codereview_think_click'
  | 'step_changes'
  | 'open_filelink_changes'
  | 'open_in_editor';

export interface ReviewChangesLogContext extends TelemetryContext {
  messageId?: TurnBoundaryId;
  fileChangesCount?: number;
}

export interface ReviewChangesExtParams {
  message_id?: TurnBoundaryId;
  file_changes_count?: number;
  file_path?: string;
  roll_back_filepath?: string;
}

export const createReviewChangesLogContext = (
  session: SessionModel | null,
  project?: ProjectModel,
  workspace?: WorkspaceModel,
): ReviewChangesLogContext => ({
  session,
  project,
  workspace,
});

export const logReviewChangesDisplay = async (
  ctx: ReviewChangesLogContext,
  target: ReviewChangesDisplayTarget = 'review_changes',
  extParams?: ReviewChangesExtParams,
) => {
  try {
    telemetryService.log(
      LogEntry.reviewChanges,
      await buildChatTelemetryAction(ctx, 'display', target, {
        source: 'codereview',
        ...extParams,
      }),
    );
  } catch (error) {
    console.warn('Review changes display telemetry error:', error);
  }
};

export const useReviewChangesDisplayLog = (
  ctx: ReviewChangesLogContext,
  target: ReviewChangesDisplayTarget,
  shouldLog: boolean,
  extParams?: ReviewChangesExtParams,
) => {
  const hasLogged = useRef(false);
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;

  useEffect(() => {
    if (shouldLog && !hasLogged.current) {
      hasLogged.current = true;
      logReviewChangesDisplay(ctxRef.current, target, extParams);
    }
  }, [shouldLog, target, extParams]);
};

export type CodeReviewAction = 'refresh' | 'stop' | 'copy' | 'close';

export const getCodeReviewClickTarget = (action: CodeReviewAction): ReviewChangesClickTarget => {
  return `review_changes_codereview_${action}` as ReviewChangesClickTarget;
};

export const logReviewChangesClick = async (
  ctx: ReviewChangesLogContext,
  target: ReviewChangesClickTarget,
  extParams?: ReviewChangesExtParams,
) => {
  try {
    telemetryService.log(
      LogEntry.reviewChanges,
      await buildChatTelemetryAction(ctx, 'click', target, {
        source: 'codereview',
        ...extParams,
      }),
    );
  } catch (error) {
    console.warn('Review changes click telemetry error:', error);
  }
};

export type ReviewChangesErrorTarget =
  | 'codereview_generate'
  | 'codereview_restore_history'
  | 'codereview_fix';

export const logReviewChangesError = async (
  ctx: ReviewChangesLogContext,
  target: ReviewChangesErrorTarget,
  error: unknown,
  extParams?: Record<string, unknown>,
) => {
  try {
    telemetryService.log(
      LogEntry.reviewChanges,
      await buildChatTelemetryAction(ctx, 'error', target, {
        source: 'codereview',
        error_message: error instanceof Error ? error.message : String(error),
        error_stack: error instanceof Error ? error.stack : undefined,
        ...extParams,
      }),
    );
  } catch (telemetryError) {
    console.warn('Review changes error telemetry failed:', telemetryError);
  }
};
