import { describe, expect, it } from 'vitest';
import type { UserMessageBody } from '../../types/index.js';
import { ChatTurnStateMachine } from '../ChatTurnStateMachine.js';
import { findRunningSteerTargetTurnIndex } from '../runningMessageMetadata.js';

function createUserMessage(text: string): UserMessageBody {
  return {
    thinkLevel: 0,
    content: [
      {
        type: 'paragraph',
        content: [{ type: 'text', text }],
      },
    ],
  };
}

describe('ChatTurnStateMachine — steer message', () => {
  it('inserts steer messages into the current working tree without changing the turn boundary', () => {
    const sm = new ChatTurnStateMachine();
    const initial = sm.getInitialState('100');
    const turn = sm.reduce(initial, {
      type: 'user-message',
      message: createUserMessage('start'),
      msgId: 100,
      userMessageTimestamp: 1,
    });

    const next = sm.reduce(turn, {
      type: 'steer-message',
      message: createUserMessage('please focus on tests'),
      msgId: 101,
      targetTurnUserMessageId: 100,
      userMessageTimestamp: 2,
    });

    expect(next.userMessageId).toBe(100);
    expect(next.agentWorkingTree.messages).toHaveLength(1);
    expect(next.agentWorkingTree.messages[0]).toMatchObject({
      type: 'userSteer',
      msgId: 101,
      timestamp: 2,
    });
  });

  it('replaces duplicate steer messages by msg id', () => {
    const sm = new ChatTurnStateMachine();
    const turn = sm.reduce(sm.getInitialState('100'), {
      type: 'user-message',
      message: createUserMessage('start'),
      msgId: 100,
    });

    const first = sm.reduce(turn, {
      type: 'steer-message',
      message: createUserMessage('first'),
      msgId: 101,
      targetTurnUserMessageId: 100,
    });
    const second = sm.reduce(first, {
      type: 'steer-message',
      message: createUserMessage('second'),
      msgId: 101,
      targetTurnUserMessageId: 100,
    });

    expect(second.agentWorkingTree.messages).toHaveLength(1);
    expect(second.agentWorkingTree.messages[0]).toMatchObject({
      type: 'userSteer',
      msgId: 101,
      message: createUserMessage('second'),
    });
  });

  it('finds only the exact steer target turn and never falls back to the last turn', () => {
    const sm = new ChatTurnStateMachine();
    const first = sm.reduce(sm.getInitialState('100'), {
      type: 'user-message',
      message: createUserMessage('first'),
      msgId: 100,
    });
    const second = sm.reduce(sm.getInitialState('200'), {
      type: 'user-message',
      message: createUserMessage('second'),
      msgId: 200,
    });

    expect(findRunningSteerTargetTurnIndex([first, second], 100)).toBe(0);
    expect(findRunningSteerTargetTurnIndex([first, second], '200')).toBe(1);
    expect(findRunningSteerTargetTurnIndex([first, second], 300)).toBe(-1);
  });
});
