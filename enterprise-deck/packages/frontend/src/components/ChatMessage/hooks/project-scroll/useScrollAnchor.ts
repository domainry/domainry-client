import type { MutableRefObject } from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { useChatMessageContext } from '../useChatMessageContext';
import type { ProgrammaticScrollIntent } from './useAutoScroll';
import { BOTTOM_PIN_THRESHOLD_PX } from './constants';

interface SavedAnchor {
  turnKey: string;
  offsetFromTop: number;
  scrollTop: number;
}

const savedViewAnchors = new Map<string, SavedAnchor>();
const SESSION_SWITCH_SCROLL_GUARD_MS = 300;
const SCROLL_SAVE_DEBOUNCE_MS = 500;

function findVisibleTurnAnchor(scroller: HTMLElement): SavedAnchor | null {
  const scrollerRect = scroller.getBoundingClientRect();
  const turns = scroller.querySelectorAll<HTMLElement>('[data-turn-key]');
  let nearestAbove: SavedAnchor | null = null;
  let nearestAboveDistance = Infinity;

  for (const el of Array.from(turns)) {
    const rect = el.getBoundingClientRect();
    if (rect.bottom > scrollerRect.top && rect.top < scrollerRect.bottom) {
      const turnKey = el.getAttribute('data-turn-key');
      if (!turnKey) return null;
      return { turnKey, offsetFromTop: rect.top - scrollerRect.top, scrollTop: scroller.scrollTop };
    }

    if (rect.bottom <= scrollerRect.top) {
      const distance = scrollerRect.top - rect.bottom;
      if (distance < nearestAboveDistance) {
        nearestAboveDistance = distance;
        const turnKey = el.getAttribute('data-turn-key');
        if (!turnKey) continue;
        nearestAbove = {
          turnKey,
          offsetFromTop: rect.top - scrollerRect.top,
          scrollTop: scroller.scrollTop,
        };
      }
    }
  }

  return nearestAbove;
}

function restoreFromAnchor(scroller: HTMLElement, anchor: SavedAnchor): number | null {
  const el = scroller.querySelector<HTMLElement>(`[data-turn-key="${anchor.turnKey}"]`);
  if (!el) return null;
  const scrollerRect = scroller.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  const currentOffset = elRect.top - scrollerRect.top;
  return scroller.scrollTop + (currentOffset - anchor.offsetFromTop);
}

function getDistanceFromBottom(scroller: HTMLElement): number {
  return scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
}

function clearSavedAnchorWhenAtBottom(
  scroller: HTMLElement,
  cacheKey: string,
  autoScrollThreshold: number,
): boolean {
  if (getDistanceFromBottom(scroller) > autoScrollThreshold) return false;
  savedViewAnchors.delete(cacheKey);
  return true;
}

function saveCurrentViewAnchor(
  scroller: HTMLElement,
  cacheKey: string,
  autoScrollThreshold: number,
) {
  if (clearSavedAnchorWhenAtBottom(scroller, cacheKey, autoScrollThreshold)) return;

  const anchor = findVisibleTurnAnchor(scroller);
  if (anchor) {
    savedViewAnchors.set(cacheKey, anchor);
  }
}

