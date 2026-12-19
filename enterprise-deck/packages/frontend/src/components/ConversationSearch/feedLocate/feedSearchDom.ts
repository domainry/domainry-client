import { computeScrollDeltaForRect, type RectLike } from './viewportGeometry';
export type { RectLike } from './viewportGeometry';

export interface FeedSearchOccurrenceDescriptor {
  messageId: number;
  role: 'user' | 'assistant';
  occurrenceIndex: number;
}

export function findFeedSearchRanges(root: HTMLElement, query: string): Range[] {
  const needle = query.toLocaleLowerCase();
  if (!needle) return [];

  const ranges: Range[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    const textNode = node as Text;
    const haystack = textNode.data.toLocaleLowerCase();
    let from = 0;
    while (from <= haystack.length) {
      const index = haystack.indexOf(needle, from);
      if (index === -1) break;
      const range = document.createRange();
      range.setStart(textNode, index);
      range.setEnd(textNode, index + needle.length);
      ranges.push(range);
      from = index + Math.max(needle.length, 1);
    }
    node = walker.nextNode();
  }
  return ranges;
}

export function getFeedSearchElement(
  scroller: HTMLElement,
  descriptor: FeedSearchOccurrenceDescriptor | null,
): HTMLElement | null {
  return getFeedSearchElements(scroller, descriptor)[0] ?? null;
}

export function getFeedSearchElements(
  scroller: HTMLElement,
  descriptor: FeedSearchOccurrenceDescriptor | null,
): HTMLElement[] {
  if (!descriptor) return [];
  const selector = `[data-feed-search-text][data-feed-message-id="${descriptor.messageId}"][data-feed-role="${descriptor.role}"]`;
  return Array.from(scroller.querySelectorAll<HTMLElement>(selector));
}

export function getFeedSearchOccurrenceRange(
  scroller: HTMLElement,
  query: string,
  descriptor: FeedSearchOccurrenceDescriptor | null,
): Range | null {
  if (!descriptor) return null;
  let remaining = descriptor.occurrenceIndex;
  for (const element of getFeedSearchElements(scroller, descriptor)) {
    const ranges = findFeedSearchRanges(element, query.trim());
    if (remaining < ranges.length) return ranges[remaining] ?? null;
    remaining -= ranges.length;
  }
  return null;
}

export function isSameRangeBoundary(left: Range, right: Range): boolean {
  return (
    left.startContainer === right.startContainer &&
    left.startOffset === right.startOffset &&
    left.endContainer === right.endContainer &&
    left.endOffset === right.endOffset
  );
}

export function computeScrollDeltaForRange(
  scrollerRect: RectLike,
  rangeRect: RectLike,
  edgePadding?: number,
): number {
  return computeScrollDeltaForRect(scrollerRect, rangeRect, edgePadding);
}
