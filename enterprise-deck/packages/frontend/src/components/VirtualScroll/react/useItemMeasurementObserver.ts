import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

import type { ViewportCoordinator } from '../coordinator/ViewportCoordinator';
import type { ItemHeightsMeasuredTransaction } from '../types';

interface UseItemMeasurementObserverResult {
  measureRef: (key: string, el: HTMLElement | null) => void;
  clearObservedElements: () => void;
  disconnectMeasurementObserver: () => void;
}

export function useItemMeasurementObserver(
  coordinatorRef: RefObject<ViewportCoordinator | null>,
): UseItemMeasurementObserverResult {
  const observedElementsRef = useRef(new Map<string, HTMLElement>());
  const observedEpochRef = useRef(new WeakMap<HTMLElement, number>());

  const [resizeObserver] = useState(
    () =>
      new ResizeObserver(entries => {
        const batch: ItemHeightsMeasuredTransaction['entries'] = [];

        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          const key = el.getAttribute('data-turn-key');
          if (!key) continue;

          const rawHeight =
            entry.borderBoxSize?.[0]?.blockSize ?? el.getBoundingClientRect().height;
          const height = Math.round(rawHeight);
          if (height > 0) {
            batch.push({
              key,
              height,
              measurementEpoch: observedEpochRef.current.get(el),
            });
          }
        }

        if (batch.length > 0 && coordinatorRef.current) {
          coordinatorRef.current.dispatch({
            type: 'item-heights-measured',
            entries: batch,
          });
        }
      }),
  );

  const clearObservedElements = useCallback(() => {
    for (const el of observedElementsRef.current.values()) {
      resizeObserver.unobserve(el);
    }
    observedElementsRef.current.clear();
  }, [resizeObserver]);

  const disconnectMeasurementObserver = useCallback(() => {
    resizeObserver.disconnect();
  }, [resizeObserver]);

  const measureRef = useCallback(
    (key: string, el: HTMLElement | null) => {
      const observed = observedElementsRef.current;

      const prev = observed.get(key);
      if (prev && prev !== el) {
        resizeObserver.unobserve(prev);
        observedEpochRef.current.delete(prev);
        observed.delete(key);
      }

      if (el) {
        observed.set(key, el);
        observedEpochRef.current.set(
          el,
          coordinatorRef.current?.getSnapshot().measurementEpoch ?? 0,
        );
        resizeObserver.observe(el);
      }
    },
    [coordinatorRef, resizeObserver],
  );

  useEffect(() => disconnectMeasurementObserver, [disconnectMeasurementObserver]);

  return {
    measureRef,
    clearObservedElements,
    disconnectMeasurementObserver,
  };
}
