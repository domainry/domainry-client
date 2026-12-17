import type { WorkspaceEvent } from '@praxis/protocol';

export interface RunTiming {
  runId: string;
  started: number;
  status: string;
  firstTextMs?: number;
  totalMs?: number;
  textUpdates: number;
  provider?: string;
  requestedModel?: string;
}

function hasAssistantText(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const body = value as Record<string, unknown>;
  if (body.role === 'assistant' && Array.isArray(body.content)) {
    return body.content.some(block => block?.type === 'text' && typeof block.text === 'string' && block.text.trim());
  }
  const update = (body.update ?? body) as { sessionUpdate?: string; content?: { type?: string; text?: string } };
  return update.sessionUpdate === 'agent_message_chunk' && update.content?.type === 'text' &&
    typeof update.content.text === 'string' && !!update.content.text.trim();
}

export function createRunTimings(sessionId: string) {
  const runs = new Map<string, RunTiming>();
  const append = ({ data, occurredAt, sessionId: owner }: WorkspaceEvent): boolean => {
    if (owner !== sessionId) return false;
    if (data.event === 'run_created') {
      runs.set(data.payload.runId, { runId: data.payload.runId, started: occurredAt, status: data.payload.status, textUpdates: 0 });
      return true;
    }
    if (data.event !== 'run_status_changed' && data.event !== 'agent_session_update') return false;
    const run = runs.get(data.payload.runId);
    if (!run || run.totalMs !== undefined) return false;
    const elapsed = Math.max(0, occurredAt - run.started);
    if (data.event === 'run_status_changed') {
      run.status = data.payload.current;
      if (['cancelled', 'completed', 'failed'].includes(run.status)) run.totalMs = elapsed;
    } else {
      const body = data.payload.update.body as {
        role?: string; metadata?: { inference?: { provider?: unknown; requestedModel?: unknown } };
      } | null;
      if (!hasAssistantText(body)) return false;
      const inference = body?.role === 'assistant' ? body.metadata?.inference : undefined;
      if (typeof inference?.provider === 'string') run.provider ??= inference.provider;
      if (typeof inference?.requestedModel === 'string') run.requestedModel ??= inference.requestedModel;
      run.firstTextMs ??= elapsed;
      run.textUpdates++;
    }
    return true;
  };
  return { append, snapshot: () => Array.from(runs.values(), row => ({ ...row })).reverse() };
}
