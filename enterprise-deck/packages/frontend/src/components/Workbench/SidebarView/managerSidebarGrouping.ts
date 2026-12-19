import type { ManagerSidebarManagerSessionItem } from '@/models/ManagerSessionModel';
import type { GatewayChannelInfo } from '@/utils/parseGatewayHeader';

export interface ManagerSidebarChannelGroup {
  manager: ManagerSidebarManagerSessionItem;
  channels: GatewayChannelInfo[];
}

export interface GroupedManagerSidebarChannels {
  groups: ManagerSidebarChannelGroup[];
  unassignedChannels: GatewayChannelInfo[];
}

export function groupManagerSidebarChannels(
  managerItems: readonly ManagerSidebarManagerSessionItem[],
  channels: readonly GatewayChannelInfo[],
): GroupedManagerSidebarChannels {
  const managerSessionIds = new Set(managerItems.map(item => item.session.id));
  const channelsBySessionId = new Map<string, GatewayChannelInfo[]>();
  const unassignedChannels: GatewayChannelInfo[] = [];

  for (const channel of channels) {
    if (channel.sessionId && managerSessionIds.has(channel.sessionId)) {
      const managerChannels = channelsBySessionId.get(channel.sessionId) ?? [];
      managerChannels.push(channel);
      channelsBySessionId.set(channel.sessionId, managerChannels);
      continue;
    }
    unassignedChannels.push(channel);
  }

  return {
    groups: managerItems.map(manager => ({
      manager,
      channels: channelsBySessionId.get(manager.session.id) ?? [],
    })),
    unassignedChannels,
  };
}