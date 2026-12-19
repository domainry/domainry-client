import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UseVirtualScrollOptions } from '@/components/VirtualScroll';
import { MessageList } from './index';

class ResizeObserverStub {
  observe() {}
  disconnect() {}
}

const mockState = vi.hoisted(() => ({
  scrollToBottom: vi.fn(),
  scrollToBottomIfPinned: vi.fn(),
  locateToIndex: vi.fn(),
  requestOccurrenceCorrection: vi.fn(),
  isSettled: true,
  windowStart: 0,
  windowEnd: 0,
  virtualScrollOptions: [] as Array<
    Pick<
      UseVirtualScrollOptions,
      | 'totalCount'
      | 'loadedStartIndex'
      | 'loadedEndIndex'
      | 'dataLocateRequest'
      | 'activeLocateIntent'
    >
  >,
  turnItemProps: [] as unknown[],
}));

vi.mock('../../hooks/useChatMessageContext', () => ({
  useChatMessageContext: () => ({
    project: { id: 1 },
    session: { id: 2 },
    collectMyCreations: () => [],
  }),
}));

vi.mock('@/components/VirtualScroll', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/VirtualScroll')>();
  return {
    ...actual,
    useVirtualScroll: (options: UseVirtualScrollOptions) => {
      mockState.virtualScrollOptions.push({
        totalCount: options.totalCount,
        loadedStartIndex: options.loadedStartIndex,
        loadedEndIndex: options.loadedEndIndex,
        dataLocateRequest: options.dataLocateRequest,
        activeLocateIntent: options.activeLocateIntent,
      });
      return {
        windowStart: mockState.windowStart,
        windowEnd: mockState.windowEnd,
        isSettled: mockState.isSettled,
        scrollToBottom: mockState.scrollToBottom,
        scrollToBottomIfPinned: mockState.scrollToBottomIfPinned,
        locateToIndex: mockState.locateToIndex,
        requestOccurrenceCorrection: mockState.requestOccurrenceCorrection,
        viewportRef: vi.fn(),
        spacerRef: vi.fn(),
        contentWrapperRef: vi.fn(),
        measureRef: vi.fn(),
      };
    },
  };
});

vi.mock('./assistant-message/TurnItem', () => ({
  TurnItem: (props: unknown) => {
    mockState.turnItemProps.push(props);
    return <div data-testid='turn-item' />;
  },
}));

