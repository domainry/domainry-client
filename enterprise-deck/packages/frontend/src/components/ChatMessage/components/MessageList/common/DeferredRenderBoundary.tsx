import type { ReactNode } from 'react';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FeedLayoutReadinessContext } from './FeedLayoutReadiness';

const REVEALED_BOUNDARY_KEY_LIMIT = 10000;
const revealedBoundaryKeys = new Set<string>();

interface DeferredRenderBoundaryProps {
  children: ReactNode;
  boundaryKey: string;
  active?: boolean;
  idle?: boolean;
  idleDelayMs?: number;
  idleTimeoutMs?: number;
  keepMountedAfterReveal?: boolean;
  placeholder?: ReactNode;
}

function hasRevealedBoundaryKey(boundaryKey: string, keepMountedAfterReveal: boolean): boolean {
  return keepMountedAfterReveal && revealedBoundaryKeys.has(boundaryKey);
}

function rememberRevealedBoundaryKey(boundaryKey: string, keepMountedAfterReveal: boolean) {
  if (!keepMountedAfterReveal || revealedBoundaryKeys.has(boundaryKey)) return;

  if (revealedBoundaryKeys.size >= REVEALED_BOUNDARY_KEY_LIMIT) {
    const oldestKey = revealedBoundaryKeys.values().next().value;
    if (oldestKey !== undefined) {
      revealedBoundaryKeys.delete(oldestKey);
    }
  }
  revealedBoundaryKeys.add(boundaryKey);
}

function scheduleIdle(callback: () => void, timeoutMs: number): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const handle = window.requestIdleCallback(callback, { timeout: timeoutMs });
    return () => {
      window.cancelIdleCallback(handle);
    };
  }

  const handle = window.setTimeout(callback, 16);
  return () => {
    window.clearTimeout(handle);
  };
}

export function DeferredRenderBoundary({
  children,
  boundaryKey,
  active = false,
  idle = false,
  idleDelayMs = 0,
  idleTimeoutMs = 2000,
  keepMountedAfterReveal = true,
  placeholder = null,
}: DeferredRenderBoundaryProps) {
  const feedLayoutReadiness = useContext(FeedLayoutReadinessContext);
  const [shouldRender, setShouldRender] = useState(() =>
    active || hasRevealedBoundaryKey(boundaryKey, keepMountedAfterReveal),
  );
  const pendingMountEventRef = useRef(false);

  useEffect(() => {
    setShouldRender(active || hasRevealedBoundaryKey(boundaryKey, keepMountedAfterReveal));
  }, [active, boundaryKey, keepMountedAfterReveal]);

  useEffect(() => {
    if (active) {
      setShouldRender(true);
    } else if (!keepMountedAfterReveal) {
      setShouldRender(false);
    }
  }, [active, keepMountedAfterReveal]);

  useEffect(() => {
    if (shouldRender || active || !idle) return;
    let cancelled = false;
    let cancelIdle: (() => void) | null = null;

    const delayHandle = window.setTimeout(() => {
      if (cancelled) return;
      cancelIdle = scheduleIdle(
        () => {
          if (!cancelled) {
            pendingMountEventRef.current = true;
            setShouldRender(true);
          }
        },
        idleTimeoutMs,
      );
    }, idleDelayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(delayHandle);
      cancelIdle?.();
    };
  }, [active, idle, idleDelayMs, idleTimeoutMs, shouldRender]);

  useLayoutEffect(() => {
    if (!shouldRender || !pendingMountEventRef.current) return;
    pendingMountEventRef.current = false;
    rememberRevealedBoundaryKey(boundaryKey, keepMountedAfterReveal);
  }, [boundaryKey, keepMountedAfterReveal, shouldRender]);

  useLayoutEffect(() => {
    if (shouldRender) return;
    return feedLayoutReadiness?.registerPendingBoundary(boundaryKey);
  }, [boundaryKey, feedLayoutReadiness, shouldRender]);

  return shouldRender ? children : placeholder;
}
