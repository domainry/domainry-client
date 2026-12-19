import type { ChatTurnData } from '@verdent/shared';

export function isAssistantContinuationTurn(turn: ChatTurnData): boolean {
  return turn.userMessageType === 'control' || !turn.userMessage;
}

export function getTurnStackSpacingClassName(
  turn: ChatTurnData,
  turnIndex: number,
  dateDividerLabel?: string,
): string | undefined {
  if (turnIndex === 0) return undefined;

  const isAssistantContinuation = isAssistantContinuationTurn(turn);
  const hasAssistantIdentity =
    turn.wip ||
    Boolean(turn.userMessage) ||
    (turn.agentWorkingTree?.messages.length ?? 0) > 0;

  // A confirmation/control response resumes the same user request in a new
  // durable turn. Keep it visually attached to the preceding assistant work.
  if (isAssistantContinuation && !dateDividerLabel) return 'pt-2';

  return hasAssistantIdentity ? 'pt-[1.75rem]' : undefined;
}
