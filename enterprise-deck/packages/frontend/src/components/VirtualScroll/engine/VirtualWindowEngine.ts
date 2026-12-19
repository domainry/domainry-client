import {
  calcWindowFromAnchor,
  calcWindowFromScrollTop,
  clampAnchorToCount,
  DEFAULT_ITEM_HEIGHT,
  ITEM_GAP,
  isAtBottomByValues,
  type RuntimeAnchor,
  resolveWindowShiftPolicy,
  upperBound,
  type VirtualScrollDirection,
  type WindowState,
} from './virtualWindowCore';

// --- Public types ---

export interface Snapshot {
  windowStart: number;
  windowEnd: number;
  totalHeight: number;
}

export interface ViewSnapshot {
  measuredHeights: Map<string, number>;
  position: SavedViewportPosition;
}

export type SavedViewportPosition =
  | {
      kind: 'anchor';
      turnKey: string;
      globalIndex: number;
      offsetFromTop: number;
    }
  | { kind: 'bottom' };

interface SnapshotViewport {
  scrollTop: number;
  viewportHeight: number;
  scrollMargin: number;
}

interface ScrollCommandBase {
  offsetTop?: number;
  guardFrames: number;
}

export interface AbsoluteScrollCommand extends ScrollCommandBase {
  kind: 'absolute';
  scrollTop: number;
  reason: 'bottom-stick' | 'jump';
}

export interface DeltaScrollCommand extends ScrollCommandBase {
  kind: 'delta';
  deltaScrollTop: number;
  reason: 'height-compensate' | 'structure-compensate';
}

export type ScrollCommand = AbsoluteScrollCommand | DeltaScrollCommand;

export interface LocateIndexOptions {
  offset?: number;
}

/**
 * Options for toScrollIntent conversion.
 */
interface ScrollIntentOptions {
  /** Whether to synthesize a jump command when no explicit command exists (switchView) */
  allowSynthetic?: boolean;
}

/**
 * Returned directly from mutating engine methods. The coordinator owns
 * the delivery and commit lifecycle for this intent.
 */
export interface ScrollIntent {
  command: ScrollCommand;
  /** Current total height for spacer sync */
  totalHeight: number;
}

interface SetItemHeightsOptions {
  compensate?: boolean;
}

export interface StructureChangeFact {
  structureChanged: boolean;
  isPinnedToBottom: boolean;
  anchorPreserved: boolean;
  anchorDelta: number;
  totalHeight: number;
  bottomScrollTop: number;
}

export type RestoreResolution =
  | { kind: 'restored'; intent: ScrollIntent | null }
  | { kind: 'deferred'; snapshot: ViewSnapshot; anchorTurnKey: string; anchorGlobalIndex: number }
  | { kind: 'bottom'; intent: ScrollIntent | null };

// --- Engine ---

export class VirtualWindowEngine {
  // Internal state
  private sums: number[];
  private heights: Map<string, number>;
  private anchor: RuntimeAnchor;
  private window: WindowState;
  private totalCount: number;
  private keys: string[];
  private defaultHeight: number;
  private itemGap: number;
  private viewportHeight: number;
  private scrollMargin: number;
  private bottomMargin: number;
  /**
   * Height of any DOM placed after the items spacer that still scrolls inside
   * the same scroller (e.g. trailingContent + tail spacer). Must be included
   * in bottom-distance math; otherwise the engine reports "at bottom" while
   * the real DOM still has trailingHeight worth of scrollable content below.
   */
  private trailingHeight: number;
  private snapshotRef: Snapshot;

  // Sparse window support
  private loadedStartIndex: number;
  private loadedEndIndex: number;

  constructor(defaultHeight: number = DEFAULT_ITEM_HEIGHT, itemGap: number = ITEM_GAP) {
    this.sums = [0];
    this.heights = new Map();
    this.anchor = { type: 'bottom' };
    this.window = { start: 0, end: 0 };
    this.totalCount = 0;
    this.keys = [];
    this.defaultHeight = defaultHeight;
    this.itemGap = itemGap;
    this.viewportHeight = 0;
    this.scrollMargin = 0;
    this.bottomMargin = 0;
    this.trailingHeight = 0;
    this.loadedStartIndex = 0;
    this.loadedEndIndex = 0;
    this.snapshotRef = this.buildSnapshot();
  }

  // === Input methods ===

