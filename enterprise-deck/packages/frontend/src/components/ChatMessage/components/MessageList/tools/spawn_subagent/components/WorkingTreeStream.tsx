import {
  AGENT_WORKING_TREE_SCENES,
  type AgentWorkingTreeScene,
} from '@/components/ChatMessage/context/AgentWorkingTreeContext';
import { AgentWorkingTreeProvider } from '@/components/ChatMessage/context/AgentWorkingTreeProvider';
import { t } from '@lingui/core/macro';
import { IconButton, ScrollShadow } from '@verdent/design';
import { ArrowRightIcon } from '@verdent/design/icons';
import type { AgentWorkingTreeData } from '@verdent/shared';
import React from 'react';
import { AgentWorkingTreeView } from '../../../assistant-message/AgentWorkingTreeView';
import { StatusRow, StatusText, WorkingTreeContainer } from '../AgentToolV2.styles';

export interface WorkingTreeStreamProps {
  tree: AgentWorkingTreeData;
  isLoading: boolean;
  scrollerId?: string;
  maxHeight?: number;
  scene?: AgentWorkingTreeScene;
  onToggleWorkingTree?: () => void;
}

export const WorkingTreeStream: React.FC<WorkingTreeStreamProps> = React.memo(
  ({
    tree,
    isLoading,
    scrollerId,
    maxHeight = 406,
    scene = AGENT_WORKING_TREE_SCENES.SUBAGENT,
    onToggleWorkingTree,
  }) => {
    if (isLoading) {
      return (
        <WorkingTreeContainer>
          <ScrollShadow
            id={scrollerId}
            hideScrollBar
            isEnabled={false}
            orientation='vertical'
            className='overflow-x-hidden'
            style={{ maxHeight }}
          >
            <AgentWorkingTreeProvider scene={scene} tree={tree}>
              <AgentWorkingTreeView tree={tree} />
            </AgentWorkingTreeProvider>
          </ScrollShadow>
        </WorkingTreeContainer>
      );
    }

    return (
      <StatusRow>
        <StatusText>{t`Work done`}</StatusText>
        {onToggleWorkingTree && (
          <IconButton icon={<ArrowRightIcon size={12} />} size={20} onPress={onToggleWorkingTree} />
        )}
      </StatusRow>
    );
  },
);

WorkingTreeStream.displayName = 'WorkingTreeStream';