export function useScrollAnchor(options: {
  nodeScrollerId: string;
  switchKey: string;
  initialized: boolean;
  layoutReady: boolean;
  restoreEnabled?: boolean;
  autoScrollThreshold?: number;
  programmaticScrollIntentRef: MutableRefObject<ProgrammaticScrollIntent | null>;
  sessionSwitchTimeRef: MutableRefObject<number>;
  writeScrollTop: (
    element: HTMLElement,
    scrollTop: number,
    intent: ProgrammaticScrollIntent,
  ) => void;
}) {
  const { session } = useChatMessageContext();
  const scrollController = session.scrollController;
  const {
    nodeScrollerId,
    switchKey,
    initialized,
    layoutReady,
    restoreEnabled = true,
    autoScrollThreshold = BOTTOM_PIN_THRESHOLD_PX,
    programmaticScrollIntentRef,
    sessionSwitchTimeRef,
    writeScrollTop,
  } = options;

  const lastSwitchKeyRef = useRef<string>('');
  const scrollSaveTimerRef = useRef<number | null>(null);
  const pendingRestoreRef = useRef<{ switchKey: string; anchor: SavedAnchor } | null>(null);

  const commitLocatedPosition = useCallback(() => {
    const element = document.getElementById(nodeScrollerId);
    if (!element) return;

    pendingRestoreRef.current = null;
    if (scrollSaveTimerRef.current !== null) {
      window.clearTimeout(scrollSaveTimerRef.current);
      scrollSaveTimerRef.current = null;
    }

    const cacheKey = `${nodeScrollerId}::${switchKey}`;
    saveCurrentViewAnchor(element, cacheKey, autoScrollThreshold);
    scrollController.lockNodeScrollTop(nodeScrollerId, element.scrollTop);
  }, [autoScrollThreshold, nodeScrollerId, scrollController, switchKey]);

  const restoreAnchor = (element: HTMLElement, anchor: SavedAnchor): number | null => {
    const restoredTop =
      restoreFromAnchor(element, anchor) ??
      (element.scrollHeight >= anchor.scrollTop + element.clientHeight ? anchor.scrollTop : element.scrollTop);
    scrollController.lockNodeScrollTop(nodeScrollerId, restoredTop);
    if (Math.abs(element.scrollTop - restoredTop) > 1) {
      writeScrollTop(element, restoredTop, 'restore');
    }
    return restoredTop;
  };

  const clearScrollSaveTimer = () => {
    if (scrollSaveTimerRef.current === null) return;
    window.clearTimeout(scrollSaveTimerRef.current);
    scrollSaveTimerRef.current = null;
  };

  const saveActiveViewAnchor = (element: HTMLElement) => {
    if (!lastSwitchKeyRef.current) return;
    const cacheKey = `${nodeScrollerId}::${lastSwitchKeyRef.current}`;
    saveCurrentViewAnchor(element, cacheKey, autoScrollThreshold);
  };

  const flushPendingScrollSave = (element: HTMLElement) => {
    if (scrollSaveTimerRef.current === null) return;
    clearScrollSaveTimer();
    saveActiveViewAnchor(element);
  };

  // View switch: restore anchor or release lock
  useLayoutEffect(() => {
    if (!initialized) return;
    if (lastSwitchKeyRef.current === switchKey) return;

    const element = document.getElementById(nodeScrollerId);
    if (!element) return;

    clearScrollSaveTimer();

    lastSwitchKeyRef.current = switchKey;
    sessionSwitchTimeRef.current = Date.now();

    if (!restoreEnabled) {
      pendingRestoreRef.current = null;
      scrollController.releaseNodeScrollTop(nodeScrollerId);
      return;
    }

    const cacheKey = `${nodeScrollerId}::${switchKey}`;
    const savedAnchor = savedViewAnchors.get(cacheKey);

    if (savedAnchor) {
      if (!layoutReady) {
        pendingRestoreRef.current = { switchKey, anchor: savedAnchor };
        scrollController.lockNodeScrollTop(nodeScrollerId, savedAnchor.scrollTop);
        if (Math.abs(element.scrollTop - savedAnchor.scrollTop) > 1) {
          writeScrollTop(element, savedAnchor.scrollTop, 'restore');
        }
        return;
      }
      restoreAnchor(element, savedAnchor);
      pendingRestoreRef.current = null;
      return;
    }

    pendingRestoreRef.current = null;
    scrollController.releaseNodeScrollTop(nodeScrollerId);
  }, [
    initialized,
    layoutReady,
    nodeScrollerId,
    restoreEnabled,
    scrollController,
    sessionSwitchTimeRef,
    switchKey,
  ]);

  // Deferred restore: run the normal anchor restore only after the feed declares layout ready.
  useLayoutEffect(() => {
    if (!initialized || !layoutReady) return;
    if (!restoreEnabled) {
      pendingRestoreRef.current = null;
      return;
    }
    const pendingRestore = pendingRestoreRef.current;
    if (!pendingRestore || pendingRestore.switchKey !== switchKey) return;

    const element = document.getElementById(nodeScrollerId);
    if (!element) return;

    restoreAnchor(element, pendingRestore.anchor);
    pendingRestoreRef.current = null;
  }, [initialized, layoutReady, nodeScrollerId, restoreEnabled, switchKey]);

  // Scroll event listener for anchor save/delete
  useLayoutEffect(() => {
    if (!initialized) return;
    const element = document.getElementById(nodeScrollerId);
    if (!element) return;

    const handleScroll = () => {
      const cacheKey = `${nodeScrollerId}::${lastSwitchKeyRef.current}`;
      const programmaticIntent = programmaticScrollIntentRef.current;
      if (programmaticIntent !== null) {
        if (programmaticIntent === 'bottom') {
          clearSavedAnchorWhenAtBottom(element, cacheKey, autoScrollThreshold);
        }
        return;
      }
      if (Date.now() - sessionSwitchTimeRef.current < SESSION_SWITCH_SCROLL_GUARD_MS) return;
      pendingRestoreRef.current = null;
      clearScrollSaveTimer();

      if (clearSavedAnchorWhenAtBottom(element, cacheKey, autoScrollThreshold)) return;

      scrollSaveTimerRef.current = window.setTimeout(() => {
        scrollSaveTimerRef.current = null;
        saveActiveViewAnchor(element);
      }, SCROLL_SAVE_DEBOUNCE_MS);
    };

    const handleUserIntent = () => {
      pendingRestoreRef.current = null;
    };

    element.addEventListener('scroll', handleScroll, { passive: true });
    element.addEventListener('wheel', handleUserIntent, { passive: true });
    element.addEventListener('touchmove', handleUserIntent, { passive: true });
    return () => {
      element.removeEventListener('scroll', handleScroll);
      element.removeEventListener('wheel', handleUserIntent);
      element.removeEventListener('touchmove', handleUserIntent);
      flushPendingScrollSave(element);
    };
  }, [
    autoScrollThreshold,
    initialized,
    nodeScrollerId,
    programmaticScrollIntentRef,
    sessionSwitchTimeRef,
    switchKey,
  ]);

  return { commitLocatedPosition };
}
