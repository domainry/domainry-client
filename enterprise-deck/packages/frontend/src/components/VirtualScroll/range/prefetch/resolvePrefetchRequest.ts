import type { RenderWindow, VirtualRangeRequest } from '../../types';
import type { PrefetchDecision, ResolvePrefetchRequestInput } from './types';

function clampRange(request: VirtualRangeRequest, totalCount: number): VirtualRangeRequest | null {
  const start = Math.max(0, Math.min(request.start, totalCount));
  const end = Math.max(0, Math.min(request.end, totalCount));
  if (start >= end) return null;
  return { ...request, start, end };
}

function getRemainingBefore(renderWindow: RenderWindow, loadedRange: RenderWindow): number {
  return Math.max(0, renderWindow.start - loadedRange.start);
}

function getRemainingAfter(renderWindow: RenderWindow, loadedRange: RenderWindow): number {
  return Math.max(0, loadedRange.end - renderWindow.end);
}

function mergeWindows(a: RenderWindow, b: RenderWindow | undefined): RenderWindow {
  if (!b) return a;
  return {
    start: Math.min(a.start, b.start),
    end: Math.max(a.end, b.end),
  };
}

export function resolvePrefetchRequest(input: ResolvePrefetchRequestInput): PrefetchDecision {
  const totalCount = Math.max(0, input.totalCount);
  if (input.gapRequest) {
    const request = clampRange(input.gapRequest, totalCount);
    return request ? { kind: 'gap', request, immediate: true } : { kind: 'none' };
  }

  const { loadedRange, config } = input;
  const renderWindow = mergeWindows(input.renderWindow, input.predictedWindow);
  const isFastScroll =
    input.viewportHeight > 0 &&
    Math.abs(input.scrollDeltaPx) >= input.viewportHeight * config.fastScrollViewportRatio;
  const beforeTriggerTurns = Math.max(
    config.triggerUp,
    config.overscanUp + 10,
    config.prefetchTriggerUpMin,
  );
  const afterTriggerTurns = Math.max(
    config.triggerDown,
    config.overscanDown + 20,
    config.prefetchTriggerDownMin,
  );
  const baseBeforePrefetchTurns = Math.max(
    config.prefetchUp,
    config.prefetchUpMin,
  );
  const baseAfterPrefetchTurns = Math.max(
    config.prefetchDown,
    config.prefetchDownMin,
  );
  const beforePrefetchTurns = isFastScroll
    ? baseBeforePrefetchTurns * config.fastScrollPrefetchMultiplier
    : baseBeforePrefetchTurns;
  const afterPrefetchTurns = isFastScroll
    ? baseAfterPrefetchTurns * config.fastScrollPrefetchMultiplier
    : baseAfterPrefetchTurns;
  const beforeByTurns = renderWindow.start <= loadedRange.start + beforeTriggerTurns;
  const beforeByPixels =
    input.viewportHeight > 0 &&
    input.distanceToLoadedStartPx < input.viewportHeight * config.prefetchPixelViewportMultiplier;
  const shouldFetchBefore = loadedRange.start > 0 && (beforeByTurns || beforeByPixels);
  const shouldFetchAfter =
    loadedRange.end < totalCount && renderWindow.end >= loadedRange.end - afterTriggerTurns;

  const beforeRequest = shouldFetchBefore
    ? clampRange(
        {
          start: Math.min(renderWindow.start - config.overscanUp, loadedRange.start - beforePrefetchTurns),
          end: loadedRange.start,
          reason: 'prefetch-before',
        },
        totalCount,
      )
    : null;
  const afterRequest = shouldFetchAfter
    ? clampRange(
        {
          start: loadedRange.end,
          end: Math.max(renderWindow.end + config.overscanDown, loadedRange.end + afterPrefetchTurns),
          reason: 'prefetch-after',
        },
        totalCount,
      )
    : null;

  if (beforeRequest && afterRequest) {
    if (input.scrollDirection === 'down') {
      return { kind: 'prefetch-after', request: afterRequest, immediate: false };
    }
    if (input.scrollDirection === 'up') {
      return { kind: 'prefetch-before', request: beforeRequest, immediate: false };
    }
    return getRemainingBefore(renderWindow, loadedRange) <= getRemainingAfter(renderWindow, loadedRange)
      ? { kind: 'prefetch-before', request: beforeRequest, immediate: false }
      : { kind: 'prefetch-after', request: afterRequest, immediate: false };
  }

  if (beforeRequest && input.scrollDirection !== 'down') {
    return { kind: 'prefetch-before', request: beforeRequest, immediate: false };
  }
  if (afterRequest && input.scrollDirection !== 'up') {
    return { kind: 'prefetch-after', request: afterRequest, immediate: false };
  }
  return { kind: 'none' };
}
