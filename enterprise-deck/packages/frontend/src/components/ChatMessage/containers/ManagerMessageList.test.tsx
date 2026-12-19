import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ViewportPublicState,
  VirtualRangeRequest,
  VirtualRangeRequestResult,
} from '@/components/VirtualScroll';
import type { MessageFeedLocateRequest } from '../components/MessageList';
import { ManagerMessageList } from './ManagerMessageList';

interface CapturedMessageListProps {
  onRangeRequested?: (
    request: VirtualRangeRequest,
  ) => Promise<VirtualRangeRequestResult | void> | VirtualRangeRequestResult | void;
  onViewportScroll?: (viewport: { scrollTop: number; scrollHeight: number; clientHeight: number }) => void;
  onViewportStateChange?: (state: ViewportPublicState) => void;
  forceScrollToBottomRequestKey?: string | number;
  stickToBottomIfPinnedRequestKey?: string | number;
  viewKey?: string;
  completeFeedLocateOnVirtualSettle?: boolean;
  feedLocateRequest?: MessageFeedLocateRequest;
}

const mockState = vi.hoisted(() => ({
  messageListProps: null as CapturedMessageListProps | null,
  sessionOn: vi.fn(),
  sessionOff: vi.fn(),
}));

vi.mock('@heroui/react', () => ({
  ScrollShadow: ({ children }: { children?: React.ReactNode }) => children,
}));

vi.mock('../components/MessageList', () => ({
  MessageList: (props: CapturedMessageListProps) => {
    mockState.messageListProps = props;
    return <div data-testid="message-list" />;
  },
}));

vi.mock('../hooks/useChatMessageContext', () => ({
  useChatMessageContext: () => ({
    session: {
      activeTurn: null,
      events: {
        on: mockState.sessionOn,
        off: mockState.sessionOff,
      },
    },
  }),
}));

