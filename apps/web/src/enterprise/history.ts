import type { Checkpoint } from './changes.js';
import type { LocalProgress, LocalCodeRuntime } from '../zcode/localCodeRuntime.js';
import type { ChatTurnStateMachine } from '../../../../enterprise-deck/packages/shared/dist/functions/index.js';

type Turn = ReturnType<ChatTurnStateMachine['getInitialState']>;
type CliKey = 'codex/default' | 'claudecode/default';

export function cliKey(key: unknown): key is CliKey {
  return key === 'codex/default' || key === 'claudecode/default';
}

export interface Session {
  sharedRevision?: number;
  runKey?: string;
  id: string;
  name: string;
  status: string;
  seq: number;
  turns: (Turn & { changes?: Checkpoint; nativeTaskId?: string })[];
  parentSessionId?: string;
  pendingForks?: Partial<Record<CliKey, string>>;
  createdAt: Date;
  updatedAt: Date;
  progress?: LocalProgress;
  pinnedAt?: Date | null;
  archived?: boolean;
  unread?: boolean;
}

export function forkHistory(source: Session, boundary: string | number, id: string): Session {
  const index = source.turns.findIndex((turn) => turn.statusMessageId === boundary);
  const selected = source.turns[index];
  if (!selected?.nativeTaskId || !cliKey(selected.userMessage?.agentModel))
    throw Error('仅支持复制有本机复制点的已完成回复');
  const pendingForks: Partial<Record<CliKey, string>> = {};
  const turns = structuredClone(source.turns.slice(0, index + 1));
  // Numeric message IDs are also used for global metadata lookups.
  const first = Math.floor(Math.random() * (Number.MAX_SAFE_INTEGER / 2)) + 2 ** 52;
  turns.forEach((turn, i) => {
    // Each CLI has its own history. Fork each one lazily at its last included reply.
    const key = turn.userMessage?.agentModel;
    if (turn.nativeTaskId && cliKey(key)) pendingForks[key] = turn.nativeTaskId;
    turn.userMessageId = first + i * 2;
    turn.statusMessageId = first + i * 2 + 1;
    turn.isBeforeForkPoint = true;
    turn.isForkBoundary = i === index;
    delete turn.changes;
    delete turn.userCheckpointId;
    delete turn.statusCheckpointId;
    if (turn.metadata) {
      delete turn.metadata.checkpoint;
      if (turn.metadata.stepChangesCodeReview?.localReport) delete turn.metadata.stepChangesCodeReview;
    }
  });
  const now = new Date();
  return {
    id, parentSessionId: source.id, pendingForks, turns,
    name: '副本 · ' + source.name, status: 'completed', seq: 0, createdAt: now, updatedAt: now,
  };
}

type Cursor =
  | { type: 'offset'; globalIndex: number }
  | { type: 'before' | 'after'; userMessageId: string | number }
  | { type: 'around'; messageId: string | number };

