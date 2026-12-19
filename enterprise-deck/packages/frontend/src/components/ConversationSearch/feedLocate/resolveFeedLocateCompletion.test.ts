import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveFeedLocateCompletion } from './resolveFeedLocateCompletion';
import type { FeedLocateExecutionRequest, FeedLocateSearchMatch } from './types';

const mockState = vi.hoisted(() => ({
  getFeedSearchOccurrenceRange: vi.fn(),
  computeScrollDeltaForRange: vi.fn(),
}));

vi.mock('./feedSearchDom', () => ({
  getFeedSearchOccurrenceRange: mockState.getFeedSearchOccurrenceRange,
  computeScrollDeltaForRange: mockState.computeScrollDeltaForRange,
}));

function createScroller() {
  const scroller = document.createElement('div');
  scroller.id = 'chat-root-scroller';
  scroller.getBoundingClientRect = () =>
    ({ top: 0, bottom: 100, width: 100, height: 100 }) as DOMRect;
  document.body.appendChild(scroller);
  return scroller;
}

function request(input?: Partial<FeedLocateExecutionRequest>): FeedLocateExecutionRequest {
  const searchMatch = input?.searchMatch as FeedLocateSearchMatch | undefined;
  if (searchMatch) {
    return {
      kind: 'occurrence',
      key: 1,
      index: 3,
      messageId: 101,
      ...input,
      searchMatch,
    };
  }
  return {
    kind: 'turn',
    key: 1,
    index: 3,
    messageId: 101,
    ...input,
  };
}

describe('resolveFeedLocateCompletion', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    mockState.getFeedSearchOccurrenceRange.mockReset();
    mockState.computeScrollDeltaForRange.mockReset();
  });

  it('waits until the virtual window covers the target index', () => {
    createScroller();

    expect(
      resolveFeedLocateCompletion({
        scrollerId: 'chat-root-scroller',
        request: request(),
        windowStart: 0,
        windowEnd: 2,
      }),
    ).toEqual({ kind: 'waiting-window' });
  });

  it('waits until the target row DOM is rendered', () => {
    createScroller();

    expect(
      resolveFeedLocateCompletion({
        scrollerId: 'chat-root-scroller',
        request: request(),
        windowStart: 0,
        windowEnd: 10,
      }),
    ).toEqual({ kind: 'waiting-target' });
  });

  it('completes visible non-search locate when the target message DOM is rendered', () => {
    const scroller = createScroller();
    const target = document.createElement('div');
    target.setAttribute('data-feed-message-id', '101');
    target.getBoundingClientRect = () => ({ top: 20, bottom: 40, width: 20, height: 20 }) as DOMRect;
    scroller.appendChild(target);

    expect(
      resolveFeedLocateCompletion({
        scrollerId: 'chat-root-scroller',
        request: request(),
        windowStart: 0,
        windowEnd: 10,
      }),
    ).toEqual({ kind: 'completed-visible' });
  });

  it('completes non-search turn locate when the target renders outside the viewport', () => {
    const scroller = createScroller();
    const target = document.createElement('div');
    target.setAttribute('data-feed-message-id', '101');
    target.getBoundingClientRect = () => ({ top: -200, bottom: -100, width: 100, height: 100 }) as DOMRect;
    scroller.appendChild(target);

    expect(
      resolveFeedLocateCompletion({
        scrollerId: 'chat-root-scroller',
        request: request(),
        windowStart: 0,
        windowEnd: 10,
      }),
    ).toEqual({ kind: 'completed-visible' });
  });

  it('does not use turn-level visibility correction before resolving a search occurrence', () => {
    const scroller = createScroller();
    const target = document.createElement('div');
    target.setAttribute('data-feed-message-id', '101');
    target.getBoundingClientRect = () =>
      ({ top: 4700, bottom: 5036, width: 100, height: 336 }) as DOMRect;
    scroller.appendChild(target);
    mockState.getFeedSearchOccurrenceRange.mockReturnValue({
      getBoundingClientRect: () => ({ top: 220, bottom: 240, width: 20, height: 20 }),
    });
    mockState.computeScrollDeltaForRange.mockReturnValue(32);

    expect(
      resolveFeedLocateCompletion({
        scrollerId: 'chat-root-scroller',
        request: request({
          searchMatch: {
            messageId: 101,
            role: 'assistant',
            query: 'hello',
            occurrenceIndex: 0,
          },
        }),
        windowStart: 0,
        windowEnd: 10,
      }),
    ).toEqual({ kind: 'needs-scroll-delta', delta: 32 });
  });

  it('completes visible search locate when an exact occurrence range is already in view', () => {
    const scroller = createScroller();
    const target = document.createElement('div');
    target.setAttribute('data-feed-message-id', '101');
    scroller.appendChild(target);
    mockState.getFeedSearchOccurrenceRange.mockReturnValue({
      getBoundingClientRect: () => ({ top: 20, bottom: 40, width: 20, height: 20 }),
    });
    mockState.computeScrollDeltaForRange.mockReturnValue(0);

    expect(
      resolveFeedLocateCompletion({
        scrollerId: 'chat-root-scroller',
        request: request({
          searchMatch: {
            messageId: 101,
            role: 'assistant',
            query: 'hello',
            occurrenceIndex: 0,
          },
        }),
        windowStart: 0,
        windowEnd: 10,
      }),
    ).toEqual({ kind: 'completed-visible' });
  });

  it('returns search range scroll delta when an exact occurrence range is outside the viewport', () => {
    const scroller = createScroller();
    const target = document.createElement('div');
    target.setAttribute('data-feed-message-id', '101');
    scroller.appendChild(target);
    mockState.getFeedSearchOccurrenceRange.mockReturnValue({
      getBoundingClientRect: () => ({ top: 220, bottom: 240, width: 20, height: 20 }),
    });
    mockState.computeScrollDeltaForRange.mockReturnValue(32);

    expect(
      resolveFeedLocateCompletion({
        scrollerId: 'chat-root-scroller',
        request: request({
          searchMatch: {
            messageId: 101,
            role: 'assistant',
            query: 'hello',
            occurrenceIndex: 0,
          },
        }),
        windowStart: 0,
        windowEnd: 10,
      }),
    ).toEqual({ kind: 'needs-scroll-delta', delta: 32 });
  });

  it('waits for the exact search range instead of completing from the rendered turn', () => {
    const scroller = createScroller();
    const turn = document.createElement('div');
    turn.setAttribute('data-turn-key', 'turn-3');
    const searchText = document.createElement('div');
    searchText.setAttribute('data-feed-search-text', '');
    searchText.setAttribute('data-feed-role', 'assistant');
    searchText.getBoundingClientRect = () =>
      ({ top: 180, bottom: 220, width: 100, height: 40 }) as DOMRect;
    turn.appendChild(searchText);
    scroller.appendChild(turn);
    mockState.getFeedSearchOccurrenceRange.mockReturnValue(null);
    mockState.computeScrollDeltaForRange.mockReturnValue(24);

    expect(
      resolveFeedLocateCompletion({
        scrollerId: 'chat-root-scroller',
        request: request({
          turnKey: 'turn-3',
          searchMatch: {
            messageId: 101,
            role: 'assistant',
            query: 'hello',
            occurrenceIndex: 0,
          },
        }),
        windowStart: 0,
        windowEnd: 10,
      }),
    ).toEqual({ kind: 'waiting-search-range' });
  });
});
