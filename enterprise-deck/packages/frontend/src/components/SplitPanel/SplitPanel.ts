// SplitPanel — 多面板拖拽布局引擎
// 状态用 mobx observable，View 层直接 observer 读取，不需要手动同步。

import { makeAutoObservable } from 'mobx';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type PaneUnit = 'px' | 'ratio';

export type PaneConfig<K extends string = string> = {
  key: K;
  unit: PaneUnit;
  /** px 面板为像素值，ratio 面板为比例权重 */
  size: number;
  min: number;
  max?: number;
  /** 初始是否可见，默认 true */
  visible?: boolean;
  /**
   * Stack 模式下作为"抽屉/覆盖层"渲染，不占据 stack 流式空间。
   * 典型用法：sidebar 在窄屏改 drawer，不挤压 main / detail。
   */
  stackOverlay?: boolean;
};

export type SplitMode = 'split' | 'stack';

export type PaneLayout<K extends string = string> = {
  key: K;
  left: number;
  width: number;
};

export type ResizeResult<K extends string = string> = Record<K, { value: number; unit: PaneUnit }>;

export type SplitPanelOptions<K extends string = string> = {
  panes: readonly PaneConfig<K>[];
  onResizeEnd?: (sizes: ResizeResult<K>) => void;
};

// ---------------------------------------------------------------------------
// Internal types
// ---------------------------------------------------------------------------

type PaneState = {
  key: string;
  unit: PaneUnit;
  size: number;
  min: number;
  max: number;
  visible: boolean;
  stackOverlay: boolean;
};

type DragState = {
  sashIndex: number;
  rightIndex: number;
  startWidths: [number, number];
  accumDelta: number;
};

type RatioEntry = { pane: PaneState; idx: number };

// ---------------------------------------------------------------------------
// SplitPanel
// ---------------------------------------------------------------------------

function normalizePanes(configs: readonly PaneConfig[]): PaneState[] {
  return configs.map(p => ({
    key: p.key,
    unit: p.unit,
    size: p.size,
    min: p.min,
    max: p.max ?? Infinity,
    visible: p.visible ?? true,
    stackOverlay: p.stackOverlay ?? false,
  }));
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}

class SplitPanel<K extends string = string> {
  panes: PaneState[];
  totalSize = 0;
  cachedLayout: PaneLayout<K>[] = [];
  dragging = false;
  /** setVisible 触发显隐动画期间为 true，View 层据此开启 transition */
  animating = false;
  /**
   * 'split' (default): 经典像素/ratio 多栏布局，sash 可拖拽。
   * 'stack': 窄屏单列堆叠，`activeStackPane` 决定可见的主面板，
   *          `stackOverlay` 面板作为抽屉覆盖在主面板之上。
   */
  mode: SplitMode = 'split';
  /** Stack 模式下当前置顶的主面板 key（非 overlay）。 */
  private _activeStackPane: K | null = null;
  /** Stack 模式下抽屉是否打开（针对 stackOverlay = true 的面板）。 */
  drawerOpen = false;
  private drag: DragState = { sashIndex: -1, rightIndex: -1, startWidths: [0, 0], accumDelta: 0 };
  private animateTimer: ReturnType<typeof setTimeout> | null = null;
  private onResizeEnd?: (sizes: ResizeResult<K>) => void;

  constructor(options: SplitPanelOptions<K>) {
    this.panes = normalizePanes(options.panes);
    this.cachedLayout = this.panes.map(p => ({ key: p.key as K, left: 0, width: 0 }));
    this.onResizeEnd = options.onResizeEnd;
    // First non-overlay visible pane is the initial stack focus.
    const firstMain = this.panes.find(p => !p.stackOverlay);
    if (firstMain) this._activeStackPane = firstMain.key as K;
    makeAutoObservable<SplitPanel<K>, 'drag' | 'animateTimer' | 'onResizeEnd'>(this, {
      drag: false,
      animateTimer: false,
      onResizeEnd: false,
    });
  }

  // -- Mode / stack API -----------------------------------------------------

