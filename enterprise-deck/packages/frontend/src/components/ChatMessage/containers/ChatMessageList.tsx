import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import { useChatMessageContext } from '../hooks/useChatMessageContext';
import { useCurrentMessageView } from '../hooks/useCurrentMessageView';
import type { MessageFeedLocateRequest } from '../components/MessageList';
import { ManagerMessageList } from './ManagerMessageList';
import { MessageList as ProjectMessageList } from './MessageList';
import type { InitialNavigationIntent, ViewportPublicState } from '@/components/VirtualScroll';
import { appController } from '@/models/AppController';

const CHAT_ROOT_SCROLLER_ID = 'chat-root-scroller';

export const ChatMessageList = observer(
  ({
    scrollerId = CHAT_ROOT_SCROLLER_ID,
    managerForceScrollToBottomRequestKey,
    managerStickToBottomIfPinnedRequestKey,
    leadingContent,
    trailingContent,
    showDiffSummaryCard = true,
    managerFeedLocateRequest,
    managerInitialNavigation,
    onManagerViewportStateChange,
  }: {
    scrollerId?: string;
    managerForceScrollToBottomRequestKey?: string | number;
    managerStickToBottomIfPinnedRequestKey?: string | number;
    leadingContent?: ReactNode;
    trailingContent?: ReactNode;
    showDiffSummaryCard?: boolean;
    managerFeedLocateRequest?: MessageFeedLocateRequest;
    managerInitialNavigation?: InitialNavigationIntent;
    onManagerViewportStateChange?: (state: ViewportPublicState) => void;
  }) => {
    const { session, managerSession, managerMode } = useChatMessageContext();
    const resolvedTrailingContent = trailingContent;
    const isManagerView = !!managerMode && !!managerSession;
    const prevNextActionsLengthRef = useRef(0);
    const {
      viewId,
      requestedViewId,
      ready,
      chatTurns,
      hasMoreHistory,
      isLoadingHistory,
      loadMoreHistory,
      requestTurnRange,
      totalTurnCount,
      loadedStartIndex,
      loadedEndIndex,
    } = useCurrentMessageView();
    const visibleLastTurn = chatTurns[chatTurns.length - 1];

    useEffect(() => {
      prevNextActionsLengthRef.current = 0;
    }, [requestedViewId]);

    const isDiffSummaryGenerating = (type: 'diffLens' | 'codeReview') => {
      if (!visibleLastTurn?.metadata) return false;
      const content = visibleLastTurn.metadata[type]?.content;
      return typeof content === 'string' ? false : content?.done === false;
    };

    const diffSummaryGenerating =
      isDiffSummaryGenerating('diffLens') || isDiffSummaryGenerating('codeReview');

    const shouldTrackNextActions = isManagerView ? managerSession.isCurrentViewGenerating() : true;
    const nextActionsJustAppeared =
      shouldTrackNextActions &&
      session.nextActions.length > 0 &&
      prevNextActionsLengthRef.current === 0;

    useEffect(() => {
      prevNextActionsLengthRef.current = session.nextActions.length;
    }, [session.nextActions.length]);

    const streaming =
      (isManagerView ? managerSession.isCurrentViewGenerating() : !!visibleLastTurn?.wip) ||
      diffSummaryGenerating ||
      nextActionsJustAppeared;

    if (isManagerView) {
      return (
        <ManagerMessageList
          scrollerId={scrollerId}
          forceScrollToBottomRequestKey={managerForceScrollToBottomRequestKey}
          stickToBottomIfPinnedRequestKey={managerStickToBottomIfPinnedRequestKey}
          viewId={viewId}
          ready={ready}
          chatTurns={chatTurns}
          leadingContent={leadingContent}
          trailingContent={resolvedTrailingContent}
          showDiffSummaryCard={showDiffSummaryCard}
          feedLocateRequest={managerFeedLocateRequest}
          initialNavigation={managerInitialNavigation}
          requestTurnRange={requestTurnRange}
          totalTurnCount={totalTurnCount}
          loadedStartIndex={loadedStartIndex}
          loadedEndIndex={loadedEndIndex}
          onViewportStateChange={onManagerViewportStateChange}
        />
      );
    }

    return (
      <ProjectMessageList
        scrollerId={scrollerId}
        viewId={viewId}
        ready={ready}
        chatTurns={chatTurns}
        leadingContent={leadingContent}
        trailingContent={resolvedTrailingContent}
        showDiffSummaryCard={showDiffSummaryCard}
        hasMoreHistory={hasMoreHistory}
        isLoadingHistory={isLoadingHistory}
        loadMoreHistory={loadMoreHistory}
        streaming={streaming}
      />
    );
  },
);