  setItems(
    totalCount: number,
    keys: string[],
    loadedStart = 0,
    loadedEnd = totalCount,
  ): StructureChangeFact {
    // Idempotency: skip _recalcWindowAndScroll when structure hasn't changed.
    const structureChanged =
      totalCount !== this.totalCount ||
      loadedStart !== this.loadedStartIndex ||
      loadedEnd !== this.loadedEndIndex;

    // Capture pre-rebuild anchor state for element anchor delta compensation.
    let oldAnchorSum = 0;
    let anchorKey: string | null = null;
    let anchorPreserved = false;
    if (this.anchor.type === 'element') {
      oldAnchorSum = this.sums[Math.min(this.anchor.index, this.totalCount)] ?? 0;
      const localIdx = this.anchor.index - this.loadedStartIndex;
      if (localIdx >= 0 && localIdx < this.keys.length) {
        anchorKey = this.keys[localIdx];
      }
    }

    this.totalCount = totalCount;
    this.keys = keys;
    this.loadedStartIndex = loadedStart;
    this.loadedEndIndex = loadedEnd;

    // Atomic: rebuild sums + recalc window in one pass
    this.rebuildPrefixSums();

    // Re-map anchor to the same item in the new key list (handles prepend shift).
    if (anchorKey !== null && this.anchor.type === 'element') {
      const newLocalIdx = keys.indexOf(anchorKey);
      if (newLocalIdx !== -1) {
        anchorPreserved = true;
        this.anchor = {
          type: 'element',
          index: loadedStart + newLocalIdx,
          offset: this.anchor.offset,
        };
      } else {
        this.anchor = preserveElementAnchorWithinLoadedRange(
          this.anchor,
          totalCount,
          loadedStart,
          loadedEnd,
        );
      }
    }
    this.anchor = clampAnchorToCount(this.anchor, totalCount);

    if (structureChanged) {
      this.window = calcWindowFromAnchor({
        anchor: this.anchor,
        viewportHeight: this.viewportHeight,
        prefixSums: this.sums,
        totalCount: this.totalCount,
      });
    }

    const newAnchorSum =
      this.anchor.type === 'element' ? (this.sums[Math.min(this.anchor.index, this.totalCount)] ?? 0) : 0;
    const anchorDelta = this.anchor.type === 'element' ? newAnchorSum - oldAnchorSum : 0;
    const fact: StructureChangeFact = {
      structureChanged,
      isPinnedToBottom: this.anchor.type === 'bottom',
      anchorPreserved,
      anchorDelta,
      totalHeight: this.sums[this.totalCount] ?? 0,
      bottomScrollTop: this.computeBottomScrollTop(),
    };

    this.emitIfChanged();
    return fact;
  }

  setItemHeight(key: string, height: number, options?: SetItemHeightsOptions): ScrollIntent | null {
    const rounded = Math.round(height);
    if (rounded <= 0 || this.heights.get(key) === rounded) return null;

    // Capture anchor's prefix sum BEFORE rebuild for element-anchor compensation.
    const anchorIdx = this.anchor.type === 'element' ? this.anchor.index : -1;
    const oldAnchorSum = anchorIdx >= 0 ? (this.sums[anchorIdx] ?? 0) : 0;

    this.heights.set(key, rounded);
    this.rebuildPrefixSums();
    this.expandWindowToCoverAnchorViewport();

    // Keep existing rows mounted, but add rows when a collapsed item makes the
    // current window too short to cover the anchored viewport.
    const intent =
      options?.compensate === false ? null : this._compensateHeightChange(anchorIdx, oldAnchorSum);
    this.emitIfChanged();
    return intent;
  }

  setItemHeights(
    entries: Array<{ key: string; height: number }>,
    options?: SetItemHeightsOptions,
  ): ScrollIntent | null {
    // Capture anchor's prefix sum BEFORE any mutation for element-anchor compensation.
    const anchorIdx = this.anchor.type === 'element' ? this.anchor.index : -1;
    const oldAnchorSum = anchorIdx >= 0 ? (this.sums[anchorIdx] ?? 0) : 0;

    let changed = false;
    for (const { key, height } of entries) {
      const rounded = Math.round(height);
      if (rounded <= 0 || this.heights.get(key) === rounded) continue;
      this.heights.set(key, rounded);
      changed = true;
    }
    if (!changed) return null;

    this.rebuildPrefixSums();
    this.expandWindowToCoverAnchorViewport();
    const intent =
      options?.compensate === false ? null : this._compensateHeightChange(anchorIdx, oldAnchorSum);
    this.emitIfChanged();
    return intent;
  }

