import type { ChatTurnData, DiffStatusMeta, TurnBoundaryId } from '@verdent/shared';

import { shouldHydrateDiffSummary } from '../MessageList/assistant-message/assistantMessageGuards';

export function getHydratedDiffStatusTurnKey(
  userMessageId: TurnBoundaryId | null | undefined,
  statusMessageId: TurnBoundaryId | null | undefined,
): string | null {
  if (userMessageId == null || statusMessageId == null) {
    return null;
  }
  return `${String(userMessageId)}::${String(statusMessageId)}`;
}

export function shouldApplyHydratedDiffStatus(
  requestTurnKey: string | null,
  activeTurnKey: string | null,
): boolean {
  return requestTurnKey != null && requestTurnKey === activeTurnKey;
}

export function shouldFetchHydratedDiffStatus(
  turn: ChatTurnData | null | undefined,
  currentTurnKey: string | null,
  hydratedTurnKey: string | null,
  hydratedDiffStatus: DiffStatusMeta | null,
): turn is ChatTurnData & {
  userMessageId: NonNullable<ChatTurnData['userMessageId']>;
  statusMessageId: NonNullable<ChatTurnData['statusMessageId']>;
} {
  return Boolean(
    turn?.userMessageId &&
      turn?.statusMessageId &&
      currentTurnKey &&
      shouldHydrateDiffSummary(turn) &&
      (hydratedDiffStatus == null || hydratedTurnKey !== currentTurnKey),
  );
}
