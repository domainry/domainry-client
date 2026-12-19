import type { ChatTurnData } from '@verdent/shared';
import { messageSerializer } from '@verdent/shared/functions';
import { getGatewayConversationId, parseGatewayHeader } from '@/utils/parseGatewayHeader';

/**
 * Shared state shape for both main-view and channel-view history snapshots.
 * Used by ManagerSessionModel.mainHistoryState and channelHistoryMap entries.
 */
export interface ViewHistoryState {
  turns: ChatTurnData[];
  hasMore: boolean;
  hasMoreAfter: boolean;
  isLoading: boolean;
  hasLoaded: boolean;
}

/**
 * Extract the channel ID from a turn's metadata.
 * Returns null when the turn does not belong to any gateway channel.
 */
export function getTurnChannelId(turn: ChatTurnData): string | null {
  const channelChatId = turn.metadata?.channel_chat_id?.trim();
  if (channelChatId) return channelChatId;

  const conversationId = turn.metadata?.gateway?.conversationId?.trim();
  if (conversationId) return extractChannelChatId(conversationId);

  const userText = turn.userMessage ? messageSerializer.userMessageToText(turn.userMessage) : '';
  if (!userText) return null;
  const header = parseGatewayHeader(userText);
  if (!header) return null;

  return extractChannelChatId(getGatewayConversationId(header));
}

function extractChannelChatId(conversationId: string): string {
  const segments = conversationId.split(':');
  return segments[segments.length - 1] ?? conversationId;
}

/**
 * Merge two arrays that are each individually sorted by userMessageId (ascending).
 * Returns a new array in ascending order.
 *
 * Turns without a valid numeric userMessageId are placed at the end,
 * preserving their relative order (a's nulls before b's nulls).
 *
 * When both arrays contain a turn with the same userMessageId, the turn from `a`
 * is kept (stable: first source wins).
 */
export function mergeSorted(a: ChatTurnData[], b: ChatTurnData[]): ChatTurnData[] {
  // Separate turns with valid numeric IDs from those without.
  const withId = (arr: ChatTurnData[]) => {
    const valid: ChatTurnData[] = [];
    const invalid: ChatTurnData[] = [];
    for (const t of arr) {
      const n = Number(t.userMessageId);
      if (t.userMessageId != null && Number.isFinite(n)) {
        valid.push(t);
      } else {
        invalid.push(t);
      }
    }
    return { valid, invalid };
  };

  const { valid: aValid, invalid: aInvalid } = withId(a);
  const { valid: bValid, invalid: bInvalid } = withId(b);

  // Two-pointer merge on the valid (sorted) portions.
  const merged: ChatTurnData[] = [];
  const seen = new Set<number>();
  let i = 0;
  let j = 0;
  while (i < aValid.length && j < bValid.length) {
    const aId = Number(aValid[i].userMessageId);
    const bId = Number(bValid[j].userMessageId);
    if (aId <= bId) {
      if (!seen.has(aId)) {
        merged.push(aValid[i]);
        seen.add(aId);
      }
      i++;
      if (aId === bId) j++; // skip duplicate from b
    } else {
      if (!seen.has(bId)) {
        merged.push(bValid[j]);
        seen.add(bId);
      }
      j++;
    }
  }
  while (i < aValid.length) {
    const id = Number(aValid[i].userMessageId);
    if (!seen.has(id)) {
      merged.push(aValid[i]);
      seen.add(id);
    }
    i++;
  }
  while (j < bValid.length) {
    const id = Number(bValid[j].userMessageId);
    if (!seen.has(id)) {
      merged.push(bValid[j]);
      seen.add(id);
    }
    j++;
  }

  // Append invalid-id turns at the end (a's first, then b's).
  for (const t of aInvalid) merged.push(t);
  for (const t of bInvalid) merged.push(t);

  return merged;
}

/**
 * Overlay a DB history snapshot with live streaming turns.
 *
 * If a snapshot turn has a live counterpart with the same `userMessageId`,
 * replace that slot with the live version unless the snapshot copy is richer.
 * New live turns are intentionally not appended here because this helper does
 * not know whether the snapshot is the global tail or a historical window.
 *
 * This function is pure — it does not read any observable or hold state.
 *
 * @param snapshotTurns - Turns from the DB snapshot (channelHistoryMap or mainHistoryState).
 * @param liveTurns     - All turns from `session.chatTurns` (the streaming pipeline).
 * @param channelFilter - Predicate that decides which live turns belong to this view
 *                        (e.g. `turn => getTurnChannelId(turn) === channelId` for channels,
 *                         or `turn => getTurnChannelId(turn) === null` for the main view).
 */
