import assert from 'node:assert/strict';
import test from 'node:test';
import { sameCompletion, restoreShared, forkHistory, historyWindow, type Session } from '../src/enterprise/history.ts';
import { changes, summary } from '../src/enterprise/changes.ts';

const file = { path: 'a.py', original: 'old', modified: 'new', status: 'M', additions: 1, deletions: 1 };
const sample = () =>
  ({
    seq: 15,
    turns: Array.from({ length: 5 }, (_, i) => ({
      userMessageId: i + 1,
      statusMessageId: i + 11,
      userCheckpointId: 'from' + i,
      statusCheckpointId: 'to' + i,
      changes: { files: [{ ...file, modified: 'v' + i }], truncated: false },
    })),
  }) as unknown as Session;

test('Deck history pages before, after and around a message are independent snapshots', () => {
  const session = sample();
  const page = (type: 'before' | 'after', id: number) =>
    historyWindow(session, { cursor: { type, userMessageId: id }, limit: 2 }).turns.map(
      (t) => t.userMessageId,
    );
  assert.deepEqual(page('before', 3), [1, 2]);
  assert.deepEqual(page('after', 3), [4, 5]);
  assert.deepEqual(page('after', 5), []);
  const middle = historyWindow(session, { cursor: { type: 'around', messageId: 3 }, limit: 3 });
  assert.equal(middle.anchorIndex, 1);
  assert.equal(middle.startIndex, 1);
  assert.equal(middle.hasMoreAfter, true);
  assert.equal(middle.hasMoreBefore, true);
  assert.equal(middle.seq, 15);
  assert.notEqual(middle.turns[0], session.turns[1]);
});

test('file review resolves only matching turn boundaries and requested paths', () => {
  const session = sample();
  assert.deepEqual(changes(session, 'sessions:getTurnCheckpointIds', [2, 12]), {
    fromCheckpointId: 'from1',
    toCheckpointId: 'to1',
  });
  assert.deepEqual(changes(session, 'sessions:getCheckpointDiffFileList', ['from1', 'to1']), ['a.py']);
  assert.throws(() => changes(session, 'sessions:getCheckpointDiff', ['from1', 'to2']));
  assert.deepEqual(changes(session, 'sessions:getCheckpointDiffContents', ['from1', 'to1', ['other']]), []);
  assert.equal(changes(session, 'sessions:getCheckpointFileContent', ['to2', 'a.py']), 'v2');
  assert.deepEqual(summary(session.turns[0]!.changes!).files, [
    { path: 'a.py', status: 'M', additions: 1, deletions: 1 },
  ]);
});

import { planDiscard } from '../src/enterprise/changes.ts';
test('discard validates both boundaries, later edits and selected paths', () => {
  const s = sample();
  const options = { mode: 'selected-files', expectedCheckpointId: 'to4', filePaths: ['a.py'] };
  assert.throws(() => planDiscard(s, 'from3', 15, options));
  assert.throws(() => planDiscard(s, 'from3', 14, { ...options, expectedCheckpointId: 'to3' }), /后续/);
  assert.throws(() => planDiscard(s, 'from4', 15, { ...options, filePaths: ['other'] }));
  assert.throws(() => planDiscard(s, 'from4', 15, { ...options, filePaths: ['a.py', 'a.py'] }));
  const turn = s.turns[4]!;
  turn.changes!.files.push(
    { ...file, path: 'new', status: 'A', modified: '' },
    { ...file, path: 'deleted', status: 'D', original: '' },
  );
  const plan = planDiscard(s, 'from4', 15, { ...options, filePaths: ['new', 'deleted'] });
  assert.deepEqual(plan.restore, [
    { path: 'new', expected: '', original: null },
    { path: 'deleted', expected: null, original: '' },
  ]);
  assert.deepEqual(
    plan.remaining.files.map((f) => f.path),
    ['a.py'],
  );
  assert.equal(turn.changes!.files.length, 3);
});

test('fork copies the requested prefix without inheriting live state or rollback targets', () => {
  const source = sample();
  source.id = 'original';
  source.name = 'source';
  source.status = 'running';
  source.progress = { taskId: 'later', cursor: 4, tools: [] };
  Object.assign(source.turns[1]!, { nativeTaskId: 'chosen', userMessage: { agentModel: 'codex/default' } });
  const copy = forkHistory(source, 12, 'new');
  assert.equal(copy.parentSessionId, source.id);
  assert.equal(copy.pendingForks?.['codex/default'], 'chosen');
  assert.equal(copy.status, 'completed');
  assert.equal(copy.progress, undefined);
  assert.deepEqual(copy.turns.map(t => t.isForkBoundary), [false, true]);
  assert.ok(copy.turns.every(t => t.isBeforeForkPoint && !t.changes && !t.statusCheckpointId));
  assert.ok(copy.turns.every(t => !source.turns.some(s => s.statusMessageId === t.statusMessageId)));
  assert.equal(source.turns.length, 5);
  assert.ok(source.turns[1]!.changes);
  assert.throws(() => forkHistory(source, 11, 'no-marker'));
  assert.throws(() => forkHistory(source, 999, 'not-found'));
});

test('mixed CLI fork uses each client’s last included reply and ignores later source turns', () => {
  const source = sample();
  ['codex/default', 'claudecode/default', 'claudecode/default', 'codex/default'].forEach((agentModel, i) => {
    Object.assign(source.turns[i]!, { nativeTaskId: 'task-' + i, userMessage: { agentModel } });
  });
  const copy = forkHistory(source, 13, 'child');
  assert.equal(copy.turns.at(-1)?.userMessage?.agentModel, 'claudecode/default');
  assert.deepEqual(copy.pendingForks, { 'codex/default': 'task-0', 'claudecode/default': 'task-2' });
  assert.equal(source.pendingForks, undefined);
});

test('shared conversation restores dates, model options, native references and checkpoint data', () => {
  const saved = sample();
  const updatedAt = new Date('2026-12-17T04:30:00Z');
  Object.assign(saved, { createdAt: updatedAt, updatedAt, pinnedAt: updatedAt });
  Object.assign(saved.turns[0], {
    nativeTaskId: 'task-one',
    userMessage: { agentModel: 'codex/default', cliOptions: { model: 'm', approvalMode: 'ask' } },
  });
  const loaded = restoreShared(JSON.parse(JSON.stringify(saved)), 3);
  assert.deepEqual(loaded, { ...saved, sharedRevision: 3 });
  assert.equal(loaded.updatedAt.getTime(), updatedAt.getTime());
});

test('two clients can acknowledge only the same finished CLI turn at the next revision', () => {
  const local = { ...sample(), id: 'one', status: 'completed', runKey: 'request-A' };
  local.turns.at(-1)!.nativeTaskId = 'task-A';
  const matches = (changes: Partial<Session>, revision = 3) =>
    sameCompletion(local, 2, { session: { ...local, ...changes }, revision });
  assert.ok(matches({}));
  assert.ok(!matches({}, 4));
  assert.ok(!matches({ status: 'running' }));
  assert.ok(!matches({ runKey: 'request-B' }));
  assert.ok(!matches({ id: 'two' }));
  assert.ok(!matches({ turns: sample().turns }));
  assert.ok(matches({ seq: local.seq + 1 }));
  assert.ok(!matches({ turns: local.turns.slice(1) }));
});