  setViewport(viewportHeight: number, scrollMargin: number, bottomMargin: number): void {
    this.viewportHeight = viewportHeight;
    this.scrollMargin = scrollMargin;
    this.bottomMargin = bottomMargin;
  }

  /**
   * Set the height of any DOM placed after the items spacer that scrolls inside
   * the same scroller (e.g. trailingContent + tail spacer). Returns a scroll
   * intent only when the engine is currently pinned to bottom and the bottom
   * target moved as a result of the change.
   */
  setTrailingHeight(height: number): ScrollIntent | null {
    const rounded = Math.max(0, Math.round(height));
    if (this.trailingHeight === rounded) return null;
    const oldHeight = this.trailingHeight;
    this.trailingHeight = rounded;

    // Only emit a scroll intent when we are pinned to bottom — element anchors
    // don't need compensation because trailing area lives below the anchor.
    if (this.anchor.type !== 'bottom') return null;
    if (oldHeight === rounded) return null;

    const st = Math.max(
      0,
      this.sums[this.totalCount] +
        this.scrollMargin +
        this.bottomMargin +
        this.trailingHeight -
        this.viewportHeight,
    );
    return this.toScrollIntent({
      kind: 'absolute',
      scrollTop: st,
      guardFrames: 2,
      reason: 'bottom-stick',
    });
  }

  getTrailingHeight(): number {
    return this.trailingHeight;
  }

  isPinnedToBottom(): boolean {
    return this.anchor.type === 'bottom';
  }

  handleScroll(
    scrollTop: number,
    viewportHeight: number,
    scrollMargin: number,
    direction: VirtualScrollDirection = 'none',
  ): void {
    const visibleRange = this.updateScrollAnchor(scrollTop, viewportHeight, scrollMargin);
    const windowShift = resolveWindowShiftPolicy({
      visibleStart: visibleRange.start,
      visibleEnd: visibleRange.end,
      window: this.window,
      totalCount: this.totalCount,
    });
    if (windowShift.kind === 'keep') {
      return;
    }

    this.commitWindow(this.estimateWindowFromCurrentAnchor(direction));
  }

  updateScrollAnchor(
    scrollTop: number,
    viewportHeight: number,
    scrollMargin: number,
  ): WindowState {
    this.viewportHeight = viewportHeight;
    this.scrollMargin = scrollMargin;

    const count = this.totalCount;
    if (count === 0 || this.sums.length <= count) return { start: 0, end: 0 };

    this.updateAnchorFromViewport({ scrollTop, viewportHeight, scrollMargin });
    return this.getVisibleRangeForScrollTop(scrollTop, viewportHeight);
  }

  shouldShiftWindowForVisibleRange(visibleRange: WindowState): boolean {
    return (
      resolveWindowShiftPolicy({
        visibleStart: visibleRange.start,
        visibleEnd: visibleRange.end,
        window: this.window,
        totalCount: this.totalCount,
      }).kind === 'shift'
    );
  }

  estimateWindowFromCurrentAnchor(direction: VirtualScrollDirection = 'none'): WindowState {
    return calcWindowFromAnchor({
      anchor: this.anchor,
      viewportHeight: this.viewportHeight,
      prefixSums: this.sums,
      totalCount: this.totalCount,
      direction,
    });
  }

  commitWindow(window: WindowState): void {
    if (this.window.start === window.start && this.window.end === window.end) return;
    this.window = window;
    this.emitIfChanged();
  }

  handleViewportMetricsChanged(params: {
    scrollTop: number;
    viewportHeight: number;
    scrollMargin: number;
    bottomMargin: number;
  }): ScrollIntent | null {
    const { scrollTop, viewportHeight, scrollMargin, bottomMargin } = params;
    const wasPinnedToBottom = this.anchor.type === 'bottom';

    this.viewportHeight = viewportHeight;
    this.scrollMargin = scrollMargin;
    this.bottomMargin = bottomMargin;

    if (this.totalCount === 0 || this.sums.length <= this.totalCount) {
      this.emitIfChanged();
      return null;
    }

    if (wasPinnedToBottom) {
      this.anchor = { type: 'bottom' };
    } else {
      this.updateAnchorFromViewport({ scrollTop, viewportHeight, scrollMargin });
    }

    const intent = this._recalcWindowAndScroll('viewportMetricsChanged');
    this.emitIfChanged();
    return wasPinnedToBottom ? intent : null;
  }

