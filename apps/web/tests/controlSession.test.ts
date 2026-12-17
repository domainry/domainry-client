import test from 'node:test';
import assert from 'node:assert/strict';
import { ControlPlaneClient } from '@domainry/client-core';
import { login, refresh } from '../src/console_auth.ts';
import { requiresWorkspaceLogin } from '../src/zcode/workspaceTarget.ts';

test('parallel workspace requests renew a rejected token once and ignore late rejections', async t => {
  const origin = 'http://localhost';
  const account = { tenant_id: 'tenant', user: { user_id: 'user' } };
  let exchanges = 0;
  let accepts = true;
  const original = { window: globalThis.window, document: globalThis.document, fetch: globalThis.fetch };
  t.after(() => { Object.assign(globalThis, original); });
  Object.assign(globalThis, {
    window: {}, document: { cookie: '' },
    fetch: async (input: string) => {
      const url = new URL(input);
      if (url.pathname === '/api/auth/login') return Response.json({ ...account, access_token: 'login' });
      if (url.pathname === '/api/auth/authorize') {
        if (!accepts) return new Response('private', { status: 401 });
        const callback = new URL(url.searchParams.get('redirect_uri')!);
        callback.searchParams.set('code', 'test');
        callback.searchParams.set('state', url.searchParams.get('state')!);
        return { ok: true, status: 204, url: callback.href };
      }
      assert.equal(url.pathname, '/api/code/v1/auth/code/exchange');
      return Response.json({ ...account, access_token: 'token-' + ++exchanges,
        expires_at: new Date(Date.now() + 600000).toISOString() });
    },
  });
  const session = await login(origin, 'local', 'test');
  const tokens: string[] = [];
  const control = new ControlPlaneClient(origin, async (_, init) => {
    const value = new Headers(init?.headers).get('authorization')!;
    tokens.push(value);
    if (value === 'Bearer token-1') return new Response('private', { status: 401 });
    return Response.json({ result: 'workspace_list', data: { items: [] } });
  });
  control.setSession(session);
  const list = () => control.workspaceCommand({command: 'list', params: { cursor: null, limit: 100 }});
  await Promise.all([list(), list()]);
  assert.deepEqual(tokens, ['Bearer token-1', 'Bearer token-1', 'Bearer token-2', 'Bearer token-2']);
  session.invalidateControlToken('token-1');
  await list();
  assert.equal(exchanges, 2);
  accepts = false;
  session.invalidateControlToken('token-2');
  await assert.rejects(list(), e => requiresWorkspaceLogin(e) && !String(e).includes('private'));
});

test('connection retries once with the original idempotency key, prompts and forbidden requests never replay', async () => {
  let invalidated = 0;
  let status = 401;
  const keys: string[] = [];
  const control = new ControlPlaneClient('http://localhost', async (_, init) => {
    keys.push(new Headers(init?.headers).get('idempotency-key')!);
    return new Response('private', { status });
  }, async () => 'proof');
  control.setSession({ accessToken: 'login', tenantId: 'tenant', controlToken: async () => 'token',
    invalidateControlToken() { invalidated++; } });
  await assert.rejects(control.workspaceConnection('ws'), requiresWorkspaceLogin);
  assert.equal(keys.length, 2);
  assert.ok(keys[0] && keys[0] === keys[1]);
  await assert.rejects(control.promptConversation('ws', 's', 'm', []), requiresWorkspaceLogin);
  assert.equal(keys.length, 3);
  assert.equal(invalidated, 3);
  status = 403;
  await assert.rejects(control.workspaceConnection('ws'), e => requiresWorkspaceLogin(e) && !String(e).includes('private'));
  assert.equal(keys.length, 4);
  assert.equal(invalidated, 3);
  assert.equal(requiresWorkspaceLogin('工作区授权失败（401）'), true);
  assert.equal(requiresWorkspaceLogin(Object.assign(new Error(), { status: 502 })), false);
});

test('browser refresh retries once only when a rejected request rotates the CSRF cookie', async t => {
  const original = { window: globalThis.window, document: globalThis.document, fetch: globalThis.fetch };
  t.after(() => { Object.assign(globalThis, original); });
  const sent: (string | null)[] = [];
  let rotate = true;
  Object.assign(globalThis, {
    window: {}, document: { cookie: 'praxis_console_csrf=old' },
    fetch: async (_: string, init: RequestInit) => {
      sent.push(new Headers(init.headers).get('x-csrf-token'));
      if (rotate) document.cookie = 'praxis_console_csrf=new-' + sent.length;
      return new Response(null, { status: 403 });
    },
  });
  await assert.rejects(refresh('http://localhost'), /403/);
  assert.deepEqual(sent, ['old', 'new-1']);
  rotate = false;
  await assert.rejects(refresh('http://localhost'), /403/);
  assert.deepEqual(sent, ['old', 'new-1', 'new-2']);
});

