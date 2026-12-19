export type VirtualFeedWindowMode = 'dense' | 'sparse';

export interface ResolveVirtualFeedWindowInputParams {
  totalTurnCount: number;
  loadedStartIndex: number;
  loadedEndIndex: number;
  turnCount: number;
}

export interface ResolvedVirtualFeedWindowInput {
  mode: VirtualFeedWindowMode;
  totalCount: number;
  loadedStartIndex: number;
  loadedEndIndex: number;
}

export function resolveVirtualFeedWindowInput({
  totalTurnCount,
  loadedStartIndex,
  loadedEndIndex,
  turnCount,
}: ResolveVirtualFeedWindowInputParams): ResolvedVirtualFeedWindowInput {
  const loadedCount = loadedEndIndex - loadedStartIndex;
  const canUseSparseWindow =
    totalTurnCount > 0 &&
    loadedStartIndex >= 0 &&
    loadedEndIndex >= loadedStartIndex &&
    loadedEndIndex <= totalTurnCount &&
    loadedCount === turnCount;

  if (canUseSparseWindow) {
    return {
      mode: 'sparse',
      totalCount: totalTurnCount,
      loadedStartIndex,
      loadedEndIndex,
    };
  }

  return {
    mode: 'dense',
    totalCount: turnCount,
    loadedStartIndex: 0,
    loadedEndIndex: turnCount,
  };
}
