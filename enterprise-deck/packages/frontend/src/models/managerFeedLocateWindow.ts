import type { AgentWorkingTreeData, ChatTurnData } from '@verdent/shared';

export interface ManagerFeedLocateWindow {
  turns: ChatTurnData[];
  loadedStartIndex: number;
}

export function resolveManagerFeedLocateIndex(
  visibleWindow: ManagerFeedLocateWindow,
  messageId: number,
): number | null {
  return resolveVisibleTurnIndex(visibleWindow.turns, visibleWindow.loadedStartIndex, messageId);
}

export function resolveVisibleTurnIndex(
  turns: ChatTurnData[],
  loadedStartIndex: number,
  messageId: number,
): number | null {
  const localIndex = turns.findIndex(turn => turnContainsMessageId(turn, messageId));
  return localIndex === -1 ? null : loadedStartIndex + localIndex;
}

export function toNumericMessageId(messageId: string | number | null | undefined): number | null {
  if (typeof messageId === 'number') {
    return Number.isFinite(messageId) ? messageId : null;
  }
  if (typeof messageId !== 'string' || messageId.trim() === '') return null;
  const numeric = Number(messageId);
  return Number.isFinite(numeric) ? numeric : null;
}

function turnContainsMessageId(turn: ChatTurnData, messageId: number): boolean {
  return (
    toNumericMessageId(turn.userMessageId) === messageId ||
    toNumericMessageId(turn.statusMessageId) === messageId ||
    workingTreeContainsMessageId(turn.agentWorkingTree, messageId)
  );
}

function workingTreeContainsMessageId(
  tree: AgentWorkingTreeData | null | undefined,
  messageId: number,
): boolean {
  if (!tree) return false;
  return tree.messages.some(message => {
    if (message.type === 'view' && toNumericMessageId(message.dbMsgId) === messageId) return true;
    if (message.type === 'toolCall') {
      return workingTreeContainsMessageId(message.childTree, messageId);
    }
    return false;
  });
}
