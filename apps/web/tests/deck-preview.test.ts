import assert from 'node:assert/strict';
import test from 'node:test';
import { localPath, sameOrigin, proxy } from '../deck-preview.mjs';

test('browser requests must originate from the same loopback Deck preview', () => {
  const headers = { host: '127.0.0.1:4173', 'sec-fetch-site': 'same-origin', origin: 'http://127.0.0.1:4173' };
  assert.equal(sameOrigin(headers), true);
  assert.equal(sameOrigin({ ...headers, origin: 'http://localhost:4173' }), false);
  assert.equal(sameOrigin({ ...headers, host: 'evil.example', origin: 'http://evil.example' }), false);
  assert.equal(sameOrigin({ ...headers, 'sec-fetch-site': 'cross-site' }), false);
});

test('only approved Deck paths and methods reach the browser namespace', () => {
  const base = '/api/deck/local/';
  assert.equal(localPath('POST', base + 'tasks'), '/v1/web/tasks');
  assert.equal(localPath('GET', base + 'agents/claude/models'), '/v1/web/agents/claude/models');
  assert.equal(localPath('POST', base + 'history'), '/v1/web/history');
  assert.equal(localPath('GET', base + 'history'), undefined);
  assert.equal(localPath('POST', base + 'personal-rules'), '/v1/web/personal-rules');
  assert.equal(localPath('GET', base + 'personal-rules'), undefined);
  assert.equal(localPath('POST', base + 'claude-permissions'), '/v1/web/claude-permissions');
  assert.equal(localPath('GET', base + 'claude-permissions'), undefined);
  for (const route of ['skills', 'skill-packages', 'subagents', 'review-rules']) {
    assert.equal(localPath('POST', base + route), '/v1/web/' + route);
    assert.equal(localPath('GET', base + route), undefined);
    assert.equal(localPath('DELETE', base + route), undefined);
  }
  const task = 'tasks/task-11111111-1111-1111-1111-111111111111';
  assert.equal(localPath('GET', base + task + '/events/10'), '/v1/web/' + task + '/events/10');
  for (const path of ['policy', 'shutdown', 'projects/authorize', 'mcp', 'agents/select', '../local/tasks',
    'projects/%2e%2e/policy', 'projects/files?x', 'tasks/../policy', 'tasks//approval']) {
    assert.equal(localPath('POST', base + path), undefined);
  }
  assert.equal(localPath('PUT', base + 'projects/picked'), undefined);
  assert.equal(localPath('POST', base + 'projects/picked'), undefined);
  assert.equal(localPath('GET', base + 'projects/files'), undefined);
});

test('placement proxy accepts a single workspace ID without arbitrary subpaths', () => {
  const match = (path: string) => Object.keys(proxy).some(pattern => new RegExp(pattern).test('/api/code/v1/execution-placement' + path));
  assert.ok(match(''));
  assert.ok(match('/home-01_a'));
  for (const path of ['/', '/../nodes', '/home/secret', '/%2F', '?workspaceId=x', '/' + 'a'.repeat(129)])
    assert.ok(!match(path));
});

test('workspace connection proxy rejects malformed grants and unrelated operations', () => {
  const match = (path: string) => Object.keys(proxy).some(pattern =>
    new RegExp(pattern).test('/api/code/v1/workspaces/' + path));
  assert.ok(match('ws-alpha/connection'));
  for (const path of ['command', '../connection', 'ws/connection?token=x', 'ws/connection/', 'ws/sessions', 'ws%2Fid/connection'])
    assert.ok(!match(path));
});

