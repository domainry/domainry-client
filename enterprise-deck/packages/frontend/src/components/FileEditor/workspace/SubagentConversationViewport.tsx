import type { AgentWorkingTreeData } from '@verdent/shared';
import { useMemo, useRef } from 'react';

import { AgentProcessSection } from '../../ChatMessage/components/MessageList/assistant-message/AgentProcessSection';
import { useAutoScroll } from '../../ChatMessage/hooks/project-scroll/useAutoScroll';
import { AgentWorkingTreeProvider } from '../../ChatMessage/context/AgentWorkingTreeProvider';
import type { AgentWorkingTreeScene } from '../../ChatMessage/context/AgentWorkingTreeContext';

import './SubagentConversationViewport.css';

interface SubagentConversationViewportProps {
  sessionId: string;
  toolReqId: string;
  subagentIndex?: number;
  scene: AgentWorkingTreeScene;
  tree: AgentWorkingTreeData;
  status: 'running' | 'success' | 'error';
  startTimestamp?: number;
  turnEndTimestamp?: number;
}

export function SubagentConversationViewport({
  sessionId,
  toolReqId,
  subagentIndex,
  scene,
  tree,
  status,
  startTimestamp,
  turnEndTimestamp,
}: SubagentConversationViewportProps) {
  const scrollerId = useMemo(
    () => `subagent-detail-scroller-${sessionId}-${toolReqId}-${subagentIndex ?? 0}`,
    [sessionId, subagentIndex, toolReqId],
  );
  const sessionSwitchTimeRef = useRef(Date.now());

  useAutoScroll({
    nodeScrollerId: scrollerId,
    initialized: true,
    streaming: status === 'running',
    initialAtBottom: true,
    sessionSwitchTimeRef,
  });

  return (
    <div
      id={scrollerId}
      data-testid='subagent-conversation-scroller'
      className='subagent-conversation-virtualized h-full w-full overflow-x-hidden overflow-y-auto overscroll-contain'
    >
      <div
        data-testid='subagent-conversation-content'
        className='mx-auto min-h-full w-full min-w-0 max-w-[832px] p-4'
      >
        <AgentWorkingTreeProvider scene={scene} tree={tree}>
          <AgentProcessSection
            tree={tree}
            status={status}
            startTimestamp={startTimestamp}
            turnEndTimestamp={turnEndTimestamp}
            hideReplyControls
          />
        </AgentWorkingTreeProvider>
      </div>
    </div>
  );
}