export function mergeSnapshotWithLive(
  snapshotTurns: ChatTurnData[],
  liveTurns: ChatTurnData[],
  channelFilter: (turn: ChatTurnData) => boolean,
): ChatTurnData[] {
  const liveTurnsInView = liveTurns.filter(channelFilter);
  if (liveTurnsInView.length === 0) {
    return snapshotTurns;
  }

  const liveByUserMessageId = new Map<string, ChatTurnData>();
  for (const turn of liveTurnsInView) {
    if (turn.userMessageId == null) continue;
    liveByUserMessageId.set(String(turn.userMessageId), turn);
  }

  let changed = false;
  const mergedSnapshotTurns: ChatTurnData[] = [];
  for (const snapshotTurn of snapshotTurns) {
    if (snapshotTurn.userMessageId == null) {
      mergedSnapshotTurns.push(snapshotTurn);
      continue;
    }
    const key = String(snapshotTurn.userMessageId);
    const liveTurn = liveByUserMessageId.get(key);
    if (!liveTurn) {
      mergedSnapshotTurns.push(snapshotTurn);
      continue;
    }
    const mergedTurn = shouldPreferSnapshotTurn(snapshotTurn, liveTurn) ? snapshotTurn : liveTurn;
    if (mergedTurn !== snapshotTurn) changed = true;
    mergedSnapshotTurns.push(mergedTurn);
  }

  return changed ? mergedSnapshotTurns : snapshotTurns;
}

function shouldPreferSnapshotTurn(snapshotTurn: ChatTurnData, liveTurn: ChatTurnData): boolean {
  return (
    !liveTurn.wip &&
    liveTurn.agentWorkingTree.messages.length === 0 &&
    snapshotTurn.agentWorkingTree.messages.length > 0
  );
}

export interface LiveTailProjectionInput {
  snapshotTurns: ChatTurnData[];
  hasLoaded: boolean;
  hasMoreAfter: boolean;
  liveTurns: ChatTurnData[];
  channelFilter: (turn: ChatTurnData) => boolean;
}

/**
 * Project live turns that extend the loaded DB history window.
 *
 * This helper owns the tail-window rule: live turns may only be appended when
 * the DB snapshot is loaded and known to be at the global tail.
 */
export function projectLiveTailTurns(input: LiveTailProjectionInput): ChatTurnData[] {
  if (!input.hasLoaded || input.hasMoreAfter || input.liveTurns.length === 0) return [];

  const snapshotBoundary = getSnapshotTailBoundary(input.snapshotTurns);

  return input.liveTurns.filter(turn => {
    if (!input.channelFilter(turn)) return false;
    if (isTurnInSnapshot(turn, snapshotBoundary.ids)) return false;
    return isTurnAfterSnapshotTail(turn, snapshotBoundary.lastNumericId);
  });
}

function getSnapshotTailBoundary(snapshotTurns: ChatTurnData[]): {
  ids: Set<string>;
  lastNumericId: number | null;
} {
  const snapshotIds = new Set<string>();
  let lastNumericId: number | null = null;

  for (const turn of snapshotTurns) {
    if (turn.userMessageId == null) continue;
    snapshotIds.add(String(turn.userMessageId));

    const numericId = Number(turn.userMessageId);
    if (Number.isFinite(numericId)) {
      lastNumericId = lastNumericId === null ? numericId : Math.max(lastNumericId, numericId);
    }
  }

  return { ids: snapshotIds, lastNumericId };
}

function isTurnInSnapshot(turn: ChatTurnData, snapshotIds: Set<string>): boolean {
  return turn.userMessageId != null && snapshotIds.has(String(turn.userMessageId));
}

function isTurnAfterSnapshotTail(turn: ChatTurnData, lastSnapshotNumericId: number | null): boolean {
  if (turn.userMessageId == null) return true;
  const numericId = Number(turn.userMessageId);
  if (!Number.isFinite(numericId)) return true;
  return lastSnapshotNumericId === null || numericId > lastSnapshotNumericId;
}
