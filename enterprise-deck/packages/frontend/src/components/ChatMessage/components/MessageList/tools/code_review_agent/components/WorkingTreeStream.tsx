import { t } from '@lingui/core/macro';
import { ScrollShadow } from '@verdent/design';
import { ExpandLargeWindowIcon } from '@verdent/design/icons';
import { Button } from '@verdent/design/v2';
import type { AgentWorkingTreeData } from '@verdent/shared';
import React from 'react';
import { AGENT_WORKING_TREE_SCENES } from '@/components/ChatMessage/context/AgentWorkingTreeContext';
import { AgentWorkingTreeProvider } from '@/components/ChatMessage/context/AgentWorkingTreeProvider';
import { AgentWorkingTreeView } from '../../../assistant-message/AgentWorkingTreeView';
import {
  EmbeddedStatusRow,
  StatusRow,
  StatusText,
  WorkingTreeContainer,
} from '../CodeReviewAgentTool.styles';

export interface WorkingTreeStreamProps {
  tree?: AgentWorkingTreeData;
  isLoading: boolean;
  scrollerId?: string;
  maxHeight?: number;
  constrainHeight?: boolean;
  onToggleWorkingTree?: () => void;
  embedded?: boolean;
  showBottomDivider?: boolean;
  isStopped?: boolean;
}

export const WorkingTreeStream: React.FC<WorkingTreeStreamProps> = React.memo(
  ({
    tree,
    isLoading,
    scrollerId,
    maxHeight = 406,
    constrainHeight = true,
    onToggleWorkingTree,
    embedded = false,
    showBottomDivider = false,
    isStopped = false,
  }) => {
    if (isLoading) {
      if (!tree) return null;

      const workingTree = (
        <AgentWorkingTreeProvider scene={AGENT_WORKING_TREE_SCENES.CODE_REVIEW} tree={tree}>
          <AgentWorkingTreeView tree={tree} />
        </AgentWorkingTreeProvider>
      );

      return (
        <WorkingTreeContainer $maxHeight={constrainHeight ? maxHeight : undefined}>
          {constrainHeight ? (
            <ScrollShadow
              id={scrollerId}
              hideScrollBar
              isEnabled
              orientation='vertical'
              size={28}
              className='min-h-0 flex-1 overflow-x-hidden overscroll-contain'
            >
              {workingTree}
            </ScrollShadow>
          ) : (
            workingTree
          )}
        </WorkingTreeContainer>
      );
    }

    const WorkDoneRow = embedded ? EmbeddedStatusRow : StatusRow;

    return (
      <WorkDoneRow
        className={
          embedded && showBottomDivider
            ? '!-ml-3 !mr-0 border-b-[0.5px] border-border-clear-10-6-v2 !pl-3 !pr-3 !pb-2'
            : embedded
              ? '!mb-0 !pr-3'
              : undefined
        }
      >
        <StatusText>{isStopped ? t`You stopped` : t`Work done`}</StatusText>
        {onToggleWorkingTree && (
          <Button
            variant='outline'
            size={24}
            startContent={<ExpandLargeWindowIcon size={14} />}
            className='!min-w-0 !px-2 font-normal text-black-clear-65-v2'
            aria-label={t`Open work details`}
            onPress={onToggleWorkingTree}
          >
            {t`Open`}
          </Button>
        )}
      </WorkDoneRow>
    );
  },
);

WorkingTreeStream.displayName = 'WorkingTreeStream';
