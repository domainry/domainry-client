import type { AgentWorkingTreeData, ChatTurnData, TurnBoundaryId } from '@verdent/shared';

export interface ProjectTurnIndexMatch {
  localTurnIndex: number;
  globalTurnIndex: number;
}

export function projectTurnContainsMessageId(turn: ChatTurnData, messageId: number): boolean {
  const targetString = String(messageId);
  return (
    matchesTurnBoundaryId(turn.userMessageId, messageId, targetString) ||
    matchesTurnBoundaryId(turn.statusMessageId, messageId, targetString) ||
    workingTreeContainsMessageId(turn.agentWorkingTree, targetString)
  );
}

export function resolveProjectTurnIndexByMessageId(
  turns: ChatTurnData[],
  loadedStartIndex: number,
  messageId: number,
): ProjectTurnIndexMatch | null {
  const localTurnIndex = turns.findIndex(turn => projectTurnContainsMessageId(turn, messageId));
  if (localTurnIndex === -1) return null;
  return {
    localTurnIndex,
    globalTurnIndex: loadedStartIndex + localTurnIndex,
  };
}

function matchesTurnBoundaryId(
  value: TurnBoundaryId | null | undefined,
  messageId: number,
  targetString: string,
): boolean {
  return value === messageId || (value != null && String(value) === targetString);
}

function workingTreeContainsMessageId(
  tree: AgentWorkingTreeData | null | undefined,
  targetString: string,
): boolean {
  if (!tree) return false;
  return tree.messages.some(message => {
    if (
      message.type === 'view' &&
      message.dbMsgId != null &&
      String(message.dbMsgId) === targetString
    ) {
      return true;
    }
    if (message.type === 'toolCall') {
      return workingTreeContainsMessageId(message.childTree, targetString);
    }
    return false;
  });
}
