import type { ChatTurnData, QueuedMessage } from '@verdent/shared';
import { messageSerializer } from '@verdent/shared/functions';

import {
  getGatewayConversationId,
  parseGatewayHeader,
  type GatewayChannelInfo,
} from '@/utils/parseGatewayHeader';
import { normalizeGatewayChannelConversationId } from './gatewayChannelConversationId';

interface QueueVisibilityOptions {
  managerMode: boolean;
  selectedGatewayChannel?: GatewayChannelInfo | undefined;
  visibleTurns?: readonly ChatTurnData[];
}

export function getVisibleQueueMessages(
  messages: readonly QueuedMessage[],
  options: QueueVisibilityOptions,
): QueuedMessage[] {
  return messages.filter(message => isQueueMessageVisible(message, options));
}

function isQueueMessageVisible(
  message: QueuedMessage,
  { managerMode, selectedGatewayChannel, visibleTurns }: QueueVisibilityOptions,
): boolean {
  if (isAlreadyVisibleAsTurn(message, visibleTurns)) return false;
  if (!managerMode) return true;
  if (message.manager) return false;
  // Hide reply-thread (parentMsgId) queued messages from the main feed.
  // They are projected by InlineMessageQueue while the agent is running and
  // should only appear inside the corresponding thread panel, mirroring the
  // chatTurns filter in MessageList.tsx.
  if (message.metadata?.parentMsgId != null && !message.metadata?.showInMainFeed) {
    return false;
  }

  const queueChannelScope = getQueueMessageGatewayScope(message);
  if (!selectedGatewayChannel) return queueChannelScope === null;
  if (!queueChannelScope) return false;

  return isSameGatewayChannel(queueChannelScope, selectedGatewayChannel);
}

function isAlreadyVisibleAsTurn(
  message: QueuedMessage,
  visibleTurns: readonly ChatTurnData[] | undefined,
): boolean {
  if (!visibleTurns || visibleTurns.length === 0) return false;
  return visibleTurns.some(turn => turn.metadata?.queueMessageId === message.id);
}

interface QueueMessageGatewayScope {
  channelChatId?: string;
  conversationId?: string;
}

function getQueueMessageGatewayScope(message: QueuedMessage): QueueMessageGatewayScope | null {
  const metadataChannelChatId = message.metadata?.channel_chat_id?.trim();
  const metadataConversationId = message.metadata?.gateway?.conversationId?.trim();
  const runtimePayloadConversationId =
    message.runtimePayload?.type === 'gateway'
      ? message.runtimePayload.conversationId?.trim()
      : undefined;
  const headerConversationId = getGatewayConversationIdFromMessage(message);

  const scope: QueueMessageGatewayScope = {
    channelChatId: metadataChannelChatId || undefined,
    conversationId:
      metadataConversationId || runtimePayloadConversationId || headerConversationId || undefined,
  };

  return scope.channelChatId || scope.conversationId ? scope : null;
}

function getGatewayConversationIdFromMessage(message: QueuedMessage): string | undefined {
  const text = messageSerializer.userMessageToText(message.message);
  const header = parseGatewayHeader(text);
  return header ? getGatewayConversationId(header).trim() || undefined : undefined;
}

function isSameGatewayChannel(
  scope: QueueMessageGatewayScope,
  selectedGatewayChannel: GatewayChannelInfo,
): boolean {
  if (scope.channelChatId && scope.channelChatId === selectedGatewayChannel.channelId) {
    return true;
  }

  if (!scope.conversationId) return false;

  return (
    normalizeGatewayChannelConversationId(scope.conversationId) ===
    normalizeGatewayChannelConversationId(selectedGatewayChannel.conversationId)
  );
}
