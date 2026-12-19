import assert from 'node:assert/strict';
import test from 'node:test';

test('desktop personal rules queue writes and reopen against the latest revision', async (t) => {
  let revision = 0;
  let current = 'original';
  const calls: string[] = [];
  const desktop = {
    async invoke(command: string, { method, path, body }: {
      method: string; path: string;
      body: { tenantId: string; userId: string; revision?: string; content?: string };
    }) {
      assert.equal(command, 'desktop_local_code_request');
      assert.equal(method, 'POST');
      assert.equal(path, '/v1/local/personal-rules');
      assert.equal(body.tenantId, 'tenant');
      assert.equal(body.userId, 'user');
      calls.push(body.content ?? 'read');
      if (body.content !== undefined) {
        await new Promise(resolve => setTimeout(resolve, 10));
        if (body.revision !== String(revision)) throw Error('stale');
        revision++;
        current = body.content;
      }
      return { revision: String(revision), content: current };
    },
  };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { __TAURI_INTERNALS__: desktop } });
  t.after(() => { Reflect.deleteProperty(globalThis, 'window'); });
  const { LocalCodeRuntime } = await import('../src/zcode/localCodeRuntime.ts');
  const runtime = new LocalCodeRuntime('http://localhost', {
    tenantId: 'tenant', user: { user_id: 'user' },
  } as ConstructorParameters<typeof LocalCodeRuntime>[1]);
  Object.assign(runtime, { lastHealthCheck: Date.now() });
  await assert.rejects(runtime.personalRules('before-read'), /重新打开/);
  assert.equal(await runtime.personalRules(), 'original');
  assert.deepEqual(await Promise.all([
    runtime.personalRules('first'), runtime.personalRules('second'), runtime.personalRules(),
  ]), ['first', 'second', 'second']);
  assert.deepEqual(calls, ['read', 'first', 'second', 'read']);
  revision++;
  current = 'external';
  await assert.rejects(runtime.personalRules('stale-write'), /stale/);
  assert.equal(await runtime.personalRules(), 'external');
  assert.equal(await runtime.personalRules(''), '');
});

test('Claude tool policy and user instructions never share a revision', async t => {
  const calls: Array<[string, string | undefined]> = [];
  const desktop = {
    async invoke(command: string, { path, body }: { path: string; body: { revision?: string } }) {
      assert.equal(command, 'desktop_local_code_request');
      calls.push([path, body.revision]);
      return { revision: path + '-version', content: '' };
    },
  };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { __TAURI_INTERNALS__: desktop } });
  t.after(() => { Reflect.deleteProperty(globalThis, 'window'); });
  const { LocalCodeRuntime } = await import('../src/zcode/localCodeRuntime.ts');
  const runtime = new LocalCodeRuntime('http://localhost', {
    tenantId: 'tenant', user: { user_id: 'user' },
  } as ConstructorParameters<typeof LocalCodeRuntime>[1]);
  Object.assign(runtime, { lastHealthCheck: Date.now() });
  await runtime.personalRules();
  await assert.rejects(runtime.personalRules('{}', 'claude-permissions'), /重新打开/);
  await runtime.personalRules(undefined, 'claude-permissions');
  await runtime.personalRules('hello');
  await runtime.personalRules('{"permissions":{"allow":[],"deny":["Bash"]}}', 'claude-permissions');
  const rules = '/v1/local/personal-rules';
  const permissions = '/v1/local/claude-permissions';
  assert.deepEqual(calls, [[rules, undefined], [permissions, undefined],
    [rules, rules + '-version'], [permissions, permissions + '-version']]);
});
