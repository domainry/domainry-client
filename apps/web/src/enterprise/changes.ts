import type { Session } from './history.js';

export interface FileChange {
  path: string;
  original: string;
  modified: string;
  status: 'A' | 'M' | 'D';
  additions: number;
  deletions: number;
}
export interface Checkpoint {
  files: FileChange[];
  truncated: boolean;
}

export function summary(checkpoint: Checkpoint) {
  const files = checkpoint.files.map(({ path, status, additions, deletions }) => ({
    path,
    status,
    additions,
    deletions,
  }));
  return { fileChangesCount: files.length, files, truncated: checkpoint.truncated };
}

export function changes(session: Session, channel: string, args: unknown[]) {
  const [from, to, paths] = args;
  const turns = session.turns;
  if (channel === 'sessions:getSessionFullDiff') {
    const files = new Map<string, FileChange>();
    for (const turn of turns) {
      for (const file of turn.changes?.files ?? []) {
        const first = files.get(file.path);
        if (!first) {
          files.set(file.path, file);
          continue;
        }
        const status = first.status === 'A' ? 'A' : file.status === 'D' ? 'D' : 'M';
        if (
          (first.status === 'A' && file.status === 'D') ||
          (first.status !== 'A' && file.status !== 'D' && first.original === file.modified)
        ) {
          files.delete(file.path);
        } else files.set(file.path, { ...file, original: first.original, status });
      }
    }
    return Array.from(files.values());
  }
  if (channel === 'sessions:getTurnCheckpointIds' || channel === 'sessions:getAndUpdateDiffStatus') {
    const turn = turns.find((t) => t.userMessageId === from && t.statusMessageId === to);
    if (!turn) return null;
    return channel === 'sessions:getTurnCheckpointIds'
      ? { fromCheckpointId: turn.userCheckpointId, toCheckpointId: turn.statusCheckpointId }
      : (turn.metadata?.checkpoint ?? null);
  }
  if (channel === 'sessions:getCheckpointFileContent') {
    const turn = turns.find((t) => t.userCheckpointId === from || t.statusCheckpointId === from);
    const entry = turn?.changes?.files.find((f) => f.path === to);
    return entry ? (turn?.userCheckpointId === from ? entry.original : entry.modified) : null;
  }
  const turn = turns.find((t) => t.userCheckpointId === from && t.statusCheckpointId === to);
  if (!turn?.changes) throw Error('找不到此轮文件变更');
  const { files } = turn.changes;
  if (channel === 'sessions:getCheckpointDiffFileList') return files.map((f) => f.path);
  return structuredClone(Array.isArray(paths) ? files.filter((f) => paths.includes(f.path)) : files);
}

export function planDiscard(
  session: Session,
  from: string,
  messageId: number,
  options: { mode?: string; expectedCheckpointId?: string; filePaths?: string[] } = {},
) {
  if (options.mode !== 'selected-files') throw Error('请通过本轮变更选择需要放弃的文件');
  const index = session.turns.findIndex(
    (t) =>
      t.statusMessageId === messageId &&
      t.userCheckpointId === from &&
      t.statusCheckpointId === options.expectedCheckpointId,
  );
  const turn = session.turns[index];
  const checkpoint = turn?.changes;
  const paths = options.filePaths;
  if (!from || !options.expectedCheckpointId || !checkpoint || !Array.isArray(paths) || !paths.length)
    throw Error('找不到对应的文件版本');
  const selected = new Set(paths);
  const files = checkpoint.files.filter((f) => selected.has(f.path));
  if (files.length !== paths.length || selected.size !== paths.length)
    throw Error('文件不属于本轮变更，请刷新后重试');
  if (session.turns.slice(index + 1).some((t) => t.changes?.files.some((f) => selected.has(f.path))))
    throw Error('后续任务已修改该文件，请先检查最新变更');
  return {
    index,
    remaining: { ...checkpoint, files: checkpoint.files.filter((f) => !selected.has(f.path)) },
    restore: files.map((f) => ({
      path: f.path,
      expected: f.status === 'D' ? null : f.modified,
      original: f.status === 'A' ? null : f.original,
    })),
    inverse: files.map((f) => ({
      ...f,
      status: f.status === 'A' ? ('D' as const) : f.status === 'D' ? ('A' as const) : ('M' as const),
    })),
  };
}
