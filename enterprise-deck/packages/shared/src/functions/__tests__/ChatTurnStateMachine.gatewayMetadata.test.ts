import { describe, expect, it } from 'vitest';
import type { UserMessageBody } from '../../types/index.js';
import { ChatTurnStateMachine } from '../ChatTurnStateMachine.js';

/**
 * Gateway 入站消息依赖 user-message 事件携带 ConversationMessageMetadata
 * （含 metadata.gateway 路由信息），以便出站回 IM 时能正确路由。
 * channel_chat_id 字段已被移除：channel 身份由 sessions.gatewayChannelId 承载。
 */
describe('ChatTurnStateMachine — gateway metadata on user-message', () => {
  it('persists gateway handle from user-message event', () => {
    const sm = new ChatTurnStateMachine();
    const base = sm.getInitialState('1');

    const userMessage: UserMessageBody = {
      thinkLevel: 0,
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: '<Gateway>\nChannel Name: feishu\n</Gateway>\nhi' }],
        },
      ],
    };

    const metadata = {
      gateway: {
        conversationId: 'feishu:default:oc_abc123',
        handle: {
          channelType: 'feishu' as const,
          accountId: 'acc',
          messageId: 'mid',
          sessionType: 'group' as const,
          sender: { id: 'u1', displayName: 'Alice' },
          target: { id: 'oc_abc123', displayName: 'Room', threadId: null },
          routing: {
            originatingChannel: 'feishu' as const,
            originatingTarget: 'chat:oc_abc123',
            threadId: null,
          },
        },
      },
    };

    const next = sm.reduce(base, {
      type: 'user-message',
      message: userMessage,
      msgId: 42,
      metadata,
      userMessageTimestamp: 1_700_000_000_000,
    });

    expect(next.metadata).toEqual(metadata);
    expect(next.metadata?.gateway?.handle.target.id).toBe('oc_abc123');
    expect(next.metadata?.gateway?.conversationId).toBe('feishu:default:oc_abc123');
    expect(next.userMessageId).toBe(42);
  });

  it('records the runtime-resolved model on an Auto user turn', () => {
    const sm = new ChatTurnStateMachine();
    const withUserMessage = sm.reduce(sm.getInitialState('1'), {
      type: 'user-message',
      message: {
        thinkLevel: 0,
        content: [],
        agentModel: 'auto:performance',
        isAutoMode: true,
      },
      msgId: 42,
    });

    const next = sm.reduce(withUserMessage, {
      type: 'agent-stream',
      message: {
        type: 'agent_created',
        group_id: 'session-1',
        timestamp: new Date().toISOString(),
        session_id: 'run-1',
        body: { model: 'claude-opus-5' },
      },
    });

    expect(next.userMessage?.resolvedModel).toBe('claude-opus-5');
  });
});