  scrollToBottom(): ScrollIntent | null {
    this.anchor = { type: 'bottom' };
    const intent = this._recalcWindowAndScroll('scrollToBottom');
    this.emitIfChanged();
    return intent;
  }

  resolveIndexLocateWindow(
    index: number,
    offsetOrOptions: number | LocateIndexOptions = 0,
  ): WindowState | null {
    if (index < 0 || index >= this.totalCount) return null;

    const { offset } = normalizeLocateIndexOptions(offsetOrOptions);
    return calcWindowFromAnchor({
      anchor: { type: 'element', index, offset: -offset },
      viewportHeight: this.viewportHeight,
      prefixSums: this.sums,
      totalCount: this.totalCount,
    });
  }

  resolveIndexLocateIntent(
    index: number,
    offsetOrOptions: number | LocateIndexOptions = 0,
  ): ScrollIntent | null {
    if (index < 0 || index >= this.totalCount) return null;

    const { offset } = normalizeLocateIndexOptions(offsetOrOptions);
    const anchorOffset = -offset;
    this.anchor = { type: 'element', index, offset: anchorOffset };
    const intent = this._recalcWindowAndScroll('locateIndex');
    this.emitIfChanged();
    return intent;
  }

  saveSnapshot(position: SavedViewportPosition = { kind: 'bottom' }): ViewSnapshot {
    return {
      measuredHeights: new Map(this.heights),
      position,
    };
  }

  captureCommittedSnapshot(): ViewSnapshot {
    if (this.anchor.type === 'bottom') {
      return this.saveSnapshot();
    }

    const localIndex = this.anchor.index - this.loadedStartIndex;
    const turnKey = this.keys[localIndex];
    const offsetFromTop = -this.anchor.offset;
    if (!turnKey || !Number.isFinite(offsetFromTop)) {
      return this.saveSnapshot();
    }

    return this.saveSnapshot({
      kind: 'anchor',
      turnKey,
      globalIndex: this.anchor.index,
      offsetFromTop,
    });
  }

  restoreSnapshot(snapshot: ViewSnapshot): RestoreResolution {
    this.heights = new Map(snapshot.measuredHeights);
    this.rebuildPrefixSums();
    const resolution = this._tryApplySnapshotAnchor(snapshot);
    if (resolution) {
      this.emitIfChanged();
      return resolution;
    }
    const intent = this._recalcWindowAndScroll('restoreSnapshot');
    this.emitIfChanged();
    return { kind: snapshot.position.kind === 'bottom' ? 'bottom' : 'restored', intent };
  }

  resolveRestoredAnchorIntent(): ScrollIntent | null {
    const intent = this._recalcWindowAndScroll('restoreSnapshot');
    this.emitIfChanged();
    return intent;
  }

  /**
   * Atomic view switch: updates items + viewport + positions in one pass.
   * Replaces the multi-step setViewport -> setItems -> scrollToBottom/restoreSnapshot sequence.
   * Only emits one notification at the end.
   */
  switchView(params: {
    totalCount: number;
    keys: string[];
    loadedStart?: number;
    loadedEnd?: number;
    viewportHeight: number;
    scrollMargin: number;
    bottomMargin: number;
    trailingHeight?: number;
    snapshot?: ViewSnapshot | null;
  }): RestoreResolution {
    const {
      totalCount,
      keys,
      loadedStart = 0,
      loadedEnd = totalCount,
      viewportHeight,
      scrollMargin,
      bottomMargin,
      trailingHeight,
      snapshot = null,
    } = params;

    // 1. Update viewport (no notify)
    this.viewportHeight = viewportHeight;
    this.scrollMargin = scrollMargin;
    this.bottomMargin = bottomMargin;
    if (trailingHeight !== undefined) {
      this.trailingHeight = Math.max(0, Math.round(trailingHeight));
    }

    // 2. Update items (no notify)
    this.totalCount = totalCount;
    this.keys = keys;
    this.loadedStartIndex = loadedStart;
    this.loadedEndIndex = loadedEnd;

    // 3. Position: restore snapshot or scroll to bottom
    let deferred: RestoreResolution | null = null;
    if (snapshot) {
      this.heights = new Map(snapshot.measuredHeights);
      this.rebuildPrefixSums();
      deferred = this._tryApplySnapshotAnchor(snapshot);
    } else {
      this.rebuildPrefixSums();
      this.anchor = { type: 'bottom' };
    }

    if (deferred) {
      this.emitIfChanged();
      return deferred;
    }

    const intent = this._recalcWindowAndScroll('switchView');

    // 4. Single notify
    this.emitIfChanged();
    return {
      kind: snapshot?.position.kind === 'anchor' ? 'restored' : 'bottom',
      intent,
    };
  }

