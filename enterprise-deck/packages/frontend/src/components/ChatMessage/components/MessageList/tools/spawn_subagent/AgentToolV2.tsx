import { workspaceContainerRegistry } from '@/services/WorkspaceContainerRegistry';
import { getSubagentInUserMessage } from '@/components/Chatbox/findChatData';
import {
  AGENT_WORKING_TREE_SCENES,
  type AgentWorkingTreeScene,
  useAgentWorkingTreeScene,
} from '@/components/ChatMessage/context/AgentWorkingTreeContext';
import { useChatTurnItem } from '@/components/ChatMessage/context/ChatTurnItemContenxt';
import { Expandable } from '@/components/Expandable';

import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { ArrowDownAIcon, ArrowUpAIcon } from '@verdent/design/icons';
import { Avatar, IconButton, LoadingText, ShinyText } from '@verdent/design/v2';
import { BUILTIN_SUBAGENT_DISPLAY_NAMES, BUILTIN_SUBAGENT_NAMES } from '@verdent/shared/constants';
import React, { useCallback, useMemo, useState } from 'react';
import { useChatMessageContext } from '../../../../hooks/useChatMessageContext';
import { useStreamAutoScroll } from '../../../../hooks/useStreamAutoScroll';
import {
  CODE_REVIEW_TOOL_CARD_CLASS_NAME,
} from '../../common/SolidToolWrapper';
import type { ToolPropsForName } from '../../hooks/helpers';
import {
  AgentToolCard,
  Container,
  ContentSection,
  HeaderSection,
  HeaderTitle,
} from './AgentToolV2.styles';
import { CodeReviewActions, CodeReviewResult, WorkingTreeStream } from './components';
import { useCodeReviewData } from './hooks/useCodeReviewData';
import { getDynamicSubagentDisplayName } from './subagentNaming';

function getAgentScene(agentType: string): AgentWorkingTreeScene {
  if (agentType === BUILTIN_SUBAGENT_NAMES.REVIEWER) {
    return AGENT_WORKING_TREE_SCENES.CODE_REVIEW;
  }
  return AGENT_WORKING_TREE_SCENES.SUBAGENT;
}

