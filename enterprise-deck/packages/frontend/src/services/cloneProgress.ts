
export type CloneProgressEvent =
  | {
      type: 'progress';
      line: string;
      phase?: string;
      percent?: number;
      current?: number;
      total?: number;
    }
  | { type: 'done'; durationMs: number }
  | { type: 'error'; message: string };

/** Generate a short, unique correlation id usable as a clone tracker. */
export function makeCloneId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `clone_${Date.now().toString(36)}_${rand}`;
}
