import type { AgentWorkingTreeViewMessage } from '@verdent/shared';

export interface WorkingTreeMessageItemProps {
  message: AgentWorkingTreeViewMessage;
  thinkingTurnScopeId: string;
  hideReplyControls?: boolean;
  onReply?: (message: AgentWorkingTreeViewMessage) => void;
}

export function areWorkingTreeMessageItemPropsEqual(
  prev: WorkingTreeMessageItemProps,
  next: WorkingTreeMessageItemProps,
): boolean {
  return (
    prev.message.text === next.message.text &&
    prev.message.status === next.message.status &&
    prev.message.textType === next.message.textType &&
    prev.message.startAt === next.message.startAt &&
    prev.message.endAt === next.message.endAt &&
    prev.message.dbMsgId === next.message.dbMsgId &&
    prev.thinkingTurnScopeId === next.thinkingTurnScopeId &&
    prev.hideReplyControls === next.hideReplyControls &&
    prev.onReply === next.onReply
  );
}
