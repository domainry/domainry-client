import type { Workspace } from '@praxis/protocol';
import type { IdentitySession } from '../console_auth.js';

type Row = { sessionId: string; updatedAt: string | null; title: string | null };
const maxAge = 15 * 60_000;
// The first run is immutable and checked against the server before use.
const startMaxAge = 24 * 60 * 60_000;
const maxRows = 50;

export function sessionIndexKey(origin: string, session: IdentitySession, ws: Workspace) {
  return 'praxis:recent:' + JSON.stringify([
    origin, session.tenantId, session.user.user_id, ws.workspaceId, ws.createdAt, ws.activeRuntimeId,
  ]);
}

export function saveSessionIndex(key: string, rows: Row[]) {
  try {
    // Remote titles can contain the user's first prompt. Persist only opaque IDs and timestamps.
    const items = rows.slice(0, maxRows).map(({ sessionId, updatedAt }) => [sessionId, updatedAt]);
    localStorage.setItem(key, JSON.stringify({ at: Date.now(), rootItems: items }));
  } catch {
    // A full or disabled WebView storage must not fail the network refresh.
  }
}

export function readSessionIndex(key: string): Row[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const { at, rootItems: items } = JSON.parse(raw);
    const age = Date.now() - at;
    if (Number.isFinite(age) && age >= 0 && age < maxAge && Array.isArray(items)) {
      return items.slice(0, maxRows).flatMap(item =>
        Array.isArray(item) && typeof item[0] === 'string' && typeof item[1] === 'string'
          && Number.isFinite(Date.parse(item[1]))
          ? [{ sessionId: item[0], updatedAt: item[1], title: null }]
          : [],
      );
    }
    localStorage.removeItem(key);
  } catch {
    return [];
  }
  return [];
}

type SessionStart = { lastSequence?: number; sequence: number; runId: string; at: number };

export function readSessionStarts(key: string) {
  const starts = new Map<string, SessionStart>();
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(key + ':starts') ?? '[]');
    if (!Array.isArray(rows)) return starts;
    const now = Date.now();
    for (const row of rows.slice(0, maxRows)) {
      if (!Array.isArray(row)) continue;
      const [id, sequence, runId, at, last] = row;
      if (typeof id === 'string' && Number.isSafeInteger(sequence) && sequence > 0 &&
          typeof runId === 'string' && Number.isFinite(at) && at <= now && now - at < startMaxAge) {
        const lastSequence = Number.isSafeInteger(last) && last >= sequence ? last : undefined;
        starts.set(id, { sequence, runId, at, lastSequence });
      }
    }
  } catch {
    // Unavailable storage only disables the replay optimization.
  }
  return starts;
}

export function saveSessionStarts(key: string, starts: Map<string, SessionStart>) {
  try {
    const rows = Array.from(starts, ([id, { sequence, runId, at, lastSequence }]) => [id, sequence, runId, at, lastSequence]);
    localStorage.setItem(key + ':starts', JSON.stringify(rows.slice(-maxRows)));
  } catch {
    // Replay can always fall back to the workspace origin.
  }
}
