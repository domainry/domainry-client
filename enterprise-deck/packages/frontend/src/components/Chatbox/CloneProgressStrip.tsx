import React from 'react';

import { useActiveClones } from '../../services/cloneProgressStore';

/**
 * Minimal in-flight `git clone` progress indicator rendered next to the
 * `NewTaskProjectSelector` button. Just text — no progress bar, no labels
 * beyond `Cloning N%` / `Done` / `Failed`, on purpose: the surrounding UI is
 * already busy and a chunky bar competes with the project picker.
 */
export function CloneProgressStrip(): React.JSX.Element | null {
  const clones = useActiveClones();
  if (clones.length === 0) return null;
  // We only render the most recent in-flight clone — concurrent clones from
  // this entry point are not a real use case.
  const clone = clones[clones.length - 1];
  const pct = Math.max(0, Math.min(100, Math.round(clone.percent)));
  const text =
    clone.status === 'error'
      ? `Clone failed`
      : clone.status === 'done'
      ? `Cloned`
      : `Cloning ${pct}%`;
  const color =
    clone.status === 'error'
      ? 'text-red-500'
      : clone.status === 'done'
      ? 'text-green-500'
      : 'text-foreground-500';
  return (
    <span
      className={`text-xs whitespace-nowrap ${color}`}
      title={clone.status === 'error' ? clone.errorMessage : clone.label}
    >
      {text}
    </span>
  );
}
