import assert from 'node:assert/strict';
import test from 'node:test';
import { ProjectRuleDraft } from '../../../enterprise-deck/packages/frontend/src/components/ProjectPage/projectRuleDraft.ts';

test('blur and closing the project modal persist exact rule snapshots in order', async () => {
  const writes: string[][] = [];
  let release!: () => void;
  const first = new Promise<void>(resolve => { release = resolve; });
  const draft = new ProjectRuleDraft('original', async (text, previous) => {
    writes.push([text, previous]);
    await first;
  });
  draft.text = 'first edit';
  const blur = draft.save();
  await Promise.resolve();
  draft.text = 'newer edit';
  const later = draft.save();
  const close = draft.save();
  assert.deepEqual(writes, [['first edit', 'original']]);
  release();
  await Promise.all([blur, later, close]);
  assert.deepEqual(writes, [['first edit', 'original'], ['newer edit', 'first edit']]);
});

test('a failed write does not advance the saved revision or prevent the next save', async () => {
  const writes: string[][] = [];
  const draft = new ProjectRuleDraft('original', async (text, previous) => {
    writes.push([text, previous]);
    if (writes.length === 1) throw Error('busy');
  });
  draft.text = 'retry';
  await assert.rejects(draft.save(), /busy/);
  await draft.save();
  assert.deepEqual(writes, [['retry', 'original'], ['retry', 'original']]);
});
