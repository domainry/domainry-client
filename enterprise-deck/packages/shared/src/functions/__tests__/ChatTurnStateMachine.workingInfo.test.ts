import { describe, expect, it } from 'vitest';
import { ChatTurnStateMachine } from '../ChatTurnStateMachine.js';

function makeCompactStart(timestamp: string) {
  return {
    type: 'agent-stream' as const,
    message: {
      type: 'working_info' as const,
      group_id: 'session-1',
      timestamp,
      body: { type: 'compact_start' as const },
    },
  };
}

function makeCompactEnd(timestamp: string, text?: string) {
  return {
    type: 'agent-stream' as const,
    message: {
      type: 'working_info' as const,
      group_id: 'session-1',
      timestamp,
      body: text ? { type: 'compact_end' as const, text } : { type: 'compact_end' as const },
    },
  };
}

describe('ChatTurnStateMachine working_info compaction messages', () => {
  it('deduplicates repeated compact_start in the same turn', () => {
    const sm = new ChatTurnStateMachine();
    const base = sm.getInitialState('1');

    const firstStart = sm.reduce(base, makeCompactStart('start-1'));
    const repeatedStart = sm.reduce(firstStart, makeCompactStart('start-2'));

    expect(repeatedStart.agentWorkingTree.messages).toHaveLength(1);
    expect(repeatedStart.agentWorkingTree.messages[0]).toMatchObject({
      id: 'workingInfo-start-1',
      type: 'workingInfo',
      info: { type: 'compact_start' },
    });
  });

  it('collapses duplicate compact messages into one compact_end', () => {
    const sm = new ChatTurnStateMachine();
    const base = sm.getInitialState('1');
    const stateWithDuplicateCompacts = {
      ...base,
      agentWorkingTree: {
        ...base.agentWorkingTree,
        messages: [
          {
            id: 'workingInfo-start-1',
            type: 'workingInfo' as const,
            info: { type: 'compact_end' as const },
          },
          {
            id: 'workingInfo-start-2',
            type: 'workingInfo' as const,
            info: { type: 'compact_start' as const },
            startTimestamp: 2,
          },
        ],
      },
    };

    const completed = sm.reduce(stateWithDuplicateCompacts, makeCompactEnd('end-1'));

    expect(completed.agentWorkingTree.messages).toEqual([
      expect.objectContaining({
        id: 'workingInfo-start-2',
        type: 'workingInfo',
        info: { type: 'compact_end' },
        startTimestamp: undefined,
      }),
    ]);
  });

  it('keeps a single compact message for separate compression cycles in the same turn', () => {
    const sm = new ChatTurnStateMachine();
    let state = sm.getInitialState('1');

    state = sm.reduce(state, makeCompactStart('start-1'));
    state = sm.reduce(state, makeCompactEnd('end-1'));
    state = sm.reduce(state, makeCompactStart('start-2'));
    state = sm.reduce(state, makeCompactEnd('end-2'));

    expect(state.agentWorkingTree.messages).toEqual([
      expect.objectContaining({
        type: 'workingInfo',
        info: { type: 'compact_end' },
      }),
    ]);
  });

  it('preserves cancellation text when compact_end updates an active compact_start', () => {
    const sm = new ChatTurnStateMachine();
    let state = sm.getInitialState('1');

    state = sm.reduce(state, makeCompactStart('start-1'));
    state = sm.reduce(state, makeCompactEnd('end-1', 'Compression cancelled.'));

    expect(state.agentWorkingTree.messages).toEqual([
      expect.objectContaining({
        type: 'workingInfo',
        info: { type: 'compact_end', text: 'Compression cancelled.' },
        startTimestamp: undefined,
      }),
    ]);
  });

  it('keeps standalone compact_end with cancellation text when stop wins the start/end race', () => {
    const sm = new ChatTurnStateMachine();
    const base = sm.getInitialState('1');

    const state = sm.reduce(base, makeCompactEnd('end-1', 'Compression cancelled.'));

    expect(state.agentWorkingTree.messages).toEqual([
      expect.objectContaining({
        id: 'workingInfo-end-1',
        type: 'workingInfo',
        info: { type: 'compact_end', text: 'Compression cancelled.' },
        startTimestamp: undefined,
      }),
    ]);
  });

  it('drops standalone regular compact_end when no compact_start exists', () => {
    const sm = new ChatTurnStateMachine();
    const base = sm.getInitialState('1');

    const state = sm.reduce(base, makeCompactEnd('end-1'));

    expect(state.agentWorkingTree.messages).toEqual([]);
  });

  it('keeps compact cancellation text after stop status clears transient working info', () => {
    const sm = new ChatTurnStateMachine();
    let state = sm.getInitialState('1');

    state = sm.reduce(state, makeCompactStart('start-1'));
    state = sm.reduce(state, makeCompactEnd('end-1', 'Compression cancelled.'));
    state = sm.reduce(state, {
      type: 'agent-status',
      code: 'stop',
    });

    expect(state.agentWorkingTree.messages).toEqual([
      expect.objectContaining({
        id: 'workingInfo-start-1',
        type: 'workingInfo',
        info: { type: 'compact_end', text: 'Compression cancelled.' },
        startTimestamp: undefined,
      }),
    ]);
  });

  it('synthesizes compact cancellation when stop arrives while compaction is still running', () => {
    const sm = new ChatTurnStateMachine();
    let state = sm.getInitialState('1');

    // The channel closes immediately on stop, so the agent's compact_end
    // cancellation event never reaches the frontend in this scenario.
    state = sm.reduce(state, makeCompactStart('start-1'));
    state = sm.reduce(state, {
      type: 'agent-status',
      code: 'stop',
    });

    expect(state.agentWorkingTree.messages).toEqual([
      expect.objectContaining({
        id: 'workingInfo-start-1',
        type: 'workingInfo',
        info: { type: 'compact_end', text: 'Compression cancelled.' },
        startTimestamp: undefined,
      }),
    ]);
  });

  it('does not synthesize compact cancellation when compaction already completed before stop', () => {
    const sm = new ChatTurnStateMachine();
    let state = sm.getInitialState('1');

    state = sm.reduce(state, makeCompactStart('start-1'));
    state = sm.reduce(state, makeCompactEnd('end-1'));
    state = sm.reduce(state, {
      type: 'agent-status',
      code: 'stop',
    });

    expect(state.agentWorkingTree.messages).toEqual([]);
  });
});