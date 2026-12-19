import { describe, expect, it } from 'vitest';
import {
  findFeedSearchRanges,
  getFeedSearchOccurrenceRange,
  isSameRangeBoundary,
} from './feedSearchDom';

function createSearchSurface(text: string): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('data-feed-search-text', '');
  el.setAttribute('data-feed-message-id', '101');
  el.setAttribute('data-feed-role', 'assistant');
  el.textContent = text;
  return el;
}

describe('feedSearchDom', () => {
  it('resolves occurrence indexes across multiple rendered surfaces for one message', () => {
    const scroller = document.createElement('div');
    const first = createSearchSurface('日报 1 日报 2');
    const second = createSearchSurface('日报 3 日报 4');
    scroller.append(first, second);

    const range = getFeedSearchOccurrenceRange(scroller, '日报', {
      messageId: 101,
      role: 'assistant',
      occurrenceIndex: 2,
    });
    const secondRanges = findFeedSearchRanges(second, '日报');

    expect(range).not.toBeNull();
    expect(secondRanges[0]).toBeDefined();
    expect(range && secondRanges[0] && isSameRangeBoundary(range, secondRanges[0])).toBe(true);
  });

  it('returns null when the global occurrence index exceeds all rendered surfaces', () => {
    const scroller = document.createElement('div');
    scroller.append(createSearchSurface('日报 1'), createSearchSurface('日报 2'));

    expect(
      getFeedSearchOccurrenceRange(scroller, '日报', {
        messageId: 101,
        role: 'assistant',
        occurrenceIndex: 2,
      }),
    ).toBeNull();
  });
});
