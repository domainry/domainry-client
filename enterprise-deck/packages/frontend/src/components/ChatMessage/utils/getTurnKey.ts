import type { ChatTurnData } from '@verdent/shared';

export function getTurnKey(turn: ChatTurnData, fallbackIndex: number) {
  // clientTurnKey takes the highest precedence so the React identity remains
  // stable when an optimistic user-message turn is replaced by the real one
  // arriving from main (key flip would otherwise unmount/mount the bubble).
  if (turn.clientTurnKey) {
    return `client-${turn.clientTurnKey}`;
  }
  if (turn.statusMessageId !== undefined) {
    return `status-${turn.statusMessageId}`;
  }
  if (turn.userMessageId !== null) {
    return `user-${turn.userMessageId}`;
  }
  if (turn.statusCheckpointId) {
    return `status-checkpoint-${turn.statusCheckpointId}`;
  }
  if (turn.userCheckpointId) {
    return `user-checkpoint-${turn.userCheckpointId}`;
  }
  return `turn-${fallbackIndex}`;
}

export function getMessageIdFromTurnKey(turnKey: string): number | null {
  const match = /^(?:status|user)-(\d+)$/.exec(turnKey);
  if (!match) return null;
  const messageId = Number(match[1]);
  return Number.isSafeInteger(messageId) ? messageId : null;
}