test('Relay forwards only same-origin encrypted frames with proof and strips unrelated headers', () => {
  const forward = proxy['^/api/engineer/relay/'].bypass;
  const url = '/api/engineer/relay/v1/routes/route_1/nodes/node-a/runtimes/runtime_1';
  const headers = {
    host: '127.0.0.1:4173', origin: 'http://127.0.0.1:4173', 'sec-fetch-site': 'same-origin',
    authorization: 'Bearer test', dpop: 'proof', 'content-type': 'application/octet-stream',
    'content-length': '45', 'x-praxis-control': 'discard',
  };
  const req = { url, headers, method: 'POST' };
  assert.equal(forward(req), undefined);
  assert.equal(req.url, '/v1/routes/route_1/nodes/node-a/runtimes/runtime_1');
  assert.deepEqual(Object.keys(req.headers).sort(), ['accept', 'authorization', 'content-length', 'content-type', 'dpop']);
  for (const patch of [{ cookie: 'session=x' }, { origin: undefined }, { dpop: '' }, { authorization: '' },
    { 'content-type': 'text/plain' }, { 'content-length': '0' }, { 'sec-fetch-site': 'cross-site' }]) {
    assert.equal(forward({ method: 'POST', url, headers: { ...headers, ...patch } }), false);
  }
  assert.equal(forward({ method: 'GET', url, headers }), false);
  for (const path of [url + '?key=x', url + '/extra', url.replace('node-a', '..')])
    assert.equal(forward({ method: 'POST', url: path, headers }), false);
});

test('Deck forwards a cloud task once with the Control token and client message key', async () => {
  const { ControlPlaneClient } = await import('@domainry/client-core');
  const path = '/api/code/v1/workspaces/ws-alpha/sessions/20261217_1/runs';
  const matching = (url: string) => Object.entries(proxy).filter(([pattern]) => new RegExp(pattern).test(url));
  const routes = matching(path);
  assert.equal(routes.length, 1);
  assert.deepEqual(matching(path + '/run/steer'), routes);
  for (const suffix of ['/', '?token=x', '/run/steer/x', '/run/steer?token=x', '/../steer', '/run/github-publication'])
    assert.equal(matching(path + suffix).length, 0);
  for (const id of ['..', 'a%2Fb', 'a/b', 'a'.repeat(192)])
    assert.equal(matching(path.replace('20261217_1', id)).length, 0);
  const forward = routes[0]![1].bypass;
  const messageId = 'msg_41111111-1111-4111-8111-111111111111';
  let calls = 0;
  const client = new ControlPlaneClient('http://127.0.0.1:4173', async (url, init) => {
    calls++;
    assert.equal(new URL(String(url)).pathname, path);
    const headers = {
      ...Object.fromEntries(new Headers(init?.headers)),
      'content-length': String(Buffer.byteLength(String(init?.body))),
      'sec-fetch-site': 'same-origin', host: '127.0.0.1:4173', origin: 'http://127.0.0.1:4173',
      'x-praxis-control': 'discard',
    };
    for (const patch of [{ cookie: 'secret' }, { origin: undefined }, { authorization: '' },
      { 'idempotency-key': '' }, { 'content-type': 'text/plain' }, { 'sec-fetch-site': 'cross-site' }])
      assert.equal(forward({ method: 'POST', headers: { ...headers, ...patch } }), false);
    assert.equal(forward({ method: 'GET', headers }), false);
    const req = { method: init?.method, headers };
    assert.equal(forward(req), undefined);
    assert.equal(new Headers(req.headers).get('idempotency-key'), 'code-' + messageId);
    assert.equal(new Headers(req.headers).get('authorization'), 'Bearer test');
    assert.equal(new Headers(req.headers).has('x-praxis-control'), false);
    assert.equal(JSON.parse(String(init?.body)).messageId, messageId);
    return Response.json({ runId: 'test' });
  });
  client.setSession({ controlToken: async () => 'test' } as Parameters<typeof client.setSession>[0]);
  await client.promptConversation('ws-alpha', '20261217_1', messageId, [{ type: 'text', text: '你好' }]);
  assert.equal(calls, 1);
});

test('preview allows only the approved employee plugin catalog and sign-in exchange', () => {
  const match = (url: string) => Object.keys(proxy).some(pattern => new RegExp(pattern).test(url));
  assert.ok(match('/api/plugins/v1/auth/callback?code=demo'));
  assert.ok(match('/api/plugins/v1/auth/code/exchange'));
  assert.ok(match('/api/plugins-management/v1/catalog?approved_only=true'));
  assert.ok(!match('/api/plugins-management/v1/catalog'));
  assert.ok(!match('/api/plugins-management/v1/catalog?approved_only=true&approved_only=false'));
  assert.ok(!match('/api/plugins-management/v1/packages/skill/install'));
});
