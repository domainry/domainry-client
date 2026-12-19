// Viewport utilities — single source of truth for responsive breakpoints.
//
// Why mobx observable instead of React state:
//   The Workbench layout decisions (SplitPanel mode, drawer overlay) live in
//   `WorkbenchModel`, which is plain mobx (not React). A global observable
//   lets both React components (`useViewport`) and mobx reactions read the
//   same source without prop-drilling or duplicate resize listeners.
//
// Breakpoints follow the common Tailwind-ish convention:
//   mobile  : width < 768   (single-column stack, drawers)
//   tablet  : 768 ≤ w <1280 (sidebar collapsible, two columns max)
//   desktop : width ≥ 1280  (full three-column split)

import { makeAutoObservable } from 'mobx';
import { useSyncExternalStore } from 'react';

export type Breakpoint = 'mobile' | 'tablet' | 'desktop';

export const BREAKPOINTS = {
  mobile: 768,
  tablet: 1280,
} as const;

export function getBreakpoint(width: number): Breakpoint {
  if (width < BREAKPOINTS.mobile) return 'mobile';
  if (width < BREAKPOINTS.tablet) return 'tablet';
  return 'desktop';
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  // `hover: none` + `pointer: coarse` is the most reliable touch heuristic;
  // userAgent sniffing misfires on Chromebooks / convertible laptops.
  return window.matchMedia('(hover: none) and (pointer: coarse)').matches;
}

class ViewportStore {
  width: number;
  height: number;
  touch: boolean;
  private listeners = new Set<() => void>();
  private resizeRaf = 0;

  constructor() {
    const hasWindow = typeof window !== 'undefined';
    this.width = hasWindow ? window.innerWidth : 1440;
    this.height = hasWindow ? window.innerHeight : 900;
    this.touch = detectTouchDevice();
    makeAutoObservable<ViewportStore, 'listeners' | 'resizeRaf'>(this, {
      listeners: false,
      resizeRaf: false,
    });
    if (hasWindow) {
      window.addEventListener('resize', this.handleResize, { passive: true });
      this.applyHtmlAttr();
    }
  }

  get breakpoint(): Breakpoint {
    return getBreakpoint(this.width);
  }

  get isMobile(): boolean {
    return this.breakpoint === 'mobile';
  }

  get isTablet(): boolean {
    return this.breakpoint === 'tablet';
  }

  get isDesktop(): boolean {
    return this.breakpoint === 'desktop';
  }

  /** Compact = mobile OR tablet; convenient for "should collapse sidebar?" checks. */
  get isCompact(): boolean {
    return this.breakpoint !== 'desktop';
  }

  /** React subscription bridge for `useSyncExternalStore`. */
  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };

  getSnapshot = (): Breakpoint => this.breakpoint;

  private handleResize = (): void => {
    // Coalesce burst resize events (window drag) to one observable write per frame.
    if (this.resizeRaf) return;
    this.resizeRaf = window.requestAnimationFrame(() => {
      this.resizeRaf = 0;
      const prev = this.breakpoint;
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      const next = this.breakpoint;
      if (prev !== next) this.applyHtmlAttr();
      for (const cb of this.listeners) cb();
    });
  };

  private applyHtmlAttr(): void {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.viewport = this.breakpoint;
    document.documentElement.dataset.touch = this.touch ? 'true' : 'false';
  }
}

export const viewportStore = new ViewportStore();

/** React hook: returns current breakpoint and re-renders on breakpoint change only. */
export function useViewport(): Breakpoint {
  return useSyncExternalStore(viewportStore.subscribe, viewportStore.getSnapshot, () => 'desktop');
}

export function isTouchDevice(): boolean {
  return viewportStore.touch;
}
