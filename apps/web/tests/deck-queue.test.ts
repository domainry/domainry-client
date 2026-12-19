import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDelivery, DeckQueue, DeliveryRejected } from '../src/enterprise/queue.ts';
import type { QueuedMessage } from '../../../enterprise-deck/packages/shared/src/types/messageQueue.js';

const tick = () => new Promise(resolve => setTimeout(resolve, 0));
function fixture() {
  const sent: QueuedMessage[] = [];
  const state = { idle: false, current: true, fail: false };
  const queue = new DeckQueue('s', () => state.current, () => state.idle, () => {}, async row => {
    sent.push(row);
    if (state.fail) throw Error('submission interrupted');
    state.idle = false;
  });
  const add = (model: string) => (queue.invoke('add', [
    { agentModel: 'codex/default', cliOptions: { model, permission: 'read-only' } },
    [{ name: 'photo.png' }], { parentMsgId: 123 },
  ]) as QueuedMessage).id;
  const rows = () => queue.invoke('get', []) as QueuedMessage[];
  return { queue, state, sent, rows, add };
}

test('queued Deck prompts preserve selection and attachments, serialize once and support reordering', async () => {
  const { queue, state, sent, rows, add } = fixture();
  const first = add('first');
  const second = add('second');
  queue.invoke('reorder', [second, 0]);
  await tick();
  assert.equal(sent.length, 0);
  const expected = rows()[0]!;
  state.idle = true;
  queue.finish(true);
  queue.finish(true);
  await tick();
  assert.deepEqual(sent.map(r => r.message), [expected.message]);
  assert.equal(sent[0]?.images[0]?.name, 'photo.png');
  assert.deepEqual(sent[0]?.metadata, { parentMsgId: 123 });
  assert.deepEqual(rows().map(r => r.id), [first]);
  queue.invoke('remove', [first]);
  assert.deepEqual(rows(), []);
});

test('interruption and editing block automatic delivery until resumed and saved', async () => {
  const { queue, state, sent, rows, add } = fixture();
  const id = add('first');
  queue.finish(false);
  state.idle = true;
  await tick();
  assert.equal(rows()[0]?.pausedReason, 'interrupted');
  queue.invoke('setEditing', [id]);
  queue.invoke('resume', []);
  await tick();
  assert.equal(sent.length, 0);
  queue.invoke('update', [id, { agentModel: 'claudecode/default' }, []]);
  await tick();
  assert.equal(sent[0]?.message.agentModel, 'claudecode/default');
  assert.deepEqual(rows(), []);
});

test('failed submission stays visible without automatic retry or delivery to a different session', async () => {
  const { queue, state, sent, rows, add } = fixture();
  state.idle = state.fail = true;
  add('first');
  await tick();
  assert.equal(rows()[0]?.status, 'failed');
  queue.finish(true);
  await tick();
  assert.equal(sent.length, 1);
  state.current = false;
  queue.invoke('resume', []);
  await tick();
  assert.equal(sent.length, 1);
});

test('only a definite pre-dispatch refusal can queue a busy send or late steer', () => {
  checkDelivery('completed', { expectedTurnId: null });
  for (const status of ['running', 'submitting']) {
    assert.throws(() => checkDelivery(status), { code: 'agentBusy' });
  }
  for (const status of ['completed', 'running']) {
    for (const expectedTurnId of [0, 12, 'previous']) {
      assert.throws(() => checkDelivery(status, { expectedTurnId }),
        error => error instanceof DeliveryRejected && error.code === 'runningSteerTargetInactive');
    }
  }
});