export function historyWindow(session: Session, options: { limit?: number; cursor?: Cursor } = {}) {
  const { turns, seq } = session;
  const { cursor } = options;
  const limit = Math.max(1, Math.floor(options.limit || 30));
  const index = !cursor
    ? -1
    : cursor.type === 'offset'
      ? cursor.globalIndex
      : turns.findIndex((t) =>
          cursor.type === 'around'
            ? [t.userMessageId, t.statusMessageId].some(
                (id) => id != null && String(id) === String(cursor.messageId),
              )
            : String(t.userMessageId) === String(cursor.userMessageId),
        );
  let end = turns.length;
  if (cursor?.type === 'before') end = Math.max(0, index);
  if (cursor?.type === 'after') end = index < 0 ? 0 : Math.min(end, index + 1 + limit);
  if ((cursor?.type === 'around' || cursor?.type === 'offset') && index >= 0)
    end = Math.min(end, Math.max(limit, index + Math.ceil(limit / 2)));
  const start = cursor?.type === 'after' ? index + 1 : Math.max(0, end - limit);
  return {
    turns: structuredClone(turns.slice(start, end)),
    seq,
    historyVersion: 1,
    hasMoreBefore: start > 0,
    hasMoreAfter: end < turns.length,
    anchorIndex: cursor?.type === 'around' && index >= 0 ? index - start : -1,
    totalTurnCount: turns.length,
    loadedStartIndex: start,
    startIndex: start,
  };
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Each user has a separate key range. Write only the active turn with its sequence
// number so an interrupted write cannot leave a newer cursor than the transcript.
export class History {
  private constructor(
    private db: IDBDatabase,
    private scope: string,
    private runtime: LocalCodeRuntime,
  ) {}
  static async open(scope: string, runtime: LocalCodeRuntime) {
    const req = indexedDB.open('verdent.local.history', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('sessions');
      req.result.createObjectStore('turns');
    };
    return new History(await result(req), scope, runtime);
  }
  private revisions = new Map<string, number>();
  private writes = new Map<string, Promise<void>>();

  async index(projects = this.runtime.deckProjects) {
    type Row = { id: string; revision: number; client: 'Codex' | 'Claude Code' };
    for (const project of projects) {
      const rows = await this.runtime.deckHistory<Row[]>(project.path, { action: 'list' });
      for (const { id, revision, client } of rows) {
        this.runtime.attachHistory(id, project, client);
        this.revisions.set(id, revision);
      }
    }
  }

  close() {
    this.db.close();
  }
  private range(id: string) {
    return IDBKeyRange.bound([this.scope, id, 0], [this.scope, id, Number.MAX_SAFE_INTEGER]);
  }
  async load(id: string): Promise<Session | undefined> {
    const tx = this.db.transaction(['sessions', 'turns']);
    const [meta, turns] = await Promise.all([
      result(tx.objectStore('sessions').get([this.scope, id])),
      result(tx.objectStore('turns').getAll(this.range(id))),
    ]);
    const revision = this.revisions.get(id);
    // Running records are resolved against the current Code process. A cached
    // cursor alone cannot establish that the task still exists.
    if (revision === meta?.sharedRevision && meta?.status !== 'running')
      return meta && { ...meta, turns };
    if (!revision) {
      await this.cache({ ...meta, turns }, true, 'all');
      return;
    }
    const root = this.runtime.projectForSession(id).path;
    const read = () => this.runtime.deckHistory<{ session: Session; revision: number }>(root, { action: 'read', id });
    let row = await read();
    // A second window may be opening between reservation and task admission.
    for (let i = 0; i < 8 && row.session.status === 'running' && !row.session.progress; i++) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      row = await read();
    }
    if (row.session.status === 'running' && row.session.progress && meta?.status === 'running' &&
        meta.sharedRevision === row.revision && meta.progress?.taskId === row.session.progress.taskId)
      return { ...meta, turns };
    const session = restoreShared(row.session, row.revision);
    this.revisions.set(id, row.revision);
    await this.cache(session, false, 'all');
    return session;
  }
  async reserve(session: Session) {
    const { id } = session;
    await this.writes.get(id);
    const revision = this.revisions.get(id) ?? 0;
    const root = this.runtime.projectForSession(id).path;
    await this.runtime.deckHistory(root, {
      action: 'save', id, revision, session, client: this.runtime.selectedModel(id),
    });
    session.sharedRevision = revision + 1;
    this.revisions.set(id, revision + 1);
  }

  async checkCurrent(id: string) {
    await this.writes.get(id);
    const revision = this.revisions.get(id);
    if (!revision) return;
    const root = this.runtime.projectForSession(id).path;
    const rows = await this.runtime.deckHistory<{ id: string; revision: number }[]>(root, { action: 'list' });
    if (rows.find((row) => row.id === id)?.revision !== revision)
      throw Error('任务已在其他窗口更新，请刷新后重试');
  }

  write(session: Session, remove = false, index: number | 'all' = session.turns.length - 1, finishing = false): Promise<void> {
    if (session.status === 'running') return this.cache(session, remove, index);
    const { id } = session;
    const root = this.runtime.projectForSession(id).path;
    const client = this.runtime.selectedModel(id);
    const snapshot = structuredClone(session);
    // Finish the local recovery record even if the shared write later fails.
    const cached = remove ? Promise.resolve() : this.cache(snapshot, false, index);
    const pending = Promise.all([this.writes.get(id), cached]).then(async () => {
      const revision = this.revisions.get(id) ?? 0;
      if (!remove || revision) {
        const action = remove ? { action: 'delete', id, revision }
          : { action: 'save', id, revision, session: snapshot, client };
        try {
          await this.runtime.deckHistory(root, action);
        } catch (error) {
          // Two readers can finish the same task. Accept only that exact
          // completion, never overwrite a subsequent edit or a different run.
          if (!finishing || !snapshot.runKey || session.sharedRevision !== revision) throw error;
          const row = await this.runtime.deckHistory<{ session: Session; revision: number }>(
            root, { action: 'read', id },
          );
          if (!sameCompletion(snapshot, revision, row)) throw error;
          this.revisions.set(id, row.revision);
          session.sharedRevision = row.revision;
          if (session.status === 'completed') await this.cache(restoreShared(row.session, row.revision), false, 'all');
          return;
        }
      }
      if (remove) this.revisions.delete(id);
      else {
        snapshot.sharedRevision = session.sharedRevision = revision + 1;
        this.revisions.set(id, revision + 1);
      }
      // A new turn may already have written a newer local progress cursor.
      if (remove || session.status === 'completed') await this.cache(snapshot, remove, index);
    });
    this.writes.set(id, pending);
    return pending.finally(() => {
      if (this.writes.get(id) === pending) this.writes.delete(id);
    });
  }
  private cache(session: Session, remove: boolean, index: number | 'all'): Promise<void> {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['sessions', 'turns'], 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? Error('本机任务记录保存失败'));
      const records = tx.objectStore('sessions');
      const data = tx.objectStore('turns');
      const { turns, ...meta } = session;
      const key = [this.scope, session.id];
      try {
        if (remove) {
          records.delete(key);
          data.delete(this.range(session.id));
        } else {
          records.put(meta, key);
          if (index === 'all') {
            data.delete(this.range(session.id));
            turns.forEach((turn, i) => data.put(turn, [...key, i]));
          } else if (turns[index]) data.put(turns[index], [...key, index]);
        }
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
  }
}

export function restoreShared(session: Session, revision: number): Session {
  return {
    ...session,
    sharedRevision: revision,
    createdAt: new Date(session.createdAt),
    updatedAt: new Date(session.updatedAt),
    pinnedAt: session.pinnedAt ? new Date(session.pinnedAt) : null,
  };
}

export function sameCompletion(local: Session, revision: number, row: { session: Session; revision: number }) {
  // seq counts UI chunks, which vary with polling intervals and replay.
  return !!local.runKey && row.revision === revision + 1 && row.session.status === 'completed' &&
    row.session.runKey === local.runKey && row.session.turns.length === local.turns.length &&
    row.session.id === local.id && row.session.turns.at(-1)?.nativeTaskId === local.turns.at(-1)?.nativeTaskId;
}
