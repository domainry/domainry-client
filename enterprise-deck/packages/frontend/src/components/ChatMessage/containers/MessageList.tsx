import {
  computeScrollDeltaForRange,
  getFeedSearchOccurrenceRange,
  type ProjectFeedLocateRequest,
  type ProjectSearchMatchLocateRequest,
  useFeedLocateExecutionContext,
} from '@/components/ConversationSearch/feedLocate';
import { formatChatDateDivider, isSameLocalDay } from '@/utils/timestampUtils';
import { ScrollShadow } from '@verdent/design';
import type { ChatTurnData } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ConversationNavigator,
  getConversationNavigatorItems,
} from '../components/MessageList/ConversationNavigator';
import { TurnItem } from '../components/MessageList/assistant-message/TurnItem';
import {
  FeedLayoutReadinessProvider,
  useFeedLayoutReadiness,
} from '../components/MessageList/common/FeedLayoutReadiness';
import { getTurnStackSpacingClassName } from '../components/MessageList/common/turnStackSpacing';
import { PendingTurnsSection } from '../components/PendingTurnsSection';
import { resolveLatestWebsiteCreationTurnIndex } from '../components/cards/MyCreationsCard/collectMyCreations';
import { useProjectFeedScroll } from '../hooks/project-scroll';
import { useChatMessageContext } from '../hooks/useChatMessageContext';
import { getTurnKey } from '../utils/getTurnKey';
import { projectTurnContainsMessageId } from '../utils/projectMessageLocate';

function resolveProjectMessageScrollTarget(
  turnElement: HTMLElement,
  request: ProjectFeedLocateRequest,
): HTMLElement {
  const { messageId, role } = request;
  const selectors = role
    ? [
        `[data-feed-message-id="${messageId}"][data-feed-role="${role}"]`,
        `[data-feed-message-id="${messageId}"]`,
      ]
    : [`[data-feed-message-id="${messageId}"]`];
  const target = turnElement.querySelector<HTMLElement>(selectors.join(','));
  return target ?? turnElement;
}

function scrollFeedSearchMatchIntoView(
  scrollerId: string,
  request: ProjectSearchMatchLocateRequest,
): boolean {
  const scroller = document.getElementById(scrollerId);
  if (!scroller) return false;
  const range = getFeedSearchOccurrenceRange(scroller, request.query, {
    messageId: request.messageId,
    role: request.role,
    occurrenceIndex: request.occurrenceIndex,
  });
  const rangeRect = range?.getBoundingClientRect();
  if (!rangeRect) return false;
  const delta = computeScrollDeltaForRange(scroller.getBoundingClientRect(), rangeRect);
  if (delta !== 0) {
    scroller.scrollTop = Math.max(0, scroller.scrollTop + delta);
  }
  return true;
}

