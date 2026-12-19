// requestIdleCallback polyfill for browsers that don't support it (e.g. Safari).
// Must run before any module that calls requestIdleCallback at top-level.

if (typeof window !== 'undefined' && typeof window.requestIdleCallback !== 'function') {
  window.requestIdleCallback = (cb: IdleRequestCallback, opts?: IdleRequestOptions): number => {
    const start = Date.now();
    const timeout = opts?.timeout ?? 1;
    return window.setTimeout(() => {
      cb({
        didTimeout: false,
        timeRemaining: () => Math.max(0, 50 - (Date.now() - start)),
      });
    }, timeout);
  };
  window.cancelIdleCallback = (handle: number): void => {
    window.clearTimeout(handle);
  };
}

export {};
