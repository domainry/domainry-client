import { t } from '@lingui/core/macro';
import { useEffect, useRef, useState } from 'react';
import { SearchPopover } from '../SearchPopover';
import {
  findFeedSearchRanges,
  getFeedSearchOccurrenceRange,
  isSameRangeBoundary,
  type FeedSearchOccurrenceDescriptor,
} from './feedLocate';
import type { FeedSearchOccurrence } from './useFeedConversationSearch';

const HIGHLIGHT_NAME = 'verdent-feed-search';
const ACTIVE_HIGHLIGHT_NAME = 'verdent-feed-search-active';

interface HighlightRegistryLike {
  set(name: string, highlight: HighlightLike): void;
  delete(name: string): void;
}

type HighlightLike = object;

interface HighlightConstructor {
  new (...ranges: Range[]): HighlightLike;
}

export interface FeedConversationSearchBarProps {
  open: boolean;
  query: string;
  resultLabel: string;
  highlightedOccurrence: FeedSearchOccurrence | null;
  occurrenceCount: number;
  scrollerId?: string;
  locateRefreshKey?: number;
  className?: string;
  onQueryChange: (query: string) => void;
  onClose: () => void;
  onMoveSelection: (delta: number, target?: 'up_button' | 'down_button') => void;
}

export function FeedConversationSearchBar({
  open,
  query,
  resultLabel,
  highlightedOccurrence,
  occurrenceCount,
  scrollerId = 'chat-root-scroller',
  locateRefreshKey = 0,
  className = 'absolute right-4 top-4 z-40',
  onQueryChange,
  onClose,
  onMoveSelection,
}: FeedConversationSearchBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [scrollRefreshKey, setScrollRefreshKey] = useState(0);
  const highlightRefreshKey = `${locateRefreshKey}:${scrollRefreshKey}`;

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
  }, [open]);

  useEffect(
    () => applyFeedHighlights(scrollerId, open ? query : '', highlightedOccurrence),
    [highlightedOccurrence, highlightRefreshKey, open, query, scrollerId],
  );

  useEffect(() => {
    if (!open || !query.trim()) return;
    const scroller = document.getElementById(scrollerId);
    if (!scroller) return;

    let rafId: number | null = null;
    const refresh = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        setScrollRefreshKey(key => key + 1);
      });
    };
    scroller.addEventListener('scroll', refresh, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      scroller.removeEventListener('scroll', refresh);
    };
  }, [open, query, scrollerId]);

  if (!open) return null;

  return (
    <>
      <style>
        {`::highlight(${HIGHLIGHT_NAME}) { background-color: var(--color-background-feed-search-highlight-v2); }
::highlight(${ACTIVE_HIGHLIGHT_NAME}) { background-color: var(--color-background-feed-search-active-highlight-v2); }`}
      </style>
      <SearchPopover
        inputRef={inputRef}
        value={query}
        placeholder={t`Search current conversation`}
        resultLabel={resultLabel}
        className={className}
        navigation={{
          disabled: occurrenceCount === 0,
          onPrevious: () => onMoveSelection(-1, 'up_button'),
          onNext: () => onMoveSelection(1, 'down_button'),
        }}
        onChange={onQueryChange}
        onKeyDown={event => {
          if (isComposing(event) && event.key === 'Enter') return;
          if (event.key === 'Escape') {
            event.preventDefault();
            onClose();
          }
          if (event.key === 'Enter') {
            event.preventDefault();
            onMoveSelection(1, 'down_button');
          }
        }}
        onClose={onClose}
      />
    </>
  );
}

function getHighlightRegistry(): HighlightRegistryLike | null {
  if (typeof CSS === 'undefined' || !('highlights' in CSS)) return null;
  return CSS.highlights as unknown as HighlightRegistryLike;
}

function getHighlightConstructor(): HighlightConstructor | null {
  if (typeof window === 'undefined' || !('Highlight' in window)) return null;
  return window.Highlight as unknown as HighlightConstructor;
}

function applyFeedHighlights(
  scrollerId: string,
  query: string,
  highlightedOccurrence: FeedSearchOccurrence | null,
): () => void {
  const registry = getHighlightRegistry();
  const HighlightCtor = getHighlightConstructor();
  if (!registry || !HighlightCtor) return () => {};

  const scroller = document.getElementById(scrollerId);
  if (!scroller || !query.trim()) {
    registry.delete(HIGHLIGHT_NAME);
    registry.delete(ACTIVE_HIGHLIGHT_NAME);
    return () => {
      registry.delete(HIGHLIGHT_NAME);
      registry.delete(ACTIVE_HIGHLIGHT_NAME);
    };
  }

  const activeDescriptor = toOccurrenceDescriptor(highlightedOccurrence);
  const activeRange = getFeedSearchOccurrenceRange(scroller, query, activeDescriptor);
  const ranges: Range[] = [];
  for (const el of Array.from(scroller.querySelectorAll<HTMLElement>('[data-feed-search-text]'))) {
    const elementRanges = findFeedSearchRanges(el, query.trim());
    for (const range of elementRanges) {
      if (!activeRange || !isSameRangeBoundary(range, activeRange)) {
        ranges.push(range);
      }
    }
  }
  registry.set(HIGHLIGHT_NAME, new HighlightCtor(...ranges));

  const activeRanges: Range[] = [];
  if (activeRange) activeRanges.push(activeRange);
  if (activeRanges.length > 0) {
    registry.set(ACTIVE_HIGHLIGHT_NAME, new HighlightCtor(...activeRanges));
  } else {
    registry.delete(ACTIVE_HIGHLIGHT_NAME);
  }

  return () => {
    registry.delete(HIGHLIGHT_NAME);
    registry.delete(ACTIVE_HIGHLIGHT_NAME);
  };
}

function toOccurrenceDescriptor(
  occurrence: FeedSearchOccurrence | null,
): FeedSearchOccurrenceDescriptor | null {
  if (!occurrence) return null;
  return {
    messageId: occurrence.result.msgId,
    role: occurrence.result.role,
    occurrenceIndex: occurrence.occurrenceIndex,
  };
}

function isComposing(event: React.KeyboardEvent): boolean {
  const nativeEvent = event.nativeEvent;
  return nativeEvent.isComposing || nativeEvent.keyCode === 229;
}
