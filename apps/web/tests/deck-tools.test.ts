import assert from 'node:assert/strict';
import test from 'node:test';
import { output, type LocalToolEvent } from '../src/zcode/localToolEvents.ts';
test('Codex tool cards pair streamed commands and completion-only file changes', () => {
  const events: LocalToolEvent[] = [];
  const tools = new Map<string, string>();
  const push = (type: string, item: object) =>
    output(JSON.stringify({ type, item }), tools, (e) => events.push(e));
  const cmd = { type: 'command_execution', id: '1', command: 'false' };
  push('item.started', cmd);
  push('item.updated', cmd);
  push('item.completed', { ...cmd, exit_code: 1 });
  push('item.completed', { type: 'file_change', id: '2', changes: [{ path: 'foo', kind: 'update' }] });
  push('item.completed', {
    type: 'mcp_tool_call',
    id: '3',
    server: 'demo',
    tool: 'read',
    error: { message: 'denied' },
  });
  push('item.completed', { type: 'web_search', id: '4', query: 'demo' });
  assert.deepEqual(
    events.filter((e) => e.type === 'result').map((e) => [e.name, e.failed]),
    [
      ['bash', true],
      ['apply_patch', false],
      ['mcp_demo_read', true],
      ['web_search', false],
    ],
  );
  assert.equal(events.length, 8);
  assert.equal(push('item.completed', { id: '5', type: 'agent_message', text: 'ok' }), 'ok');
});

import { parseApplyPatchInput } from '../../../enterprise-deck/packages/shared/dist/functions/applyPatch.js';
test('one native patch produces every path in the Verdent tool summary', () => {
  const events: LocalToolEvent[] = [];
  output(
    JSON.stringify({
      type: 'item.completed',
      item: {
        type: 'file_change',
        id: 'a',
        changes: [
          { path: 'a b.txt', kind: 'update' },
          { path: 'c.txt', kind: 'add' },
          { path: 'd.txt', kind: 'delete' },
        ],
      },
    }),
    new Map(),
    (e) => events.push(e),
  );
  const start = events[0]!;
  assert.equal(start.type, 'start');
  assert.deepEqual(
    parseApplyPatchInput(start.input.input as string).map((op) => op.path),
    ['a b.txt', 'c.txt', 'd.txt'],
  );
});

test('only final CLI answers populate the commit form', async () => {
  const { commitTitle } = await import('../src/zcode/localToolEvents.ts');
  const command = JSON.stringify({
    type: 'item.completed',
    item: { type: 'command_execution', aggregated_output: 'wrong' },
  });
  const message = JSON.stringify({
    type: 'item.completed',
    item: { type: 'agent_message', text: '更新版本\n\n说明' },
  });
  assert.equal(commitTitle([command, message, '{"type":"turn.completed"}']), '更新版本');
  assert.equal(commitTitle([JSON.stringify({ type: 'result', result: '修复显示' })]), '修复显示');
  assert.throws(() => commitTitle([command, 'bad', '{"type":"result","is_error":true,"result":"err"}']));
});
