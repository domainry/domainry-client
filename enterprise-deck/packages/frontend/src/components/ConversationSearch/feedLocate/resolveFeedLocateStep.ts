import type { FeedLocateCompletionAttempt } from './resolveFeedLocateCompletion';
import type { FeedLocateRequest } from './types';

export type FeedLocateStepDecision =
  | { kind: 'launch-turn-locate' }
  | { kind: 'wait-window' }
  | { kind: 'wait-target' }
  | { kind: 'wait-search-range' }
  | { kind: 'commit-occurrence-correction'; scrollTop: number }
  | { kind: 'complete' }
  | { kind: 'fail'; reason: 'target-not-loaded' | 'target-not-rendered' | 'search-range-not-rendered' | 'target-not-visible' };

export interface ResolveFeedLocateStepInput {
  request: FeedLocateRequest;
  launched: boolean;
  occurrenceCorrectionCommitted: boolean;
  isSettled: boolean;
  isIndexLoaded: boolean;
  currentScrollTop: number | null;
  completionAttempt: FeedLocateCompletionAttempt | null;
}

export function resolveFeedLocateStep(input: ResolveFeedLocateStepInput): FeedLocateStepDecision {
  if (!input.launched) {
    if (!input.isSettled || !input.isIndexLoaded) {
      return { kind: 'wait-window' };
    }
    if (input.completionAttempt?.kind === 'completed-visible') {
      return { kind: 'complete' };
    }
    if (input.completionAttempt?.kind === 'waiting-target') {
      return { kind: 'wait-target' };
    }
    if (input.completionAttempt?.kind === 'waiting-search-range') {
      return { kind: 'wait-search-range' };
    }
    if (input.completionAttempt?.kind === 'needs-scroll-delta') {
      if (
        input.request.kind !== 'occurrence' ||
        input.occurrenceCorrectionCommitted ||
        input.currentScrollTop === null
      ) {
        return { kind: 'fail', reason: 'target-not-visible' };
      }
      return {
        kind: 'commit-occurrence-correction',
        scrollTop: input.currentScrollTop + input.completionAttempt.delta,
      };
    }
    return { kind: 'launch-turn-locate' };
  }

  if (!input.isSettled || input.completionAttempt === null) {
    return { kind: 'wait-window' };
  }

  switch (input.completionAttempt.kind) {
    case 'completed-visible':
      return { kind: 'complete' };
    case 'waiting-window':
      return { kind: 'wait-window' };
    case 'waiting-target':
      return { kind: 'wait-target' };
    case 'waiting-search-range':
      return { kind: 'wait-search-range' };
    case 'needs-scroll-delta': {
      if (
        input.request.kind !== 'occurrence' ||
        input.occurrenceCorrectionCommitted ||
        input.currentScrollTop === null
      ) {
        return { kind: 'fail', reason: 'target-not-visible' };
      }
      return {
        kind: 'commit-occurrence-correction',
        scrollTop: input.currentScrollTop + input.completionAttempt.delta,
      };
    }
  }
}