  /**
   * Returns the pixel distance between the current viewport top (anchor position)
   * and the top of the loaded data range. Used for prefetch triggering.
   */
  getPixelDistanceToLoadedStart(): number {
    if (this.anchor.type === 'bottom') {
      const loadedEndSum = this.sums[this.loadedEndIndex] ?? 0;
      const loadedStartSum = this.sums[this.loadedStartIndex] ?? 0;
      return loadedEndSum - loadedStartSum;
    }
    const anchorSum = this.sums[Math.min(this.anchor.index, this.totalCount)] ?? 0;
    const loadedStartSum = this.sums[this.loadedStartIndex] ?? 0;
    return anchorSum - loadedStartSum;
  }

  getViewportHeight(): number {
    return this.viewportHeight;
  }

  /**
   * Get the cached height for a given item key, or null if not measured.
   */
  getItemHeight(key: string): number | null {
    return this.heights.get(key) ?? null;
  }

  /**
   * Returns true when a measured batch would change the height cache.
   */
  wouldChangeItemHeights(entries: Array<{ key: string; height: number }>): boolean {
    return entries.some(({ key, height }) => {
      const rounded = Math.round(height);
      return rounded > 0 && this.heights.get(key) !== rounded;
    });
  }

  /**
   * Get the current anchor state.
   */
  getAnchor(): RuntimeAnchor {
    return this.anchor;
  }

  /**
   * Get the global index for a given item key, or -1 if not found.
   */
  getItemIndex(key: string): number {
    const localIdx = this.keys.indexOf(key);
    if (localIdx === -1) return -1;
    return this.loadedStartIndex + localIdx;
  }

  // === Output ===

  getSnapshot(): Snapshot {
    return this.snapshotRef;
  }

  /**
   * Compute the pixel offset for the content wrapper transform.
   * This is the prefix sum at the given window start index.
   */
  computeOffsetTop(windowStart: number): number {
    return this.sums[Math.min(windowStart, this.totalCount)] ?? 0;
  }

  estimateWindowForScrollTop(
    scrollTop: number,
    direction: VirtualScrollDirection = 'none',
  ): WindowState {
    const virtualScrollTop = Math.max(0, scrollTop - this.scrollMargin);
    return calcWindowFromScrollTop(
      virtualScrollTop,
      this.viewportHeight,
      this.sums,
      this.totalCount,
      direction,
    );
  }

  getVisibleRangeForScrollTop(scrollTop: number, viewportHeight = this.viewportHeight): WindowState {
    if (this.totalCount === 0 || this.sums.length <= this.totalCount) {
      return { start: 0, end: 0 };
    }
    const virtualScrollTop = Math.max(0, scrollTop - this.scrollMargin);
    return {
      start: upperBound(this.sums, virtualScrollTop),
      end: upperBound(this.sums, virtualScrollTop + viewportHeight),
    };
  }

  /**
   * Get the current total height (sum of all items).
   * Used by the coordinator for spacer height sync.
   */
  getTotalHeight(): number {
    return this.sums[this.totalCount] ?? 0;
  }

  // === Private ===

  private updateAnchorFromViewport({
    scrollTop,
    viewportHeight,
    scrollMargin,
  }: SnapshotViewport): void {
    this.viewportHeight = viewportHeight;
    this.scrollMargin = scrollMargin;

    const count = this.totalCount;
    if (count === 0 || this.sums.length <= count) return;

    if (
      isAtBottomByValues(
        scrollTop,
        viewportHeight,
        scrollMargin,
        this.sums,
        count,
        this.bottomMargin,
        this.trailingHeight,
      )
    ) {
      this.anchor = { type: 'bottom' };
      return;
    }

    const virtualST = scrollTop - scrollMargin;
    const firstVisible = upperBound(this.sums, virtualST);
    const anchorIndex = Math.max(0, Math.min(firstVisible, count - 1));
    this.anchor = {
      type: 'element',
      index: anchorIndex,
      offset: virtualST - this.sums[anchorIndex],
    };
  }

