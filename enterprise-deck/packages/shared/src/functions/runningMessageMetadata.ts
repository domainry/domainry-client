import type {
  AgentStreamEvent,
  ChatTurnData,
  ConversationMessageMetadata,
  TurnBoundaryId,
  UserMessageBody,
} from '../types/index.js';

export function isRunningSteerMessageMetadata(
  metadata: ConversationMessageMetadata | null | undefined,
): metadata is ConversationMessageMetadata & {
  runningMessage: { kind: 'steer'; targetTurnUserMessageId: TurnBoundaryId };
} {
  return metadata?.runningMessage?.kind === 'steer';
}

export function getRunningSteerTargetTurnUserMessageId(
  metadata: ConversationMessageMetadata | null | undefined,
): TurnBoundaryId | null {
  return isRunningSteerMessageMetadata(metadata)
    ? metadata.runningMessage.targetTurnUserMessageId
    : null;
}

export function findRunningSteerTargetTurnIndex(
  turns: readonly ChatTurnData[],
  targetTurnUserMessageId: TurnBoundaryId,
): number {
  const target = String(targetTurnUserMessageId);
  return turns.findIndex(turn => String(turn.userMessageId) === target);
}

export function createRunningSteerEvent(input: {
  message: UserMessageBody;
  msgId: TurnBoundaryId;
  targetTurnUserMessageId: TurnBoundaryId;
  metadata?: ConversationMessageMetadata | null;
  userMessageTimestamp?: number;
}): Extract<AgentStreamEvent, { type: 'steer-message' }> {
  return {
    type: 'steer-message',
    message: input.message,
    msgId: input.msgId,
    targetTurnUserMessageId: input.targetTurnUserMessageId,
    metadata: input.metadata,
    userMessageTimestamp: input.userMessageTimestamp,
  };
}
