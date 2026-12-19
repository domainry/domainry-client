import type { ChatTurnData } from '@verdent/shared';
import { getManagerTaskResponseContextForTurn, messageSerializer } from '@verdent/shared/functions';

import {
  isNotificationMessage,
  stripMessageTextForPreview,
} from '@/components/ChatMessage/components/cards/TaskGroupCard/parseNotification';
import { normalizeAssistantViewText } from '@/components/ChatMessage/components/MessageList/assistant-message/normalizeAssistantViewText';

export interface TurnVisiblePreview {
  text: string;
  timestamp?: number;
  isFromAgent: boolean;
}

interface LatestVisiblePreviewOptions {
  excludeChannels?: boolean;
  managerTaskResponseContext?: {
    isManagerWorkerSession: boolean;
  };
}

function getLastAgentViewText(
  turn: ChatTurnData,
  options: LatestVisiblePreviewOptions = {},
): string | null {
  const messages = turn.agentWorkingTree.messages;
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.type === 'view' && msg.textType === 'text') {
      const normalized = normalizeAssistantViewText(
        msg.text,
        getManagerTaskResponseContextForTurn(turn.userMessage, options.managerTaskResponseContext),
      );
      if (normalized) {
        return normalized.replace(/\s+/g, ' ').trim();
      }
    }
  }
  return null;
}

export function getTurnVisiblePreview(
  turn: ChatTurnData,
  options: LatestVisiblePreviewOptions = {},
): TurnVisiblePreview | null {
  const agentText = getLastAgentViewText(turn, options);
  if (agentText) {
    return {
      text: agentText,
      timestamp: turn.userMessageTimestamp,
      isFromAgent: true,
    };
  }

  const userMessage = turn.userMessage;
  if (!userMessage || isNotificationMessage(userMessage)) {
    return null;
  }

  const raw = messageSerializer.userMessageToText(userMessage);
  const text = stripMessageTextForPreview(raw).replace(/\s+/g, ' ').trim();
  if (!text) {
    return null;
  }

  return {
    text,
    timestamp: turn.userMessageTimestamp,
    isFromAgent: false,
  };
}

export function getLatestVisibleSessionPreview(
  turns: ChatTurnData[],
  options: LatestVisiblePreviewOptions = {},
): TurnVisiblePreview | null {
  for (let i = turns.length - 1; i >= 0; i--) {
    if (options.excludeChannels && turns[i].metadata?.channel_chat_id?.trim()) {
      continue;
    }
    const preview = getTurnVisiblePreview(turns[i], options);
    if (preview) {
      return preview;
    }
  }

  return null;
}