  setMode(mode: SplitMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    if (mode === 'stack') {
      // Entering stack: close any overlay drawer; ensure focused pane is a main one.
      this.drawerOpen = false;
      const focus = this.panes.find(
        p => p.key === this._activeStackPane && !p.stackOverlay && p.visible,
      );
      if (!focus) {
        const fallback = this.panes.find(p => !p.stackOverlay && p.visible);
        this._activeStackPane = (fallback?.key as K) ?? this._activeStackPane;
      }
    }
    // Re-emit layout so View transitions cleanly.
    this.animating = true;
    if (this.animateTimer) clearTimeout(this.animateTimer);
    this.animateTimer = setTimeout(() => {
      this.animating = false;
    }, 200);
    this.distributeAndCache();
  }

  get activeStackPane(): K | null {
    return this._activeStackPane;
  }

  setActiveStackPane(key: K): void {
    const pane = this.find(key);
    if (pane.stackOverlay) {
      // Overlay panes don't take focus; treat as drawer open.
      this.drawerOpen = true;
      return;
    }
    this._activeStackPane = key;
  }

  openDrawer(): void {
    this.drawerOpen = true;
  }

  closeDrawer(): void {
    this.drawerOpen = false;
  }

  toggleDrawer(): void {
    this.drawerOpen = !this.drawerOpen;
  }

  // -- Public API -----------------------------------------------------------

  setVisible(key: K, visible: boolean): void {
    const pane = this.find(key);
    if (pane.visible === visible) return;
    pane.visible = visible;
    this.distributeAndCache();

    this.animating = true;
    if (this.animateTimer) clearTimeout(this.animateTimer);
    this.animateTimer = setTimeout(() => {
      this.animating = false;
    }, 200);
  }

  isVisible(key: K): boolean {
    return this.find(key).visible;
  }

  resize(key: K, value: number): void {
    this.find(key).size = value;
    this.distributeAndCache();
  }

  setMin(key: K, value: number): void {
    const pane = this.find(key);
    const nextMin = Math.max(0, value);
    if (pane.min === nextMin) return;
    pane.min = nextMin;
    if (pane.max < nextMin) {
      pane.max = nextMin;
    }
    this.distributeAndCache();
  }

  get minimumTotalSize(): number {
    return this.panes.reduce((total, pane) => {
      if (!pane.visible) return total;
      if (pane.unit === 'px') {
        return total + clamp(pane.size, pane.min, pane.max);
      }
      return total + pane.min;
    }, 0);
  }

  layout(totalSize: number): void {
    if (totalSize > 0) this.totalSize = totalSize;
    if (this.mode === 'stack') {
      // Stack 模式由 View 自行决定单列宽度，引擎不再按 sash 分配；
      // 但仍清零 cachedLayout 以避免遗留宽度被误读。
      for (const entry of this.cachedLayout) {
        entry.left = 0;
        entry.width = this.totalSize;
      }
      return;
    }
    if (this.dragging) {
      this.scaleLayout(this.totalSize);
      return;
    }
    this.distributeAndCache();
  }

  get sashes(): { left: number; index: number }[] {
    // Stack 模式没有 sash。
    if (this.mode === 'stack') return [];
    const result: { left: number; index: number }[] = [];
    let prevVisible = -1;
    for (let i = 0; i < this.panes.length; i++) {
      if (!this.panes[i].visible) continue;
      if (prevVisible >= 0) {
        const l = this.cachedLayout[prevVisible];
        result.push({ left: l.left + l.width, index: prevVisible });
      }
      prevVisible = i;
    }
    return result;
  }

  // 暴露给 SplitPanelView 读取拖拽高亮状态
  get dragSashIndex(): number {
    return this.dragging ? this.drag.sashIndex : -1;
  }

  // -- Drag API -------------------------------------------------------------

  dragStart(sashIndex: number): void {
    const rightIndex = this.nextVisibleIndex(sashIndex);
    this.drag = {
      sashIndex,
      rightIndex,
      startWidths: [
        this.cachedLayout[sashIndex].width,
        rightIndex >= 0 ? this.cachedLayout[rightIndex].width : 0,
      ],
      accumDelta: 0,
    };
    this.dragging = true;
  }

