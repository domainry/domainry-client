import { describe, expect, it } from 'vitest';
import { VIRTUAL_WINDOW_CONFIG } from '../../../engine/virtualWindowCore';
import { resolvePrefetchRequest } from '../resolvePrefetchRequest';
import type { ResolvePrefetchRequestInput } from '../types';

function resolve(input: Partial<ResolvePrefetchRequestInput>) {
  return resolvePrefetchRequest({
    renderWindow: { start: 100, end: 120 },
    loadedRange: { start: 80, end: 140 },
    totalCount: 200,
    viewportHeight: 600,
    distanceToLoadedStartPx: 10_000,
    scrollDirection: 'none',
    scrollDeltaPx: 0,
    gapRequest: null,
    config: VIRTUAL_WINDOW_CONFIG,
    ...input,
  });
}

describe('resolvePrefetchRequest', () => {
  it('prioritizes active gap requests and dispatches them immediately', () => {
    expect(
      resolve({
        gapRequest: { start: 160, end: 180, reason: 'gap' },
      }),
    ).toEqual({
      kind: 'gap',
      request: { start: 160, end: 180, reason: 'gap' },
      immediate: true,
    });
  });

  it('prefetches before before the rendered window reaches an unloaded gap', () => {
    expect(
      resolve({
        renderWindow: { start: 105, end: 125 },
        loadedRange: { start: 100, end: 180 },
        totalCount: 300,
        scrollDirection: 'up',
      }),
    ).toEqual({
      kind: 'prefetch-before',
      request: { start: 20, end: 100, reason: 'prefetch-before' },
      immediate: false,
    });
  });

  it('prefetches before using pixel proximity even when turn distance is still larger', () => {
    expect(
      resolve({
        renderWindow: { start: 160, end: 180 },
        loadedRange: { start: 100, end: 260 },
        totalCount: 300,
        distanceToLoadedStartPx: 800,
        viewportHeight: 400,
      }),
    ).toEqual({
      kind: 'prefetch-before',
      request: { start: 20, end: 100, reason: 'prefetch-before' },
      immediate: false,
    });
  });

  it('prefetches before earlier without increasing the request size', () => {
    expect(
      resolve({
        renderWindow: { start: 190, end: 210 },
        loadedRange: { start: 100, end: 300 },
        totalCount: 500,
        distanceToLoadedStartPx: 10_000,
        scrollDirection: 'up',
      }),
    ).toEqual({
      kind: 'prefetch-before',
      request: { start: 20, end: 100, reason: 'prefetch-before' },
      immediate: false,
    });
  });

  it('prefetches after with enough forward buffer before the rendered window reaches the gap', () => {
    expect(
      resolve({
        renderWindow: { start: 130, end: 155 },
        loadedRange: { start: 80, end: 180 },
        totalCount: 300,
        scrollDirection: 'down',
      }),
    ).toEqual({
      kind: 'prefetch-after',
      request: { start: 180, end: 240, reason: 'prefetch-after' },
      immediate: false,
    });
  });

  it('prefetches after earlier without increasing the request size', () => {
    expect(
      resolve({
        renderWindow: { start: 200, end: 225 },
        loadedRange: { start: 100, end: 300 },
        totalCount: 500,
        distanceToLoadedStartPx: 10_000,
        scrollDirection: 'down',
      }),
    ).toEqual({
      kind: 'prefetch-after',
      request: { start: 300, end: 360, reason: 'prefetch-after' },
      immediate: false,
    });
  });

  it('uses the predicted window to prefetch before fast upward scroll reaches the gap', () => {
    expect(
      resolve({
        renderWindow: { start: 180, end: 210 },
        predictedWindow: { start: 110, end: 140 },
        loadedRange: { start: 100, end: 260 },
        totalCount: 400,
        scrollDirection: 'up',
        scrollDeltaPx: -900,
        viewportHeight: 600,
      }),
    ).toEqual({
      kind: 'prefetch-before',
      request: { start: 20, end: 100, reason: 'prefetch-before' },
      immediate: false,
    });
  });

  it('uses the predicted window to prefetch after fast downward scroll reaches the gap', () => {
    expect(
      resolve({
        renderWindow: { start: 120, end: 150 },
        predictedWindow: { start: 210, end: 250 },
        loadedRange: { start: 80, end: 260 },
        totalCount: 500,
        scrollDirection: 'down',
        scrollDeltaPx: 900,
        viewportHeight: 600,
      }),
    ).toEqual({
      kind: 'prefetch-after',
      request: { start: 260, end: 320, reason: 'prefetch-after' },
      immediate: false,
    });
  });

  it('keeps request size independent from trigger distance', () => {
    expect(
      resolve({
        renderWindow: { start: 390, end: 410 },
        loadedRange: { start: 300, end: 500 },
        totalCount: 800,
        distanceToLoadedStartPx: 10_000,
        scrollDirection: 'up',
        config: {
          ...VIRTUAL_WINDOW_CONFIG,
          prefetchTriggerUpMin: 160,
          prefetchUpMin: 80,
          prefetchUp: 50,
        },
      }),
    ).toEqual({
      kind: 'prefetch-before',
      request: { start: 220, end: 300, reason: 'prefetch-before' },
      immediate: false,
    });
  });

  it('uses scroll direction to choose between both prefetch edges', () => {
    expect(
      resolve({
        renderWindow: { start: 105, end: 175 },
        loadedRange: { start: 100, end: 180 },
        totalCount: 300,
        scrollDirection: 'down',
      }),
    ).toEqual({
      kind: 'prefetch-after',
      request: { start: 180, end: 240, reason: 'prefetch-after' },
      immediate: false,
    });

    expect(
      resolve({
        renderWindow: { start: 105, end: 125 },
        loadedRange: { start: 100, end: 300 },
        totalCount: 400,
        scrollDirection: 'down',
      }),
    ).toEqual({ kind: 'none' });

    expect(
      resolve({
        renderWindow: { start: 260, end: 295 },
        loadedRange: { start: 100, end: 300 },
        totalCount: 400,
        distanceToLoadedStartPx: 10_000,
        scrollDirection: 'up',
      }),
    ).toEqual({ kind: 'none' });
  });

  it('returns none when the rendered window has enough loaded buffer on both sides', () => {
    expect(
      resolve({
        renderWindow: { start: 190, end: 200 },
        loadedRange: { start: 80, end: 320 },
        totalCount: 300,
        distanceToLoadedStartPx: 5_000,
      }),
    ).toEqual({ kind: 'none' });
  });
});
