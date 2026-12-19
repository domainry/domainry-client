import type { GatewayChannelInfo } from '@/utils/parseGatewayHeader';
import type {
  ChatTurnData,
  GatewayMessageHandle,
  QueuedMessage,
  UserMessageBody,
} from '@verdent/shared';
import { describe, expect, it } from 'vitest';

import { getVisibleQueueMessages } from './messageQueueVisibility';

const channelA: GatewayChannelInfo = {
  channelId: 'oc_a',
  conversationId: 'feishu:default:oc_a',
  channelType: 'feishu',
  sender: 'Deck',
  target: 'Channel A',
  lastMessage: '',
  messageCount: 0,
};

const channelB: GatewayChannelInfo = {
  channelId: 'oc_b',
  conversationId: 'feishu:default:oc_b',
  channelType: 'feishu',
  sender: 'Deck',
  target: 'Channel B',
  lastMessage: '',
  messageCount: 0,
};

function createGatewayHandle(targetId: string): GatewayMessageHandle {
  return {
    channelType: 'feishu',
    accountId: 'default',
    sessionType: 'bot_group',
    sender: { id: 'deck', displayName: 'Deck' },
    target: { id: targetId, displayName: targetId },
    routing: {
      originatingChannel: 'feishu',
      originatingTarget: targetId,
    },
  };
}

function createUserMessage(text: string): UserMessageBody {
  return {
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
    mode: 'manager',
    thinkLevel: 0,
  };
}

function createQueuedMessage(
  id: string,
  overrides: Partial<Omit<QueuedMessage, 'id'>> = {},
): QueuedMessage {
  return {
    id,
    message: createUserMessage(id),
    images: [],
    createdAt: 1,
    status: 'pending',
    ...overrides,
  };
}

function createTurnWithQueueMessageId(queueMessageId: string): ChatTurnData {
  return {
    userMessage: createUserMessage(queueMessageId),
    userMessageId: 101,
    userMessageTimestamp: 1,
    agentWorkingTree: {
      messages: [],
      status: 'completed',
    },
    agentSessionId: null,
    wip: false,
    metadata: {
      queueMessageId,
    },
    thinkLevel: 0,
  };
}

describe('messageQueueVisibility', () => {
  it('keeps all queued messages visible outside manager mode', () => {
    const messages = [
      createQueuedMessage('plain'),
      createQueuedMessage('manager-generated', { manager: true }),
      createQueuedMessage('channel-a', { metadata: { channel_chat_id: 'oc_a' } }),
    ];

    expect(getVisibleQueueMessages(messages, { managerMode: false })).toEqual(messages);
  });

  it('hides channel-scoped queued messages from the manager main conversation', () => {
    const plain = createQueuedMessage('plain');
    const channelScoped = createQueuedMessage('channel-a', {
      metadata: {
        channel_chat_id: 'oc_a',
        gateway: {
          handle: createGatewayHandle('oc_a'),
          conversationId: channelA.conversationId,
        },
      },
    });

    expect(getVisibleQueueMessages([plain, channelScoped], { managerMode: true })).toEqual([plain]);
  });

  it('shows only queued messages that match the selected channel', () => {
    const channelAQueued = createQueuedMessage('channel-a', {
      metadata: { channel_chat_id: channelA.channelId },
    });
    const channelBQueued = createQueuedMessage('channel-b', {
      metadata: { channel_chat_id: channelB.channelId },
    });
    const plain = createQueuedMessage('plain');

    expect(
      getVisibleQueueMessages([channelAQueued, channelBQueued, plain], {
        managerMode: true,
        selectedGatewayChannel: channelA,
      }),
    ).toEqual([channelAQueued]);
  });

  it('matches selected channel by normalized gateway conversation id', () => {
    const legacyConversationQueued = createQueuedMessage('legacy-conversation', {
      metadata: {
        gateway: {
          handle: createGatewayHandle('oc_a'),
          conversationId: 'feishu:default:chat:oc_a',
        },
      },
    });

    expect(
      getVisibleQueueMessages([legacyConversationQueued], {
        managerMode: true,
        selectedGatewayChannel: channelA,
      }),
    ).toEqual([legacyConversationQueued]);
  });

  it('falls back to the gateway header when metadata is absent', () => {
    const headerScoped = createQueuedMessage('header-scoped', {
      message: createUserMessage(
        [
          '<Gateway>',
          'Channel Name: feishu',
          'Sender: Deck',
          'Target: Channel A',
          'Conversation: feishu:default:oc_a',
          '</Gateway>',
          'queued text',
        ].join('\n'),
      ),
    });

    expect(
      getVisibleQueueMessages([headerScoped], {
        managerMode: true,
        selectedGatewayChannel: channelA,
      }),
    ).toEqual([headerScoped]);
    expect(
      getVisibleQueueMessages([headerScoped], {
        managerMode: true,
        selectedGatewayChannel: channelB,
      }),
    ).toEqual([]);
  });

  it('keeps manager-generated queue entries hidden in manager mode', () => {
    const managerGenerated = createQueuedMessage('manager-generated', { manager: true });

    expect(
      getVisibleQueueMessages([managerGenerated], {
        managerMode: true,
        selectedGatewayChannel: channelA,
      }),
    ).toEqual([]);
  });

  it('hides a queued placeholder once the same queueMessageId is visible as a turn', () => {
    const materialized = createQueuedMessage('queued-materialized', {
      metadata: {
        channel_chat_id: channelA.channelId,
        queueMessageId: 'queued-materialized',
      },
    });
    const stillQueued = createQueuedMessage('queued-waiting', {
      metadata: {
        channel_chat_id: channelA.channelId,
        queueMessageId: 'queued-waiting',
      },
    });

    expect(
      getVisibleQueueMessages([materialized, stillQueued], {
        managerMode: true,
        selectedGatewayChannel: channelA,
        visibleTurns: [createTurnWithQueueMessageId('queued-materialized')],
      }),
    ).toEqual([stillQueued]);
  });
});
