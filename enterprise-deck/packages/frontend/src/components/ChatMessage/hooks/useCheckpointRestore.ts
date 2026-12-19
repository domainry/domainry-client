import { t } from '@lingui/core/macro';
import type {
  ChatTurnData,
  ConversationMessageMetadata,
  TurnBoundaryId,
  UserMessageBody,
} from '@verdent/shared';
import {
  CODE_REVIEW_FIX_DETAILS_MARKER,
  isCodeReviewFixRequestText,
  isLegacyTurnBoundaryId,
  messageSerializer,
  normalizeVisibleUserText,
} from '@verdent/shared/functions';
import { useCallback } from 'react';
import { buildChatTelemetryAction } from '@/components/ChatMessage/utils/chatTelemetryAction';

import { appController } from '../../../models/AppController';
import type { SessionModel } from '../../../models/SessionModel';
import { ipcService } from '../../../services/IPCService';
import { LogEntry } from '../../../services/LogEntry';
import { telemetryService } from '../../../services/TelemetryService';
import { confirmDialog } from '../../../utils/dialog';
import { stripGatewayPrefix } from '../../../utils/parseGatewayHeader';
import { appViewModel } from '../../AppViewModel';
import { useChatMessageContext } from './useChatMessageContext';

interface RestoreCheckpointParams {
  checkpointId?: string | null;
  userMessageId?: TurnBoundaryId | null;
  body: UserMessageBody;
  skipConfirmation?: boolean;
  skipWorkspaceRestore?: boolean;
  rollbackTimestamp?: number;
}

const CODE_REVIEW_FIX_STOP_TIMEOUT_MS = 15_000;

function isCodeReviewFixMessage(message: UserMessageBody): boolean {
  return isCodeReviewFixRequestText(messageSerializer.userMessageToText(message));
}

function isSessionRunActive(session: SessionModel): boolean {
  return session.stopping || session.status === 'running' || session.lastTurn?.wip === true;
}

function waitForSessionRunToStop(session: SessionModel): Promise<void> {
  if (!isSessionRunActive(session)) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      if (!isSessionRunActive(session)) {
        window.clearInterval(timer);
        resolve();
        return;
      }
      if (Date.now() - startedAt >= CODE_REVIEW_FIX_STOP_TIMEOUT_MS) {
        window.clearInterval(timer);
        reject(new Error('Timed out waiting for the active fix to stop'));
      }
    }, 50);
  });
}

async function stopCodeReviewFixBeforeRollback(session: SessionModel): Promise<void> {
  if (!isSessionRunActive(session)) return;
  if (!session.stopping) {
    await session.stop('code_review_fix_rollback', 'rollback');
  }
  await waitForSessionRunToStop(session);
}

function toVisibleRollbackMessage(message: UserMessageBody): UserMessageBody {
  const messageWithoutGateway = stripGatewayPrefix(message);
  const rawText = messageSerializer.userMessageToText(messageWithoutGateway);
  if (!rawText.includes(CODE_REVIEW_FIX_DETAILS_MARKER)) return messageWithoutGateway;
  const visibleText = normalizeVisibleUserText(rawText);
  return {
    ...messageWithoutGateway,
    content: [
      {
        type: 'paragraph',
        content: visibleText ? [{ type: 'text', text: visibleText }] : [],
      },
    ],
  };
}

function clearCodeReviewFixStatus(
  metadata: ConversationMessageMetadata | null | undefined,
): ConversationMessageMetadata | null | undefined {
  const codeReview = metadata?.stepChangesCodeReview;
  if (!codeReview) return metadata;
  const {
    userPendingStatus: _userPendingStatus,
    fixRequestedAt: _fixRequestedAt,
    fixRequestId: _fixRequestId,
    ...restCodeReview
  } = codeReview;
  if (_userPendingStatus === undefined && _fixRequestedAt === undefined) return metadata;
  return {
    ...metadata,
    stepChangesCodeReview: restCodeReview,
  };
}

