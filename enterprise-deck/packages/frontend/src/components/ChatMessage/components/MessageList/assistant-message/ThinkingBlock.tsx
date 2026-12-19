import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { ScrollShadow } from '@verdent/design';
import { LightBulbIndividualIcon } from '@verdent/design/icons';
import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { useChatTurnItem } from '@/components/ChatMessage/context/ChatTurnItemContenxt';
import { createMarkdownComponents } from '@/components/MarkdownComponents';
import ShinyText from '@/components/ShinyText';
import { sessionKey } from '@/models/projectSource';
import { useChatMessageContext } from '../../../hooks/useChatMessageContext';
import { useStreamAutoScroll } from '../../../hooks/useStreamAutoScroll';
import { BorderLeftContainer } from '../common/BorderedListContainer';
import { ExpandableWithHeader } from '../common/ExpandableWithHeader';
import { logConvFinish } from './logConvFinish';
import { StreamingMarkdownWithBlocks } from './StreamingMarkdown';
import {
  hasRenderableThinkingContent,
  isTurnActivelyStreaming,
} from './turnRunState';
import { useSplitStreamingText } from './useSplitStreamingText';

interface ThinkingBlockProps {
  content: string;
  status?: 'streaming' | 'finished';
  thinkingId: string;
  /** Durable parent-turn boundary (the working tree id), not a per-turn thought counter. */
  turnScopeId: string;
  startAt?: string;
  endAt?: string;
  embedded?: boolean;
}

export const ThinkingBlock: React.FC<ThinkingBlockProps> = ({
  content,
  status = 'finished',
  thinkingId,
  turnScopeId,
  embedded = false,
}) => {
  useLingui();
  const { session, project, workspace, managerMode } = useChatMessageContext();
  const turn = useChatTurnItem();
  const conversationScope = sessionKey({
    source: project.sourceKind,
    projectId: project.id,
    sessionId: session.id,
  });
  const thinkingScope = `${conversationScope}-turn-${turnScopeId}-thinking-${thinkingId}`;
  const thinkingTestId = `thinking-block-${thinkingScope}`;
  const thinkingScrollerId = `thinking-scroller-${thinkingScope}`;
  const scrollController = session.scrollController;
  const [isExpanded, setIsExpanded] = useState(() =>
    scrollController.isNodeLocked(thinkingScrollerId),
  );
  const hasContent = hasRenderableThinkingContent(content);
  const contentRef = useRef(content);
  contentRef.current = content;
  const markdownComponents = useMemo(
    () =>
      createMarkdownComponents({
        markdownSource: () => contentRef.current,
      }),
    [],
  );
  const isStreaming =
    status === 'streaming' &&
    isTurnActivelyStreaming({
      turnWip: turn.wip,
      turnResultStatus: turn.turnResult?.statusCode,
      sessionStatus: session.status,
      sessionStopping: session.stopping,
    });
  const { committedBlocks, streamingContent } = useSplitStreamingText(content, isStreaming);

  useStreamAutoScroll({
    nodeScrollerId: thinkingScrollerId,
    initialized: hasContent,
    streaming: isStreaming,
  });

  // Apply the scroll position before paint. A normal effect visibly rendered
  // the old position for one frame, which made a single streaming line jump
  // to the top and flash whenever another chunk arrived.
  useLayoutEffect(() => {
    if (!isStreaming) return;
    const element = document.getElementById(thinkingScrollerId);
    if (!element) return;
    if (scrollController.isNodeLocked(thinkingScrollerId)) return;
    if (element.scrollHeight <= element.clientHeight) return;
    element.scrollTop = element.scrollHeight - element.clientHeight;
  }, [content, isStreaming, thinkingScrollerId, scrollController]);

  useEffect(() => {
    if (isStreaming || scrollController.isNodeLocked(thinkingScrollerId)) return;
    setIsExpanded(false);
  }, [isStreaming, scrollController, thinkingScrollerId]);

  const toggleExpanded = (value: boolean) => {
    if (!value) {
      scrollController.releaseNodeScrollTop(thinkingScrollerId);
    } else if (managerMode) {
      void logConvFinish('thinking_process', { session, project, workspace });
    }
    setIsExpanded(value);
  };

  const renderLabel = () => {
    if (isStreaming) {
      return (
        <ShinyText brightness={0.5}>
          <Trans>Thinking</Trans>
        </ShinyText>
      );
    }

    return t`Thought`;
  };

  const thinkingContent = (
    <BorderLeftContainer>
      <ScrollShadow
        id={thinkingScrollerId}
        hideScrollBar
        isEnabled
        orientation='vertical'
        size={20}
        className='overflow-x-hidden'
        style={{ maxHeight: '142px' }}
      >
        <div data-text-selectable='true' className='text-black-clear-65-v2'>
          <StreamingMarkdownWithBlocks
            committedBlocks={committedBlocks}
            streamingContent={streamingContent}
            components={markdownComponents}
          />
        </div>
      </ScrollShadow>
    </BorderLeftContainer>
  );

  if (!hasContent) {
    return null;
  }

  if (embedded) {
    return thinkingContent;
  }

  return (
    <div data-testid={thinkingTestId}>
      <ExpandableWithHeader
        defaultIcon={<LightBulbIndividualIcon className='w-[13px] h-[13px]' />}
        renderLabel={renderLabel}
        expanded={isExpanded}
        onExpandChange={toggleExpanded}
      >
        {thinkingContent}
      </ExpandableWithHeader>
    </div>
  );
};
