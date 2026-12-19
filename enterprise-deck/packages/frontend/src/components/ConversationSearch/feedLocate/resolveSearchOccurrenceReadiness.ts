import {
  computeScrollDeltaForRange,
  getFeedSearchOccurrenceRange,
  type RectLike,
} from './feedSearchDom';
import type { FeedLocateSearchMatch } from './types';

export type SearchOccurrenceReadiness =
  | { kind: 'visible' }
  | { kind: 'needs-scroll-delta'; delta: number }
  | { kind: 'missing-range' };

interface ResolveSearchOccurrenceReadinessInput {
  scrollerId: string;
  searchMatch: FeedLocateSearchMatch;
}

export function resolveSearchOccurrenceReadiness({
  scrollerId,
  searchMatch,
}: ResolveSearchOccurrenceReadinessInput): SearchOccurrenceReadiness {
  const scroller = document.getElementById(scrollerId);
  if (!scroller) return { kind: 'missing-range' };
  const range = getFeedSearchOccurrenceRange(scroller, searchMatch.query, {
    messageId: searchMatch.messageId,
    role: searchMatch.role,
    occurrenceIndex: searchMatch.occurrenceIndex,
  });
  const targetRect = range?.getBoundingClientRect();
  if (!targetRect) return { kind: 'missing-range' };
  return resolveRectVisibility(scroller.getBoundingClientRect(), targetRect);
}

function resolveRectVisibility(
  scrollerRect: RectLike,
  targetRect: RectLike,
): SearchOccurrenceReadiness {
  const delta = computeScrollDeltaForRange(scrollerRect, targetRect);
  return delta === 0 ? { kind: 'visible' } : { kind: 'needs-scroll-delta', delta };
}
