import type { AgentWorkingTreeData, AgentWorkingTreeViewMessage } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import { useMemo, useRef, useState } from 'react';

import { useChatMessageContext } from '../../../hooks/useChatMessageContext';
import type { AgentWorkingTreeRenderPolicy } from './AgentWorkingTreeRenderPolicy';
import { AgentWorkingTreeView } from './AgentWorkingTreeView';
import { logConvFinish } from './logConvFinish';
import { isAssistantViewTextEmpty } from './normalizeAssistantViewText';
import { WorkingTreeSummary } from './WorkingTreeSummary';

// Image gallery and interactive tools render standalone cards and must remain visible.
const INTERACTIVE_TOOL_NAMES = new Set([
  'submit_plan',
  'clarification_tool',
  'mcp_authorization_tool',
  'mcp_authorization',
  'mcp_auth',
  'ask_user_confirmation',
]);

export function shouldKeepToolVisibleWhenCollapsed(toolName: string): boolean {
  return INTERACTIVE_TOOL_NAMES.has(toolName.toLowerCase());
}

interface CollapsibleWorkingTreeProps {
  tree: AgentWorkingTreeData;
  isCompleted: boolean;
  collapsible?: boolean;
  startTimestamp?: number;
  onRetry?: () => void;
  hideReplyControls?: boolean;
  onReply?: (message: AgentWorkingTreeViewMessage) => void;
  renderPolicy?: AgentWorkingTreeRenderPolicy;
}

interface TreeAnalysis {
  foldedIds: Set<string>;
  hasFoldedDisplayContent: boolean;
  durationMs: number | null;
}

function setsEqual(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const id of a) {
    if (!b.has(id)) return false;
  }
  return true;
}

function collectTimestamps(tree: AgentWorkingTreeData, updateRange: (t: number) => void) {
  for (const msg of tree.messages) {
    if (msg.type === 'view') {
      if (msg.startAt) updateRange(new Date(msg.startAt).getTime());
      if (msg.endAt) updateRange(new Date(msg.endAt).getTime());
    } else if (msg.type === 'workingInfo' && msg.startTimestamp) {
      updateRange(msg.startTimestamp);
    } else if (msg.type === 'toolCall' && msg.childTree) {
      collectTimestamps(msg.childTree, updateRange);
    }
  }
}

function getTreeDurationMs(tree: AgentWorkingTreeData, fallbackStartMs?: number): number | null {
  let startMs: number | null = null;
  let endMs: number | null = null;

  const updateRange = (t: number) => {
    if (Number.isNaN(t)) return;
    if (startMs === null || t < startMs) startMs = t;
    if (endMs === null || t > endMs) endMs = t;
  };

  collectTimestamps(tree, updateRange);

  if (fallbackStartMs && (startMs === null || fallbackStartMs < startMs)) {
    startMs = fallbackStartMs;
  }

  if (startMs !== null && endMs !== null && endMs >= startMs) {
    return endMs - startMs;
  }
  return null;
}

function getTreeAnalysisCacheKey(tree: AgentWorkingTreeData): string {
  return tree.messages
    .map(msg => {
      if (msg.type === 'view') {
        return `${msg.id}:view:${msg.textType}:${msg.status}:${isAssistantViewTextEmpty(msg.text)}`;
      }
      if (msg.type === 'toolCall') {
        const childKey = msg.childTree ? getTreeAnalysisCacheKey(msg.childTree) : '';
        return `${msg.id}:tool:${msg.toolStatus}:${childKey}`;
      }
      if (msg.type === 'userSteer') {
        return `${msg.id}:user-steer`;
      }
      return `${msg.id}:info:${msg.info.type}`;
    })
    .join('|');
}

function analyzeTree(tree: AgentWorkingTreeData, startTimestamp?: number): TreeAnalysis {
  const foldedIds = new Set<string>();
  let hasFoldedDisplayContent = false;

  let lastTextId: string | null = null;
  for (const msg of tree.messages) {
    if (msg.type === 'view' && msg.textType === 'text' && !isAssistantViewTextEmpty(msg.text)) {
      lastTextId = msg.id;
    }
  }

  const messages = tree.messages;
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    const hasNewerMessage = i < messages.length - 1;
    const canFold = hasNewerMessage || lastTextId !== null;

    if (msg.type === 'toolCall') {
      const isCompleted = msg.toolStatus === 'success' || msg.toolStatus === 'error';
      const isInteractive = shouldKeepToolVisibleWhenCollapsed(msg.toolName);
      if (isCompleted && !isInteractive && canFold) {
        foldedIds.add(msg.id);
        hasFoldedDisplayContent = true;
      }
    } else if (msg.type === 'view') {
      if (msg.textType === 'thinking' && msg.status === 'finished' && canFold) {
        foldedIds.add(msg.id);
        hasFoldedDisplayContent = true;
      } else if (msg.textType === 'text' && isAssistantViewTextEmpty(msg.text)) {
        foldedIds.add(msg.id);
      }
    } else if (msg.type === 'workingInfo' && canFold) {
      foldedIds.add(msg.id);
      hasFoldedDisplayContent = true;
    }
  }

  const durationMs = getTreeDurationMs(tree, startTimestamp);
  return { foldedIds, hasFoldedDisplayContent, durationMs };
}

export const CollapsibleWorkingTree = observer(
  ({
    tree,
    isCompleted,
    collapsible = false,
    startTimestamp,
    onRetry,
    hideReplyControls = false,
    onReply,
    renderPolicy,
  }: CollapsibleWorkingTreeProps) => {
    // Build a cheap cache key from tree shape + last message state to
    // avoid re-running the full analyzeTree traversal on every stream token.
    const messages = tree.messages;
    const lastMsg = messages[messages.length - 1];
    const cacheKey = getTreeAnalysisCacheKey(tree);

    const analysis = useMemo(
      () => analyzeTree(tree, startTimestamp),
      [tree, cacheKey, startTimestamp],
    );
    const prevFoldedRef = useRef<Set<string>>(analysis.foldedIds);

    if (!setsEqual(prevFoldedRef.current, analysis.foldedIds)) {
      prevFoldedRef.current = analysis.foldedIds;
    }
    const stableFoldedIds = prevFoldedRef.current;

    const hasFoldedContent = analysis.hasFoldedDisplayContent;
    const showSummary = collapsible && isCompleted && hasFoldedContent;
    const [isCollapsed, setIsCollapsed] = useState(true);
    const { session, project, workspace } = useChatMessageContext();

    const handleToggle = () => {
      setIsCollapsed(collapsed => {
        if (collapsed) {
          void logConvFinish('thinking_process', { session, project, workspace });
        }
        return !collapsed;
      });
    };

    return (
      <div className='flex-1 min-w-0 w-full'>
        {showSummary && (
          <WorkingTreeSummary
            durationMs={analysis.durationMs}
            isCollapsed={isCollapsed}
            onToggle={handleToggle}
          />
        )}
        <AgentWorkingTreeView
          tree={tree}
          foldedIds={showSummary && isCollapsed ? stableFoldedIds : undefined}
          renderPolicy={renderPolicy}
          autoCollapse={collapsible}
          showTrailingSteerLoading={!isCompleted}
          onRetry={onRetry}
          hideReplyControls={hideReplyControls}
          onReply={onReply}
        />
      </div>
    );
  },
);
