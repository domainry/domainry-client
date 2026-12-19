import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveSearchOccurrenceReadiness } from './resolveSearchOccurrenceReadiness';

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

describe('resolveSearchOccurrenceReadiness', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    mockState.getFeedSearchOccurrenceRange.mockReset();
    mockState.computeScrollDeltaForRange.mockReset();
  });

  it('returns missing-range when the exact occurrence range is unavailable', () => {
    const scroller = createScroller();
    mockState.getFeedSearchOccurrenceRange.mockReturnValue(null);

    expect(
      resolveSearchOccurrenceReadiness({
        scrollerId: 'chat-root-scroller',
        searchMatch: {
          messageId: 101,
          role: 'assistant',
          query: 'hello',
          occurrenceIndex: 0,
        },
      }),
    ).toEqual({ kind: 'missing-range' });
    expect(mockState.getFeedSearchOccurrenceRange).toHaveBeenCalledWith(scroller, 'hello', {
      messageId: 101,
      role: 'assistant',
      occurrenceIndex: 0,
    });
  });

  it('returns visible when the exact occurrence range is already in view', () => {
    createScroller();
    mockState.getFeedSearchOccurrenceRange.mockReturnValue({
      getBoundingClientRect: () => ({ top: 20, bottom: 40, width: 20, height: 20 }),
    });
    mockState.computeScrollDeltaForRange.mockReturnValue(0);

    expect(
      resolveSearchOccurrenceReadiness({
        scrollerId: 'chat-root-scroller',
        searchMatch: {
          messageId: 101,
          role: 'assistant',
          query: 'hello',
          occurrenceIndex: 0,
        },
      }),
    ).toEqual({ kind: 'visible' });
  });

  it('returns scroll delta when the exact occurrence range is outside the viewport', () => {
    createScroller();
    mockState.getFeedSearchOccurrenceRange.mockReturnValue({
      getBoundingClientRect: () => ({ top: 220, bottom: 240, width: 20, height: 20 }),
    });
    mockState.computeScrollDeltaForRange.mockReturnValue(32);

    expect(
      resolveSearchOccurrenceReadiness({
        scrollerId: 'chat-root-scroller',
        searchMatch: {
          messageId: 101,
          role: 'assistant',
          query: 'hello',
          occurrenceIndex: 0,
        },
      }),
    ).toEqual({ kind: 'needs-scroll-delta', delta: 32 });
  });
});
