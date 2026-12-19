import type { LocalCodeRuntime } from '../zcode/localCodeRuntime.js';
import type { Checkpoint } from './changes.js';
import { cliKey, type Session, type History } from './history.js';

export function reviewRequest(checkpoint: Checkpoint) {
  if (checkpoint.truncated || !checkpoint.files.length) throw Error('本轮变更不完整，无法审查');
  const files = checkpoint.files.map(({path, status, original, modified}) => {
    const before = original.split('\n');
    const after = modified.split('\n');
    let start = 0;
    let end = 0;
    const length = Math.min(before.length, after.length);
    while (start < length && before[start] === after[start]) start++;
    while (end < length - start && before.at(-end-1) === after.at(-end-1)) end++;
    start = Math.max(0, start - 5);
    end = Math.max(0, end - 5);
    return { path, status, startLine: start + 1, before: before.slice(start,before.length-end),
      after: after.slice(start,after.length-end) };
  });
  const data = JSON.stringify(files);
  if (new TextEncoder().encode(data).length > 192 * 1024) throw Error('本轮变更过大，请分批审查');
  return [
    'Review only these changes captured during one turn. The current workspace may have changed.',
    'Use Markdown. Begin with **Explanation**: summary. Group findings by ### P0, ### P1 or ### P2.',
    'For each issue use #### Title, then **File**: relative path, **Lines**: number and **Description**: impact and fix on separate lines.',
    data,
  ].join('\n');
}

export async function reviewTurn(runtime: Pick<LocalCodeRuntime,'reviewChanges'|'projectForSession'>,
  history: Pick<History,'checkCurrent'|'write'>, session: Session, user: string|number, status: string|number,
  signal: AbortSignal, current:()=>boolean) {
  const index = session.turns.findIndex(t => t.userMessageId === user && t.statusMessageId === status);
  const turn = session.turns[index];
  const checkpoint = turn?.changes;
  const agent = turn?.userMessage?.agentModel;
  if (!turn || !checkpoint || !cliKey(agent)) throw Error('没有可审查的本机变更');
  const assertCurrent = () => {
    signal.throwIfAborted();
    if (!current() || session.status !== 'completed' || session.turns[index]?.changes !== checkpoint)
      throw Error('任务或文件变更已更新，请重新审查');
  };
  assertCurrent();
  await history.checkCurrent(session.id);
  assertCurrent();
  const startedAt = Date.now();
  const report = await runtime.reviewChanges(runtime.projectForSession(session.id).path,
    agent, turn.userMessage?.cliOptions, reviewRequest(checkpoint), signal);
  assertCurrent();
  if (!report.trim()) throw Error('客户端未返回审查结果');
  const previous = turn.metadata;
  turn.metadata = { ...previous, stepChangesCodeReview: {
    localReport: report, subSessionId: crypto.randomUUID(), path: '', startedAt,
    statusCode: 'success', generatedAt: Date.now(),
  }};
  const updated = turn.metadata;
  try {
    await history.write(session, false, index);
  } catch (error) {
    if (turn.metadata === updated) turn.metadata = previous;
    throw error;
  }
  return report;
}
