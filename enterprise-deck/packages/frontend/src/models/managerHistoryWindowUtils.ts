import type { ChatTurnData, TurnBoundaryId } from '@verdent/shared';
import { mergeSorted } from './managerViewUtils';

export interface ViewHistoryState {
  turns: ChatTurnData[];
  hasMore: boolean;
  hasMoreAfter: boolean;
  isLoading: boolean;
  hasLoaded: boolean;
  totalTurnCount: number;
  loadedStartIndex: number;
}

export interface HistoryWindowSnapshotLike {
  turns: ChatTurnData[];
  hasMoreBefore: boolean;
  hasMoreAfter: boolean;
  totalTurnCount?: number | null;
  loadedStartIndex?: number | null;
}

export type ViewSliceMode = 'prepend' | 'append' | 'replace';

export interface ViewSliceRequestBoundary {
  loadedStartIndex: number;
  loadedEndIndex: number;
  firstUserMessageId?: TurnBoundaryId;
  lastUserMessageId?: TurnBoundaryId;
}

export function createViewSliceBoundary(state: ViewHistoryState): ViewSliceRequestBoundary {
  const firstTurn = state.turns[0];
  const lastTurn = state.turns[state.turns.length - 1];
  return {
    loadedStartIndex: state.loadedStartIndex,
    loadedEndIndex: state.loadedStartIndex + state.turns.length,
    firstUserMessageId: firstTurn?.userMessageId ?? undefined,
    lastUserMessageId: lastTurn?.userMessageId ?? undefined,
  };
}

export function viewSliceBoundaryMatches(
  state: ViewHistoryState,
  boundary: ViewSliceRequestBoundary,
  mode: ViewSliceMode,
): boolean {
  const firstTurn = state.turns[0];
  const lastTurn = state.turns[state.turns.length - 1];
  const firstUserMessageId = firstTurn?.userMessageId ?? undefined;
  const lastUserMessageId = lastTurn?.userMessageId ?? undefined;
  const loadedEndIndex = state.loadedStartIndex + state.turns.length;

  if (mode === 'prepend') {
    return (
      state.loadedStartIndex === boundary.loadedStartIndex &&
      firstUserMessageId === boundary.firstUserMessageId
    );
  }
  if (mode === 'append') {
    return (
      loadedEndIndex === boundary.loadedEndIndex &&
      lastUserMessageId === boundary.lastUserMessageId
    );
  }
  return (
    state.loadedStartIndex === boundary.loadedStartIndex &&
    loadedEndIndex === boundary.loadedEndIndex &&
    firstUserMessageId === boundary.firstUserMessageId &&
    lastUserMessageId === boundary.lastUserMessageId
  );
}

export function mergeViewHistorySnapshot(
  state: ViewHistoryState,
  snapshot: HistoryWindowSnapshotLike,
  mode: ViewSliceMode,
): ViewHistoryState {
  let turns: ChatTurnData[];
  let loadedStartIndex: number;
  if (mode === 'prepend') {
    turns = mergeSorted(snapshot.turns, state.turns);
    loadedStartIndex =
      snapshot.loadedStartIndex ??
      Math.max(0, state.loadedStartIndex - Math.max(0, turns.length - state.turns.length));
  } else if (mode === 'append') {
    turns = mergeSorted(state.turns, snapshot.turns);
    loadedStartIndex = state.loadedStartIndex;
  } else {
    turns = snapshot.turns;
    loadedStartIndex = snapshot.loadedStartIndex ?? 0;
  }

  return {
    turns,
    hasMore: mode === 'append' ? state.hasMore : snapshot.hasMoreBefore,
    hasMoreAfter: mode === 'prepend' ? state.hasMoreAfter : snapshot.hasMoreAfter,
    isLoading: false,
    hasLoaded: true,
    totalTurnCount: Math.max(
      state.totalTurnCount,
      snapshot.totalTurnCount ?? 0,
      loadedStartIndex + turns.length,
    ),
    loadedStartIndex,
  };
}

export function applyViewHistorySnapshot(
  state: ViewHistoryState,
  boundary: ViewSliceRequestBoundary,
  snapshot: HistoryWindowSnapshotLike,
  mode: ViewSliceMode,
): ViewHistoryState | null {
  if (!viewSliceBoundaryMatches(state, boundary, mode)) return null;
  return mergeViewHistorySnapshot(state, snapshot, mode);
}
