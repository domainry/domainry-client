import type { QueuedMessage } from '@verdent/shared';
import { messageSerializer } from '@verdent/shared/functions';
import { LogEntry } from '@/services/LogEntry';
import { telemetryService } from '@/services/TelemetryService';
import { stripGatewayPrefix } from '@/utils/parseGatewayHeader';

const QUEUE_RENDER_MESSAGE_PREVIEW_MAX_CHARS = 120;

export interface QueueRenderSnapshotContext {
  renderSurface: 'queue_panel' | 'inline_queue_item';
  sessionId?: string;
  page?: string;
  managerMode?: boolean;
  gatewayChannelId?: string | null;
  selectedChannel?: Record<string, unknown> | null;
}

function formatDeckSessionId(sessionId: string): string {
  return sessionId.startsWith('session_') ? sessionId : `session_${sessionId}`;
}

function truncateQueueRenderMessagePreview(message: string): string {
  if (message.length <= QUEUE_RENDER_MESSAGE_PREVIEW_MAX_CHARS) return message;
  return `${message.slice(0, QUEUE_RENDER_MESSAGE_PREVIEW_MAX_CHARS)}...`;
}

export function describeQueueRenderMessage(message: QueuedMessage) {
  const messageText = messageSerializer.userMessageToText(stripGatewayPrefix(message.message));
  return {
    messageId: message.id,
    status: message.status,
    manager: message.manager === true,
    urgent: message.urgent === true,
    imageCount: message.images.length,
    messageLength: messageText.length,
    messagePreview: truncateQueueRenderMessagePreview(messageText),
    metadata: {
      queueMessageId: message.metadata?.queueMessageId,
      channelChatId: message.metadata?.channel_chat_id,
      gatewayConversationId: message.metadata?.gateway?.conversationId,
      parentMsgId: message.metadata?.parentMsgId,
      showInMainFeed: message.metadata?.showInMainFeed,
    },
    runtimePayload: message.runtimePayload
      ? {
          type: message.runtimePayload.type,
          channelType: message.runtimePayload.channelType,
          conversationId: message.runtimePayload.conversationId,
          originalMessageId: message.runtimePayload.originalMessageId,
          targetId: message.runtimePayload.targetId,
          threadId: message.runtimePayload.threadId,
          originatingChannel: message.runtimePayload.originatingChannel,
          originatingTarget: message.runtimePayload.originatingTarget,
        }
      : { type: 'ui' },
  };
}

export function logQueueRenderSnapshot({
  context,
  messages,
  extraExt,
}: {
  context: QueueRenderSnapshotContext;
  messages: readonly QueuedMessage[];
  extraExt?: Record<string, unknown>;
}) {
  if (messages.length === 0) return;

  const sessionExt =
    context.sessionId != null
      ? {
          session_id: context.sessionId,
          deck_session_id: formatDeckSessionId(context.sessionId),
        }
      : {};

  telemetryService.log(LogEntry.chatbox, {
    from: 'manager',
    page: context.page ?? 'manager',
    type: 'display',
    target: 'im_queue_render_snapshot',
    ext: {
      render_surface: context.renderSurface,
      ...sessionExt,
      manager_mode: context.managerMode ?? null,
      gateway_channel_id: context.gatewayChannelId ?? null,
      selected_channel: context.selectedChannel ?? null,
      rendered_queue_count: messages.length,
      rendered_queue: messages.map(describeQueueRenderMessage),
      ...extraExt,
    },
  });
}
