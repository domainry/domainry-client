import { useLayoutEffect, useRef, type RefObject } from 'react';

import type { ViewportCoordinator } from '../coordinator/ViewportCoordinator';
import type { DomAdapter } from '../dom/DomAdapter';
import { syncMeasureVisibleItems } from '../dom/syncMeasure';
import type { VirtualWindowEngine } from '../engine/VirtualWindowEngine';
import type { CoordinatorSnapshot } from '../types';

interface UseVirtualScrollEffectsOptions {
  coordinatorSnapshot: CoordinatorSnapshot;
  domAdapter: DomAdapter;
  engine: VirtualWindowEngine;
  coordinator: ViewportCoordinator;
  scrollerIdRef: RefObject<string>;
  scrollMarginRef: RefObject<number>;
  activateProgrammaticScrollGuard: (frames: number) => void;
}

function debugVirtualScrollEffect(event: string, payload: Record<string, unknown>): void {
  if (process.env.NODE_ENV !== 'development') return;
  console.debug('[VirtualScroll manager probe]', {
    event,
    ...payload,
  });
}

export function useVirtualScrollEffects({
  coordinatorSnapshot,
  domAdapter,
  engine,
  coordinator,
  scrollerIdRef,
  scrollMarginRef,
  activateProgrammaticScrollGuard,
}: UseVirtualScrollEffectsOptions): void {
  const lastConsumedEffectIdRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    switch (coordinatorSnapshot.effect.kind) {
      case 'dom-commit': {
        const { id } = coordinatorSnapshot.effect;
        if (lastConsumedEffectIdRef.current === id) return;
        lastConsumedEffectIdRef.current = id;
        const payload = coordinatorSnapshot.effect.payload;
        const scroller = document.getElementById(scrollerIdRef.current ?? '');
        if (!scroller) {
          coordinator.dispatch({ type: 'commit-failed', effectId: id });
          break;
        }

        const before = scroller.scrollTop;
        domAdapter.apply(payload, scroller);
        debugVirtualScrollEffect('dom-commit-applied', {
          effectId: id,
          payload,
          before,
          after: scroller.scrollTop,
          scrollHeight: scroller.scrollHeight,
          clientHeight: scroller.clientHeight,
        });

        if (payload.kind === 'scroll' && payload.guardFrames > 0) {
          activateProgrammaticScrollGuard(payload.guardFrames);
        }

        coordinator.dispatch({
          type: 'commit-applied',
          effectId: id,
          scrollTop: scroller.scrollTop,
          viewportHeight: scroller.clientHeight,
          scrollMargin: scrollMarginRef.current ?? 0,
          scrollHeight: scroller.scrollHeight,
          clientHeight: scroller.clientHeight,
        });
        break;
      }
      case 'measure-visible-items': {
        const effect = coordinatorSnapshot.effect;
        const { id } = effect;
        if (lastConsumedEffectIdRef.current === id) return;
        lastConsumedEffectIdRef.current = id;
        const contentWrapper = domAdapter.getContentWrapper();
        if (contentWrapper) {
          const correction = syncMeasureVisibleItems(
            contentWrapper,
            engine,
            coordinatorSnapshot.effect.anchorIndex,
          );
          coordinator.dispatch({
            type: 'settle-measured',
            effectId: id,
            entries: correction.entries,
          });
        } else {
          coordinator.dispatch({ type: 'settle-failed', effectId: id });
        }
        break;
      }
      case 'none':
        break;
    }
  }, [
    activateProgrammaticScrollGuard,
    coordinator,
    coordinatorSnapshot,
    domAdapter,
    engine,
    scrollMarginRef,
    scrollerIdRef,
  ]);
}
