import type { ChatTurnData, UserMessageBody } from '@verdent/shared';
import { ChatTurnStateMachine } from '@verdent/shared/functions';
import { describe, expect, it } from 'vitest';
import {
  applyViewHistorySnapshot,
  createViewSliceBoundary,
  mergeViewHistorySnapshot,
  type ViewHistoryState,
  viewSliceBoundaryMatches,
} from './managerHistoryWindowUtils';

const turnStateMachine = new ChatTurnStateMachine();

function createUserBody(text: string): UserMessageBody {
  return {
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
    thinkLevel: 0,
  };
}

function createTurn(id: number, text: string): ChatTurnData {
  return turnStateMachine.reduce(turnStateMachine.getInitialState(String(id)), {
    type: 'user-message',
    msgId: id,
    message: createUserBody(text),
  });
}

function createState(turnIds: number[], loadedStartIndex: number): ViewHistoryState {
  return {
    turns: turnIds.map(id => createTurn(id, `turn ${id}`)),
    hasMore: true,
    hasMoreAfter: true,
    isLoading: false,
    hasLoaded: true,
    totalTurnCount: 600,
    loadedStartIndex,
  };
}

describe('managerHistoryWindowUtils', () => {
  it('matches a prepend boundary only while the live window start is unchanged', () => {
    const boundary = createViewSliceBoundary(createState([100, 101], 100));

    expect(viewSliceBoundaryMatches(createState([100, 101], 100), boundary, 'prepend')).toBe(true);
    expect(viewSliceBoundaryMatches(createState([500, 501], 500), boundary, 'prepend')).toBe(false);
  });

  it('merges a prepend snapshot without rolling back total count or hasMoreAfter', () => {
    const result = mergeViewHistorySnapshot(
      createState([100, 101], 100),
      {
        turns: [createTurn(98, 'older 98'), createTurn(99, 'older 99')],
        hasMoreBefore: true,
        hasMoreAfter: false,
        totalTurnCount: 590,
        loadedStartIndex: 98,
      },
      'prepend',
    );

    expect(result.turns.map(turn => turn.userMessageId)).toEqual([98, 99, 100, 101]);
    expect(result.loadedStartIndex).toBe(98);
    expect(result.totalTurnCount).toBe(600);
    expect(result.hasMoreAfter).toBe(true);
    expect(result.isLoading).toBe(false);
  });

  it('preserves tail coverage while prepending before a tail window', () => {
    const state = createState([100, 101], 100);
    state.hasMoreAfter = false;
    const result = mergeViewHistorySnapshot(
      state,
      {
        turns: [createTurn(98, 'older 98'), createTurn(99, 'older 99')],
        hasMoreBefore: true,
        hasMoreAfter: true,
        totalTurnCount: 102,
        loadedStartIndex: 98,
      },
      'prepend',
    );

    expect(result.turns.map(turn => turn.userMessageId)).toEqual([98, 99, 100, 101]);
    expect(result.hasMoreAfter).toBe(false);
  });

  it('preserves hasMore while appending after the loaded window', () => {
    const result = mergeViewHistorySnapshot(
      createState([100, 101], 100),
      {
        turns: [createTurn(102, 'newer 102')],
        hasMoreBefore: false,
        hasMoreAfter: true,
        totalTurnCount: 600,
        loadedStartIndex: 102,
      },
      'append',
    );

    expect(result.turns.map(turn => turn.userMessageId)).toEqual([100, 101, 102]);
    expect(result.loadedStartIndex).toBe(100);
    expect(result.hasMore).toBe(true);
    expect(result.hasMoreAfter).toBe(true);
  });

  it('preserves head coverage while appending after a head window', () => {
    const state = createState([1, 2], 0);
    state.hasMore = false;
    const result = mergeViewHistorySnapshot(
      state,
      {
        turns: [createTurn(3, 'newer 3'), createTurn(4, 'newer 4')],
        hasMoreBefore: true,
        hasMoreAfter: true,
        totalTurnCount: 10,
        loadedStartIndex: 2,
      },
      'append',
    );

    expect(result.turns.map(turn => turn.userMessageId)).toEqual([1, 2, 3, 4]);
    expect(result.hasMore).toBe(false);
  });

  it('returns null instead of merging when the request boundary is stale', () => {
    const boundary = createViewSliceBoundary(createState([100, 101], 100));
    const result = applyViewHistorySnapshot(
      createState([500, 501], 500),
      boundary,
      {
        turns: [createTurn(98, 'stale 98'), createTurn(99, 'stale 99')],
        hasMoreBefore: true,
        hasMoreAfter: true,
        totalTurnCount: 600,
        loadedStartIndex: 98,
      },
      'prepend',
    );

    expect(result).toBeNull();
  });
});
