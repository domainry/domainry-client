import type { ChatTurnData } from '@verdent/shared';

/** Raw session scope input */
export interface RawTurnWindow {
  turns: ChatTurnData[];
  loadedStartIndex: number;
  totalTurnCount: number;
}

/** Visible scope output */
export interface VisibleTurnWindow {
  turns: ChatTurnData[];
  loadedStartIndex: number;
  loadedEndIndex: number;
  totalTurnCount: number;
}

/**
 * Project a raw session-scope turn window into a visible-only turn window.
 *
 * ## Design trade-off: hidden turn count in unloaded region is unknown
 *
 * The backend stores totalTurnCount and loadedStartIndex in session scope and
 * is unaware of the frontend notification filtering rules. For the unloaded
 * region (turns before loadedStartIndex), we **assume all turns are visible**
 * (1:1 mapping).
 *
 * **Derivation**:
 * - visibleLoadedStartIndex = rawLoadedStartIndex (unloaded region mapped as-is)
 * - visibleTotalTurnCount = max(rawTotalTurnCount - hiddenCountInLoaded, visibleLoadedEndIndex)
 * - visibleLoadedEndIndex = visibleLoadedStartIndex + visibleTurns.length
 *
 * **Impact scope**:
 * - Only affects scrollbar total height estimation accuracy (slightly overestimated
 *   when the unloaded region contains hidden turns; converges as loadMore proceeds)
 * - Does NOT affect: loaded region rendering correctness, anchor restoration,
 *   loadMore triggering (driven by authoritative hasMore flag)
 *
 * **Invariant guaranteed**: totalTurnCount >= loadedEndIndex
 *
 * @remarks
 * ## Invariants
 * - totalTurnCount >= loadedEndIndex (guaranteed by Math.max clamp)
 * - loadedEndIndex === loadedStartIndex + turns.length
 * - turns.every(t => !isHidden(t))
 *
 * @param raw - Raw session-scope window
 * @param isHidden - Predicate to determine if a turn should be hidden (must be idempotent, side-effect free)
 */
export function projectVisibleWindow(
  raw: RawTurnWindow,
  isHidden: (turn: ChatTurnData) => boolean,
): VisibleTurnWindow {
  const { turns, loadedStartIndex, totalTurnCount } = raw;

  // Fast path: no hidden turns → return original reference
  let hiddenCount = 0;
  for (const turn of turns) {
    if (isHidden(turn)) hiddenCount++;
  }

  if (hiddenCount === 0) {
    const loadedEndIndex = loadedStartIndex + turns.length;
    return {
      turns,
      loadedStartIndex,
      loadedEndIndex,
      totalTurnCount: Math.max(totalTurnCount, loadedEndIndex),
    };
  }

  const visibleTurns = turns.filter(t => !isHidden(t));
  const loadedEndIndex = loadedStartIndex + visibleTurns.length;
  const adjustedTotal = Math.max(totalTurnCount - hiddenCount, loadedEndIndex);

  return {
    turns: visibleTurns,
    loadedStartIndex,
    loadedEndIndex,
    totalTurnCount: Math.max(0, adjustedTotal),
  };
}
