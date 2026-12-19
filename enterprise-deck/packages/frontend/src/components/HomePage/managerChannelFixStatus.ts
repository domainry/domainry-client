import type { ChannelStatus, GatewayChannelRuntimeState } from '@verdent/shared';

export type ManagerChannelFixAction = 'repair' | 'setup';

export function getManagerChannelFixStatus(
  runtimeState: GatewayChannelRuntimeState | undefined,
  channelStatus: ChannelStatus | undefined,
): ChannelStatus | undefined {
  if (!runtimeState) return undefined;
  return channelStatus === 'disconnected' || channelStatus === 'needs_attention'
    ? channelStatus
    : undefined;
}

export function getManagerChannelFixAction(
  fixStatus: ChannelStatus | undefined,
): ManagerChannelFixAction | undefined {
  if (fixStatus === 'needs_attention') return 'setup';
  if (fixStatus === 'disconnected') return 'repair';
  return undefined;
}
