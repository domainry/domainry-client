import type { UserRatingEventParams } from '@verdent/main/types';
import {
  type AssistantMessageFeedbackMetadata,
  type ConversationMessageMetadata,
  isLegacyTurnBoundaryId,
  type TurnBoundaryId,
} from '@verdent/shared';
import type { ModelTransport } from '@/models/modelTransport';

export type AssistantMessageFeedbackPatch = Omit<
  Partial<AssistantMessageFeedbackMetadata>,
  'updatedAt'
>;

interface AssistantFeedbackSession {
  updateTurnMetadataByStatusMessageId: (
    statusMessageId: TurnBoundaryId,
    metadata: ConversationMessageMetadata | null,
  ) => void;
}

export function mapRatingToRatingType(score: number): 1 | 2 {
  return score <= 3 ? 2 : 1;
}

export function reportAssistantMessageRatingEvent({
  transport,
  ...params
}: UserRatingEventParams & { transport: Pick<ModelTransport, 'user'> }): void {
  void transport.user.ratingEvent(params).catch(() => undefined);
}

export function mergeAssistantMessageFeedbackMetadata(
  metadata: ConversationMessageMetadata | null | undefined,
  patch: AssistantMessageFeedbackPatch,
  updatedAt = Date.now(),
): ConversationMessageMetadata {
  return {
    ...metadata,
    assistantFeedback: {
      ...metadata?.assistantFeedback,
      ...patch,
      updatedAt,
    },
  };
}

export async function persistAssistantMessageFeedback({
  messageId,
  patch,
  session,
  transport,
}: {
  messageId: TurnBoundaryId;
  patch: AssistantMessageFeedbackPatch;
  session: AssistantFeedbackSession;
  transport: Pick<ModelTransport, 'messages'>;
}): Promise<ConversationMessageMetadata> {
  if (!isLegacyTurnBoundaryId(messageId)) {
    throw new Error('Assistant feedback requires a database-backed status message');
  }

  const latestMetadata = await transport.messages.findMetadata(messageId);
  const nextMetadata = mergeAssistantMessageFeedbackMetadata(latestMetadata, patch);
  const updatedMessage = await transport.messages.updateMetadata(messageId, nextMetadata);
  if (!updatedMessage) {
    throw new Error(`Assistant status message ${messageId} was not found`);
  }

  session.updateTurnMetadataByStatusMessageId(messageId, nextMetadata);
  return nextMetadata;
}
