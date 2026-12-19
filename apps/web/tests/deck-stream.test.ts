import assert from 'node:assert/strict';
import test from 'node:test';
import { ChatTurnStateMachine } from '../../../enterprise-deck/packages/shared/dist/functions/index.js';
import { consumeBatch } from '../src/zcode/localToolEvents.js';

function message(text: string, type = 'item.delta', id = 'a') {
  return JSON.stringify({ type, item: { type: 'agent_message', id, text } });
}

test('Deck appends partial batches and replaces them with one final message after resume', () => {
  const machine = new ChatTurnStateMachine();
  let state = machine.getInitialState('turn');
  let count = 0;
  const consume = (...lines: string[]) =>
    consumeBatch(lines, new Map(), assert.fail, undefined, ({ id, text, complete }) => {
      count++;
      state = machine.reduce(state, {
        type: 'agent-stream',
        message: {
          type: complete ? 'complete_text' : 'stream_text',
          timestamp: new Date().toISOString(),
          group_id: 'turn',
          body: { id, text, parent_tool_use_id: null },
        },
      });
    });
  consume(message('one'), message(' '));
  assert.equal(count, 1);
  state = structuredClone(state);
  consume(message('two'));
  assert.equal(state.agentWorkingTree.messages[0]?.text, 'one two');
  consume(message('!'), message('one two.', 'item.completed'));
  assert.equal(state.agentWorkingTree.messages.length, 1);
  assert.equal(state.agentWorkingTree.messages[0]?.text, 'one two.');
  assert.equal(state.agentWorkingTree.messages[0]?.status, 'finished');
});

test('flushes partial messages before tools and preserves final-only responses', () => {
  const seen: string[] = [];
  const tool = JSON.stringify({ type: 'item.started', item: { id: 't', type: 'command_execution', command: 'pwd' } });
  consumeBatch(
    [message('before'), tool, message('after', 'item.completed', 'b')],
    new Map(),
    assert.fail,
    (e) => seen.push(e.name),
    (e) => seen.push(e.text),
  );
  assert.deepEqual(seen, ['before', 'bash', 'after']);
  consumeBatch([message('part'), message('whole', 'item.completed')], new Map(), (s) => seen.push(s));
  assert.equal(seen.at(-1), 'whole');
});
