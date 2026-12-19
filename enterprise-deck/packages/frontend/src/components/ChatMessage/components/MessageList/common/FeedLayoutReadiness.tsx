import type { ReactNode } from 'react';
import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';

interface FeedLayoutReadinessContextValue {
  registerPendingBoundary: (boundaryKey: string) => () => void;
}

const FeedLayoutReadinessContext = createContext<FeedLayoutReadinessContextValue | null>(null);

export function useFeedLayoutReadiness(viewId: string): {
  layoutReady: boolean;
  providerValue: FeedLayoutReadinessContextValue;
} {
  const pendingBoundaryKeysRef = useRef(new Set<string>());
  const activeViewIdRef = useRef(viewId);
  const [readyViewId, setReadyViewId] = useState<string | null>(null);

  if (activeViewIdRef.current !== viewId) {
    activeViewIdRef.current = viewId;
    pendingBoundaryKeysRef.current.clear();
  }

  const registerPendingBoundary = useCallback(
    (boundaryKey: string) => {
      setReadyViewId(null);
      pendingBoundaryKeysRef.current.add(boundaryKey);

      return () => {
        if (!pendingBoundaryKeysRef.current.delete(boundaryKey)) return;
        if (pendingBoundaryKeysRef.current.size === 0) {
          setReadyViewId(viewId);
        }
      };
    },
    [viewId],
  );

  useEffect(() => {
    setReadyViewId(null);

    let cancelled = false;
    const rafId = requestAnimationFrame(() => {
      if (!cancelled) {
        if (pendingBoundaryKeysRef.current.size === 0) {
          setReadyViewId(viewId);
        }
      }
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [viewId]);

  const providerValue = useMemo(
    () => ({
      registerPendingBoundary,
    }),
    [registerPendingBoundary],
  );

  return { layoutReady: readyViewId === viewId, providerValue };
}

export function FeedLayoutReadinessProvider({
  children,
  value,
}: {
  children: ReactNode;
  value: FeedLayoutReadinessContextValue;
}) {
  return (
    <FeedLayoutReadinessContext.Provider value={value}>
      {children}
    </FeedLayoutReadinessContext.Provider>
  );
}

export { FeedLayoutReadinessContext };
