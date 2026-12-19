import type { ChatTurnData, ConversationMessageMetadata, UserMessageBody } from '@verdent/shared';
import { ChatTurnStateMachine } from '@verdent/shared/functions';
import { describe, expect, it } from 'vitest';

import { getLatestVisibleSessionPreview } from './sessionVisiblePreview';

function createUserBody(text: string): UserMessageBody {
  return {
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
    thinkLevel: 0,
  };
}

function createTurn(
  id: number,
  text: string,
  timestamp: number,
  metadata?: ConversationMessageMetadata,
): ChatTurnData {
  const machine = new ChatTurnStateMachine();
  return machine.reduce(machine.getInitialState(String(id)), {
    type: 'user-message',
    msgId: id,
    message: createUserBody(text),
    metadata,
    userMessageTimestamp: timestamp,
  });
}

describe('getLatestVisibleSessionPreview', () => {
  it('can skip gateway channel turns for manager sidebar preview', () => {
    const managerTurn = createTurn(1, 'manager summary', 1_700_000_000_000);
    const channelTurn = createTurn(2, 'gateway summary', 1_700_000_010_000, {
      channel_chat_id: 'chat-1',
    });

    expect(getLatestVisibleSessionPreview([managerTurn, channelTurn])?.text).toBe(
      'gateway summary',
    );
    expect(
      getLatestVisibleSessionPreview([managerTurn, channelTurn], { excludeChannels: true })?.text,
    ).toBe('manager summary');
  });
});