  dragMove(delta: number): void {
    if (!this.dragging) return;
    const { sashIndex, rightIndex, startWidths } = this.drag;

    const leftPane = this.panes[sashIndex];
    const rightPane = rightIndex >= 0 ? this.panes[rightIndex] : undefined;
    if (!leftPane || !rightPane) return;

    this.drag.accumDelta += delta;

    if (leftPane.unit !== rightPane.unit) {
      // px↔ratio：改 px 面板宽度，所有 ratio 面板按权重重新瓜分剩余空间
      const pxIndex = leftPane.unit === 'px' ? sashIndex : rightIndex;
      const pxPane = this.panes[pxIndex];
      const startPx = pxIndex === sashIndex ? startWidths[0] : startWidths[1];
      const direction = pxIndex === sashIndex ? 1 : -1;

      this.cachedLayout[pxIndex].width = clamp(
        startPx + this.drag.accumDelta * direction,
        pxPane.min,
        this.effectivePxMax(pxIndex),
      );

      const { pxTotal, ratios } = this.collectVisible();
      this.allocateRatios(ratios, Math.max(0, this.totalSize - pxTotal));
    } else {
      // 同 unit（px↔px / ratio↔ratio）：pool 守恒，只改两个面板
      const pool = startWidths[0] + startWidths[1];
      const rawLeft = startWidths[0] + this.drag.accumDelta;
      const leftMin = Math.max(leftPane.min, pool - rightPane.max);
      const leftMax = Math.min(leftPane.max, pool - rightPane.min);
      const newLeft = clamp(rawLeft, leftMin, leftMax);

      this.cachedLayout[sashIndex].width = newLeft;
      this.cachedLayout[rightIndex].width = pool - newLeft;
    }

    this.rebuildLeftPositions();
  }

  dragEnd(): void {
    if (!this.dragging) return;
    this.dragging = false;
    this.syncSizesFromLayout();
    this.fireResizeEnd();
  }

  // -- Internals ------------------------------------------------------------

  private find(key: K): PaneState {
    const pane = this.panes.find(p => p.key === key);
    if (!pane) throw new Error(`SplitPanel: unknown pane "${key}"`);
    return pane;
  }

  /**
   * px 面板的容器感知上限:不能吃掉其他可见面板的 min。
   * 防止 `px.max + 其他 min > totalSize` 时 px 面板被撑出容器。
   */
  private effectivePxMax(paneIdx: number): number {
    const pane = this.panes[paneIdx];
    if (this.totalSize <= 0) return pane.max;
    let othersMin = 0;
    for (let i = 0; i < this.panes.length; i++) {
      if (i === paneIdx) continue;
      const p = this.panes[i];
      if (!p.visible) continue;
      othersMin += p.min;
    }
    const budget = this.totalSize - othersMin;
    return Math.min(pane.max, Math.max(pane.min, budget));
  }

  private nextVisibleIndex(from: number): number {
    for (let i = from + 1; i < this.panes.length; i++) {
      if (this.panes[i].visible) return i;
    }
    return -1;
  }

  private rebuildLeftPositions(): void {
    let left = 0;
    for (const entry of this.cachedLayout) {
      entry.left = left;
      left += entry.width;
    }
  }

  /** 从 cachedLayout 像素反推 pane.size（px 直接写回，ratio 算权重）。 */
  private syncSizesFromLayout(): void {
    let pxTotal = 0;
    for (let i = 0; i < this.panes.length; i++) {
      const pane = this.panes[i];
      if (pane.visible && pane.unit === 'px') {
        pane.size = this.cachedLayout[i].width;
        pxTotal += pane.size;
      }
    }

    const remaining = this.totalSize - pxTotal;
    if (remaining <= 0) return;

    for (let i = 0; i < this.panes.length; i++) {
      const pane = this.panes[i];
      if (pane.visible && pane.unit === 'ratio') {
        pane.size = this.cachedLayout[i].width / remaining;
      }
    }
  }

  /**
   * 拖拽中容器 resize：按比例缩放当前像素快照 + 同步拖拽起始宽度。
   * 有意不做 min/max 约束 — 拖拽中强制 clamp 会导致面板跳跃，
   * dragEnd 后下一次 layout() 会走 distribute 修正。
   */
  private scaleLayout(newTotal: number): void {
    const oldTotal = this.cachedLayout.reduce((s, l) => s + l.width, 0);
    if (oldTotal <= 0) return;
    const scale = newTotal / oldTotal;

    let assigned = 0;
    const last = this.cachedLayout.length - 1;
    for (let i = 0; i <= last; i++) {
      const entry = this.cachedLayout[i];
      entry.width = i < last ? Math.round(entry.width * scale) : newTotal - assigned;
      assigned += entry.width;
    }

    this.drag.startWidths = [
      Math.round(this.drag.startWidths[0] * scale),
      Math.round(this.drag.startWidths[1] * scale),
    ];

    this.rebuildLeftPositions();
  }

