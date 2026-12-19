import type { TurnBoundaryId } from '@verdent/shared';
import { useEffect, useState } from 'react';
import type { ModelTransport } from '@/models/modelTransport';

type CheckpointSessions = Pick<
  ModelTransport['sessions'],
  'getCheckpointFileContent' | 'getTurnCheckpointIds'
>;

export interface CheckpointFileContentTransport {
  readonly sessions: CheckpointSessions;
}

const MAX_CHECKPOINT_FILES_PER_TRANSPORT = 50;
const checkpointFileCaches = new WeakMap<
  CheckpointFileContentTransport,
  Map<string, Promise<string>>
>();

function checkpointFileCacheKey(
  scopeKey: string,
  sessionId: string,
  checkpointId: string,
  filePath: string,
): string {
  return JSON.stringify([scopeKey, sessionId, checkpointId, filePath]);
}

function getTransportCache(
  transport: CheckpointFileContentTransport,
): Map<string, Promise<string>> {
  const existing = checkpointFileCaches.get(transport);
  if (existing) return existing;

  const cache = new Map<string, Promise<string>>();
  checkpointFileCaches.set(transport, cache);
  return cache;
}

/**
 * Checkpoint contents are immutable for a fixed session/checkpoint/path tuple.
 * Cache both in-flight and completed reads so Strict Mode, virtualized remounts,
 * and multiple file activity rows do not repeat the same HTTP or Electron IPC call.
 */
export function readCheckpointFileContent(
  transport: CheckpointFileContentTransport,
  scopeKey: string,
  sessionId: string,
  checkpointId: string,
  filePath: string,
): Promise<string> {
  const cache = getTransportCache(transport);
  const key = checkpointFileCacheKey(scopeKey, sessionId, checkpointId, filePath);
  const cached = cache.get(key);
  if (cached) return cached;

  const request = transport.sessions.getCheckpointFileContent(sessionId, checkpointId, filePath);
  cache.set(key, request);

  if (cache.size > MAX_CHECKPOINT_FILES_PER_TRANSPORT) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }

  void request.catch(() => {
    if (cache.get(key) === request) cache.delete(key);
  });
  return request;
}

export async function resolveFileActivityCheckpointId(
  directCheckpointId: string | null | undefined,
  userMessageId: TurnBoundaryId | null | undefined,
  statusMessageId: TurnBoundaryId | null | undefined,
  resolveTurnCheckpointIds: (
    userMessageId: TurnBoundaryId,
    statusMessageId: TurnBoundaryId,
  ) => Promise<{ fromCheckpointId: string } | null>,
): Promise<string | undefined> {
  if (directCheckpointId) return directCheckpointId;
  if (userMessageId == null || statusMessageId == null) return undefined;

  const resolved = await resolveTurnCheckpointIds(userMessageId, statusMessageId);
  return resolved?.fromCheckpointId;
}

interface UseCheckpointFileContentOptions {
  active: boolean;
  transport: CheckpointFileContentTransport;
  scopeKey: string;
  sessionId: string | null | undefined;
  directCheckpointId: string | null | undefined;
  userMessageId: TurnBoundaryId | null | undefined;
  statusMessageId: TurnBoundaryId | null | undefined;
  filePath: string;
}

interface CheckpointFileSnapshot {
  requestKey: string;
  content: string;
}

export function useCheckpointFileContent({
  active,
  transport,
  scopeKey,
  sessionId,
  directCheckpointId,
  userMessageId,
  statusMessageId,
  filePath,
}: UseCheckpointFileContentOptions): string | undefined {
  const requestKey =
    active && sessionId && filePath
      ? JSON.stringify([
          scopeKey,
          sessionId,
          directCheckpointId ?? null,
          userMessageId ?? null,
          statusMessageId ?? null,
          filePath,
        ])
      : undefined;
  const [snapshot, setSnapshot] = useState<CheckpointFileSnapshot>();

  useEffect(() => {
    if (!requestKey || !sessionId) return;

    let cancelled = false;
    void (async () => {
      try {
        const checkpointId = await resolveFileActivityCheckpointId(
          directCheckpointId,
          userMessageId,
          statusMessageId,
          (uid, sid) => transport.sessions.getTurnCheckpointIds(sessionId, uid, sid),
        );
        if (!checkpointId || cancelled) return;

        const content = await readCheckpointFileContent(
          transport,
          scopeKey,
          sessionId,
          checkpointId,
          filePath,
        );
        if (!cancelled) setSnapshot({ requestKey, content });
      } catch {
        // The activity row keeps its synchronous diff when a checkpoint is unavailable.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    requestKey,
    transport,
    scopeKey,
    sessionId,
    directCheckpointId,
    userMessageId,
    statusMessageId,
    filePath,
  ]);

  return snapshot && snapshot.requestKey === requestKey ? snapshot.content : undefined;
}
