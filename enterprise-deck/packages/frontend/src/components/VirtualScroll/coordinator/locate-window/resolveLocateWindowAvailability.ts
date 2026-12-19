import type { RenderWindow } from '../types';
import type {
  LocateWindowAvailability,
  ResolveLocateWindowAvailabilityInput,
} from './types';

function clampWindow(window: RenderWindow, totalCount: number): RenderWindow {
  return {
    start: Math.max(0, Math.min(window.start, totalCount)),
    end: Math.max(0, Math.min(window.end, totalCount)),
  };
}

export function resolveLocateWindowAvailability(
  input: ResolveLocateWindowAvailabilityInput,
): LocateWindowAvailability {
  const totalCount = Math.max(0, input.totalCount);
  if (input.targetIndex < 0 || input.targetIndex >= totalCount) {
    return { kind: 'invalid' };
  }

  const desiredWindow = clampWindow(input.desiredWindow, totalCount);
  const loadedRange = clampWindow(input.loadedRange, totalCount);
  const targetLoaded =
    input.targetIndex >= loadedRange.start && input.targetIndex < loadedRange.end;
  const renderStart = Math.max(desiredWindow.start, loadedRange.start);
  const renderEnd = Math.min(desiredWindow.end, loadedRange.end);
  const desiredCovered = renderStart === desiredWindow.start && renderEnd === desiredWindow.end;

  if (targetLoaded && desiredCovered) {
    return {
      kind: 'covered',
      desiredWindow,
      renderWindow: desiredWindow,
    };
  }

  return {
    kind: 'gap',
    desiredWindow,
    rangeRequest: desiredWindow,
  };
}
