import { useSyncExternalStore } from 'react';

import type { CloneProgressEvent } from './cloneProgress';

/**
 * Global view of in-flight `git clone` operations, keyed by `cloneId`. The
 * `NewTaskProjectSelector` (or any future caller) registers/updates entries
 * here as SSE events stream in; the `Chatbox` header subscribes via the
 * `useActiveClones()` hook to render a compact progress strip next to the
 * project selector.
 *
 * Design note: a tiny external store (no React context, no zustand) keeps
 * the change blast-radius small — no provider wrapping required and the
 * desktop client (which never starts clones via SSE) pays zero runtime cost.
 */
export interface ActiveClone {
  cloneId: string;
  /** Human-readable label, typically `owner/repo`. */
  label: string;
  phase: string;
  percent: number;
  current?: number;
  total?: number;
  status: 'cloning' | 'done' | 'error';
  errorMessage?: string;
  /** Wall-clock time the clone started; used to auto-prune stale entries. */
  startedAt: number;
}

type Listener = () => void;

const state = new Map<string, ActiveClone>();
const listeners = new Set<Listener>();
// Cached immutable array snapshot. We MUST return the same reference between
// emits — `useSyncExternalStore` calls `getSnapshot()` on every render and
// uses `Object.is` equality to decide whether to re-render. If we returned
// `Array.from(state.values())` every time, React would either infinite-loop
// (different ref every call) or with the Map directly never re-render
// (mutating same Map ref looks unchanged).
let snapshot: ActiveClone[] = [];

function emit(): void {
  snapshot = Array.from(state.values());
  for (const listener of listeners) listener();
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): ActiveClone[] {
  return snapshot;
}

/** Subscribe a component to the active-clone list. */
export function useActiveClones(): ActiveClone[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function startClone(cloneId: string, label: string): void {
  state.set(cloneId, {
    cloneId,
    label,
    phase: 'Starting',
    percent: 0,
    status: 'cloning',
    startedAt: Date.now(),
  });
  emit();
}

export function applyCloneEvent(cloneId: string, event: CloneProgressEvent): void {
  const current = state.get(cloneId);
  if (!current) return;
  if (event.type === 'progress') {
    const percent =
      typeof event.percent === 'number'
        ? normalizeClonePercent(event.phase, event.percent, current.percent)
        : current.percent;
    state.set(cloneId, {
      ...current,
      phase: event.phase || current.phase,
      percent,
      current: event.current,
      total: event.total,
    });
  } else if (event.type === 'done') {
    state.set(cloneId, { ...current, status: 'done', percent: 100 });
    // Auto-prune the success entry after a beat so the strip clears itself.
    setTimeout(() => finishClone(cloneId), 1200);
  } else if (event.type === 'error') {
    state.set(cloneId, { ...current, status: 'error', errorMessage: event.message });
    // Keep errors visible a bit longer so the user can read the cause.
    setTimeout(() => finishClone(cloneId), 4000);
  }
  emit();
}

export function finishClone(cloneId: string): void {
  if (!state.delete(cloneId)) return;
  emit();
}

export function normalizeClonePercent(phase: string | undefined, percent: number, previousPercent = 0): number {
  const clampedPercent = Math.max(0, Math.min(100, percent));
  const phaseRange = getPhaseRange(phase);
  const weightedPercent = phaseRange
    ? phaseRange.start + (clampedPercent / 100) * (phaseRange.end - phaseRange.start)
    : clampedPercent;
  return Math.max(previousPercent, Math.min(99, weightedPercent));
}

function getPhaseRange(phase: string | undefined): { start: number; end: number } | undefined {
  switch (phase) {
    case 'Enumerating objects':
    case 'Counting objects':
      return { start: 0, end: 10 };
    case 'Compressing objects':
      return { start: 10, end: 20 };
    case 'Receiving objects':
      return { start: 20, end: 90 };
    case 'Resolving deltas':
      return { start: 90, end: 99 };
    default:
      return undefined;
  }
}
