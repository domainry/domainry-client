import type { ChatTurnData, DiffStatusMeta } from '@verdent/shared';
import { describe, expect, it } from 'vitest';

import {
  getHydratedDiffStatusTurnKey,
  shouldApplyHydratedDiffStatus,
  shouldFetchHydratedDiffStatus,
} from './shouldFetchHydratedDiffStatus';

function createTurn(overrides: Partial<ChatTurnData> = {}): ChatTurnData {
  return {
    userMessageId: overrides.userMessageId ?? 'msg_user_1',
    statusMessageId: overrides.statusMessageId ?? 'msg_status_1',
    userCheckpointId: overrides.userCheckpointId ?? 'ck_user_1',
    statusCheckpointId: overrides.statusCheckpointId ?? 'ck_status_1',
    agentWorkingTree: overrides.agentWorkingTree ?? { messages: [] },
    turnResult: overrides.turnResult,
    metadata: overrides.metadata,
    ...overrides,
  } as ChatTurnData;
}

describe('shouldFetchHydratedDiffStatus', () => {
  it('returns true before hydration when the turn still needs diff status', () => {
    const turn = createTurn();
    const turnKey = getHydratedDiffStatusTurnKey(turn.userMessageId, turn.statusMessageId);

    expect(shouldFetchHydratedDiffStatus(turn, turnKey, null, null)).toBe(true);
  });

  it('returns true for ts-agent turns that only have durable message boundaries', () => {
    const turn = createTurn({
      userMessageId: 'msg_user_2',
      statusMessageId: 'msg_status_2',
      userCheckpointId: undefined,
      statusCheckpointId: undefined,
      metadata: undefined,
    });
    const turnKey = getHydratedDiffStatusTurnKey(turn.userMessageId, turn.statusMessageId);

    expect(shouldFetchHydratedDiffStatus(turn, turnKey, null, null)).toBe(true);
  });

  it('returns false after a zero-file diff result has already been hydrated', () => {
    const turn = createTurn();
    const turnKey = getHydratedDiffStatusTurnKey(turn.userMessageId, turn.statusMessageId);
    const hydratedDiffStatus = {
      fileChangesCount: 0,
      files: [],
    } as DiffStatusMeta;

    expect(shouldFetchHydratedDiffStatus(turn, turnKey, turnKey, hydratedDiffStatus)).toBe(false);
  });

  it('returns true when the hydrated diff belongs to a different turn', () => {
    const turn = createTurn({
      userMessageId: 'msg_user_2',
      statusMessageId: 'msg_status_2',
    });
    const turnKey = getHydratedDiffStatusTurnKey(turn.userMessageId, turn.statusMessageId);
    const hydratedDiffStatus = {
      fileChangesCount: 1,
      files: [],
    } as DiffStatusMeta;

    expect(
      shouldFetchHydratedDiffStatus(
        turn,
        turnKey,
        getHydratedDiffStatusTurnKey('msg_user_1', 'msg_status_1'),
        hydratedDiffStatus,
      ),
    ).toBe(true);
  });

  it('returns true when checkpoint metadata exists without a resolved fileChangesCount yet', () => {
    const turn = createTurn({
      metadata: {
        checkpoint: {
          files: [],
        },
      } as ChatTurnData['metadata'],
    });
    const turnKey = getHydratedDiffStatusTurnKey(turn.userMessageId, turn.statusMessageId);

    expect(shouldFetchHydratedDiffStatus(turn, turnKey, null, null)).toBe(true);
  });
});

describe('shouldApplyHydratedDiffStatus', () => {
  it('returns true when the async response still belongs to the active turn', () => {
    const turnKey = getHydratedDiffStatusTurnKey('msg_user_1', 'msg_status_1');

    expect(shouldApplyHydratedDiffStatus(turnKey, turnKey)).toBe(true);
  });

  it('returns false when the active turn changed before the async response resolves', () => {
    expect(
      shouldApplyHydratedDiffStatus(
        getHydratedDiffStatusTurnKey('msg_user_1', 'msg_status_1'),
        getHydratedDiffStatusTurnKey('msg_user_2', 'msg_status_2'),
      ),
    ).toBe(false);
  });
});
