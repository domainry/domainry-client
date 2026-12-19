import { isOrdinaryRunningPromptMessage, type UserMessageBody } from '@verdent/shared';
import type { ChatboxSendSource } from './types';

export interface ShouldSteerRunningMessageInput {
  sessionStatus?: string;
  lastTurnWip?: boolean;
  expectedTurnId?: string | number | null;
  hasPermissionPending?: boolean;
  projectType?: string;
  source?: ChatboxSendSource;
  editingQueueMessageId?: string | number | null;
  message: Pick<
    UserMessageBody,
    'mode' | 'initiatedByManager' | 'notification' | 'reply_to' | 'planRules'
  >;
}

export function shouldSteerRunningMessage(input: ShouldSteerRunningMessageInput): boolean {
  if (input.source !== 'steer') return false;
  if (input.projectType === 'remote') return false;
  if (input.expectedTurnId === null || input.expectedTurnId === undefined) return false;
  if (input.hasPermissionPending === true) return false;
  if (input.editingQueueMessageId !== null && input.editingQueueMessageId !== undefined) {
    return false;
  }
  if (input.sessionStatus !== 'running' && input.lastTurnWip !== true) return false;

  return isOrdinaryRunningPromptMessage(input.message);
}

export function shouldFallbackSteerFailureToQueue(error: unknown): boolean {
  if (shouldFallbackDirectSendFailureToQueue(error)) return true;

  const code =
    error instanceof Error ? error.message : typeof error === 'string' ? error : undefined;
  const errorCode =
    typeof error === 'object' && error !== null && 'errorCode' in error
      ? (error as { errorCode?: unknown }).errorCode
      : undefined;

  return (
    code === 'runningSteerTargetInactive' ||
    errorCode === 'runningSteerTargetInactive'
  );
}

/**
 * A direct send may race with stale client session state after an event-stream
 * outage. Only an authoritative `agentBusy` response proves that the server
 * rejected this delivery, so it is safe to preserve the message in the queue.
 * Ambiguous transport errors must still bubble to avoid duplicate delivery.
 */
export function shouldFallbackDirectSendFailureToQueue(error: unknown): boolean {
  const code =
    error instanceof Error ? error.message : typeof error === 'string' ? error : undefined;
  const errorCode =
    typeof error === 'object' && error !== null && 'errorCode' in error
      ? (error as { errorCode?: unknown }).errorCode
      : undefined;

  return code === 'agentBusy' || errorCode === 'agentBusy';
}

export type RunningAwareUserMessageSendResult =
  | { kind: 'sent' }
  | { kind: 'queued' }
  | { kind: 'blocked' };

export interface RunningAwareUserMessageSendInput {
  sessionStatus?: string;
  lastTurnWip?: boolean;
  expectedTurnId?: string | number | null;
  hasPermissionPending?: boolean;
  hasQueuedMessages?: boolean;
  queuePausedByInterruption?: boolean;
  projectType?: string;
  source: ChatboxSendSource;
  editingQueueMessageId?: string | number | null;
  message: Pick<
    UserMessageBody,
    'mode' | 'initiatedByManager' | 'notification' | 'reply_to' | 'planRules'
  >;
  sendMessage: (options: { expectedTurnId?: string | number | null }) => Promise<boolean>;
  addToQueue: () => Promise<boolean>;
}

export async function sendRunningAwareUserMessage(
  input: RunningAwareUserMessageSendInput,
): Promise<RunningAwareUserMessageSendResult> {
  const sendDirect = async (): Promise<RunningAwareUserMessageSendResult> => {
    try {
      return (await input.sendMessage({})) ? { kind: 'sent' } : { kind: 'blocked' };
    } catch (error) {
      if (!shouldFallbackDirectSendFailureToQueue(error)) throw error;
      return (await input.addToQueue()) ? { kind: 'queued' } : { kind: 'blocked' };
    }
  };

  if (input.queuePausedByInterruption === true) {
    // A Busy fallback here would add the new message to the still user-paused
    // queue and report success even though it cannot run. Preserve the existing
    // fresh-turn semantics and let an explicit Busy remain visible instead.
    return (await input.sendMessage({})) ? { kind: 'sent' } : { kind: 'blocked' };
  }

  const shouldUseRunningPolicy =
    input.sessionStatus === 'running' ||
    input.lastTurnWip === true ||
    input.hasQueuedMessages === true ||
    input.source === 'queue';

  if (!shouldUseRunningPolicy) {
    return sendDirect();
  }

  const shouldSteer = shouldSteerRunningMessage({
    sessionStatus: input.sessionStatus,
    lastTurnWip: input.lastTurnWip,
    expectedTurnId: input.expectedTurnId,
    hasPermissionPending: input.hasPermissionPending,
    projectType: input.projectType,
    source: input.source,
    editingQueueMessageId: input.editingQueueMessageId,
    message: input.message,
  });

  if (shouldSteer) {
    try {
      return (await input.sendMessage({ expectedTurnId: input.expectedTurnId }))
        ? { kind: 'sent' }
        : { kind: 'blocked' };
    } catch (error) {
      if (!shouldFallbackSteerFailureToQueue(error)) {
        throw error;
      }
    }
  }

  return (await input.addToQueue()) ? { kind: 'queued' } : { kind: 'blocked' };
}
