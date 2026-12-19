import { describe, expect, it } from 'vitest';
import { resolveFeedLocateStep } from './resolveFeedLocateStep';
import type { FeedLocateRequest } from './types';

const turnRequest: FeedLocateRequest = {
  kind: 'turn',
  key: 1,
  index: 4,
  messageId: 10,
};

const occurrenceRequest: FeedLocateRequest = {
  kind: 'occurrence',
  key: 2,
  index: 4,
  messageId: 10,
  searchMatch: {
    messageId: 10,
    role: 'assistant',
    query: 'daily',
    occurrenceIndex: 0,
  },
};

function baseInput(overrides: Partial<Parameters<typeof resolveFeedLocateStep>[0]> = {}) {
  return {
    request: occurrenceRequest,
    launched: true,
    occurrenceCorrectionCommitted: false,
    isSettled: true,
    isIndexLoaded: true,
    currentScrollTop: 100,
    completionAttempt: { kind: 'completed-visible' } as const,
    ...overrides,
  };
}

describe('resolveFeedLocateStep', () => {
  it('launches turn locate only after the index is loaded and settled', () => {
    expect(resolveFeedLocateStep(baseInput({ launched: false, isSettled: false }))).toEqual({
      kind: 'wait-window',
    });
    expect(resolveFeedLocateStep(baseInput({ launched: false, isIndexLoaded: false }))).toEqual({
      kind: 'wait-window',
    });
    expect(resolveFeedLocateStep(baseInput({ launched: false, completionAttempt: null }))).toEqual({
      kind: 'launch-turn-locate',
    });
  });

  it('completes a request that was already positioned before the controller launched it', () => {
    expect(resolveFeedLocateStep(baseInput({ launched: false }))).toEqual({ kind: 'complete' });
  });

  it('waits for DOM readiness when a pre-positioned request is not mounted yet', () => {
    expect(
      resolveFeedLocateStep(baseInput({ launched: false, completionAttempt: { kind: 'waiting-target' } })),
    ).toEqual({ kind: 'wait-target' });
    expect(
      resolveFeedLocateStep(baseInput({ launched: false, completionAttempt: { kind: 'waiting-search-range' } })),
    ).toEqual({ kind: 'wait-search-range' });
  });

  it('allows occurrence correction after pre-positioned turn locate', () => {
    expect(
      resolveFeedLocateStep(
        baseInput({
          launched: false,
          completionAttempt: { kind: 'needs-scroll-delta', delta: 24 },
        }),
      ),
    ).toEqual({ kind: 'commit-occurrence-correction', scrollTop: 124 });
  });

  it('completes only from an explicit visible completion attempt', () => {
    expect(resolveFeedLocateStep(baseInput())).toEqual({ kind: 'complete' });
  });

  it('maps readiness waits to explicit wait states', () => {
    expect(
      resolveFeedLocateStep(baseInput({ completionAttempt: { kind: 'waiting-target' } })),
    ).toEqual({ kind: 'wait-target' });
    expect(
      resolveFeedLocateStep(baseInput({ completionAttempt: { kind: 'waiting-search-range' } })),
    ).toEqual({ kind: 'wait-search-range' });
  });

  it('allows one occurrence correction as an absolute target scrollTop', () => {
    expect(
      resolveFeedLocateStep(
        baseInput({ completionAttempt: { kind: 'needs-scroll-delta', delta: -32 } }),
      ),
    ).toEqual({ kind: 'commit-occurrence-correction', scrollTop: 68 });
  });

  it('does not correction-scroll turn locate requests', () => {
    expect(
      resolveFeedLocateStep(
        baseInput({
          request: turnRequest,
          completionAttempt: { kind: 'needs-scroll-delta', delta: -32 },
        }),
      ),
    ).toEqual({ kind: 'fail', reason: 'target-not-visible' });
  });

  it('fails instead of issuing repeated occurrence corrections', () => {
    expect(
      resolveFeedLocateStep(
        baseInput({
          occurrenceCorrectionCommitted: true,
          completionAttempt: { kind: 'needs-scroll-delta', delta: -32 },
        }),
      ),
    ).toEqual({ kind: 'fail', reason: 'target-not-visible' });
  });
});
