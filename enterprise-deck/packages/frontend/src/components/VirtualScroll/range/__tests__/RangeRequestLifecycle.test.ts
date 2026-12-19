import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RangeRequestLifecycle } from '../RangeRequestLifecycle';

describe('RangeRequestLifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounces and dispatches a scheduled request', () => {
    const lifecycle = new RangeRequestLifecycle(200);
    const dispatch = vi.fn();

    lifecycle.schedule({ start: 10, end: 20, reason: 'gap' }, dispatch);
    expect(lifecycle.getState().kind).toBe('scheduled');
    expect(dispatch).not.toHaveBeenCalled();

    vi.advanceTimersByTime(200);

    expect(dispatch).toHaveBeenCalledWith({ start: 10, end: 20, reason: 'gap' }, 1);
    expect(lifecycle.getState().kind).toBe('in-flight');
  });

  it('deduplicates the same scheduled request', () => {
    const lifecycle = new RangeRequestLifecycle(200);
    const dispatch = vi.fn();
    const request = { start: 10, end: 20, reason: 'gap' as const };

    lifecycle.schedule(request, dispatch);
    lifecycle.schedule(request, dispatch);
    vi.advanceTimersByTime(200);

    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it('replaces a scheduled request with the latest request', () => {
    const lifecycle = new RangeRequestLifecycle(200);
    const dispatch = vi.fn();

    lifecycle.schedule({ start: 10, end: 20, reason: 'gap' }, dispatch);
    vi.advanceTimersByTime(100);
    lifecycle.schedule({ start: 30, end: 40, reason: 'gap' }, dispatch);
    vi.advanceTimersByTime(100);
    expect(dispatch).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);

    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith({ start: 30, end: 40, reason: 'gap' }, 2);
  });

  it('dispatches immediately when requested with zero delay', () => {
    const lifecycle = new RangeRequestLifecycle(200);
    const dispatch = vi.fn();
    const request = { start: 10, end: 20, reason: 'gap' as const };

    lifecycle.schedule(request, dispatch, 0);

    expect(dispatch).toHaveBeenCalledWith(request, 1);
    expect(lifecycle.getState().kind).toBe('in-flight');
  });

  it('flushes an existing scheduled request when the same key is requested immediately', () => {
    const lifecycle = new RangeRequestLifecycle(200);
    const dispatch = vi.fn();
    const request = { start: 10, end: 20, reason: 'gap' as const };

    lifecycle.schedule(request, dispatch);
    lifecycle.schedule(request, dispatch, 0);

    expect(dispatch).toHaveBeenCalledWith(request, 1);
    expect(lifecycle.getState().kind).toBe('in-flight');
  });

  it('deduplicates an in-flight request until loaded data covers it', () => {
    const lifecycle = new RangeRequestLifecycle(200);
    const dispatch = vi.fn();
    const request = { start: 10, end: 20, reason: 'gap' as const };

    lifecycle.schedule(request, dispatch);
    vi.advanceTimersByTime(200);
    lifecycle.schedule(request, dispatch);
    vi.advanceTimersByTime(200);
    expect(dispatch).toHaveBeenCalledTimes(1);

    lifecycle.completeIfCovered(0, 30);
    lifecycle.schedule(request, dispatch);
    vi.advanceTimersByTime(200);

    expect(dispatch).toHaveBeenCalledTimes(2);
  });

  it('does not complete when loaded data only partially covers the request', () => {
    const lifecycle = new RangeRequestLifecycle(200);
    const dispatch = vi.fn();
    const request = { start: 10, end: 20, reason: 'gap' as const };

    lifecycle.schedule(request, dispatch);
    vi.advanceTimersByTime(200);
    lifecycle.completeIfCovered(12, 30);
    lifecycle.schedule(request, dispatch);
    vi.advanceTimersByTime(200);

    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it('releases an in-flight request when the fetch finishes without coverage', () => {
    const lifecycle = new RangeRequestLifecycle(200);
    const dispatch = vi.fn();
    const request = { start: 10, end: 20, reason: 'gap' as const };

    lifecycle.schedule(request, dispatch);
    vi.advanceTimersByTime(200);
    const token = lifecycle.getState().kind === 'in-flight' ? lifecycle.getState().token : -1;
    lifecycle.complete(token, { status: 'not-covered', reason: 'boundary-mismatch' });
    lifecycle.schedule(request, dispatch);
    vi.advanceTimersByTime(200);

    expect(dispatch).toHaveBeenCalledTimes(2);
  });

  it('keeps an active gap request ahead of lower-priority prefetch requests', () => {
    const lifecycle = new RangeRequestLifecycle(200);
    const dispatch = vi.fn();
    const gapRequest = { start: 50, end: 70, reason: 'gap' as const };

    lifecycle.schedule(gapRequest, dispatch, 0);
    lifecycle.schedule({ start: 70, end: 90, reason: 'prefetch-after' }, dispatch, 0);

    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(lifecycle.getState()).toMatchObject({
      kind: 'in-flight',
      request: gapRequest,
    });
  });

  it('lets gap requests replace lower-priority prefetch requests', () => {
    const lifecycle = new RangeRequestLifecycle(200);
    const dispatch = vi.fn();
    const gapRequest = { start: 50, end: 70, reason: 'gap' as const };

    lifecycle.schedule({ start: 70, end: 90, reason: 'prefetch-after' }, dispatch);
    lifecycle.schedule(gapRequest, dispatch, 0);

    expect(dispatch).toHaveBeenCalledWith(gapRequest, 2);
    expect(lifecycle.getState()).toMatchObject({
      kind: 'in-flight',
      request: gapRequest,
    });
  });

  it('ignores completion from an older request with the same range key', () => {
    const lifecycle = new RangeRequestLifecycle(200);
    const tokens: number[] = [];
    const request = { start: 10, end: 20, reason: 'gap' as const };

    lifecycle.schedule(request, (_request, token) => {
      tokens.push(token);
    });
    vi.advanceTimersByTime(200);
    lifecycle.reset();

    lifecycle.schedule(request, (_request, token) => {
      tokens.push(token);
    });
    vi.advanceTimersByTime(200);

    lifecycle.complete(tokens[0], { status: 'not-covered', reason: 'old-request' });
    expect(lifecycle.getState().kind).toBe('in-flight');

    lifecycle.complete(tokens[1], { status: 'not-covered', reason: 'current-request' });
    expect(lifecycle.getState().kind).toBe('idle');
  });
});
