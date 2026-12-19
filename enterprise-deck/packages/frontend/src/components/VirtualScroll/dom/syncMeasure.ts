import type { VirtualWindowEngine } from '../engine/VirtualWindowEngine';

export interface MeasureCorrection {
  /** All items whose measured height differs from engine cache */
  entries: Array<{ key: string; height: number }>;
}

/**
 * Synchronously measures rendered items in the content wrapper and compares
 * against the engine's cached heights. Returns a correction to apply in the
 * same frame as the commit, eliminating the visual jump between Frame 1
 * (cached-height-based scrollTop) and Frame 2 (RO-measured correction).
 *
 * Only call this for 'jump' commits (session switch / jumpToTurn).
 */
export function syncMeasureVisibleItems(
  contentWrapper: HTMLElement,
  engine: VirtualWindowEngine,
  _anchorIndex: number,
): MeasureCorrection {
  const entries: Array<{ key: string; height: number }> = [];

  const children = contentWrapper.children;
  for (let i = 0; i < children.length; i++) {
    const el = children[i] as HTMLElement;
    const key = el.getAttribute('data-turn-key');
    if (!key) continue;

    const measuredHeight = el.offsetHeight;
    const cachedHeight = engine.getItemHeight(key);

    if (cachedHeight === null || measuredHeight !== cachedHeight) {
      entries.push({ key, height: measuredHeight });
    }
  }

  return { entries };
}
