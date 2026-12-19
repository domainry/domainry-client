import type { WorkspaceEventController } from '@domainry/client-core';
import type { ConversationSession } from '@praxis/protocol';
import { cloudSummary } from './cloudHistory.js';

// Other clients and delegated tasks can start runs without this window sending
// anything. Only show sessions returned by the authorized conversation list.
export function watchCloudRuns(
  workspace: string,
  initial: ConversationSession[],
  events: WorkspaceEventController,
  connect: () => Promise<void>,
  list: () => Promise<ConversationSession[]>,
  publish: (row: ReturnType<typeof cloudSummary>) => void,
  signal: AbortSignal,
) {
  const known = new Map(initial.map(row => [row.sessionId, row.lastRun?.runId]));
  const pending = new Map<string, string>();
  let replaying = true;
  let reading = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function schedule(delay = 80) {
    if (timer || reading || signal.aborted) return;
    timer = setTimeout(refresh, delay);
  }

  async function refresh() {
    timer = undefined;
    if (signal.aborted) return;
    reading = true;
    let retry = false;
    try {
      if (replaying) {
        await connect();
        replaying = false;
        // A task may already have opened the shared stream while the sidebar loaded.
        for (const run of events.runs.runs.values()) {
          if (run.workspaceId === workspace) pending.set(run.sessionId, run.runId);
        }
        // The initial event replay can contain thousands of older runs.
        for (const [id, run] of pending) if (known.get(id) === run) pending.delete(id);
        known.clear();
      }
      if (!pending.size || signal.aborted) return;
      const batch = new Map(pending);
      const rows = await list();
      if (signal.aborted) return;
      for (const row of rows) {
        const id = row.sessionId;
        const run = row.lastRun;
        if (!run || batch.get(id) !== run.runId || pending.get(id) !== run.runId) continue;
        const summary = cloudSummary(workspace, row);
        // A terminal event can overtake the list response.
        const current = events.runs.runs.get(run.runId);
        if (current && ['completed', 'cancelled', 'failed'].includes(current.status)) {
          summary.status = 'completed';
          delete summary.runKey;
        }
        publish(summary);
      }
      for (const [id, run] of batch) if (pending.get(id) === run) pending.delete(id);
    } catch {
      retry = true;
    } finally {
      reading = false;
      if (retry || pending.size) schedule(retry ? 5000 : 80);
    }
  }

  const unsubscribe = events.onEvent(({ sessionId, data }) => {
    if (replaying || !sessionId || data.event !== 'run_created') return;
    pending.set(sessionId, data.payload.runId);
    schedule();
  });
  signal.addEventListener('abort', () => {
    clearTimeout(timer);
    unsubscribe();
  }, { once: true });
  void refresh();
}
