import {
  type FeedLocateRequest,
  type FeedLocateResult,
  useFeedLocateExecution,
} from '@/components/ConversationSearch/feedLocate';
import type {
  ActiveLocateIntent,
  InitialNavigationIntent,
  LocateIndexOptions,
  ScrollViewport,
  ViewportPublicState,
  VirtualRangeRequest,
  VirtualRangeRequestResult,
} from '@/components/VirtualScroll';
import { resolveVirtualFeedWindowInput, useVirtualScroll } from '@/components/VirtualScroll';
import { resolveVisibleTurnIndex } from '@/models/managerFeedLocateWindow';
import { formatChatDateDivider, isSameLocalDay } from '@/utils/timestampUtils';
import type { ChatTurnData } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useChatMessageContext } from '../../hooks/useChatMessageContext';
import { getTurnKey } from '../../utils/getTurnKey';
import { resolveLatestWebsiteCreationTurnIndex } from '../cards/MyCreationsCard/collectMyCreations';
import { TurnItem } from './assistant-message/TurnItem';
import { getTurnStackSpacingClassName } from './common/turnStackSpacing';
import { ConversationNavigator, getConversationNavigatorItems } from './ConversationNavigator';
import {
  getMessageHighlightClassName,
  MessageHighlightContext,
  type MessageHighlightRequest,
  useActiveMessageHighlight,
} from './messageHighlight';

const CHAT_ROOT_SCROLLER_ID = 'chat-root-scroller';

interface MessageFeedLocateRequestBase {
  key: number;
  index: number;
  scroll?: LocateIndexOptions;
  messageId: number;
  highlightTarget?: MessageHighlightRequest;
  onComplete?: (result: FeedLocateResult) => void;
  onFailed?: (result: FeedLocateResult) => void;
}

export interface MessageFeedTurnLocateRequest extends MessageFeedLocateRequestBase {
  kind: 'turn';
  searchMatch?: never;
}

export interface MessageFeedOccurrenceLocateRequest extends MessageFeedLocateRequestBase {
  kind: 'occurrence';
  searchMatch: {
    messageId: number;
    role: 'user' | 'assistant';
    query: string;
    occurrenceIndex: number;
  };
}

export type MessageFeedLocateRequest =
  | MessageFeedTurnLocateRequest
  | MessageFeedOccurrenceLocateRequest;

function useChangedRequestKey(key: string | number | undefined, onChange: () => void) {
  const lastKeyRef = useRef(key);

  useEffect(() => {
    const previousKey = lastKeyRef.current;
    lastKeyRef.current = key;
    if (key === undefined) return;
    if (typeof key === 'number' && key < 0) return;
    if (previousKey === key) return;
    onChange();
  }, [key, onChange]);
}

interface MessageListProps {
  chatTurns: ChatTurnData[];
  scrollerId?: string;
  viewKey: string;
  leadingContent?: React.ReactNode;
  trailingContent?: React.ReactNode;
  showDiffSummaryCard?: boolean;

  /**
   * Sparse virtual window props.
   * When totalTurnCount > 0, the virtual window uses the DB total for layout
   * and only renders items within the loaded range.
   */
  totalTurnCount?: number;
  loadedStartIndex?: number;
  loadedEndIndex?: number;
  feedLocateRequest?: MessageFeedLocateRequest;
  completeFeedLocateOnVirtualSettle?: boolean;
  initialNavigation?: InitialNavigationIntent;
  forceScrollToBottomRequestKey?: string | number;
  stickToBottomIfPinnedRequestKey?: string | number;
  /** Called when the window approaches loaded data boundaries. */
  onRangeRequested?: (
    request: VirtualRangeRequest,
  ) => Promise<VirtualRangeRequestResult | void> | VirtualRangeRequestResult | void;
  onApproachingTop?: (fetchFrom: number) => void;
  onApproachingBottom?: () => void;
  onPinnedStateChange?: (pinned: boolean) => void;
  onViewportStateChange?: (state: ViewportPublicState) => void;
  onViewportScroll?: (viewport: ScrollViewport) => void;
}

