import type { ChannelType } from '@verdent/shared';
import { canonicalizeGatewayConversationId } from '@verdent/shared/utils';
import { useEffect } from 'react';
import { appController } from '../../models/AppController';
import { logger } from '../../utils/logger';
import { getGatewayConversationAccountId } from '../../utils/parseGatewayHeader';
import { getManagerChannelFixStatus } from './managerChannelFixStatus';

let lastManagerChannelDisplayLogKey = '';

export function useManagerChannelDisplay() {
  const selectedChannel = appController.managerSession.selectedGatewayChannel;
  const fallbackAccountId = selectedChannel
    ? getGatewayConversationAccountId(selectedChannel.conversationId)
    : undefined;
  const selectedChannelAccountId = selectedChannel
    ? (selectedChannel.accountId ?? fallbackAccountId)
    : undefined;
  const selectedChannelAccountSource = selectedChannel?.accountId ? 'channel' : 'conversation';
  const channelRuntimeState = selectedChannel
    ? appController.gateway.getChannel(
        selectedChannel.channelType as ChannelType,
        selectedChannelAccountId,
      )
    : undefined;
  const channelStatus = selectedChannel
    ? appController.gateway.getChannelStatus(selectedChannel.channelType, selectedChannelAccountId)
    : undefined;
  const effectiveChannelStatus = channelStatus;
  const channelFixStatus = getManagerChannelFixStatus(channelRuntimeState, channelStatus);
  const isChannelConnected = effectiveChannelStatus === 'connected';
  const sameTypeRuntimeStates = selectedChannel
    ? appController.gateway.channels
        .filter(channel => channel.type === selectedChannel.channelType)
        .map(channel => ({
          type: channel.type,
          accountId: channel.accountId ?? 'default',
          status: channel.status,
          running: channel.running,
          needsPairing: channel.needsPairing,
          updatedAt: channel.updatedAt,
          lastError: channel.lastError ?? null,
        }))
    : [];
  const activeBindingsForType = selectedChannel
    ? appController.gateway.bindingsConfig.conversationBindings
        .filter(
          binding =>
            binding.status === 'active' && binding.channelType === selectedChannel.channelType,
        )
        .map(binding => ({
          id: binding.id,
          accountId: binding.accountId,
          botBindingId: binding.botBindingId,
          allowListId: binding.allowListId,
          conversationId: binding.conversationId,
          canonicalConversationId: canonicalizeGatewayConversationId(binding.conversationId, {
            defaultAccountId: binding.accountId,
          }),
        }))
    : [];
  const selectedCanonicalConversationId = selectedChannel
    ? canonicalizeGatewayConversationId(selectedChannel.conversationId, {
        defaultAccountId: selectedChannelAccountId,
      })
    : undefined;
  const matchingBindings = selectedChannel
    ? activeBindingsForType.filter(
        binding =>
          binding.conversationId === selectedChannel.conversationId ||
          binding.canonicalConversationId === selectedCanonicalConversationId,
      )
    : [];
  const managerBotsForSession = selectedChannel
    ? appController.gateway.bindingsConfig.managerBots
        .filter(
          binding =>
            binding.status === 'active' &&
            binding.managerSessionId ===
              (selectedChannel.sessionId ?? appController.managerSession.session?.id) &&
            binding.channelType === selectedChannel.channelType,
        )
        .map(binding => ({
          id: binding.id,
          accountId: binding.accountId,
          displayName: binding.displayName,
          updatedAt: binding.updatedAt,
          lastError: binding.lastError ?? null,
        }))
    : [];
  const logPayload = selectedChannel
    ? {
        namespace: 'verdent:manager-channel-display',
        selectedChannelId: selectedChannel.channelId,
        selectedSessionId: selectedChannel.sessionId,
        managerSessionId: appController.managerSession.session?.id,
        channelType: selectedChannel.channelType,
        conversationId: selectedChannel.conversationId,
        selectedCanonicalConversationId,
        selectedChannelAccountId,
        fallbackAccountId,
        selectedChannelAccountSource,
        selectedChannelAccountField: selectedChannel.accountId,
        channelStatus,
        effectiveChannelStatus,
        channelFixStatus,
        showFixBar: channelFixStatus !== undefined,
        runtimeState: channelRuntimeState
          ? {
              type: channelRuntimeState.type,
              accountId: channelRuntimeState.accountId ?? 'default',
              status: channelRuntimeState.status,
              running: channelRuntimeState.running,
              needsPairing: channelRuntimeState.needsPairing,
              updatedAt: channelRuntimeState.updatedAt,
              lastError: channelRuntimeState.lastError ?? null,
            }
          : null,
        sameTypeRuntimeStates,
        matchingBindings,
        activeBindingsForType,
        managerBotsForSession,
      }
    : undefined;

  useEffect(() => {
    if (!logPayload) return;
    const logKey = JSON.stringify(logPayload);
    if (logKey === lastManagerChannelDisplayLogKey) return;
    lastManagerChannelDisplayLogKey = logKey;
    logger.info('[ManagerChannelDisplay] channel fix decision', logPayload);
  });

  return {
    selectedChannel,
    selectedChannelAccountId,
    effectiveChannelStatus,
    channelFixStatus,
    isChannelConnected,
    channelRuntimeState,
  };
}