  private distributeAndCache(): void {
    // px 面板先按 size 占位（clamp 到 min/max）
    let pxTotal = 0;
    const ratios: RatioEntry[] = [];
    for (let i = 0; i < this.panes.length; i++) {
      const pane = this.panes[i];
      if (!pane.visible) {
        this.cachedLayout[i].width = 0;
        continue;
      }
      if (pane.unit === 'px') {
        const w = clamp(pane.size, pane.min, this.effectivePxMax(i));
        this.cachedLayout[i].width = w;
        pxTotal += w;
      } else {
        ratios.push({ pane, idx: i });
      }
    }

    const remaining = Math.max(0, this.totalSize - pxTotal);
    this.allocateRatios(ratios, remaining);
    this.rebuildLeftPositions();
  }

  /**
   * 共用的 ratio 分配：按权重瓜分 remaining，然后迭代 clamp 收敛。
   * 直接写入 cachedLayout[entry.idx].width。
   */
  private allocateRatios(ratios: RatioEntry[], remaining: number): void {
    if (ratios.length === 0) return;

    const totalRatio = ratios.reduce((s, { pane }) => s + pane.size, 0) || 1;
    for (const { pane, idx } of ratios) {
      this.cachedLayout[idx].width = remaining > 0 ? (pane.size / totalRatio) * remaining : 0;
    }

    // 迭代 clamp：超出 min/max 的面板锁定，余量均分给未锁定面板
    // locked 跨迭代保持，避免上一轮锁定的面板再次参与分配。
    const locked = new Set<number>();
    for (let iter = 0; iter < 5; iter++) {
      let excess = 0;
      let newlyLocked = 0;
      for (const { pane, idx } of ratios) {
        if (locked.has(idx)) continue;
        const w = this.cachedLayout[idx].width;
        const clamped = clamp(w, pane.min, Math.min(pane.max, remaining));
        if (clamped !== w) {
          excess += w - clamped;
          this.cachedLayout[idx].width = clamped;
          locked.add(idx);
          newlyLocked++;
        }
      }
      const flexCount = ratios.length - locked.size;
      if (newlyLocked === 0 || flexCount === 0) break;
      const perFlex = excess / flexCount;
      for (const { idx } of ratios) {
        if (!locked.has(idx)) this.cachedLayout[idx].width += perFlex;
      }
    }

    // Last-resort：容器放不下时（sum(mins) > remaining）优先守住 min，
    // 允许总宽超容器 — 外层 overflow-hidden 裁剪比 pane 低于 min 更可接受。
    for (const { pane, idx } of ratios) {
      if (this.cachedLayout[idx].width < pane.min) {
        this.cachedLayout[idx].width = pane.min;
      }
    }
  }

  /** 一次遍历收集 px 总宽度和 ratio 面板列表（仅 visible）。 */
  private collectVisible(): { pxTotal: number; ratios: RatioEntry[] } {
    let pxTotal = 0;
    const ratios: RatioEntry[] = [];
    for (let i = 0; i < this.panes.length; i++) {
      const pane = this.panes[i];
      if (!pane.visible) continue;
      if (pane.unit === 'px') pxTotal += this.cachedLayout[i].width;
      else ratios.push({ pane, idx: i });
    }
    return { pxTotal, ratios };
  }

  private fireResizeEnd(): void {
    if (!this.onResizeEnd) return;
    const result = {} as ResizeResult<K>;
    for (let i = 0; i < this.panes.length; i++) {
      const pane = this.panes[i];
      const value = pane.unit === 'px' ? this.cachedLayout[i].width : pane.size;
      (result as Record<string, { value: number; unit: PaneUnit }>)[pane.key] = {
        value,
        unit: pane.unit,
      };
    }
    this.onResizeEnd(result);
  }
}

export { SplitPanel };
