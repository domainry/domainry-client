import type { GatewayConversationBinding } from '@verdent/shared';

import { normalizeGatewayChannelConversationId } from '@/models/gatewayChannelConversationId';
import type { GatewayChannelInfo } from '@/utils/parseGatewayHeader';

export function getLinkedConversationDisplayName(
  binding: GatewayConversationBinding,
  gatewayChannels: readonly GatewayChannelInfo[],
): string {
  return findLinkedGatewayChannel(binding, gatewayChannels)?.target || getBindingFallbackLabel(binding);
}

export function findLinkedGatewayChannel(
  binding: GatewayConversationBinding,
  gatewayChannels: readonly GatewayChannelInfo[],
): GatewayChannelInfo | undefined {
  const normalizedConversationId = normalizeGatewayChannelConversationId(binding.conversationId);
  const allowListId = binding.allowListId.trim();

  return gatewayChannels.find(channel => {
    if (channel.bindingId === binding.id) return true;
    if (channel.channelType !== binding.channelType) return false;
    if (channel.sessionId && channel.sessionId !== binding.managerSessionId) return false;

    return (
      normalizeGatewayChannelConversationId(channel.conversationId) === normalizedConversationId ||
      (allowListId !== '' && channel.channelId === allowListId)
    );
  });
}

function getBindingFallbackLabel(binding: GatewayConversationBinding): string {
  if (binding.channelType === 'slack') {
    const title = binding.title?.trim();
    if (title && !isSlackInternalId(title)) return title;
    return 'Slack';
  }
  return binding.title || binding.allowListId || binding.conversationId;
}

function isSlackInternalId(value: string): boolean {
  return /^[CDG][A-Z0-9]+$/.test(value);
}