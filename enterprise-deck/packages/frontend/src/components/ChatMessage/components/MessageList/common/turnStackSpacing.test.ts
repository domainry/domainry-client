import type { ChatTurnData } from '@verdent/shared';
import { describe, expect, it } from 'vitest';
import { getTurnStackSpacingClassName, isAssistantContinuationTurn } from './turnStackSpacing';

function turn(overrides: Partial<ChatTurnData> = {}): ChatTurnData {
  return {
    userMessageId: 1,
    agentWorkingTree: { id: 'turn', todos: [], messages: [] },
    ...overrides,
  } as ChatTurnData;
}

describe('turnStackSpacing', () => {
  it('keeps confirmation continuations attached to the original assistant answer', () => {
    const continuation = turn({
      userMessageType: 'control',
      agentWorkingTree: {
        id: 'continuation',
        todos: [],
        messages: [{ id: 'final', type: 'view', textType: 'text', status: 'finished', text: 'done' }],
      },
    });
    expect(isAssistantContinuationTurn(continuation)).toBe(true);
    expect(getTurnStackSpacingClassName(continuation, 1)).toBe('pt-2');
  });

  it('keeps normal user turns visually separated', () => {
    const normal = turn({
      userMessage: { content: [{ type: 'paragraph', content: [{ type: 'text', text: 'next' }] }] },
      userMessageType: 'message',
    });
    expect(isAssistantContinuationTurn(normal)).toBe(false);
    expect(getTurnStackSpacingClassName(normal, 1)).toBe('pt-[1.75rem]');
  });
});
