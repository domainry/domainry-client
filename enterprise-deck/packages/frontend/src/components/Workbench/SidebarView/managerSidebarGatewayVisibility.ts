import type { GatewayChannelInfo } from '@/utils/parseGatewayHeader';
import type { PendingPairingChannel } from '@/models/GatewayModel';
import type { MainRoute } from '../types';

export function getVisiblePlaceholderGatewayChannels(
  channels: readonly GatewayChannelInfo[],
  activeRoute: MainRoute | null,
): GatewayChannelInfo[] {
  if (activeRoute?.kind !== 'channel-setup') {
    return [...channels];
  }

  return channels.filter(channel => {
    if (channel.channelType !== activeRoute.channelType) return true;
    if (!channel.isPlaceholder) return true;
    return channel.messageCount > 0 || Boolean(channel.lastMessage?.trim());
  });
}

export function getVisiblePendingPairingChannels(
  channels: readonly PendingPairingChannel[],
  hasChannelSession: (channelType: string, pairingId: string) => boolean,
): PendingPairingChannel[] {
  return channels.filter(
    channel =>
      channel.sessionType !== 'bot_dm' &&
      !hasChannelSession(channel.channelType, channel.sender.id) &&
      !hasChannelSession(channel.channelType, channel.target.id),
  );
}