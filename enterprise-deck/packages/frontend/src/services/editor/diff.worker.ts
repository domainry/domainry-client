import { computeDiff } from './diffCompute';
import type { DirtyDiffChange } from './diffCompute';

interface DiffRequest {
  id: number;
  original: string;
  current: string;
}

interface DiffResponse {
  id: number;
  changes: DirtyDiffChange[];
}

self.addEventListener('message', (e: MessageEvent<DiffRequest>) => {
  const { id, original, current } = e.data;
  try {
    const changes = computeDiff(original, current);
    const response: DiffResponse = { id, changes };
    self.postMessage(response);
  } catch {
    self.postMessage({ id, changes: [] } as DiffResponse);
  }
});
