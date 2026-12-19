import { useCallback, useEffect, useRef } from 'react';

interface UseDeferredMeasurementOptions {
  defer: boolean;
  measure: () => void;
}

/**
 * Coalesces DOM measurement work and skips it while the surrounding layout is unstable.
 */
export function useDeferredMeasurement({
  defer,
  measure,
}: UseDeferredMeasurementOptions): () => void {
  const measureRef = useRef(measure);
  const deferRef = useRef(defer);
  const pendingRef = useRef(false);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    measureRef.current = measure;
  }, [measure]);

  const cancelFrame = useCallback(() => {
    if (rafRef.current === null) return;
    window.cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  }, []);

  const requestFrame = useCallback(() => {
    if (deferRef.current || rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      if (!pendingRef.current || deferRef.current) return;
      pendingRef.current = false;
      measureRef.current();
    });
  }, []);

  const scheduleMeasurement = useCallback(() => {
    pendingRef.current = true;
    requestFrame();
  }, [requestFrame]);

  useEffect(() => {
    deferRef.current = defer;
    if (defer) {
      cancelFrame();
      return;
    }
    requestFrame();
  }, [cancelFrame, defer, requestFrame]);

  useEffect(() => {
    return () => {
      cancelFrame();
    };
  }, [cancelFrame]);

  return scheduleMeasurement;
}
