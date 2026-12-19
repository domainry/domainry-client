import { describe, expect, it } from 'vitest';
import { ChatTurnStateMachine } from '../ChatTurnStateMachine.js';

describe('ChatTurnStateMachine code review fix control', () => {
  it('projects the fix control content as a user message for the feed', () => {
    const stateMachine = new ChatTurnStateMachine();
    const result = stateMachine.reduce(stateMachine.getInitialState('fix-control'), {
      type: 'user-control',
      messageId: 42,
      userMessageTimestamp: 123,
      message: {
        action: 'submit_code_review',
        input: { content: 'Fix P0: 1\n---\n[Reply Format Required]\nhidden details' },
        toolUseId: 'submit-review-1',
        thinkLevel: 0,
      },
    });

    expect(result.userMessageType).toBe('control');
    expect(result.userMessageTimestamp).toBe(123);
    expect(result.userMessage?.content).toEqual([
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'Fix P0: 1\n---\n[Reply Format Required]\nhidden details',
          },
        ],
      },
    ]);
  });

  it('keeps unrelated controls hidden from the user-message lane', () => {
    const stateMachine = new ChatTurnStateMachine();
    const result = stateMachine.reduce(stateMachine.getInitialState('plan-control'), {
      type: 'user-control',
      messageId: 43,
      message: {
        action: 'submit_plan',
        input: { content: 'Plan' },
        toolUseId: 'submit-plan-1',
        thinkLevel: 0,
      },
    });

    expect(result.userMessage).toBeNull();
  });
});