  private _tryApplySnapshotAnchor(snapshot: ViewSnapshot): RestoreResolution | null {
    if (snapshot.position.kind === 'bottom') {
      this.anchor = { type: 'bottom' };
      return null;
    }

    const { turnKey, globalIndex, offsetFromTop } = snapshot.position;
    const resolvedIndex = this.resolveSnapshotAnchorIndex(turnKey, globalIndex);
    if (resolvedIndex === null) {
      if (globalIndex < 0 || globalIndex >= this.totalCount) {
        this.anchor = { type: 'bottom' };
        return { kind: 'bottom', intent: null };
      }
      this.anchor = {
        type: 'element',
        index: Math.max(0, Math.min(globalIndex, Math.max(0, this.totalCount - 1))),
        offset: -offsetFromTop,
      };
      return {
        kind: 'deferred',
        snapshot,
        anchorTurnKey: turnKey,
        anchorGlobalIndex: globalIndex,
      };
    }

    this.anchor = {
      type: 'element',
      index: resolvedIndex,
      offset: -offsetFromTop,
    };
    return null;
  }

  private resolveSnapshotAnchorIndex(turnKey: string, globalIndex: number): number | null {
    const localIndex = globalIndex - this.loadedStartIndex;
    if (this.keys[localIndex] === turnKey) {
      return globalIndex;
    }

    const driftedLocalIndex = this.keys.indexOf(turnKey);
    if (driftedLocalIndex !== -1) {
      return this.loadedStartIndex + driftedLocalIndex;
    }

    return null;
  }

  /**
   * Compensate scrollTop after item height changes so the visual position stays stable.
   */
  private _compensateHeightChange(anchorIdx: number, oldAnchorSum: number): ScrollIntent | null {
    if (this.anchor.type === 'bottom') {
      const st = this.computeBottomScrollTop();
      return this.toScrollIntent({
        kind: 'absolute',
        scrollTop: st,
        guardFrames: 2,
        reason: 'bottom-stick',
      });
    } else if (anchorIdx >= 0) {
      const newAnchorSum = this.sums[Math.min(anchorIdx, this.totalCount)] ?? 0;
      const delta = newAnchorSum - oldAnchorSum;
      let command: ScrollCommand | null = null;
      if (delta !== 0) {
        command = {
          kind: 'delta',
          deltaScrollTop: delta,
          guardFrames: 1,
          reason: 'height-compensate',
        };
      }
      this.normalizeElementAnchor();
      return this.toScrollIntent(command);
    }
    return null;
  }

  /**
   * @param oldAnchorSum - pre-rebuild prefixSums value at the anchor index.
   */
  private _recalcWindowAndScroll(
    source: string,
    overridePrefixSum?: number,
    overrideScrollTop?: number,
  ): ScrollIntent | null {
    this.window = calcWindowFromAnchor({
      anchor: this.anchor,
      viewportHeight: this.viewportHeight,
      prefixSums: this.sums,
      totalCount: this.totalCount,
    });

    const explicitJumpSource =
      source === 'scrollToBottom' ||
      source === 'locateIndex' ||
      source === 'restoreSnapshot' ||
      source === 'switchView';

    let command: ScrollCommand | null = null;
    if (this.anchor.type === 'bottom') {
      const st = this.computeBottomScrollTop();
      command = {
        kind: 'absolute',
        scrollTop: st,
        guardFrames: 2,
        reason: 'bottom-stick',
      };
    } else {
      const anchorSum = overridePrefixSum ?? this.sums[this.anchor.index];
      const st = overrideScrollTop ?? Math.max(0, anchorSum + this.anchor.offset + this.scrollMargin);
      command = { kind: 'absolute', scrollTop: st, guardFrames: 2, reason: 'jump' };
    }

    return this.toScrollIntent(command, { allowSynthetic: explicitJumpSource });
  }