describe('MessageList scroll request keys', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.stubGlobal('ResizeObserver', ResizeObserverStub);
    mockState.scrollToBottom.mockReset();
    mockState.scrollToBottomIfPinned.mockReset();
    mockState.locateToIndex.mockReset();
    mockState.requestOccurrenceCorrection.mockReset();
    mockState.isSettled = true;
    mockState.windowStart = 0;
    mockState.windowEnd = 0;
    mockState.virtualScrollOptions = [];
    mockState.turnItemProps = [];
    container = document.createElement('div');
    container.id = 'chat-root-scroller';
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('does not replay initial force bottom requests, then scrolls on key changes', async () => {
    await act(async () => {
      root.render(
        <MessageList
          viewKey='manager-view'
          chatTurns={[]}
          trailingContent={<div />}
          forceScrollToBottomRequestKey='force:0'
        />,
      );
    });

    expect(mockState.scrollToBottom).not.toHaveBeenCalled();

    await act(async () => {
      root.render(
        <MessageList
          viewKey='manager-view'
          chatTurns={[]}
          trailingContent={<div />}
          forceScrollToBottomRequestKey='force:1'
        />,
      );
    });

    expect(mockState.scrollToBottom).toHaveBeenCalledTimes(1);
    expect(mockState.scrollToBottomIfPinned).not.toHaveBeenCalled();
  });

  it('routes sticky bottom request changes through the if-pinned virtual scroll method', async () => {
    await act(async () => {
      root.render(
        <MessageList
          viewKey='manager-view'
          chatTurns={[]}
          trailingContent={<div />}
          stickToBottomIfPinnedRequestKey='sticky:0'
        />,
      );
    });

    expect(mockState.scrollToBottomIfPinned).not.toHaveBeenCalled();

    await act(async () => {
      root.render(
        <MessageList
          viewKey='manager-view'
          chatTurns={[]}
          trailingContent={<div />}
          stickToBottomIfPinnedRequestKey='sticky:1'
        />,
      );
    });

    expect(mockState.scrollToBottomIfPinned).toHaveBeenCalledTimes(1);
    expect(mockState.scrollToBottom).not.toHaveBeenCalled();
  });

  it('applies turn highlight from feed locate requests declaratively', async () => {
    vi.useFakeTimers();
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
      callback(0);
      return 1;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
    mockState.windowEnd = 1;

    await act(async () => {
      root.render(
        <MessageList
          viewKey='manager-view'
          chatTurns={[{ userMessageId: 101 } as never]}
          totalTurnCount={1}
          loadedStartIndex={0}
          loadedEndIndex={1}
          feedLocateRequest={{
            kind: 'turn',
            key: 1,
            index: 0,
            messageId: 101,
            highlightTarget: {
              surface: { type: 'turn', messageId: 101 },
              style: 'search',
              durationMs: 800,
            },
          }}
        />,
      );
    });

    expect(container.querySelector('[data-turn-key]')?.className).toContain('bg-black-clear-6-v2');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });

    expect(container.querySelector('[data-turn-key]')?.className).not.toContain(
      'bg-black-clear-6-v2',
    );
  });

  it('uses standard conversation spacing when an assistant continuation has an avatar', async () => {
    mockState.windowEnd = 2;

    await act(async () => {
      root.render(
        <MessageList
          viewKey='manager-view'
          chatTurns={[
            {
              userMessageId: 101,
              userMessage: {
                content: [
                  {
                    type: 'paragraph',
                    content: [{ type: 'text', text: 'Build a page' }],
                  },
                ],
              },
              agentWorkingTree: { id: 'turn-1', messages: [] },
            } as never,
            {
              userMessageId: 102,
              userMessage: {
                content: [
                  {
                    type: 'paragraph',
                    content: [{ type: 'text', text: 'Approved clarification' }],
                  },
                ],
              },
              userMessageType: 'control',
              agentWorkingTree: { id: 'turn-2', messages: [] },
            } as never,
          ]}
          totalTurnCount={2}
          loadedStartIndex={0}
          loadedEndIndex={2}
        />,
      );
    });

    const turns = container.querySelectorAll('[data-turn-key]');
    expect(turns[0]?.classList.contains('pt-2')).toBe(false);
    expect(turns[1]?.classList.contains('pt-2')).toBe(false);
    expect(turns[1]?.classList.contains('pt-[1.75rem]')).toBe(true);
  });

  it('completes a locate request after the target turn is rendered', async () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
      callback(0);
      return 1;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
    const onComplete = vi.fn();
    mockState.windowEnd = 1;

    await act(async () => {
      root.render(
        <MessageList
          viewKey='manager-view'
          chatTurns={[{ userMessageId: 101 } as never]}
          totalTurnCount={1}
          loadedStartIndex={0}
          loadedEndIndex={1}
          feedLocateRequest={{
            kind: 'turn',
            key: 2,
            index: 0,
            messageId: 101,
            onComplete,
          }}
        />,
      );
    });

    expect(onComplete).toHaveBeenCalledWith({ key: 2, status: 'completed' });
  });

  it('resolves feed locate index from the rendered visible turns before passing it to virtual scroll', async () => {
    mockState.windowStart = 10;
    mockState.windowEnd = 13;

    await act(async () => {
      root.render(
        <MessageList
          viewKey='manager-view'
          chatTurns={[
            { userMessageId: 100 } as never,
            { userMessageId: 101 } as never,
            { userMessageId: 102 } as never,
          ]}
          totalTurnCount={20}
          loadedStartIndex={10}
          loadedEndIndex={13}
          feedLocateRequest={{
            kind: 'turn',
            key: 3,
            index: 12,
            messageId: 101,
          }}
        />,
      );
    });

    expect(mockState.virtualScrollOptions.at(-1)?.dataLocateRequest).toEqual({
      key: 3,
      index: 11,
      scroll: undefined,
    });
  });

  it('defers manager feed locate completion until virtual locate settles', async () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
      callback(0);
      return 1;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
    const onComplete = vi.fn();
    mockState.windowEnd = 1;

    await act(async () => {
      root.render(
        <MessageList
          viewKey='manager-view'
          chatTurns={[{ userMessageId: 101 } as never]}
          totalTurnCount={1}
          loadedStartIndex={0}
          loadedEndIndex={1}
          completeFeedLocateOnVirtualSettle
          feedLocateRequest={{
            kind: 'turn',
            key: 5,
            index: 0,
            messageId: 101,
            onComplete,
          }}
        />,
      );
    });

    expect(onComplete).not.toHaveBeenCalled();
    const activeLocateIntent = mockState.virtualScrollOptions.at(-1)?.activeLocateIntent;
    expect(activeLocateIntent).toMatchObject({
      key: 5,
      index: 0,
      messageId: 101,
    });

    act(() => {
      activeLocateIntent?.onSettled?.({ key: 5, status: 'settled' });
    });

    expect(onComplete).toHaveBeenCalledWith({ key: 5, status: 'completed' });
  });

  it('does not fall back to a stale locate index when the target message is not in rendered turns', async () => {
    mockState.windowStart = 10;
    mockState.windowEnd = 13;
    const onComplete = vi.fn();

    await act(async () => {
      root.render(
        <MessageList
          viewKey='manager-view'
          chatTurns={[
            { userMessageId: 100 } as never,
            { userMessageId: 101 } as never,
            { userMessageId: 102 } as never,
          ]}
          totalTurnCount={20}
          loadedStartIndex={10}
          loadedEndIndex={13}
          feedLocateRequest={{
            kind: 'turn',
            key: 4,
            index: 18,
            messageId: 999,
            onComplete,
          }}
        />,
      );
    });

    expect(mockState.virtualScrollOptions.at(-1)?.dataLocateRequest).toBeUndefined();
    expect(mockState.locateToIndex).not.toHaveBeenCalled();
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('passes diff summary visibility to rendered turns', async () => {
    mockState.windowEnd = 1;

    await act(async () => {
      root.render(
        <MessageList
          viewKey='web-view'
          chatTurns={[{ userMessageId: 101 } as never]}
          totalTurnCount={1}
          loadedStartIndex={0}
          loadedEndIndex={1}
          showDiffSummaryCard={false}
        />,
      );
    });

    expect(mockState.turnItemProps).toHaveLength(1);
    expect(mockState.turnItemProps[0]).toMatchObject({
      showDiffSummaryCard: false,
    });
  });

  it('normalizes inconsistent sparse metadata back to dense local coordinates', async () => {
    mockState.windowStart = 0;
    mockState.windowEnd = 2;

    await act(async () => {
      root.render(
        <MessageList
          viewKey='manager-view'
          chatTurns={[{ userMessageId: 101 } as never, { userMessageId: 102 } as never]}
          totalTurnCount={100}
          loadedStartIndex={80}
          loadedEndIndex={100}
        />,
      );
    });

    expect(mockState.virtualScrollOptions.at(-1)).toMatchObject({
      totalCount: 2,
      loadedStartIndex: 0,
      loadedEndIndex: 2,
    });
    expect(mockState.turnItemProps).toHaveLength(2);
    expect(mockState.turnItemProps[0]).toMatchObject({ turnIndex: 0, isLastTurn: false });
    expect(mockState.turnItemProps[1]).toMatchObject({ turnIndex: 1, isLastTurn: true });
  });

  it('keeps valid sparse metadata in global coordinates', async () => {
    mockState.windowStart = 80;
    mockState.windowEnd = 82;

    await act(async () => {
      root.render(
        <MessageList
          viewKey='manager-view'
          chatTurns={[{ userMessageId: 101 } as never, { userMessageId: 102 } as never]}
          totalTurnCount={100}
          loadedStartIndex={80}
          loadedEndIndex={82}
        />,
      );
    });

    expect(mockState.virtualScrollOptions.at(-1)).toMatchObject({
      totalCount: 100,
      loadedStartIndex: 80,
      loadedEndIndex: 82,
    });
    expect(mockState.turnItemProps).toHaveLength(2);
    expect(mockState.turnItemProps[0]).toMatchObject({ turnIndex: 80, isLastTurn: false });
    expect(mockState.turnItemProps[1]).toMatchObject({ turnIndex: 81, isLastTurn: false });
  });
});