export function useCheckpointRestore() {
  const {
    session,
    chatboxRef,
    project,
    managerMode,
    managerSession,
    onManagerRollbackHistoryReset,
    telemetryPage,
  } = useChatMessageContext();

  const restoreCheckpoint = useCallback(
    async (params: RestoreCheckpointParams) => {
      if (params.userMessageId == null) return;
      const checkpointId = params.checkpointId ?? '';
      const userMessageId = params.userMessageId;
      if (!params.skipWorkspaceRestore && !checkpointId) return;
      const visibleTurnsBeforeRestore = getRollbackViewTurns({
        sessionTurns: session.chatTurns,
        managerMode: !!managerMode,
        managerTurns: managerSession?.currentViewVisibleWindow?.turns,
        telemetryPage,
      });
      const targetTurnIndex = visibleTurnsBeforeRestore?.findIndex(
        turn => String(turn.userMessageId) === String(userMessageId),
      ) ?? -1;
      const targetTurn =
        targetTurnIndex >= 0 ? visibleTurnsBeforeRestore?.[targetTurnIndex] : undefined;
      const previousStatusTurn =
        targetTurnIndex > 0
          ? findLastStatusTurn(visibleTurnsBeforeRestore?.slice(0, targetTurnIndex))
          : undefined;
      const previousStatusMetadata = previousStatusTurn?.metadata;
      const isRollingBackCodeReviewFix = isCodeReviewFixMessage(params.body);

      const managerRollbackHistoryResetRequest =
        managerMode && managerSession
          ? { sessionId: session.id, viewId: managerSession.currentViewId }
          : undefined;

      if (!params.skipConfirmation) {
        const confirmed = await confirmDialog(
          t`Restore to this checkpoint? This will reset your workspace to the state after this message.`,
        );
        if (!confirmed) return;
      }

      telemetryService.log(
        LogEntry.checkpoint,
        await buildChatTelemetryAction(
          { session, project, workspace: project.activeWorkspace },
          'click',
          'ckp_confirm',
          {
            input: messageSerializer.userMessageToText(params.body),
            rollback_target_user_message_id: String(userMessageId),
            rollback_target_status_message_id:
              targetTurn?.statusMessageId == null ? null : String(targetTurn.statusMessageId),
            rollback_previous_status_message_id:
              previousStatusTurn?.statusMessageId == null
                ? null
                : String(previousStatusTurn.statusMessageId),
            rollback_visible_turn_count: visibleTurnsBeforeRestore?.length ?? null,
            rollback_view_id: managerSession?.currentViewId ?? null,
            rollback_surface: telemetryPage ?? null,
          },
        ),
      );

      try {
        if (isRollingBackCodeReviewFix) {
          await stopCodeReviewFixBeforeRollback(session);
        }
        if (managerMode) {
          deleteSessionAutomations(session.id, params.rollbackTimestamp).catch(() => {});
        }
        const checkpointService = project.transport.checkpoints;
        await session.reloadHistoryFromBaseline(
          async () => {
            await checkpointService.restoreCheckpoint(
              session.id,
              checkpointId,
              userMessageId,
              {
                skipWorkspaceRestore: params.skipWorkspaceRestore,
              },
            );

            const previousStatusMessageId = previousStatusTurn?.statusMessageId;
            if (isRollingBackCodeReviewFix && previousStatusMessageId != null) {
              const latestMetadata = isLegacyTurnBoundaryId(previousStatusMessageId)
                ? ((await project.transport.messages.findMetadata(previousStatusMessageId)) ??
                  previousStatusMetadata)
                : previousStatusMetadata;
              const restoredMetadata = clearCodeReviewFixStatus(latestMetadata);
              if (restoredMetadata !== latestMetadata) {
                if (isLegacyTurnBoundaryId(previousStatusMessageId)) {
                  await project.transport.messages.updateMetadata(
                    previousStatusMessageId,
                    restoredMetadata ?? null,
                  );
                }
                session.updateTurnMetadataByStatusMessageId(
                  previousStatusMessageId,
                  restoredMetadata ?? null,
                );
              }
            }

            if (chatboxRef.current) {
              await chatboxRef.current.restoreUserMessage(
                toVisibleRollbackMessage(params.body),
              );
            }
          },
          { keepReplyPanel: !!managerMode },
        );

        await appController.refreshAfterHistoryReset(session.projectId, session.id);
        const rebuiltVisibleTurns = getRollbackViewTurns({
          sessionTurns: session.chatTurns,
          managerMode: !!managerMode,
          managerTurns: managerSession?.currentViewVisibleWindow?.turns,
          telemetryPage,
        });
        const rebuiltLastTurn = rebuiltVisibleTurns?.at(-1);
        const rebuiltLastStatusTurn = findLastStatusTurn(rebuiltVisibleTurns);
        telemetryService.bizLog('info', 'rollback_history_rebuilt', {
          session_id: session.id,
          target_message_id: String(userMessageId),
          target_turn_found_before_restore: targetTurn !== undefined,
          expected_previous_status_message_id:
            previousStatusTurn?.statusMessageId == null
              ? null
              : String(previousStatusTurn.statusMessageId),
          rebuilt_turn_count: rebuiltVisibleTurns?.length ?? null,
          rebuilt_last_user_message_id:
            rebuiltLastTurn?.userMessageId == null ? null : String(rebuiltLastTurn.userMessageId),
          rebuilt_last_status_message_id:
            rebuiltLastStatusTurn?.statusMessageId == null
              ? null
              : String(rebuiltLastStatusTurn.statusMessageId),
          rollback_view_id: managerSession?.currentViewId ?? null,
          rollback_surface: telemetryPage ?? null,
        });
        if (managerRollbackHistoryResetRequest) {
          onManagerRollbackHistoryReset?.(managerRollbackHistoryResetRequest);
        }
      } catch (error) {
        appViewModel.showErrorToast(t`Failed to restore checkpoint`, error);
      }
    },
    [
      session,
      chatboxRef,
      project,
      managerMode,
      managerSession,
      onManagerRollbackHistoryReset,
      telemetryPage,
    ],
  );

  return { restoreCheckpoint };
}

function getRollbackViewTurns(input: {
  sessionTurns: ChatTurnData[];
  managerMode: boolean;
  managerTurns?: ChatTurnData[];
  telemetryPage?: string;
}): ChatTurnData[] | null {
  if (input.telemetryPage === 'reply') return null;
  if (input.managerMode) return input.managerTurns ?? null;
  return input.sessionTurns;
}

function findLastStatusTurn(turns: ChatTurnData[] | null | undefined): ChatTurnData | undefined {
  if (!turns) return undefined;
  for (let index = turns.length - 1; index >= 0; index--) {
    const turn = turns[index];
    if (turn?.statusMessageId != null) return turn;
  }
  return undefined;
}

export async function deleteSessionAutomations(sessionId: string, createdAfter?: number) {
  const allJobs = await ipcService.automations.list();
  const jobs = allJobs.filter(job => {
    if (job.group_id !== sessionId) return false;
    if (createdAfter !== undefined && job.created_at) {
      return new Date(job.created_at).getTime() > createdAfter;
    }
    return true;
  });

  await Promise.all(jobs.map(job => ipcService.automations.delete(job.job_id)));
}