export const MessageList: React.FC<MessageListProps> = observer(
  ({
    chatTurns,
    scrollerId = CHAT_ROOT_SCROLLER_ID,
    viewKey,
    leadingContent,
    trailingContent,
    showDiffSummaryCard = true,
    totalTurnCount = 0,
    loadedStartIndex = 0,
    loadedEndIndex = chatTurns.length,
    feedLocateRequest: messageFeedLocateRequest,
    completeFeedLocateOnVirtualSettle = false,
    initialNavigation,
    forceScrollToBottomRequestKey,
    stickToBottomIfPinnedRequestKey,
    onRangeRequested,
    onApproachingTop,
    onApproachingBottom,
    onPinnedStateChange,
    onViewportStateChange,
    onViewportScroll,
  }) => {
    const { project, workspace, managerMode, collectMyCreations } = useChatMessageContext();
    const turnKeys = useMemo(() => chatTurns.map((turn, i) => getTurnKey(turn, i)), [chatTurns]);

    // Cross-day divider labels keyed by local index. A divider is shown for the
    // first loaded turn and whenever a turn crosses a day boundary from the
    // previous loaded turn. Turns without a usable timestamp are skipped.
    const dividerLabels = useMemo(() => {
      const resolveTs = (turn: ChatTurnData): number | undefined =>
        turn.userMessageTimestamp ?? turn.assistantTimestamp ?? undefined;
      const labels: (string | undefined)[] = [];
      let prevTs: number | undefined;
      for (let i = 0; i < chatTurns.length; i++) {
        const curTs = resolveTs(chatTurns[i]);
        if (curTs === undefined) {
          labels.push(undefined);
          continue;
        }
        if (prevTs === undefined || !isSameLocalDay(prevTs, curTs)) {
          labels.push(formatChatDateDivider(curTs));
        } else {
          labels.push(undefined);
        }
        prevTs = curTs;
      }
      return labels;
    }, [chatTurns]);

    const virtualWindowInput = useMemo(
      () =>
        resolveVirtualFeedWindowInput({
          totalTurnCount,
          loadedStartIndex,
          loadedEndIndex,
          turnCount: chatTurns.length,
        }),
      [chatTurns.length, loadedEndIndex, loadedStartIndex, totalTurnCount],
    );
    const latestWebsiteCreationTurnIndex = useMemo(() => {
      if (managerMode) return null;
      // A sparse window without the real feed tail cannot authoritatively select the latest product.
      if (virtualWindowInput.loadedEndIndex !== virtualWindowInput.totalCount) return null;
      return resolveLatestWebsiteCreationTurnIndex(
        chatTurns,
        project.sourceKind,
        collectMyCreations,
        workspace?.path,
      );
    }, [
      chatTurns,
      collectMyCreations,
      managerMode,
      project.sourceKind,
      virtualWindowInput,
      workspace?.path,
    ]);
    const resolvedFeedLocateIndex = useMemo(() => {
      if (!messageFeedLocateRequest) return undefined;
      const resolvedIndex = resolveVisibleTurnIndex(
        chatTurns,
        virtualWindowInput.loadedStartIndex,
        messageFeedLocateRequest.messageId,
      );
      return resolvedIndex ?? undefined;
    }, [chatTurns, messageFeedLocateRequest, virtualWindowInput.loadedStartIndex]);

    const feedLocateCompletionGateRef = useRef<{
      key: number | null;
      feedReady: boolean;
      virtualSettled: boolean;
      completed: boolean;
    }>({ key: null, feedReady: false, virtualSettled: false, completed: false });

    if (!completeFeedLocateOnVirtualSettle || !messageFeedLocateRequest) {
      if (feedLocateCompletionGateRef.current.key !== null) {
        feedLocateCompletionGateRef.current = {
          key: null,
          feedReady: false,
          virtualSettled: false,
          completed: false,
        };
      }
    } else if (feedLocateCompletionGateRef.current.key !== messageFeedLocateRequest.key) {
      feedLocateCompletionGateRef.current = {
        key: messageFeedLocateRequest.key,
        feedReady: false,
        virtualSettled: false,
        completed: false,
      };
    }

    const markFeedLocateCompletionGate = useCallback(
      (key: number, fact: 'feed-ready' | 'virtual-settled') => {
        if (!completeFeedLocateOnVirtualSettle || !messageFeedLocateRequest) return;
        const gate = feedLocateCompletionGateRef.current;
        if (gate.key !== key || gate.completed) return;
        if (fact === 'feed-ready') {
          gate.feedReady = true;
        } else {
          gate.virtualSettled = true;
        }
        if (!gate.feedReady || !gate.virtualSettled) return;
        gate.completed = true;
        messageFeedLocateRequest.onComplete?.({ key, status: 'completed' });
      },
      [completeFeedLocateOnVirtualSettle, messageFeedLocateRequest],
    );

    const failFeedLocateCompletionGate = useCallback(
      (result: FeedLocateResult) => {
        if (!completeFeedLocateOnVirtualSettle || !messageFeedLocateRequest) return;
        const gate = feedLocateCompletionGateRef.current;
        if (gate.key !== result.key || gate.completed) return;
        gate.completed = true;
        messageFeedLocateRequest.onFailed?.(result);
      },
      [completeFeedLocateOnVirtualSettle, messageFeedLocateRequest],
    );

    const activeLocateIntent = useMemo<ActiveLocateIntent | undefined>(() => {
      if (
        !completeFeedLocateOnVirtualSettle ||
        !messageFeedLocateRequest ||
        resolvedFeedLocateIndex === undefined
      ) {
        return undefined;
      }

      return {
        key: messageFeedLocateRequest.key,
        index: resolvedFeedLocateIndex,
        messageId: messageFeedLocateRequest.messageId,
        onSettled: result => {
          markFeedLocateCompletionGate(result.key, 'virtual-settled');
        },
        onFailed: result => {
          failFeedLocateCompletionGate({
            key: result.key,
            status: 'failed',
            reason: result.reason === 'cancelled' ? 'superseded' : 'target-not-rendered',
          });
        },
      };
    }, [
      completeFeedLocateOnVirtualSettle,
      failFeedLocateCompletionGate,
      markFeedLocateCompletionGate,
      messageFeedLocateRequest,
      resolvedFeedLocateIndex,
    ]);

    // Measure trailingContent wrapper height. ResizeObserver covers font/image
    // loading, internal layout shifts and rerenders that don't change a key.
    const [measuredTrailingHeight, setMeasuredTrailingHeight] = useState(0);
    const trailingObserverRef = useRef<ResizeObserver | null>(null);
    const setTrailingWrapperRef = useCallback((el: HTMLDivElement | null) => {
      if (trailingObserverRef.current) {
        trailingObserverRef.current.disconnect();
        trailingObserverRef.current = null;
      }
      if (!el) {
        setMeasuredTrailingHeight(0);
        return;
      }
      setMeasuredTrailingHeight(el.getBoundingClientRect().height);
      const ro = new ResizeObserver(() => {
        setMeasuredTrailingHeight(el.getBoundingClientRect().height);
      });
      ro.observe(el);
      trailingObserverRef.current = ro;
    }, []);
    useEffect(() => {
      return () => {
        if (trailingObserverRef.current) {
          trailingObserverRef.current.disconnect();
          trailingObserverRef.current = null;
        }
      };
    }, []);

    const {
      windowStart,
      windowEnd,
      isSettled,
      scrollToBottom,
      locateToIndex,
      requestOccurrenceCorrection,
      scrollToBottomIfPinned,
      viewportRef,
      spacerRef,
      contentWrapperRef,
      measureRef,
    } = useVirtualScroll({
      scrollerId,
      totalCount: virtualWindowInput.totalCount,
      turnKeys,
      viewKey,
      loadedStartIndex: virtualWindowInput.loadedStartIndex,
      loadedEndIndex: virtualWindowInput.loadedEndIndex,
      trailingHeight: measuredTrailingHeight,
      dataLocateRequest: messageFeedLocateRequest && resolvedFeedLocateIndex !== undefined
        ? {
            key: messageFeedLocateRequest.key,
            index: resolvedFeedLocateIndex,
            scroll: messageFeedLocateRequest.scroll,
          }
        : undefined,
      activeLocateIntent,
      onRangeRequested,
      onApproachingTop,
      onApproachingBottom,
      onPinnedStateChange,
      onViewportStateChange,
      onViewportScroll,
      initialNavigation,
    });

    useChangedRequestKey(forceScrollToBottomRequestKey, scrollToBottom);
    useChangedRequestKey(stickToBottomIfPinnedRequestKey, scrollToBottomIfPinned);

    const feedLocateRequest = useMemo(() => {
      if (!messageFeedLocateRequest || resolvedFeedLocateIndex === undefined) return undefined;
      const localIndex = resolvedFeedLocateIndex - virtualWindowInput.loadedStartIndex;
      const turnKey =
        localIndex >= 0 && localIndex < turnKeys.length ? turnKeys[localIndex] : undefined;
      const request: FeedLocateRequest = messageFeedLocateRequest.kind === 'occurrence'
        ? {
            kind: 'occurrence',
            key: messageFeedLocateRequest.key,
            index: resolvedFeedLocateIndex,
            scroll: messageFeedLocateRequest.scroll,
            turnKey,
            messageId: messageFeedLocateRequest.messageId,
            searchMatch: messageFeedLocateRequest.searchMatch,
          }
        : {
            kind: 'turn',
            key: messageFeedLocateRequest.key,
            index: resolvedFeedLocateIndex,
            scroll: messageFeedLocateRequest.scroll,
            turnKey,
            messageId: messageFeedLocateRequest.messageId,
          };
      return request;
    }, [messageFeedLocateRequest, resolvedFeedLocateIndex, turnKeys, virtualWindowInput.loadedStartIndex]);

    useFeedLocateExecution({
      request: feedLocateRequest,
      scrollerId,
      loadedStart: virtualWindowInput.loadedStartIndex,
      loadedEnd: virtualWindowInput.loadedEndIndex,
      windowStart,
      windowEnd,
      isSettled,
      locateToIndex,
      requestOccurrenceCorrection,
      onComplete: completeFeedLocateOnVirtualSettle
        ? result => markFeedLocateCompletionGate(result.key, 'feed-ready')
        : messageFeedLocateRequest?.onComplete,
      onFailed: completeFeedLocateOnVirtualSettle
        ? failFeedLocateCompletionGate
        : messageFeedLocateRequest?.onFailed,
    });

    const highlightRequest = useMemo(() => {
      if (!messageFeedLocateRequest?.highlightTarget || resolvedFeedLocateIndex === undefined) {
        return undefined;
      }
      return {
        ...messageFeedLocateRequest.highlightTarget,
        key: messageFeedLocateRequest.key,
        index: resolvedFeedLocateIndex,
      };
    }, [messageFeedLocateRequest, resolvedFeedLocateIndex]);
    const highlightedScrollTarget = useActiveMessageHighlight(highlightRequest);
    const navigatorItems = useMemo(
      () => getConversationNavigatorItems(chatTurns, virtualWindowInput.loadedStartIndex),
      [chatTurns, virtualWindowInput.loadedStartIndex],
    );

    // Combine viewportRef (scroll margin measurement) and spacerRef (direct height writes)
    // on the same DOM element.
    const combinedSpacerRef = useCallback(
      (el: HTMLElement | null) => {
        viewportRef(el);
        spacerRef(el);
      },
      [viewportRef, spacerRef],
    );

    if (chatTurns.length === 0 && !leadingContent && !trailingContent) {
      return <div className='h-full flex items-center justify-center'></div>;
    }

    // The shared virtual list owns window clipping; no manual clipping needed here.
    const visibleTurns: { turn: ChatTurnData; globalIndex: number; localIndex: number }[] = [];
    for (let gi = windowStart; gi < windowEnd; gi++) {
      const li = gi - virtualWindowInput.loadedStartIndex;
      if (li >= 0 && li < chatTurns.length) {
        visibleTurns.push({ turn: chatTurns[li], globalIndex: gi, localIndex: li });
      }
    }

    return (
      <>
        <ConversationNavigator
          scrollerId={scrollerId}
          items={navigatorItems}
          activeIndex={windowStart}
          totalCount={virtualWindowInput.totalCount}
          onSelect={index => locateToIndex(index)}
        />
        <div className='max-w-[832px] p-4 pb-6 mx-auto w-full'>
        {leadingContent}
        <div
          ref={combinedSpacerRef}
          style={{ position: 'relative' }}
          className={leadingContent ? 'mt-[1.75rem]' : undefined}
        >
          <div
            ref={contentWrapperRef}
            className='flex flex-col will-change-transform'
          >
            {visibleTurns.map(({ turn, globalIndex, localIndex }) => {
              const turnKey = turnKeys[localIndex];
              const turnSpacingClassName = getTurnStackSpacingClassName(
                turn,
                globalIndex,
                dividerLabels[localIndex],
              );
              const highlightedTarget =
                highlightedScrollTarget?.index === globalIndex &&
                highlightedScrollTarget.key === messageFeedLocateRequest?.key
                  ? highlightedScrollTarget
                  : null;
              const highlightClassName =
                highlightedTarget?.surface.type === 'turn'
                  ? getMessageHighlightClassName(highlightedTarget, highlightedTarget.surface)
                  : undefined;
              return (
                <div
                  key={turnKey}
                  className={[turnSpacingClassName, highlightClassName].filter(Boolean).join(' ')}
                  data-turn-key={turnKey}
                  data-user-message-id={
                    typeof turn.userMessageId === 'number' ? turn.userMessageId : undefined
                  }
                  data-status-message-id={
                    typeof turn.statusMessageId === 'number' ? turn.statusMessageId : undefined
                  }
                  ref={el => measureRef(turnKey, el)}
                >
                  <MessageHighlightContext.Provider value={highlightedTarget}>
                    <TurnItem
                      turn={turn}
                      turnIndex={globalIndex}
                      isFirstTurn={globalIndex === 0}
                      isLastTurn={globalIndex === virtualWindowInput.totalCount - 1}
                      project={project}
                      showDiffSummaryCard={showDiffSummaryCard}
                      hideAssistantOperations={
                        chatTurns[localIndex + 1]?.userMessageType === 'control'
                      }
                      dateDividerLabel={dividerLabels[localIndex]}
                    />
                  </MessageHighlightContext.Provider>
                </div>
              );
            })}
          </div>
        </div>
        {trailingContent !== undefined && trailingContent !== null && (
          <div ref={setTrailingWrapperRef}>{trailingContent}</div>
        )}
        </div>
      </>
    );
  },
);
