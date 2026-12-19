import {
  AGENT_WORKING_TREE_SCENES,
  useAgentWorkingTreeContext,
} from '@/components/ChatMessage/context/AgentWorkingTreeContext';
import ShinyText from '@/components/ShinyText';
import { AgentWorkingTreeProvider } from '@/components/ChatMessage/context/AgentWorkingTreeProvider';
import { Expandable } from '@/components/Expandable';
import { appController } from '@/models/AppController';
import { getModelIcon, inferIconFromModelId } from '@/utils/modelIconMapping';
import { IconButton, LoadingText, ScrollShadow } from '@verdent/design';
import { ArrowDownAIcon, ArrowUpAIcon } from '@verdent/design/icons';
import { Avatar, Tooltip } from '@verdent/design/v2';
import type { AgentModelIcon } from '@verdent/main/types';
import type { AgentWorkingTreeData, AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import React, { useId, useMemo, useState } from 'react';
import { useChatMessageContext } from '../../../../hooks/useChatMessageContext';
import { useStreamAutoScroll } from '../../../../hooks/useStreamAutoScroll';
import { AgentWorkingTreeView } from '../../assistant-message/AgentWorkingTreeView';
import {
  CODE_REVIEW_TOOL_CARD_CLASS_NAME,
  SolidToolWrapper,
} from '../../common/SolidToolWrapper';
import {
  Container,
  ContentInnerContainer,
  TabItem,
  TabName,
  TabsBar,
} from './SubagentTabsTool.styles';
import {
  formatSubagentModelName,
  getDynamicSubagentModelKey,
} from '../spawn_subagent/subagentNaming';

type SubagentToolCall = AgentWorkingTreeToolCallMessage<'spawn_subagent'>;

function collectAllSubagentCalls(tree: AgentWorkingTreeData, prefix: string): SubagentToolCall[] {
  const result: SubagentToolCall[] = [];
  for (const msg of tree.messages) {
    if (msg.type === 'toolCall' && msg.toolName === 'spawn_subagent') {
      const subagentType = (msg as SubagentToolCall).toolInput?.subagent_type;
      if (typeof subagentType === 'string' && subagentType.startsWith(prefix)) {
        result.push(msg as SubagentToolCall);
      }
    }
  }
  return result;
}

function getTabLabel(tab: SubagentToolCall, prefix: string): string {
  const subagentType = tab.toolInput?.subagent_type ?? '';
  const modelKey = getDynamicSubagentModelKey(subagentType, prefix);
  const model = appController.agentModels?.find(
    item => item.key.replace(/[._@]/g, '-') === modelKey,
  );
  if (model?.label) return model.label;

  const displayName = tab.displayName?.trim();
  if (displayName && displayName !== subagentType && !displayName.startsWith(prefix)) {
    return displayName;
  }

  return formatSubagentModelName(modelKey) || tab.toolInput?.description || 'Agent';
}

function getModelIconName(tab: SubagentToolCall, prefix: string): AgentModelIcon {
  const subagentType = tab.toolInput?.subagent_type ?? '';
  const modelKey = getDynamicSubagentModelKey(subagentType, prefix);
  const model = appController.agentModels?.find(m => m.key.replace(/[._@]/g, '-') === modelKey);
  if (model?.icon) return model.icon;
  // For BYOK or dynamic models not found in agentModels, infer icon from the model key
  return inferIconFromModelId(modelKey);
}

interface SubagentTabsToolProps {
  title: string;
  subagentPrefix: string;
}

const SubagentTabsTool: React.FC<SubagentTabsToolProps> = React.memo(
  ({ title, subagentPrefix }) => {
    const { session } = useChatMessageContext();
    const scrollController = session.scrollController;
    const instanceId = useId();
    const agentScrollerId = `agent-scroller-tabs-${instanceId}`;
    const { scene, tree: contextTree } = useAgentWorkingTreeContext();

    const tabs = useMemo(() => {
      if (!contextTree) return [];
      return collectAllSubagentCalls(contextTree, subagentPrefix);
    }, [contextTree, subagentPrefix]);
    const hasTabs = tabs.length > 0;

    const [activeTabIndex, setActiveTabIndex] = useState(0);
    const [isExpanded, setIsExpanded] = useState(true);

    const safeIndex = activeTabIndex < tabs.length ? activeTabIndex : 0;
    const activeTab = hasTabs ? tabs[safeIndex] : null;
    const activeTabTree = activeTab?.childTree;

    const allTabsLoading = tabs.some(
      tab => tab.toolStatus === 'calling' || tab.toolStatus === 'streaming',
    );

    useStreamAutoScroll({
      nodeScrollerId: agentScrollerId,
      initialized: !!activeTabTree?.messages,
      streaming: allTabsLoading,
    });

    const handleClick = () => {
      const newExpanded = !isExpanded;
      if (!newExpanded) {
        scrollController.releaseNodeScrollTop(agentScrollerId);
      }
      setIsExpanded(newExpanded);
    };

    return (
      <Container>
        <SolidToolWrapper
          className={
            scene === AGENT_WORKING_TREE_SCENES.CODE_REVIEW
              ? CODE_REVIEW_TOOL_CARD_CLASS_NAME
              : undefined
          }
        >
          <div className='flex flex-col'>
            <div className='flex items-center gap-1 p-2'>
              <Avatar name={title} color='dark-green' size={13} radius={2} />
              <div className='relative flex-grow flex items-center'>
                <span className='max-w-full text-ellipsis text-nowrap overflow-hidden text-[12px] font-semibold'>
                  {allTabsLoading ? <ShinyText>{title}</ShinyText> : title}
                </span>
              </div>
              {hasTabs && (
                <IconButton
                  data-readonly-feed-interaction='allow'
                  icon={isExpanded ? <ArrowUpAIcon size={12} /> : <ArrowDownAIcon size={12} />}
                  size={20}
                  onPress={handleClick}
                />
              )}
            </div>
            {hasTabs && (
              <div className='px-2 pb-2'>
                <TabsBar>
                  {tabs.map((tab, index) => {
                    const isActive = index === safeIndex;
                    const tabLoading =
                      tab.toolStatus === 'calling' || tab.toolStatus === 'streaming';
                    const ModelIcon = getModelIcon(getModelIconName(tab, subagentPrefix));
                    const tabLabel = getTabLabel(tab, subagentPrefix);
                    return (
                      <Tooltip key={tab.id} content={tabLabel} delay={300} closeDelay={0}>
                        <TabItem isActive={isActive} onClick={() => setActiveTabIndex(index)}>
                          <ModelIcon className='w-[13px] h-[13px] flex-shrink-0' />
                          <TabName isActive={isActive}>
                            {tabLoading ? <ShinyText>{tabLabel}</ShinyText> : tabLabel}
                          </TabName>
                        </TabItem>
                      </Tooltip>
                    );
                  })}
                </TabsBar>
              </div>
            )}
          </div>

          {hasTabs && (
            <Expandable isExpanded={isExpanded}>
              <ContentInnerContainer>
                <ScrollShadow
                  id={agentScrollerId}
                  hideScrollBar
                  isEnabled={false}
                  orientation='vertical'
                  className='overflow-x-hidden'
                  style={{ maxHeight: '406px' }}
                >
                  {activeTabTree ? (
                    <AgentWorkingTreeProvider
                      scene={AGENT_WORKING_TREE_SCENES.SUBAGENT}
                      tree={activeTabTree}
                    >
                      <AgentWorkingTreeView tree={activeTabTree} />
                    </AgentWorkingTreeProvider>
                  ) : (
                    <div className='flex items-center px-[10px] py-2'>
                      <LoadingText className='text-[11px] leading-[16px] text-black-clear-45-v2'>
                        Generating
                      </LoadingText>
                    </div>
                  )}
                </ScrollShadow>
              </ContentInnerContainer>
            </Expandable>
          )}
        </SolidToolWrapper>
      </Container>
    );
  },
);

export default SubagentTabsTool;