describe('ManagerMessageList', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    mockState.messageListProps = null;
    mockState.sessionOn.mockReset();
    mockState.sessionOff.mockReset();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('forwards the semantic anchor for restore range requests', async () => {
    const requestTurnRange = vi.fn(() =>
      Promise.resolve(),
    );

    await act(async () => {
      root.render(
        <ManagerMessageList
          scrollerId="manager-test-scroller"
          viewId="manager-view"
          ready
          chatTurns={[]}
          trailingContent={<div />}
          requestTurnRange={requestTurnRange}
        />,
      );
    });

    act(() => {
      mockState.messageListProps?.onRangeRequested?.({
        start: 40,
        end: 60,
        reason: 'gap',
        anchorKey: 'status-353724',
      });
    });

    expect(requestTurnRange).toHaveBeenCalledWith(40, 60, {
      allowLocateOwner: true,
      anchorMessageId: 353724,
    });
  });

  it('marks ordinary range requests as not locate-owner eligible', async () => {
    const requestTurnRange = vi.fn<(_: number, __: number) => Promise<void>>(() =>
      Promise.resolve(),
    );

    await act(async () => {
      root.render(
        <ManagerMessageList
          scrollerId="manager-test-scroller"
          viewId="manager-view"
          ready
          chatTurns={[{ userMessageId: 101 } as never]}
          trailingContent={<div />}
          requestTurnRange={requestTurnRange}
          feedLocateRequest={{
            kind: 'turn',
            key: 10,
            index: 0,
            messageId: 101,
          }}
        />,
      );
    });

    mockState.messageListProps?.onRangeRequested?.({
      start: 40,
      end: 60,
      reason: 'prefetch-before',
    });

    expect(requestTurnRange).toHaveBeenCalledWith(40, 60, {
      allowLocateOwner: false,
    });
    expect(mockState.messageListProps?.completeFeedLocateOnVirtualSettle).toBe(true);
  });

  it('marks gap range requests as locate-owner eligible', async () => {
    const requestTurnRange = vi.fn<(_: number, __: number) => Promise<void>>(() =>
      Promise.resolve(),
    );

    await act(async () => {
      root.render(
        <ManagerMessageList
          scrollerId="manager-test-scroller"
          viewId="manager-view"
          ready
          chatTurns={[{ userMessageId: 101 } as never]}
          requestTurnRange={requestTurnRange}
          feedLocateRequest={{
            kind: 'turn',
            key: 10,
            index: 0,
            messageId: 101,
          }}
        />,
      );
    });

    act(() => {
      mockState.messageListProps?.onRangeRequested?.({
        start: 40,
        end: 60,
        reason: 'gap',
      });
    });

    expect(requestTurnRange).toHaveBeenCalledWith(40, 60, {
      allowLocateOwner: true,
    });
  });

  it('does not keep locate ownership state in the render adapter', async () => {
    const requestTurnRange = vi.fn<(_: number, __: number) => Promise<void>>(() =>
      Promise.resolve(),
    );

    await act(async () => {
      root.render(
        <ManagerMessageList
          scrollerId="manager-test-scroller"
          viewId="manager-view"
          ready
          chatTurns={[{ userMessageId: 101 } as never]}
          requestTurnRange={requestTurnRange}
          feedLocateRequest={{
            kind: 'turn',
            key: 10,
            index: 0,
            messageId: 101,
          }}
        />,
      );
    });

    await act(async () => {
      root.render(
        <ManagerMessageList
          scrollerId="manager-test-scroller"
          viewId="manager-view"
          ready
          chatTurns={[{ userMessageId: 101 } as never]}
          requestTurnRange={requestTurnRange}
        />,
      );
    });

    act(() => {
      mockState.messageListProps?.onRangeRequested?.({
        start: 40,
        end: 60,
        reason: 'prefetch-after',
      });
    });

    expect(requestTurnRange).toHaveBeenCalledWith(40, 60, {
      allowLocateOwner: false,
    });
    requestTurnRange.mockClear();

    act(() => {
      mockState.messageListProps?.onViewportScroll?.({
        scrollTop: 120,
        scrollHeight: 1000,
        clientHeight: 400,
      });
      mockState.messageListProps?.onRangeRequested?.({
        start: 40,
        end: 60,
        reason: 'prefetch-after',
      });
    });

    expect(requestTurnRange).toHaveBeenCalledWith(40, 60, {
      allowLocateOwner: false,
    });
    requestTurnRange.mockClear();

    act(() => {
      mockState.messageListProps?.onRangeRequested?.({
        start: 40,
        end: 60,
        reason: 'prefetch-after',
      });
    });

    expect(requestTurnRange).toHaveBeenCalledWith(40, 60, {
      allowLocateOwner: false,
    });
    requestTurnRange.mockClear();

    act(() => {
      mockState.messageListProps?.onRangeRequested?.({
        start: 40,
        end: 60,
        reason: 'gap',
      });
    });

    expect(requestTurnRange).toHaveBeenCalledWith(40, 60, {
      allowLocateOwner: true,
    });
  });

  it('keeps locate failure callbacks owned by the feed locate request', async () => {
    const requestTurnRange = vi.fn<(_: number, __: number) => Promise<void>>(() =>
      Promise.resolve(),
    );
    const onFailed = vi.fn();

    await act(async () => {
      root.render(
        <ManagerMessageList
          scrollerId="manager-test-scroller"
          viewId="manager-view"
          ready
          chatTurns={[{ userMessageId: 101 } as never]}
          requestTurnRange={requestTurnRange}
          feedLocateRequest={{
            kind: 'turn',
            key: 10,
            index: 0,
            messageId: 101,
            onFailed,
          }}
        />,
      );
    });

    act(() => {
      mockState.messageListProps?.feedLocateRequest?.onFailed?.({
        key: 10,
        status: 'failed',
        reason: 'superseded',
      });
    });

    expect(onFailed).toHaveBeenCalledWith({
      key: 10,
      status: 'failed',
      reason: 'superseded',
    });

    act(() => {
      mockState.messageListProps?.onRangeRequested?.({
        start: 40,
        end: 60,
        reason: 'prefetch-after',
      });
    });

    expect(requestTurnRange).toHaveBeenCalledWith(40, 60, {
      allowLocateOwner: false,
    });
  });

  it('forwards the unified viewport state', async () => {
    const requestTurnRange = vi.fn<(_: number, __: number) => Promise<void>>(() =>
      Promise.resolve(),
    );
    const onViewportStateChange = vi.fn();

    await act(async () => {
      root.render(
        <ManagerMessageList
          scrollerId="manager-test-scroller"
          viewId="manager-view-a"
          ready
          chatTurns={[{} as never]}
          trailingContent={<div />}
          requestTurnRange={requestTurnRange}
          onViewportStateChange={onViewportStateChange}
        />,
      );
    });

    const viewportState: ViewportPublicState = {
      phase: 'interactive',
      positionMode: 'anchor',
      tailDataCovered: true,
      geometryAtBottom: false,
      isAtRealBottom: false,
      canScrollToBottom: true,
    };
    act(() => {
      mockState.messageListProps?.onViewportStateChange?.(viewportState);
    });

    expect(onViewportStateChange).toHaveBeenCalledWith(viewportState);
  });

  it('forwards force and sticky bottom request keys to the virtual list', async () => {
    const requestTurnRange = vi.fn<(_: number, __: number) => Promise<void>>(() =>
      Promise.resolve(),
    );

    await act(async () => {
      root.render(
        <ManagerMessageList
          scrollerId="manager-test-scroller"
          viewId="manager-view-a"
          ready
          chatTurns={[{} as never]}
          forceScrollToBottomRequestKey="force:1"
          stickToBottomIfPinnedRequestKey="sticky:1"
          requestTurnRange={requestTurnRange}
        />,
      );
    });

    expect(mockState.messageListProps?.forceScrollToBottomRequestKey).toBe('force:1');
    expect(mockState.messageListProps?.stickToBottomIfPinnedRequestKey).toBe('sticky:1');
  });

});
