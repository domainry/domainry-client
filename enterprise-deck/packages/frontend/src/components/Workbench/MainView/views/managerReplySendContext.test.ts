import { describe, expect, it } from 'vitest';
import {
  buildReplyThreadSendMetadata,
  buildReplyThreadSendSnapshot,
} from './managerReplySendContext';

const replyMessage = {
  messageId: '147300',
  author: 'Manager',
  text: 'Clean the remaining AI module references',
  parentMsgId: 147300,
  kind: 'task' as const,
  taskId: 'new-task',
};

const quotedReplyMessage = {
  messageId: 'reply-user-1',
  author: 'User',
  text: 'please check this part',
};

describe('buildReplyThreadSendMetadata', () => {
  it('uses the send-time snapshot instead of requiring the live TopicStore value', () => {
    const result = buildReplyThreadSendMetadata({
      dataMetadata: undefined,
      replyMessage,
      alsoSendToConversation: false,
    });

    expect(result).toEqual({
      ok: true,
      metadata: {
        parentMsgId: 147300,
        parentMsgText: 'Clean the remaining AI module references',
        parentMsgKind: 'task',
        parentMsgTaskId: 'new-task',
      },
    });
  });

  it('keeps explicit send metadata as the authority and rejects a drifted panel snapshot', () => {
    const result = buildReplyThreadSendMetadata({
      dataMetadata: {
        parentMsgId: 147300,
        parentMsgText: 'Clean the remaining AI module references',
        parentMsgKind: 'task',
        parentMsgTaskId: 'new-task',
      },
      replyMessage: {
        ...replyMessage,
        parentMsgId: 147266,
        text: 'Deploy backend connection pool fix',
        taskId: 'old-task',
      },
      alsoSendToConversation: false,
    });

    expect(result.ok).toBe(false);
  });

  it('rejects drift from a captured parent thread to a legacy reply panel without parentMsgId', () => {
    const result = buildReplyThreadSendMetadata({
      dataMetadata: {
        parentMsgId: 147300,
        parentMsgText: 'Clean the remaining AI module references',
      },
      replyMessage: {
        messageId: 'legacy-reply',
        author: 'Manager',
        text: 'Legacy reply thread without parentMsgId',
      },
      alsoSendToConversation: false,
    });

    expect(result.ok).toBe(false);
  });

  it('rejects drift between assistant-block threads with the same parent message', () => {
    const result = buildReplyThreadSendMetadata({
      dataMetadata: {
        parentMsgId: 147300,
        parentAssistantMsgId: 'agent-block-a',
      },
      replyMessage: {
        ...replyMessage,
        kind: undefined,
        taskId: undefined,
        assistantMessageId: 'agent-block-b',
      },
      alsoSendToConversation: false,
    });

    expect(result.ok).toBe(false);
  });

  it('preserves explicit assistant-block metadata when the snapshot still matches', () => {
    const result = buildReplyThreadSendMetadata({
      dataMetadata: {
        parentMsgId: 147300,
        parentAssistantMsgId: 'agent-block-a',
      },
      replyMessage: {
        ...replyMessage,
        kind: undefined,
        taskId: undefined,
        assistantMessageId: 'agent-block-a',
      },
      alsoSendToConversation: false,
    });

    expect(result).toEqual({
      ok: true,
      metadata: {
        parentMsgId: 147300,
        parentMsgText: 'Clean the remaining AI module references',
        parentAssistantMsgId: 'agent-block-a',
      },
    });
  });

  it('preserves explicit metadata when the snapshot still matches', () => {
    const result = buildReplyThreadSendMetadata({
      dataMetadata: {
        parentMsgId: 147300,
        parentMsgText: 'Clean the remaining AI module references',
        parentMsgKind: 'task',
        parentMsgTaskId: 'new-task',
      },
      replyMessage,
      alsoSendToConversation: true,
    });

    expect(result).toEqual({
      ok: true,
      metadata: {
        parentMsgId: 147300,
        parentMsgText: 'Clean the remaining AI module references',
        parentMsgKind: 'task',
        parentMsgTaskId: 'new-task',
        showInMainFeed: true,
      },
    });
  });

  it('returns null for non reply-thread sends', () => {
    expect(
      buildReplyThreadSendMetadata({
        dataMetadata: undefined,
        replyMessage: null,
        alsoSendToConversation: false,
      }),
    ).toBeNull();
  });
});

describe('buildReplyThreadSendSnapshot', () => {
  it('captures also-send and inline reply_to at the send gesture', () => {
    expect(
      buildReplyThreadSendSnapshot({
        replyMessage,
        quotedReplyMessage,
        alsoSendToConversation: true,
      }),
    ).toEqual({
      metadata: {
        parentMsgId: 147300,
        parentMsgText: 'Clean the remaining AI module references',
        parentMsgKind: 'task',
        parentMsgTaskId: 'new-task',
        showInMainFeed: true,
      },
      replyTo: {
        message_id: 'reply-user-1',
        author: 'User',
        text: 'please check this part',
      },
      alsoSendToChat: true,
    });
  });

  it('keeps a false also-send snapshot explicit', () => {
    expect(
      buildReplyThreadSendSnapshot({
        replyMessage,
        quotedReplyMessage: null,
        alsoSendToConversation: false,
      }),
    ).toMatchObject({
      alsoSendToChat: false,
      replyTo: undefined,
    });
  });
});
