import { resolveMessageLocateReadiness } from './resolveMessageLocateReadiness';
import { resolveSearchOccurrenceReadiness } from './resolveSearchOccurrenceReadiness';
import type { FeedLocateRequest, FeedOccurrenceLocateRequest } from './types';

export type FeedLocateCompletionAttempt =
  | { kind: 'completed-visible' }
  | { kind: 'needs-scroll-delta'; delta: number }
  | { kind: 'waiting-window' }
  | { kind: 'waiting-target' }
  | { kind: 'waiting-search-range' };

interface ResolveFeedLocateCompletionInput {
  scrollerId: string;
  request: FeedLocateRequest;
  windowStart: number;
  windowEnd: number;
}

export function resolveFeedLocateCompletion({
  scrollerId,
  request,
  windowStart,
  windowEnd,
}: ResolveFeedLocateCompletionInput): FeedLocateCompletionAttempt {
  const messageReadiness = resolveMessageLocateReadiness({
    scrollerId,
    request,
    windowStart,
    windowEnd,
  });
  if (messageReadiness.kind === 'waiting-window') {
    return { kind: 'waiting-window' };
  }
  if (messageReadiness.kind === 'waiting-target') {
    return { kind: 'waiting-target' };
  }

  if (request.kind === 'turn') return resolveFeedTurnLocateCompletion();
  return resolveFeedOccurrenceLocateCompletion({ scrollerId, request });
}

export function resolveFeedTurnLocateCompletion(): FeedLocateCompletionAttempt {
  return { kind: 'completed-visible' };
}

export function resolveFeedOccurrenceLocateCompletion({
  scrollerId,
  request,
}: {
  scrollerId: string;
  request: FeedOccurrenceLocateRequest;
}): FeedLocateCompletionAttempt {
  const occurrenceReadiness = resolveSearchOccurrenceReadiness({
    scrollerId,
    searchMatch: request.searchMatch,
  });
  if (occurrenceReadiness.kind === 'missing-range') {
    return { kind: 'waiting-search-range' };
  }
  if (occurrenceReadiness.kind === 'needs-scroll-delta') return occurrenceReadiness;
  return { kind: 'completed-visible' };
}