test('the enterprise catalog uses only the plugin audience and rejects other account sessions before reading', async t => {
  const { pluginCatalog, pluginRequest } = await import('../src/console_auth.ts');
  const origin = 'http://localhost';
  const original = { window: globalThis.window, fetch: globalThis.fetch };
  t.after(() => { Object.assign(globalThis, original); });
  let user = 'other';
  let reads = 0;
  Object.assign(globalThis, {
    window: {},
    fetch: async (input: string, init: RequestInit) => {
      const url = new URL(input);
      assert.equal(url.origin, origin);
      if (url.pathname === '/api/auth/authorize') {
        assert.equal(url.searchParams.get('client_id'), 'praxis-plugins');
        assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
        const callback = new URL(url.searchParams.get('redirect_uri')!);
        assert.equal(callback.pathname, '/api/plugins/v1/auth/callback');
        callback.searchParams.set('code', 'test');
        callback.searchParams.set('state', url.searchParams.get('state')!);
        return { ok: true, status: 204, url: callback.href };
      }
      if (url.pathname === '/api/plugins/v1/auth/code/exchange') {
        return Response.json({ tenant_id: 'tenant', user: { user_id: user }, access_token: 'catalog-only',
          expires_at: new Date(Date.now() + 600000).toISOString() });
      }
      if (init.method === 'POST') {
        assert.match(url.pathname, /^\/api\/plugins-management\/v1\/packages\/docs\/(install|invoke)$/);
        assert.equal(new Headers(init.headers).get('authorization'), 'Bearer catalog-only');
        assert.equal(init.credentials, 'omit');
        assert.equal(init.body, '{"package_sha256":"test"}');
        return Response.json({result:'ok'});
      }
      assert.equal(url.pathname + url.search, '/api/plugins-management/v1/catalog?approved_only=true');
      assert.equal(new Headers(init.headers).get('authorization'), 'Bearer catalog-only');
      assert.equal(init.credentials, 'omit');
      assert.equal(init.redirect, 'error');
      assert.equal(init.method ?? 'GET', 'GET');
      reads++;
      return Response.json({ items: [] });
    },
  });
  const session = { tenantId: 'tenant', user: { user_id: 'user' }, accessToken: 'identity-only' } as Parameters<typeof pluginCatalog>[1];
  const signal = new AbortController().signal;
  await assert.rejects(pluginCatalog(origin, session, signal), /不匹配/);
  assert.equal(reads, 0);
  user = 'user';
  assert.deepEqual(await pluginCatalog(origin, session, signal), { items: [] });
  assert.equal(reads, 1);
  for (const operation of ['install', 'invoke'] as const) {
    const action = { operation, pluginKey: 'docs', body: '{"package_sha256":"test"}' };
    assert.deepEqual(await pluginRequest(origin,session,signal,action), {result:'ok'});
    await assert.rejects(pluginRequest(origin,session,signal,{...action,pluginKey:'../bad'}), /无效/);
  }
});

test('desktop login retries only a refused local connection and stops after a bounded wait', async () => {
  const { retryLocalLogin } = await import('../src/console_auth.ts');
  const refused = 'local_login_connection_refused';
  const waits: number[] = [];
  const wait = async (ms: number) => { waits.push(ms); };
  let retries = 0;
  const retry = () => { retries++; };
  assert.equal(await retryLocalLogin(async () => {
    if (retries < 2) throw refused;
    return 'authenticated';
  }, retry, wait), 'authenticated');
  assert.deepEqual(waits, [400, 800]);
  for (const failure of ['401', '502', 'timeout', 'connection reset', new Error(refused)]) {
    await assert.rejects(retryLocalLogin(async () => { throw failure; }, retry, wait), e => e === failure);
  }
  assert.equal(retries, 2);
  waits.length = 0;
  await assert.rejects(retryLocalLogin(async () => { throw refused; }, retry, wait), /本机企业控制台/);
  assert.equal(waits.reduce((sum, ms) => sum + ms, 0), 12400);
});

test('local web preview uses its same-origin proxy without redirecting native or external requests', async t => {
  const { apiOrigin } = await import('../src/console_auth.ts');
  const original = globalThis.window;
  t.after(() => { Object.assign(globalThis, { window: original }); });
  const local = 'http://127.0.0.1:31800';
  const external = 'https://console.example.com';
  for (const origin of ['http://127.0.0.1:4173', 'http://localhost:4173']) {
    Object.assign(globalThis, { window: { location: { origin } } });
    assert.equal(apiOrigin(local), origin);
    assert.equal(apiOrigin(external), external);
    Object.assign(window, { __TAURI_INTERNALS__: {} });
    assert.equal(apiOrigin(local), local);
  }
  Object.assign(globalThis, { window: { location: { origin: 'http://other.example.com:4173' } } });
  assert.equal(apiOrigin(local), local);
});