  private rebuildPrefixSums(): void {
    const count = this.totalCount;
    const loadedStart = this.loadedStartIndex;
    const loadedEnd = this.loadedEndIndex;
    const keys = this.keys;
    const heights = this.heights;
    const defH = this.defaultHeight;
    const itemGap = this.itemGap;

    const sums = new Array<number>(count + 1);
    sums[0] = 0;
    for (let i = 0; i < count; i++) {
      let h: number;
      if (i >= loadedStart && i < loadedEnd) {
        const localIdx = i - loadedStart;
        h = heights.get(keys[localIdx]) ?? defH;
      } else {
        h = defH;
      }
      sums[i + 1] = sums[i] + h + itemGap;
    }
    this.sums = sums;
  }

  private expandWindowToCoverAnchorViewport(): void {
    const requiredWindow = calcWindowFromAnchor({
      anchor: this.anchor,
      viewportHeight: this.viewportHeight,
      prefixSums: this.sums,
      totalCount: this.totalCount,
    });
    this.window = {
      start: Math.min(this.window.start, requiredWindow.start),
      end: Math.max(this.window.end, requiredWindow.end),
    };
  }

  private buildSnapshot(): Snapshot {
    const start = this.window.start;
    const end = this.window.end;
    const totalHeight = this.sums[this.totalCount] ?? 0;
    return { windowStart: start, windowEnd: end, totalHeight };
  }

  private normalizeElementAnchor(): void {
    if (this.anchor.type !== 'element' || this.totalCount <= 0) {
      return;
    }

    const absolutePosition = (this.sums[this.anchor.index] ?? 0) + this.anchor.offset;
    const maxPosition = Math.max(0, (this.sums[this.totalCount] ?? 0) - 1);
    const clampedPosition = Math.max(0, Math.min(absolutePosition, maxPosition));
    const normalizedIndex = Math.min(upperBound(this.sums, clampedPosition), this.totalCount - 1);

    this.anchor = {
      type: 'element',
      index: normalizedIndex,
      offset: clampedPosition - (this.sums[normalizedIndex] ?? 0),
    };
  }

  private computeBottomScrollTop(): number {
    return Math.max(
      0,
      this.sums[this.totalCount] +
        this.scrollMargin +
        this.bottomMargin +
        this.trailingHeight -
        this.viewportHeight,
    );
  }

  private emitIfChanged(): void {
    const next = this.buildSnapshot();
    const prev = this.snapshotRef;

    if (
      prev.windowStart === next.windowStart &&
      prev.windowEnd === next.windowEnd &&
      prev.totalHeight === next.totalHeight
    ) {
      return;
    }

    this.snapshotRef = next;
  }

  private toScrollIntent(
    command: ScrollCommand | null,
    options?: ScrollIntentOptions,
  ): ScrollIntent | null {
    const totalHeight = this.sums[this.totalCount] ?? 0;
    const { allowSynthetic = false } = options ?? {};

    if (command) {
      return { command, totalHeight };
    }

    if (!allowSynthetic) {
      return null;
    }

    const syntheticCommand: AbsoluteScrollCommand = {
      kind: 'absolute',
      scrollTop: this.anchor.type === 'bottom'
        ? Math.max(
            0,
            totalHeight +
              this.scrollMargin +
              this.bottomMargin +
              this.trailingHeight -
              this.viewportHeight,
          )
        : Math.max(0, this.sums[this.anchor.index] + this.anchor.offset + this.scrollMargin),
      guardFrames: 2,
      reason: 'jump',
    };
    return { command: syntheticCommand, totalHeight };
  }
}

function preserveElementAnchorWithinLoadedRange(
  anchor: Extract<RuntimeAnchor, { type: 'element' }>,
  totalCount: number,
  loadedStart: number,
  loadedEnd: number,
): RuntimeAnchor {
  if (totalCount <= 0) return { type: 'bottom' };
  if (loadedEnd > loadedStart) {
    return {
      type: 'element',
      index: Math.max(loadedStart, Math.min(anchor.index, loadedEnd - 1)),
      offset: anchor.offset,
    };
  }
  return {
    type: 'element',
    index: Math.max(0, Math.min(anchor.index, totalCount - 1)),
    offset: anchor.offset,
  };
}

function normalizeLocateIndexOptions(input: number | LocateIndexOptions): Required<LocateIndexOptions> {
  if (typeof input === 'number') {
    return { offset: input };
  }
  return {
    offset: input.offset ?? 0,
  };
}
