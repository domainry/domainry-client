import type { ManagerSidebarManagerSessionItem } from '@/models/ManagerSessionModel';
import type { GatewayChannelInfo } from '@/utils/parseGatewayHeader';
import { describe, expect, it } from 'vitest';
import { groupManagerSidebarChannels } from './managerSidebarGrouping';

function createManager(id: string, activityTimestamp: number): ManagerSidebarManagerSessionItem {
  return {
    kind: 'manager-session',
    session: { id },
    activityTimestamp,
  } as ManagerSidebarManagerSessionItem;
}

function createChannel(channelId: string, sessionId?: string): GatewayChannelInfo {
  return {
    sessionId,
    channelId,
    conversationId: channelId,
    channelType: 'feishu',
    sender: '',
    target: channelId,
    lastMessage: '',
    messageCount: 0,
  };
}

describe('groupManagerSidebarChannels', () => {
  it('keeps manager order and places each bound channel after its manager', () => {
    const managerA = createManager('manager-a', 2);
    const managerB = createManager('manager-b', 1);
    const channelB = createChannel('channel-b', 'manager-b');
    const channelA1 = createChannel('channel-a-1', 'manager-a');
    const channelA2 = createChannel('channel-a-2', 'manager-a');

    const grouped = groupManagerSidebarChannels(
      [managerA, managerB],
      [channelB, channelA1, channelA2],
    );

    expect(grouped.groups.map(group => group.manager.session.id)).toEqual([
      'manager-a',
      'manager-b',
    ]);
    expect(grouped.groups[0]?.channels.map(channel => channel.channelId)).toEqual([
      'channel-a-1',
      'channel-a-2',
    ]);
    expect(grouped.groups[1]?.channels.map(channel => channel.channelId)).toEqual([
      'channel-b',
    ]);
  });

  it('leaves channels without a matching manager in the unassigned bucket', () => {
    const grouped = groupManagerSidebarChannels(
      [createManager('manager-a', 1)],
      [createChannel('channel-a', 'manager-a'), createChannel('orphan-channel', 'missing')],
    );

    expect(grouped.groups[0]?.channels.map(channel => channel.channelId)).toEqual(['channel-a']);
    expect(grouped.unassignedChannels.map(channel => channel.channelId)).toEqual([
      'orphan-channel',
    ]);
  });
});