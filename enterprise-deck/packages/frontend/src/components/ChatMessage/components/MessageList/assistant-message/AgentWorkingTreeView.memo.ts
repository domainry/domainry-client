import type {
  AgentWorkingTreeData,
  AgentWorkingTreeUserSteerMessage,
  AgentWorkingTreeViewMessage,
} from '@verdent/shared';
import type { AgentWorkingTreeRenderPolicy } from './AgentWorkingTreeRenderPolicy';

export interface AgentWorkingTreeViewProps {
  tree: AgentWorkingTreeData;
  layout?: 'trace' | 'content';
  foldedIds?: Set<string>;
  renderPolicy?: AgentWorkingTreeRenderPolicy;
  autoCollapse?: boolean;
  live?: boolean;
  showTrailingSteerLoading?: boolean;
  onRetry?: () => void;
  hideReplyControls?: boolean;
  onReply?: (message: AgentWorkingTreeViewMessage) => void;
}

type AgentWorkingTreeMessage = AgentWorkingTreeData['messages'][number];

function areViewMessagesEqual(
  prev: AgentWorkingTreeViewMessage,
  next: AgentWorkingTreeViewMessage,
): boolean {
  return (
    prev.text === next.text &&
    prev.textType === next.textType &&
    prev.phase === next.phase &&
    prev.status === next.status &&
    prev.startAt === next.startAt &&
    prev.endAt === next.endAt &&
    prev.dbMsgId === next.dbMsgId
  );
}

function areToolCallMessagesEqual(
  prev: Extract<AgentWorkingTreeMessage, { type: 'toolCall' }>,
  next: Extract<AgentWorkingTreeMessage, { type: 'toolCall' }>,
): boolean {
  return (
    prev.toolStatus === next.toolStatus &&
    prev.toolInput === next.toolInput &&
    prev.toolResult === next.toolResult &&
    prev.toolResultImages === next.toolResultImages &&
    prev.childTree === next.childTree &&
    prev.displayName === next.displayName &&
    prev.userPendingStatus === next.userPendingStatus &&
    prev.userResponse === next.userResponse
  );
}

function areWorkingTreeMessagesEqual(
  prev: AgentWorkingTreeMessage,
  next: AgentWorkingTreeMessage,
): boolean {
  if (prev === next) return true;
  if (prev.id !== next.id || prev.type !== next.type) return false;
  if (prev.type === 'view' && next.type === 'view') return areViewMessagesEqual(prev, next);
  if (prev.type === 'toolCall' && next.type === 'toolCall') {
    return areToolCallMessagesEqual(prev, next);
  }
  if (prev.type === 'userSteer' && next.type === 'userSteer') {
    return areUserSteerMessagesEqual(prev, next);
  }
  return false;
}

function areUserSteerMessagesEqual(
  prev: AgentWorkingTreeUserSteerMessage,
  next: AgentWorkingTreeUserSteerMessage,
): boolean {
  return (
    prev.msgId === next.msgId &&
    prev.message === next.message &&
    prev.timestamp === next.timestamp
  );
}

export function areAgentWorkingTreeViewPropsEqual(
  prev: AgentWorkingTreeViewProps,
  next: AgentWorkingTreeViewProps,
): boolean {
  if (prev.tree.id !== next.tree.id) return false;
  if (prev.layout !== next.layout) return false;
  if (prev.hideReplyControls !== next.hideReplyControls) return false;
  if (prev.onReply !== next.onReply) return false;
  if (prev.autoCollapse !== next.autoCollapse) return false;
  if (prev.live !== next.live) return false;
  if (prev.showTrailingSteerLoading !== next.showTrailingSteerLoading) return false;
  if (prev.onRetry !== next.onRetry) return false;
  if (prev.foldedIds !== next.foldedIds) return false;
  if (prev.renderPolicy !== next.renderPolicy) return false;

  const prevMsgs = prev.tree.messages;
  const nextMsgs = next.tree.messages;
  if (prevMsgs.length !== nextMsgs.length) return false;

  return prevMsgs.every((prevMsg, index) => areWorkingTreeMessagesEqual(prevMsg, nextMsgs[index]));
}