const AgentToolV2: React.FC<ToolPropsForName<'spawn_subagent'>> = React.memo(({ tool }) => {
  useLingui();
  const { scene: parentScene } = useAgentWorkingTreeScene();
  const { session, workspace } = useChatMessageContext();
  const scrollController = session.scrollController;
  const agentScrollerId = `agent-scroller-${tool.id}`;
  const isLoading = tool.toolStatus === 'calling' || tool.toolStatus === 'streaming';
  const agentType = tool.toolInput?.subagent_type ?? '';
  const agentName =
    getDynamicSubagentDisplayName(agentType) ||
    tool.displayName ||
    BUILTIN_SUBAGENT_DISPLAY_NAMES[agentType] ||
    agentType ||
    t`Task`;
  const isReviewer = agentType === BUILTIN_SUBAGENT_NAMES.REVIEWER;
  const scene = getAgentScene(agentType);
  const turn = useChatTurnItem();

  const [isExpanded, setIsExpanded] = useState(true);

  const subagentInUserMessage = useMemo(() => {
    return getSubagentInUserMessage(turn?.userMessage ?? undefined, agentName);
  }, [turn?.userMessage, agentName]);

  const childTree = tool.childTree;
  const isExpandable = !!childTree?.messages?.length;

  const reviewData = useCodeReviewData(session);

  useStreamAutoScroll({
    nodeScrollerId: agentScrollerId,
    initialized: !!childTree?.messages,
    streaming: isLoading,
  });

  const handleExpandClick = () => {
    if (isExpandable) {
      const newExpanded = !isExpanded;
      if (!newExpanded) {
        scrollController.releaseNodeScrollTop(agentScrollerId);
      }
      setIsExpanded(newExpanded);
    }
  };

  const handleWorkingTreeToggle = useCallback(async () => {
    if (!childTree) return;

    const layout = workspace.layout;

    await layout.openSubagentEditorTab(
      {
        toolReqId: tool.id,
        sessionId: session.id,
        subagentName: agentName,
        workingTree: childTree,
        scene,
        toolStatus: tool.toolStatus,
      },
      { fileTreeVisible: false },
    );
  }, [childTree, workspace, session.id, tool.id, tool.toolStatus, agentName, scene]);

  const handleFileLocationClick = useCallback(
    async (filePath: string, lineRange: string) => {
      if (!filePath) return;

      const layout = workspace.layout;

      layout.openPanelByType('detailPanel', { fileTreeVisible: false });
      layout.setDetailPanelActiveTab('editor');

      const services = workspaceContainerRegistry.get(workspace.key);
      if (!services) return;

      const { editorService } = services;

      const lineParts = lineRange.split('-');
      const lineNumber = lineParts[0] ? parseInt(lineParts[0], 10) : undefined;
      const lineNumberEnd = lineParts[1] ? parseInt(lineParts[1], 10) : undefined;

      await editorService.openFile(filePath, 'default', {
        lineNumber,
        lineNumberEnd,
      });
    },
    [workspace],
  );

  const renderIcon = () => {
    const agentColor = subagentInUserMessage?.color || 'dark-green';
    return <Avatar name={agentName} color={agentColor} size={16} radius={3} />;
  };

  const renderExpandButton = () => {
    if (!isExpandable) return null;
    return (
      <IconButton
        data-readonly-feed-interaction='allow'
        icon={isExpanded ? <ArrowUpAIcon size={14} /> : <ArrowDownAIcon size={14} />}
        size={24}
        className='text-black-clear-45-v2'
        onPress={handleExpandClick}
      />
    );
  };

  const renderExtraContent = () => {
    if (!isReviewer) return null;

    return (
      <>
        {childTree && !reviewData.submitReviewData && (
          <div className='flex items-center px-[10px] py-2'>
            <LoadingText className='text-[11px] leading-[16px] text-black-clear-45-v2'>
              <Trans>Generating</Trans>
            </LoadingText>
          </div>
        )}

        {reviewData.submitReviewData && (reviewData.summary || reviewData.issues.length > 0) && (
          <CodeReviewResult
            isGenerating={reviewData.isGenerating}
            summary={reviewData.summary}
            issues={reviewData.issues}
            severityCounts={reviewData.severityCounts}
            checkedIds={reviewData.checkedIds}
            isFixDone={reviewData.isFixDone}
            onToggleCheck={reviewData.handleToggleCheck}
            onFileLocationClick={handleFileLocationClick}
          />
        )}
      </>
    );
  };

  return (
    <Container data-text-selectable='true'>
      <AgentToolCard
        className={
          parentScene === AGENT_WORKING_TREE_SCENES.CODE_REVIEW
            ? CODE_REVIEW_TOOL_CARD_CLASS_NAME
            : undefined
        }
      >
        <HeaderSection>
          {renderIcon()}
          <HeaderTitle>
            <ShinyText
              animated={isLoading}
              className='max-w-full overflow-hidden text-ellipsis text-nowrap text-[14px] font-normal leading-5 text-black-clear-85-v2'
            >
              {agentName}
            </ShinyText>
          </HeaderTitle>
          {renderExpandButton()}
        </HeaderSection>

        <Expandable isExpanded={isExpanded}>
          <ContentSection>
            {childTree && (
              <WorkingTreeStream
                tree={childTree}
                isLoading={isLoading}
                scrollerId={agentScrollerId}
                scene={scene}
                onToggleWorkingTree={handleWorkingTreeToggle}
              />
            )}

            {renderExtraContent()}
          </ContentSection>
        </Expandable>

        {isReviewer && (
          <CodeReviewActions
            issues={reviewData.issues}
            severityCounts={reviewData.severityCounts}
            checkedIds={reviewData.checkedIds}
            isFixDone={reviewData.isFixDone}
            isExpanded={isExpanded}
            session={session}
            onToggleCheck={reviewData.handleToggleCheck}
            onToggleAll={reviewData.handleToggleAll}
            onFix={reviewData.handleFix}
          />
        )}
      </AgentToolCard>
    </Container>
  );
});

export default AgentToolV2;
