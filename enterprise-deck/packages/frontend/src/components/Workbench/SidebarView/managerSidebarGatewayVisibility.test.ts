import { describe, expect, it } from 'vitest';

import type { PendingPairingChannel } from '@/models/GatewayModel';
import type { GatewayChannelInfo } from '@/utils/parseGatewayHeader';
import {
  getVisiblePendingPairingChannels,
  getVisiblePlaceholderGatewayChannels,
} from './managerSidebarGatewayVisibility';

function makeChannel(overrides: Partial<GatewayChannelInfo>): GatewayChannelInfo {
  return {
    channelId: 'channel-1',
    conversationId: 'feishu:default:channel-1',
    channelType: 'feishu',
    sender: '',
    target: 'wuxia-test-manager',
    lastMessage: '',
    messageCount: 0,
    isPlaceholder: true,
    ...overrides,
  };
}

function makePendingChannel(overrides: Partial<PendingPairingChannel>): PendingPairingChannel {
  return {
    id: 'feishu:default:sender-1',
    channelType: 'feishu',
    accountId: 'default',
    code: '123456',
    sender: { id: 'sender-1' },
    target: { id: 'target-1' },
    messagePreview: 'hello',
    receivedAt: 1,
    ...overrides,
  };
}

describe('getVisiblePlaceholderGatewayChannels', () => {
  it('隐藏正在连接 bot 时同 channelType 的空 placeholder，避免 sidebar 出现两个等待连接中', () => {
    const visible = getVisiblePlaceholderGatewayChannels(
      [
        makeChannel({
          channelId: 'pending-bot',
          channelType: 'feishu',
          isPlaceholder: true,
          messageCount: 0,
          lastMessage: '',
        }),
      ],
      { kind: 'channel-setup', channelType: 'feishu' },
    );

    expect(visible).toEqual([]);
  });

  it('绑定群聊的 pending pairing 不隐藏 placeholder channel', () => {
    const channel = makeChannel({
      channelId: 'group-channel',
      channelType: 'slack',
      isPlaceholder: true,
      messageCount: 0,
      lastMessage: '',
    });

    const visible = getVisiblePlaceholderGatewayChannels(
      [channel],
      {
        kind: 'pending-pairing',
        pendingId: 'slack:default:U1',
        channelType: 'slack',
        senderId: 'U1',
        targetId: 'C1',
      },
    );

    expect(visible).toEqual([channel]);
  });

  it('保留已有消息的 placeholder，避免误隐藏真实会话', () => {
    const channel = makeChannel({
      channelId: 'existing-chat',
      channelType: 'feishu',
      isPlaceholder: true,
      messageCount: 2,
      lastMessage: 'hello',
    });

    const visible = getVisiblePlaceholderGatewayChannels(
      [channel],
      { kind: 'channel-setup', channelType: 'feishu' },
    );

    expect(visible).toEqual([channel]);
  });
});

describe('getVisiblePendingPairingChannels', () => {
  it('隐藏私聊级别的 pending pairing，避免 sidebar 和主区重复出现配对入口', () => {
    const privateChannel = makePendingChannel({ sessionType: 'bot_dm' });
    const groupChannel = makePendingChannel({
      id: 'feishu:default:chat-1',
      sessionType: 'group',
      sender: { id: 'user-1' },
      target: { id: 'chat-1' },
    });

    const visible = getVisiblePendingPairingChannels(
      [privateChannel, groupChannel],
      () => false,
    );

    expect(visible).toEqual([groupChannel]);
  });

  it('隐藏已有 channel session 的 pending pairing', () => {
    const channel = makePendingChannel({
      sessionType: 'group',
      sender: { id: 'user-1' },
      target: { id: 'chat-1' },
    });

    const visible = getVisiblePendingPairingChannels(
      [channel],
      (_channelType, pairingId) => pairingId === 'chat-1',
    );

    expect(visible).toEqual([]);
  });
});