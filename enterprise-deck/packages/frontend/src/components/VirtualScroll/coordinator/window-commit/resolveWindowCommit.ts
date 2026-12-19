import type { RenderWindow } from '../types';
import type { ResolveWindowCommitInput, WindowCommitDecision } from './types';

function isNonEmptyWindow(window: RenderWindow): boolean {
  return window.end > window.start;
}

function getWindowSize(window: RenderWindow): number {
  return Math.max(0, window.end - window.start);
}

function containsWindow(outer: RenderWindow, inner: RenderWindow): boolean {
  return inner.start >= outer.start && inner.end <= outer.end;
}

function shouldCommitForDirectionalBuffer(
  committedWindow: RenderWindow,
  visibleRange: RenderWindow,
  direction: ResolveWindowCommitInput['direction'],
): boolean {
  const leadingItems = visibleRange.start - committedWindow.start;
  const trailingItems = committedWindow.end - visibleRange.end;
  const visibleItems = getWindowSize(visibleRange);
  if (visibleItems <= 0) return true;
  if (direction === 'down') return trailingItems <= visibleItems;
  if (direction === 'up') return leadingItems <= visibleItems;
  return leadingItems <= visibleItems || trailingItems <= visibleItems;
}

export function resolveWindowCommit(input: ResolveWindowCommitInput): WindowCommitDecision {
  if (input.reason !== 'user-scroll') {
    return { kind: 'force', reason: 'explicit-flow' };
  }

  if (!isNonEmptyWindow(input.committedWindow)) {
    return { kind: 'commit', reason: 'empty-committed' };
  }

  if (!input.visibleRange || !isNonEmptyWindow(input.visibleRange)) {
    return { kind: 'commit', reason: 'visible-outside' };
  }

  if (!containsWindow(input.committedWindow, input.visibleRange)) {
    return { kind: 'commit', reason: 'visible-outside' };
  }

  if (shouldCommitForDirectionalBuffer(input.committedWindow, input.visibleRange, input.direction)) {
    return { kind: 'commit', reason: 'near-edge' };
  }

  return { kind: 'hold', reason: 'visible-covered' };
}