export const MessageList = observer(
  ({
    scrollerId,
    viewId,
    ready,
    chatTurns,
    leadingContent,
    trailingContent,
    hasMoreHistory,
    isLoadingHistory,
    loadMoreHistory,
    streaming,
    showDiffSummaryCard = true,
  }: {
    scrollerId: string;
    viewId: string;
    ready: boolean;
    chatTurns: ChatTurnData[];
    leadingContent?: ReactNode;
    trailingContent?: ReactNode;
    hasMoreHistory: boolean;
    isLoadingHistory: boolean;
    loadMoreHistory: () => Promise<void>;
    streaming: boolean;
    showDiffSummaryCard?: boolean;
  }) => {
    const { project, workspace, session, managerMode, managerSession, collectMyCreations } =
      useChatMessageContext();
    const { projectRequest: feedLocateRequest } = useFeedLocateExecutionContext();
    const sentinelRef = useRef<HTMLDivElement | null>(null);
    const turnRefs = useRef(new Map<number, HTMLDivElement>());
    const highlightTimerRef = useRef<number | null>(null);
    const [highlightedRequestKey, setHighlightedRequestKey] = useState<number | null>(null);
    const [activeNavigatorIndex, setActiveNavigatorIndex] = useState<number | null>(null);

    // In manager mode, hide turns that belong to the right-side reply panel
    // (parentMsgId set, not explicitly mirrored into the main feed) so they
    // don't appear in the left-side conversation list.
    const visibleChatTurns = useMemo(
      () =>
        managerSession
          ? chatTurns.filter(
              turn =>
                !managerSession.shouldHideNotificationTurn(turn) &&
                !(turn.metadata?.parentMsgId != null && !turn.metadata?.showInMainFeed),
            )
          : chatTurns,
      [chatTurns, managerSession],
    );

    const turnKeys = useMemo(
      () => visibleChatTurns.map((turn, index) => getTurnKey(turn, index)),
      [visibleChatTurns],
    );
    const latestWebsiteCreationTurnIndex = useMemo(
      () =>
        managerMode
          ? null
          : resolveLatestWebsiteCreationTurnIndex(
              visibleChatTurns,
              project.sourceKind,
              collectMyCreations,
              workspace?.path,
            ),
      [collectMyCreations, managerMode, project.sourceKind, visibleChatTurns, workspace?.path],
    );
    const navigatorItems = useMemo(
      () => getConversationNavigatorItems(visibleChatTurns),
      [visibleChatTurns],
    );

    useEffect(() => {
      const scroller = document.getElementById(scrollerId);
      if (!scroller) return;
      const update = () => {
        const scrollerTop = scroller.getBoundingClientRect().top;
        let nextIndex: number | null = null;
        let smallestDistance = Number.POSITIVE_INFINITY;
        turnRefs.current.forEach((element, index) => {
          const distance = Math.abs(element.getBoundingClientRect().top - scrollerTop - 80);
          if (distance < smallestDistance) {
            smallestDistance = distance;
            nextIndex = index;
          }
        });
        setActiveNavigatorIndex(nextIndex);
      };
      update();
      scroller.addEventListener('scroll', update, { passive: true });
      return () => scroller.removeEventListener('scroll', update);
    }, [scrollerId, visibleChatTurns.length]);

    // Cross-day divider labels keyed by index. A divider is shown for the first
    // turn and whenever a turn crosses a day boundary from the previous turn.
    const dividerLabels = useMemo(() => {
      const resolveTs = (turn: ChatTurnData): number | undefined =>
        turn.userMessageTimestamp ?? turn.assistantTimestamp ?? undefined;
      const labels: (string | undefined)[] = [];
      let prevTs: number | undefined;
      for (let i = 0; i < visibleChatTurns.length; i++) {
        const curTs = resolveTs(visibleChatTurns[i]);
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
    }, [visibleChatTurns]);
    const lastVisibleTimestamp = useMemo(() => {
      for (let index = visibleChatTurns.length - 1; index >= 0; index--) {
        const turn = visibleChatTurns[index];
        const timestamp =
          turn.userMessageTimestamp ?? turn.assistantTimestamp ?? undefined;
        if (timestamp !== undefined) return timestamp;
      }
      return undefined;
    }, [visibleChatTurns]);

    const { layoutReady, providerValue: feedLayoutReadiness } = useFeedLayoutReadiness(viewId);
    const { scrollToBottom, commitLocatedPosition } = useProjectFeedScroll({
      nodeScrollerId: scrollerId,
      viewId,
      initialized: ready,
      layoutReady,
      locating: feedLocateRequest !== undefined,
      streaming,
    });

    useEffect(() => {
      let renderFrameId: number | null = null;
      let layoutFrameId: number | null = null;
      const handleResumed = () => {
        if (renderFrameId !== null) cancelAnimationFrame(renderFrameId);
        if (layoutFrameId !== null) cancelAnimationFrame(layoutFrameId);
        // SessionModel emits `resumed` before reducing the incoming steer into
        // the working tree. Wait for React to render it and for the browser to
        // finalize its height before reading scrollHeight.
        renderFrameId = requestAnimationFrame(() => {
          renderFrameId = null;
          layoutFrameId = requestAnimationFrame(() => {
            layoutFrameId = null;
            scrollToBottom();
          });
        });
      };
      session.events.on('resumed', handleResumed);
      return () => {
        session.events.off('resumed', handleResumed);
        if (renderFrameId !== null) cancelAnimationFrame(renderFrameId);
        if (layoutFrameId !== null) cancelAnimationFrame(layoutFrameId);
      };
    }, [scrollToBottom, session]);

    const activeTurnUserMessageId = session.activeTurn?.userMessageId ?? null;
    const activeTurnIsHiddenFromMainFeed =
      session.activeTurn?.metadata?.parentMsgId != null &&
      !session.activeTurn?.metadata?.showInMainFeed;
    const prevActiveTurnIdRef = useRef(activeTurnUserMessageId);
    const prevActiveTurnViewIdRef = useRef(viewId);
    useEffect(() => {
      if (prevActiveTurnViewIdRef.current !== viewId) {
        prevActiveTurnViewIdRef.current = viewId;
        prevActiveTurnIdRef.current = activeTurnUserMessageId;
        return;
      }
      const prev = prevActiveTurnIdRef.current;
      prevActiveTurnIdRef.current = activeTurnUserMessageId;
      if (activeTurnUserMessageId === null || activeTurnUserMessageId === prev) return;
      // Skip auto-scroll for turns that belong to the right-side reply panel
      // (parentMsgId without showInMainFeed) — they're filtered from the main
      // feed and should not move the main scroller.
      if (activeTurnIsHiddenFromMainFeed) return;
      if (session.scrollController.isNodeLocked(scrollerId)) return;
      scrollToBottom();
    }, [
      activeTurnUserMessageId,
      activeTurnIsHiddenFromMainFeed,
      scrollerId,
      scrollToBottom,
      session.scrollController,
      viewId,
    ]);

    useEffect(() => {
      if (!ready || !hasMoreHistory || isLoadingHistory) return;
      const sentinel = sentinelRef.current;
      const root = document.getElementById(scrollerId);
      if (!sentinel || !root) return;

      const observer = new IntersectionObserver(
        entries => {
          if (entries.some(entry => entry.isIntersecting)) {
            void loadMoreHistory();
          }
        },
        {
          root,
          rootMargin: '500px 0px 0px 0px',
        },
      );

      observer.observe(sentinel);
      return () => {
        observer.disconnect();
      };
    }, [hasMoreHistory, isLoadingHistory, loadMoreHistory, ready, scrollerId, viewId]);

    useLayoutEffect(() => {
      if (!ready || !feedLocateRequest) return;
      if (feedLocateRequest.sessionId !== session.id) {
        feedLocateRequest.onFailed?.({
          key: feedLocateRequest.key,
          status: 'failed',
          reason: 'superseded',
        });
        return;
      }

      const turn = visibleChatTurns[feedLocateRequest.localTurnIndex];
      if (!turn || !projectTurnContainsMessageId(turn, feedLocateRequest.messageId)) {
        feedLocateRequest.onFailed?.({
          key: feedLocateRequest.key,
          status: 'failed',
          reason: 'target-not-loaded',
        });
        return;
      }

      const turnElement = turnRefs.current.get(feedLocateRequest.localTurnIndex);
      if (!turnElement) {
        feedLocateRequest.onFailed?.({
          key: feedLocateRequest.key,
          status: 'failed',
          reason: 'target-not-rendered',
        });
        return;
      }

      const target = resolveProjectMessageScrollTarget(turnElement, feedLocateRequest);
      target.scrollIntoView({ block: 'center', behavior: 'auto' });
      if (feedLocateRequest.kind === 'search-match' &&
        !scrollFeedSearchMatchIntoView(scrollerId, feedLocateRequest)) {
        feedLocateRequest.onFailed?.({
          key: feedLocateRequest.key,
          status: 'failed',
          reason: 'search-range-not-rendered',
        });
        return;
      }
      commitLocatedPosition();
      if (feedLocateRequest.highlight !== false) {
        if (highlightTimerRef.current !== null) {
          window.clearTimeout(highlightTimerRef.current);
        }
        setHighlightedRequestKey(feedLocateRequest.key);
        highlightTimerRef.current = window.setTimeout(() => {
          setHighlightedRequestKey(current =>
            current === feedLocateRequest.key ? null : current,
          );
          highlightTimerRef.current = null;
        }, 2200);
      }
      feedLocateRequest.onComplete?.({
        key: feedLocateRequest.key,
        status: 'completed',
      });
    }, [
      commitLocatedPosition,
      feedLocateRequest,
      ready,
      scrollerId,
      session.id,
      visibleChatTurns,
    ]);

    useEffect(() => {
      return () => {
        if (highlightTimerRef.current !== null) {
          window.clearTimeout(highlightTimerRef.current);
        }
      };
    }, []);

    return (
      <ScrollShadow
        className='h-full'
        orientation='vertical'
        isEnabled={false}
        id={scrollerId}
        data-chat-root-scroller
      >
        <ConversationNavigator
          scrollerId={scrollerId}
          items={navigatorItems}
          activeIndex={activeNavigatorIndex}
          totalCount={visibleChatTurns.length}
          onSelect={index => {
            turnRefs.current.get(index)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
        />
        <FeedLayoutReadinessProvider value={feedLayoutReadiness}>
          {ready
            ? (visibleChatTurns.length > 0 || leadingContent || trailingContent) && (
                <div className='max-w-[832px] p-4 pb-6 mx-auto flex flex-col w-full'>
                  {hasMoreHistory && <div ref={sentinelRef} className='h-px' aria-hidden />}
                  {leadingContent}
                  {visibleChatTurns.map((turn, index) => {
                    const highlightClassName =
                      highlightedRequestKey === feedLocateRequest?.key &&
                      feedLocateRequest.highlight !== false &&
                      feedLocateRequest.localTurnIndex === index
                        ? 'message-highlight-animation rounded-[8px]'
                        : undefined;
                    const spacingClassName = getTurnStackSpacingClassName(
                      turn,
                      index + (leadingContent ? 1 : 0),
                      dividerLabels[index],
                    );

                    return (
                      <div
                        key={turnKeys[index]}
                        ref={el => {
                          if (el) {
                            turnRefs.current.set(index, el);
                          } else {
                            turnRefs.current.delete(index);
                          }
                        }}
                        className={[spacingClassName, highlightClassName]
                          .filter(Boolean)
                          .join(' ')}
                        data-turn-key={turnKeys[index]}
                        data-user-message-id={
                          typeof turn.userMessageId === 'number' ? turn.userMessageId : undefined
                        }
                        data-status-message-id={
                          typeof turn.statusMessageId === 'number'
                            ? turn.statusMessageId
                            : undefined
                        }
                      >
                        <TurnItem
                          turn={turn}
                          turnIndex={index}
                          isFirstTurn={index === 0}
                          isLastTurn={index === visibleChatTurns.length - 1}
                          project={project}
                          showDiffSummaryCard={showDiffSummaryCard}
                          hideAssistantOperations={
                            visibleChatTurns[index + 1]?.userMessageType === 'control'
                          }
                          dateDividerLabel={dividerLabels[index]}
                        />
                      </div>
                    );
                  })}
                  {trailingContent && (
                    <div
                      className={
                        visibleChatTurns.length > 0 || leadingContent
                          ? 'pt-[1.75rem]'
                          : undefined
                      }
                    >
                      {trailingContent}
                    </div>
                  )}
                </div>
              )
            : leadingContent && (
                <div className='max-w-[832px] p-4 pb-6 mx-auto flex flex-col space-y-[1.75rem] w-full'>
                  {leadingContent}
                </div>
              )}
        </FeedLayoutReadinessProvider>
        <PendingTurnsSection previousTimestamp={lastVisibleTimestamp} />
        <div className='h-[48px]' />
      </ScrollShadow>
    );
  },
);
