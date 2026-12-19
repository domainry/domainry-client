import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MessageList } from './MessageList';

const mockState = vi.hoisted(() => ({
  getFeedSearchOccurrenceRange: vi.fn(),
  computeScrollDeltaForRange: vi.fn(),
  resumedHandler: undefined as (() => void) | undefined,
  scrollToBottom: vi.fn(),
  commitLocatedPosition: vi.fn(),
  projectRequest: undefined as
    | {
        key: number;
        kind: 'search-match';
        sessionId: string;
        localTurnIndex: number;
        messageId: number;
        role: 'user' | 'assistant';
        query: string;
        occurrenceIndex: number;
        onComplete?: (result: { key: number; status: 'completed' }) => void;
        onFailed?: (result: {
          key: number;
          status: 'failed';
          reason:
            | 'target-not-loaded'
            | 'target-not-rendered'
            | 'search-range-not-rendered'
            | 'target-not-visible'
            | 'superseded';
        }) => void;
      }
    | undefined,
}));

vi.mock('@verdent/design', () => ({
  ScrollShadow: ({
    children,
    isEnabled: _isEnabled,
    orientation: _orientation,
    ...props
  }: React.HTMLAttributes<HTMLDivElement> & { isEnabled?: boolean; orientation?: string }) => (
    <div {...props}>{children}</div>
  ),
}));

vi.mock('@/components/ConversationSearch/feedLocate', () => ({
  getFeedSearchOccurrenceRange: mockState.getFeedSearchOccurrenceRange,
  computeScrollDeltaForRange: mockState.computeScrollDeltaForRange,
  useFeedLocateExecutionContext: () => ({ projectRequest: mockState.projectRequest }),
}));

vi.mock('../hooks/project-scroll', () => ({
  useProjectFeedScroll: () => ({
    scrollToBottom: mockState.scrollToBottom,
    commitLocatedPosition: mockState.commitLocatedPosition,
  }),
}));

vi.mock('../hooks/useChatMessageContext', () => ({
  useChatMessageContext: () => ({
    project: { id: 1 },
    managerSession: null,
    collectMyCreations: () => [],
    session: {
      id: 'session-1',
      activeTurn: null,
      events: {
        on: vi.fn((event: string, handler: () => void) => {
          if (event === 'resumed') mockState.resumedHandler = handler;
        }),
        off: vi.fn(),
      },
      scrollController: {
        isNodeLocked: vi.fn(() => true),
      },
    },
  }),
}));

vi.mock('../components/MessageList/common/FeedLayoutReadiness', () => ({
  FeedLayoutReadinessProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useFeedLayoutReadiness: () => ({ layoutReady: true, providerValue: {} }),
}));

vi.mock('../components/PendingTurnsSection', () => ({
  PendingTurnsSection: () => null,
}));

vi.mock('../components/MessageList/assistant-message/TurnItem', () => ({
  TurnItem: ({ turn }: { turn: { userMessageId?: number } }) => (
    <div
      data-feed-search-text
      data-feed-message-id={turn.userMessageId}
      data-feed-role='user'
    >
      hello
    </div>
  ),
}));

describe('Project MessageList feed locate', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    mockState.getFeedSearchOccurrenceRange.mockReset();
    mockState.computeScrollDeltaForRange.mockReset();
    mockState.resumedHandler = undefined;
    mockState.scrollToBottom.mockReset();
    mockState.commitLocatedPosition.mockReset();
    mockState.projectRequest = undefined;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it('scrolls the target message and applies range delta for feed locate requests', async () => {
    const scrollIntoView = vi.fn();
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    });
    const range = {
      getBoundingClientRect: () => ({ top: 220, bottom: 240, width: 20, height: 20 }),
    };
    mockState.getFeedSearchOccurrenceRange.mockReturnValue(range);
    mockState.computeScrollDeltaForRange.mockReturnValue(32);
    const onComplete = vi.fn();
    mockState.projectRequest = {
      key: 1,
      kind: 'search-match',
      sessionId: 'session-1',
      localTurnIndex: 0,
      messageId: 101,
      role: 'user',
      query: 'hello',
      occurrenceIndex: 0,
      onComplete,
    };

    await act(async () => {
      root.render(
        <MessageList
          scrollerId='project-scroller'
          viewId='view-1'
          ready
          chatTurns={[{ userMessageId: 101 } as never]}
          hasMoreHistory={false}
          isLoadingHistory={false}
          loadMoreHistory={vi.fn()}
          streaming={false}
        />,
      );
    });

    const scroller = container.querySelector<HTMLElement>('#project-scroller');
    if (!scroller) throw new Error('expected project scroller');

    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'auto' });
    expect(mockState.getFeedSearchOccurrenceRange).toHaveBeenCalledWith(scroller, 'hello', {
      messageId: 101,
      role: 'user',
      occurrenceIndex: 0,
    });
    expect(scroller.scrollTop).toBe(32);
    expect(mockState.commitLocatedPosition).toHaveBeenCalledOnce();
    expect(onComplete).toHaveBeenCalledWith({ key: 1, status: 'completed' });
  });

  it('fails feed locate requests when the search range is not rendered', async () => {
    const scrollIntoView = vi.fn();
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    });
    mockState.getFeedSearchOccurrenceRange.mockReturnValue(null);
    const onFailed = vi.fn();
    mockState.projectRequest = {
      key: 2,
      kind: 'search-match',
      sessionId: 'session-1',
      localTurnIndex: 0,
      messageId: 101,
      role: 'user',
      query: 'missing',
      occurrenceIndex: 0,
      onFailed,
    };

    await act(async () => {
      root.render(
        <MessageList
          scrollerId='project-scroller'
          viewId='view-1'
          ready
          chatTurns={[{ userMessageId: 101 } as never]}
          hasMoreHistory={false}
          isLoadingHistory={false}
          loadMoreHistory={vi.fn()}
          streaming={false}
        />,
      );
    });

    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'auto' });
    expect(onFailed).toHaveBeenCalledWith({
      key: 2,
      status: 'failed',
      reason: 'search-range-not-rendered',
    });
  });

  it('waits for steer rendering and layout before scrolling resumed content into view', async () => {
    const animationFrames: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
      animationFrames.push(callback);
      return animationFrames.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);

    await act(async () => {
      root.render(
        <MessageList
          scrollerId='project-scroller'
          viewId='view-1'
          ready
          chatTurns={[]}
          hasMoreHistory={false}
          isLoadingHistory={false}
          loadMoreHistory={vi.fn()}
          streaming
        />,
      );
    });

    const scroller = container.querySelector<HTMLElement>('#project-scroller');
    if (!scroller) throw new Error('expected project scroller');
    Object.defineProperty(scroller, 'scrollHeight', { configurable: true, value: 900 });
    scroller.scrollTop = 100;

    act(() => mockState.resumedHandler?.());
    expect(scroller.scrollTop).toBe(100);

    act(() => animationFrames.shift()?.(0));
    expect(scroller.scrollTop).toBe(100);

    act(() => animationFrames.shift()?.(16));
    expect(mockState.scrollToBottom).toHaveBeenCalledOnce();
  });
});
