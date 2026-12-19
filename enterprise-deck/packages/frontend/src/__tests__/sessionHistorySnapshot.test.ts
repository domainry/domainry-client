import { describe, expect, it } from 'vitest';
import {
  resolveSnapshotVersionState,
  shouldSkipHistorySnapshotApplication,
} from '../models/sessionHistorySnapshot';

describe('sessionHistorySnapshot', () => {
  it('uses durable historyVersion to decide whether a ts-agent snapshot is stale', () => {
    expect(
      shouldSkipHistorySnapshotApplication({
        currentStreamSeq: 27,
        currentHistoryVersion: 5,
        snapshotSeq: 0,
        snapshotHistoryVersion: 6,
        liveTurnCountAtApply: 2,
        snapshotTurnCount: 1,
      }),
    ).toBe(false);
  });

  it('falls back to the legacy seq rule when the snapshot has no historyVersion', () => {
    expect(
      shouldSkipHistorySnapshotApplication({
        currentStreamSeq: 4,
        currentHistoryVersion: 0,
        snapshotSeq: 3,
        snapshotHistoryVersion: undefined,
        liveTurnCountAtApply: 2,
        snapshotTurnCount: 2,
      }),
    ).toBe(true);
  });

  it('still falls back to the legacy seq rule while durable historyVersion state is not initialized yet', () => {
    expect(
      shouldSkipHistorySnapshotApplication({
        currentStreamSeq: 5,
        currentHistoryVersion: undefined,
        snapshotSeq: 3,
        snapshotHistoryVersion: 8,
        liveTurnCountAtApply: 2,
        snapshotTurnCount: 1,
      }),
    ).toBe(true);
  });

  it('resolves stream and history versions independently', () => {
    expect(resolveSnapshotVersionState({ seq: 0, historyVersion: 9 })).toEqual({
      streamSeq: 0,
      historyVersion: 9,
    });

    expect(resolveSnapshotVersionState({ seq: 3 })).toEqual({
      streamSeq: 3,
      historyVersion: undefined,
    });
  });
});
