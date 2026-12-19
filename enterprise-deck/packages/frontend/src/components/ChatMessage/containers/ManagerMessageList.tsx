import { ScrollShadow } from '@verdent/design';
import type { ChatTurnData } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { useCallback } from 'react';
import type {
  InitialNavigationIntent,
  VirtualRangeRequest,
  VirtualRangeRequestResult,
  ViewportPublicState,
} from '@/components/VirtualScroll';
import type { ViewSliceFetchOptions } from '@/models/ManagerSessionModel';
import {
  type MessageFeedLocateRequest,
  MessageList as VirtualMessageList,
} from '../components/MessageList';
import { getMessageIdFromTurnKey } from '../utils/getTurnKey';

export const ManagerMessageList = observer(
  ({
    scrollerId,
    forceScrollToBottomRequestKey,
    stickToBottomIfPinnedRequestKey,
    viewId,
    ready,
    chatTurns,
    leadingContent,
    trailingContent,
    feedLocateRequest,
    initialNavigation,
    requestTurnRange,
    totalTurnCount,
    loadedStartIndex,
    loadedEndIndex,
    showDiffSummaryCard = true,
    onViewportStateChange,
  }: {
    scrollerId: string;
    forceScrollToBottomRequestKey?: string | number;
    stickToBottomIfPinnedRequestKey?: string | number;
    viewId: string;
    ready: boolean;
    chatTurns: ChatTurnData[];
    leadingContent?: ReactNode;
    trailingContent?: ReactNode;
    feedLocateRequest?: MessageFeedLocateRequest;
    initialNavigation?: InitialNavigationIntent;
    requestTurnRange: (
      from: number,
      to: number,
      options?: ViewSliceFetchOptions,
    ) => Promise<VirtualRangeRequestResult | void>;
    totalTurnCount?: number;
    loadedStartIndex?: number;
    loadedEndIndex?: number;
    showDiffSummaryCard?: boolean;
    onViewportStateChange?: (state: ViewportPublicState) => void;
  }) => {
    const handleRangeRequested = useCallback(
      (request: VirtualRangeRequest) => {
        const anchorMessageId = request.anchorKey
          ? getMessageIdFromTurnKey(request.anchorKey)
          : null;
        return requestTurnRange(request.start, request.end, {
          allowLocateOwner: request.reason === 'gap',
          ...(anchorMessageId === null ? {} : { anchorMessageId }),
        });
      },
      [requestTurnRange],
    );

    return (
      <ScrollShadow
        className='h-full'
        style={{ overflowAnchor: 'none' }}
        orientation='vertical'
        isEnabled={false}
        id={scrollerId}
        data-chat-root-scroller
      >
        {ready
          ? (chatTurns.length > 0 || leadingContent || trailingContent) && (
              <VirtualMessageList
                chatTurns={chatTurns}
                scrollerId={scrollerId}
                viewKey={viewId}
                leadingContent={leadingContent}
                trailingContent={
                  <>
                    {trailingContent}
                    <div className='h-[48px]' />
                  </>
                }
                totalTurnCount={totalTurnCount}
                loadedStartIndex={loadedStartIndex}
                loadedEndIndex={loadedEndIndex}
                feedLocateRequest={feedLocateRequest}
                completeFeedLocateOnVirtualSettle
                initialNavigation={initialNavigation}
                forceScrollToBottomRequestKey={forceScrollToBottomRequestKey}
                stickToBottomIfPinnedRequestKey={stickToBottomIfPinnedRequestKey}
                showDiffSummaryCard={showDiffSummaryCard}
                onRangeRequested={handleRangeRequested}
                onViewportStateChange={onViewportStateChange}
              />
            )
          : leadingContent && (
              <div className='max-w-[832px] p-4 pb-6 mx-auto flex flex-col space-y-[1.75rem] w-full'>
                {leadingContent}
              </div>
            )}
        {!ready && <div className='h-[48px]' />}
      </ScrollShadow>
    );
  },
);
