import { useCallback, useRef } from 'react';

/**
 * A hook that returns a memoized version of the callback that always has the same reference.
 * The function's implementation can change, but the reference stays the same.
 * This is useful when passing callbacks to child components that are optimized with React.memo.
 */
export function useMemoizedFn<T extends (...args: any[]) => any>(fn: T): T {
  const fnRef = useRef<T>(fn);

  // Update the ref on every render so it always has the latest function
  fnRef.current = fn;

  // Return a stable callback that calls the latest function
  const memoizedFn = useCallback((...args: Parameters<T>) => {
    return fnRef.current(...args);
  }, []);

  return memoizedFn as T;
}
