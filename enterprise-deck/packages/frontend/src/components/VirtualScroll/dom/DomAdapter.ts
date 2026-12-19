import type { DomCommitPayload } from '../types';

/**
 * DomAdapter handles all DOM mutations for the virtual scroll system.
 *
 * It holds references to the content wrapper and spacer elements,
 * and applies DomCommitPayload in a single synchronous pass.
 */
export class DomAdapter {
  private contentWrapperEl: HTMLElement | null = null;
  private spacerEl: HTMLElement | null = null;
  private lastSpacerHeight: number | null = null;

  setContentWrapper(el: HTMLElement | null): void {
    this.contentWrapperEl = el;
  }

  getContentWrapper(): HTMLElement | null {
    return this.contentWrapperEl;
  }

  setSpacerElement(el: HTMLElement | null): void {
    this.spacerEl = el;
    this.lastSpacerHeight = null;
  }

  /**
   * Apply a full commit payload to the DOM in a single pass.
   * Order matters: transform first, then scrollTop.
   */
  apply(payload: DomCommitPayload, scroller: HTMLElement): void {
    if (this.contentWrapperEl) {
      this.contentWrapperEl.style.transform = `translate3d(0,${payload.offsetTop}px,0)`;
    }

    if (payload.kind === 'window-shift') {
      return;
    }

    if (payload.scrollTop != null) {
      let nextScrollTop = payload.scrollTop;
      // For bottom-anchored scrolls, the engine computes scrollTop from the
      // virtual content total height, which excludes sibling trailing UI
      // rendered outside the spacer (e.g. the inline message queue). Fall
      // back to the real DOM scrollHeight so the trailing area stays fully
      // visible.
      if (payload.reason === 'bottom-stick') {
        const realBottom = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
        nextScrollTop = Math.max(payload.scrollTop, realBottom);
      }
      if (scroller.scrollTop !== nextScrollTop) {
        scroller.scrollTop = nextScrollTop;
      }
    } else if (payload.deltaScrollTop != null) {
      const nextScrollTop = Math.max(0, scroller.scrollTop + payload.deltaScrollTop);
      if (scroller.scrollTop !== nextScrollTop) {
        scroller.scrollTop = nextScrollTop;
      }
    }
  }

  /** Sync transform directly — used when element ref is first attached */
  syncTransform(offsetTop: number): void {
    if (this.contentWrapperEl) {
      this.contentWrapperEl.style.transform = `translate3d(0,${offsetTop}px,0)`;
    }
  }

  /** Sync spacer height directly — used when element ref is first attached */
  syncSpacerHeight(height: number): void {
    if (!this.spacerEl || this.lastSpacerHeight === height) return;
    this.spacerEl.style.height = `${height}px`;
    this.lastSpacerHeight = height;
  }
}
