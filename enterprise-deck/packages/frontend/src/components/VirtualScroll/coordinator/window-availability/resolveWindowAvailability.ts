import { VIRTUAL_WINDOW_CONFIG } from '../../engine/virtualWindowCore';
import type { RenderWindow } from '../types';
import type { ResolveWindowAvailabilityInput, WindowAvailability } from './types';

function isNonEmptyWindow(window: RenderWindow | null): window is RenderWindow {
  return window !== null && window.end > window.start;
}

function clampWindowToCount(window: RenderWindow, totalCount: number): RenderWindow {
  return {
    start: Math.max(0, Math.min(window.start, totalCount)),
    end: Math.max(0, Math.min(window.end, totalCount)),
  };
}

function resolveLoadedFallbackWindow(
  desiredWindow: RenderWindow,
  loadedRange: RenderWindow,
): RenderWindow | null {
  const loadedCount = loadedRange.end - loadedRange.start;
  if (loadedCount <= 0) return null;

  const fallbackSize = Math.min(
    loadedCount,
    VIRTUAL_WINDOW_CONFIG.overscanUp + VIRTUAL_WINDOW_CONFIG.overscanDown + 1,
  );
  if (fallbackSize <= 0) return null;

  if (desiredWindow.start >= loadedRange.end) {
    return {
      start: loadedRange.end - fallbackSize,
      end: loadedRange.end,
    };
  }

  return {
    start: loadedRange.start,
    end: loadedRange.start + fallbackSize,
  };
}

export function resolveWindowAvailability(
  input: ResolveWindowAvailabilityInput,
): WindowAvailability {
  const totalCount = Math.max(0, input.totalCount);
  const desiredWindow = clampWindowToCount(input.desiredWindow, totalCount);
  const loadedRange = clampWindowToCount(input.loadedRange, totalCount);
  const loadedStart = loadedRange.start;
  const loadedEnd = loadedRange.end;
  const renderStart = Math.max(desiredWindow.start, loadedStart);
  const renderEnd = Math.min(desiredWindow.end, loadedEnd);

  if (renderStart < renderEnd) {
    const renderWindow = { start: renderStart, end: renderEnd };
    if (renderStart === desiredWindow.start && renderEnd === desiredWindow.end) {
      return { kind: 'covered', desiredWindow, renderWindow };
    }
    return { kind: 'partial', desiredWindow, renderWindow };
  }

  return {
    kind: 'gap',
    desiredWindow,
    fallbackWindow: isNonEmptyWindow(input.committedWindow)
      ? input.committedWindow
      : resolveLoadedFallbackWindow(desiredWindow, loadedRange),
    rangeRequest: desiredWindow,
  };
}
