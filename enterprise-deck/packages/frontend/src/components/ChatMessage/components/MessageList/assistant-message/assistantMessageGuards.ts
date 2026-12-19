import type { ChatTurnData } from '@verdent/shared';
import { isLegacyTurnBoundaryId } from '@verdent/shared/functions';

export function hasFinishedRootFinalResponse(turn: ChatTurnData): boolean {
  return turn.agentWorkingTree.messages.some(
    message =>
      message.type === 'view' &&
      message.textType === 'text' &&
      message.phase === 'final' &&
      message.parentToolUseId == null &&
      message.status === 'finished' &&
      message.text.trim().length > 0,
  );
}

export function getAssistantMessageOperationsBlockReason(turn: ChatTurnData): string | null {
  if (turn.agentWorkingTree.messages.length === 0) return 'empty-working-tree';
  // The final text block completes before the persisted turn boundary arrives.
  // Use that exact streaming boundary for presentation so the footer does not
  // visibly lag behind the last rendered character.
  if (hasFinishedRootFinalResponse(turn)) return null;
  if (!turn.statusMessageId) return 'missing-status-message';
  if (turn.wip) return 'turn-still-wip';
  if (turn.turnResult?.statusCode === 'pending') return 'pending-turn-result';
  return null;
}

export function shouldShowAssistantMessageOperations(turn: ChatTurnData): boolean {
  return getAssistantMessageOperationsBlockReason(turn) === null;
}

export function getTurnForkState(turn: ChatTurnData): {
  isForkBoundary: boolean;
  isBeforeForkPoint: boolean;
} {
  return {
    isForkBoundary: Boolean(turn.isForkBoundary),
    isBeforeForkPoint: Boolean(turn.isBeforeForkPoint),
  };
}

export function isTemplateTurn(turn: ChatTurnData): boolean {
  return turn.metadata?.projectTemplate?.kind === 'builtin-chat';
}

function hasRenderableDiffSummaryMetadata(turn: ChatTurnData): boolean {
  return Boolean(turn.metadata?.checkpoint?.fileChangesCount);
}

function hasResolvedDiffSummaryMetadata(turn: ChatTurnData): boolean {
  return turn.metadata?.checkpoint?.fileChangesCount != null;
}

function hasRenderableCheckpointPair(turn: ChatTurnData): boolean {
  return Boolean(turn.userCheckpointId && turn.statusCheckpointId);
}

function hasHydratableTsAgentBoundaryPair(turn: ChatTurnData): boolean {
  if (!turn.userMessageId || !turn.statusMessageId) {
    return false;
  }

  // Ts-agent diff hydration can resolve the durable turn anchors from message ids
  // even when the frontend projection has not received checkpoint ids yet.
  return (
    !isLegacyTurnBoundaryId(turn.userMessageId) && !isLegacyTurnBoundaryId(turn.statusMessageId)
  );
}

export function shouldShowDiffSummaryCard(turn: ChatTurnData): boolean {
  if (!turn.statusMessageId) return false;
  if (turn.turnResult?.statusCode === 'pending') return false;
  return (
    hasRenderableDiffSummaryMetadata(turn) ||
    hasRenderableCheckpointPair(turn) ||
    hasHydratableTsAgentBoundaryPair(turn)
  );
}

export function shouldRenderDiffSummaryCardForTurn({
  enabled,
  hasStatusMessage,
  isPending,
  managerMode,
}: {
  enabled: boolean;
  hasStatusMessage: boolean;
  isPending: boolean;
  managerMode: boolean;
}): boolean {
  return enabled && hasStatusMessage && !isPending && !managerMode;
}

export function shouldUseAgentProcessSectionForTurn({
  managerMode,
  hasCliAgent,
  isNotification,
  agentMode,
}: {
  managerMode: boolean;
  hasCliAgent: boolean;
  isNotification: boolean;
  agentMode: ChatTurnData['agentMode'];
}): boolean {
  if (hasCliAgent || agentMode === 'longrun') {
    return false;
  }
  if (isNotification) {
    return managerMode;
  }
  return managerMode || agentMode !== 'manager';
}

export function shouldHydrateDiffSummary(turn: ChatTurnData): boolean {
  if (!turn.userMessageId || !turn.statusMessageId) return false;
  if (turn.turnResult?.statusCode === 'pending') return false;
  if (hasResolvedDiffSummaryMetadata(turn)) return false;
  return hasRenderableCheckpointPair(turn) || hasHydratableTsAgentBoundaryPair(turn);
}
