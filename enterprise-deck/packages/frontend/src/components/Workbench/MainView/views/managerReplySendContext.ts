import { t } from '@lingui/core/macro';
import type { ConversationMessageMetadata, UserMessageBody } from '@verdent/shared';
import type { QuotedMessage } from '@/models/TopicStore';

export type ReplyThreadSendMetadataResult =
  | {
      ok: true;
      metadata: ConversationMessageMetadata;
    }
  | {
      ok: false;
      reason: string;
    };

export interface ReplyThreadSendSnapshot {
  metadata?: ConversationMessageMetadata | null;
  replyTo?: UserMessageBody['reply_to'];
  alsoSendToChat: boolean;
}

interface BuildReplyThreadSendSnapshotInput {
  replyMessage?: QuotedMessage | null;
  quotedReplyMessage?: QuotedMessage | null;
  alsoSendToConversation: boolean;
}

interface BuildReplyThreadSendMetadataInput {
  dataMetadata?: ConversationMessageMetadata | null;
  replyMessage?: QuotedMessage | null;
  alsoSendToConversation: boolean;
}

export function buildReplyThreadSendSnapshot({
  replyMessage,
  quotedReplyMessage,
  alsoSendToConversation,
}: BuildReplyThreadSendSnapshotInput): ReplyThreadSendSnapshot {
  const metadataResult = buildReplyThreadSendMetadata({
    replyMessage,
    alsoSendToConversation,
  });
  return {
    metadata: metadataResult?.ok === true ? metadataResult.metadata : undefined,
    replyTo: quotedReplyMessage
      ? {
          message_id: quotedReplyMessage.messageId,
          author: quotedReplyMessage.author,
          text: quotedReplyMessage.text,
        }
      : undefined,
    alsoSendToChat: alsoSendToConversation,
  };
}

/**
 * Build the persisted metadata for a reply-thread send from a stable UI snapshot.
 * The snapshot represents the reply panel that produced the send event; it must
 * win over any later global TopicStore value to avoid sending a stale quoted
 * context to the agent.
 */
export function buildReplyThreadSendMetadata({
  dataMetadata,
  replyMessage,
  alsoSendToConversation,
}: BuildReplyThreadSendMetadataInput): ReplyThreadSendMetadataResult | null {
  const dataParentMsgId = dataMetadata?.parentMsgId;
  const snapshotParentMsgId = replyMessage?.parentMsgId;
  const parentMsgId = dataParentMsgId ?? snapshotParentMsgId;

  if (parentMsgId == null) return null;

  if (dataParentMsgId != null && replyMessage != null) {
    const snapshotKind = replyMessage.kind === 'task' ? 'task' : undefined;
    const snapshotAssistantMsgId = replyMessage.assistantMessageId ?? undefined;
    if (
      dataParentMsgId !== snapshotParentMsgId ||
      (dataMetadata?.parentMsgKind ?? undefined) !== snapshotKind ||
      (dataMetadata?.parentAssistantMsgId ?? undefined) !== snapshotAssistantMsgId
    ) {
      return {
        ok: false,
        reason: t`Reply thread changed before the message was sent. Please reopen the reply thread and try again.`,
      };
    }
  }

  if (
    dataMetadata?.parentMsgTaskId != null &&
    replyMessage?.taskId != null &&
    dataMetadata.parentMsgTaskId !== replyMessage.taskId
  ) {
    return {
      ok: false,
      reason: t`Reply task changed before the message was sent. Please reopen the reply thread and try again.`,
    };
  }

  const mergedMetadata: ConversationMessageMetadata = {
    ...dataMetadata,
    parentMsgId,
    ...(dataMetadata?.parentMsgText == null && replyMessage?.text
      ? { parentMsgText: replyMessage.text }
      : {}),
    ...(dataMetadata?.parentMsgKind == null && replyMessage?.kind === 'task'
      ? { parentMsgKind: 'task' as const }
      : {}),
    ...(dataMetadata?.parentMsgTaskId == null && replyMessage?.taskId
      ? { parentMsgTaskId: replyMessage.taskId }
      : {}),
    ...(dataMetadata?.parentAssistantMsgId == null && replyMessage?.assistantMessageId != null
      ? { parentAssistantMsgId: replyMessage.assistantMessageId }
      : {}),
    ...(alsoSendToConversation ? { showInMainFeed: true } : {}),
  };

  return { ok: true, metadata: mergedMetadata };
}
