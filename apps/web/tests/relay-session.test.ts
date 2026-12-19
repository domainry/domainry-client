import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import test from 'node:test';
import { RuntimeHttpTransport, directoryRoutes, parseSessionDirectory, readSessionDirectory, WorkspaceHttpSessionAdapter, type RelayConnectionRequestPort } from '@domainry/client-core';

const key = createHash('sha256').update('praxis-relay-http-v1\0fixture').digest();

function requestMethod(body: Uint8Array) { return requestEnvelope(body).method; }

function requestEnvelope(body: Uint8Array) {
  const aes = createDecipheriv('aes-256-gcm', key, body.subarray(8, 20));
  aes.setAAD(Buffer.from('praxis-relay-http-v1:client-http:0'));
  aes.setAuthTag(body.subarray(-16));
  const text = Buffer.concat([aes.update(body.subarray(20, -16)), aes.final()]).toString();
  return JSON.parse(text);
}

function frame(type: 'start' | 'chunk', text: string, sequence = 0) {
  const nonce = randomBytes(12);
  const aes = createCipheriv('aes-256-gcm', key, nonce);
  aes.setAAD(Buffer.from(`praxis-relay-http-v1:node-http-${type}:${sequence}`));
  const prefix = Buffer.alloc(8);
  prefix.writeBigUInt64BE(BigInt(sequence));
  const payload = Buffer.concat([prefix, nonce, aes.update(text), aes.final(), aes.getAuthTag()]);
  return JSON.stringify({ frame: type, data: { sequence, payload: payload.toString('base64') } });
}

function success() {
  return new Response([
    frame('start', '{"status":200,"contentType":"application/json"}'),
    frame('chunk', '{"session'),
    frame('chunk', 'Id":"s"}', 1),
    '{"frame":"end"}',
  ].join('\n'));
}

function adapter(port: RelayConnectionRequestPort) {
  const route = {
    workspaceId: 'ws', nodeId: 'n', runtimeId: 'r',
    access: { workspaceId: 'ws', profile: 'workspace_client_v1', token: 'scoped', expiresAt: Date.now() + 60000 },
    relay: { scope: { nodeId: 'n', runtimeId: 'r' }, frameKey: 'fixture', expiresAt: Date.now() + 60000 },
  };
  return new WorkspaceHttpSessionAdapter('ws', async () => route as never,
    {} as never, {} as never, fetch, port);
}

test('cold Relay retries only the probe and reuses a verified connection', async () => {
  const seen: string[] = [];
  const sessions = adapter(async (_, __, body) => {
    seen.push(requestMethod(body));
    return seen.length === 1 ? new Response(null, { status: 503 }) : success();
  });
  assert.equal(await sessions.startSession('ws'), 's');
  assert.equal(await sessions.startSession('ws'), 's');
  assert.deepEqual(seen, ['GET', 'GET', 'POST', 'POST']);
});

test('ambiguous create failure never retries the mutation', async () => {
  const seen: string[] = [];
  const sessions = adapter(async (_, __, body) => {
    seen.push(requestMethod(body));
    return seen.at(-1) === 'POST' ? new Response(null, { status: 503 }) : success();
  });
  await assert.rejects(sessions.startSession('ws'), /503/);
  assert.deepEqual(seen, ['GET', 'POST']);
});

test('cancelling while waiting for a tunnel prevents session creation', async () => {
  const controller = new AbortController();
  const sessions = adapter(async (_, __, body) => {
    assert.equal(requestMethod(body), 'GET');
    controller.abort();
    return success();
  });
  await assert.rejects(sessions.startSession('ws', controller.signal), { name: 'AbortError' });
});

test('stop requires a terminal receipt for the exact workspace, session and run', async () => {
  const receipt = { workspaceId: 'ws', sessionId: 's', runId: 'r', status: 'running' };
  const sessions = new WorkspaceHttpSessionAdapter('ws',
    async () => ({ endpoint: 'http://localhost', access: { token: 'fixture' } }) as never,
    {} as never, {} as never, async () => Response.json(receipt));
  await assert.rejects(sessions.stop('s', 'r'), /尚未确认/);
  receipt.status = 'cancelled';
  await assert.rejects(sessions.stop('s', 'other'), /其他任务/);
  await sessions.stop('s', 'r');
});

test('live Relay prepares one successor without interrupting the current SSE stream', async () => {
  const { RuntimeHttpTransport } = await import('@domainry/client-core');
  const route = {
    workspaceId: 'ws', nodeId: 'n', runtimeId: 'r',
    access: { workspaceId: 'ws', profile: 'workspace_client_v1', token: 'scoped', expiresAt: Date.now() + 60000 },
    relay: { scope: { nodeId: 'n', runtimeId: 'r' }, frameKey: 'fixture', expiresAt: Date.now() + 3900 },
  };
  let output!: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>({ start(c) { output = c; } });
  const encoder = new TextEncoder();
  const seen: string[] = [];
  let refreshed!: () => void;
  const ready = new Promise<void>(resolve => { refreshed = resolve; });
  const transport = new RuntimeHttpTransport(async (workspaceId, previous) => {
    assert.equal(workspaceId, 'ws');
    if (previous) {
      assert.equal(previous, route);
      seen.push('renewed');
      refreshed();
    }
    return route as never;
  }, fetch, async () => {
    output.enqueue(encoder.encode(frame('start', '{"status":200,"contentType":"text/event-stream"}') + '\n'));
    return new Response(stream);
  });
  let delivered!: () => void;
  const received = new Promise<void>(resolve => { delivered = resolve; });
  const stop = transport.subscribeEvents('ws', 0, event => { seen.push(event.eventId); delivered(); }, assert.fail);
  try {
    await ready;
    output.enqueue(encoder.encode(frame('chunk', 'event: workspace_event\ndata: {"eventId":"after"}\n\n') + '\n'));
    await received;
    assert.deepEqual(seen, ['renewed', 'after']);
  } finally {
    stop();
    output.enqueue(encoder.encode('{"frame":"end"}\n'));
    output.close();
  }
});

test('relay encoding round trips binary IPC slices up to a full desktop chunk', async () => {
  const { encodeBase64, decodeBase64 } = await import('@domainry/client-core');
  for (const size of [0, 1, 2, 3, 32769, 256 * 1024]) {
    const data = new Uint8Array(randomBytes(size + 12)).subarray(7, 7 + size);
    const encoded = encodeBase64(data);
    assert.equal(encoded, Buffer.from(data).toString('base64'));
    assert.deepEqual(decodeBase64(encoded), data);
  }
  assert.throws(() => decodeBase64('!invalid!'));
});

test('one encrypted directory read validates each workspace and session range', async () => {
  const ids = ['one', 'two'];
  const accesses = ids.map(workspaceId => ({
    workspaceId, profile: 'workspace_client_v1' as const, token: workspaceId, expiresAt: Date.now() + 60000,
  }));
  const connection = {
    workspaceId: 'one', runtimeId: 'r', nodeId: 'n', access: accesses[0],
    relay: { scope: { nodeId: 'n', runtimeId: 'r' }, frameKey: 'fixture', expiresAt: Date.now() + 60000 },
  } as never;
  const grant = { connection, accesses };
  assert.deepEqual(directoryRoutes(grant, 'r', ids).map(r => r.access.token), ids);
  assert.throws(() => directoryRoutes(grant, 'other', ids));
  assert.throws(() => directoryRoutes(grant, 'r', ['one', 'one']));
  const history = { sequence: 6301, lastSequence: 9538, runId: 'r1' };
  const data = ids.map(workspaceId => ({
    workspaceId, sessions: [{ sessionId: 's', title: 'title', updatedAt: 123, history }],
  }));
  assert.throws(() => parseSessionDirectory([...data].reverse(), ids));
  let reads = 0;
  const result = await readSessionDirectory(grant, async (_, __, body) => {
    reads++;
    const req = requestEnvelope(body);
    assert.deepEqual(req.access, accesses[0]);
    assert.equal(req.path, '/praxis/v1/runtime/session-directory');
    assert.deepEqual(JSON.parse(Buffer.from(req.body, 'base64').toString()), accesses);
    return new Response([
      frame('start', '{"status":200,"contentType":"application/json"}'),
      frame('chunk', JSON.stringify(data)), '{"frame":"end"}',
    ].join('\n'));
  }, new AbortController().signal);
  assert.equal(reads, 1);
  assert.deepEqual(result.get('two')?.[0]?.history, history);
});

test('history negotiates gzip and restores the original event batch', async () => {
  const batch = { workspaceId: 'ws', events: [{ sequence: 7 }], hasMore: false };
  const transport = new RuntimeHttpTransport(async () => ({ endpoint: 'http://localhost', access: {token: 't'} }) as never,
    async url => {
      assert.match(String(url), /gzip=true/);
      const compressed = new Response(JSON.stringify(batch)).body!.pipeThrough(new CompressionStream('gzip'));
      return new Response(compressed, {headers: {'content-type': 'application/gzip'}});
    });
  assert.deepEqual(await transport.listEvents('ws', 6, 500), batch);
});

test('session directory validates relative project paths before publishing any group', () => {
  const row = { sessionId: 's', title: 'Example', updatedAt: 1, projectId: 'p', directory: '目录/src' };
  const data = [{ workspaceId: 'a', sessions: [row] }, { workspaceId: 'b', sessions: [] }];
  const result = parseSessionDirectory(data, ['a', 'b']);
  assert.equal(result.get('a')![0]!.directory, row.directory);
  assert.equal(result.get('a')![0]!.projectId, 'p');
  let received = 0;
  for (const path of ['../a', '/tmp', '.praxis/data', 'src/.git']) {
    assert.throws(() => parseSessionDirectory([data[0], { ...data[1], sessions: [{ ...row, directory: path }] }],
      ['a', 'b'], () => received++));
  }
  assert.equal(received, 0);
});

test('session creation renews only a rejected Relay admission and probes the replacement', async () => {
  for (const mode of ['renew', 'denied', 'changed', 'runtime']) {
    const route = (ticket: string) => ({
      workspaceId: 'ws', runtimeId: 'r', nodeId: 'n',
      access: { workspaceId: 'ws', profile: 'workspace_client_v1', token: 'scoped', expiresAt: Date.now() + 60000 },
      relay: { scope: { nodeId: 'n', runtimeId: 'r', tenantId: 't', userId: mode === 'changed' ? ticket : 'u' },
        connectionTicket: ticket, frameKey: 'fixture', expiresAt: Date.now() + 60000 },
    });
    let current = route('old');
    const seen: string[] = [];
    const sessions = new WorkspaceHttpSessionAdapter('ws', async (_, expired) => {
      if (expired) current = route('new');
      return current as never;
    }, {} as never, {} as never, fetch, async (_, ticket, body) => {
      const method = requestMethod(body);
      seen.push(ticket + method);
      if (method === 'GET') return success();
      if (mode === 'runtime') return new Response(frame('start', '{"status":401,"contentType":"application/json"}') + '\n{"frame":"end"}\n');
      if (ticket === 'old' || mode === 'denied') return new Response(null, { status: 401 });
      return success();
    });
    if (mode === 'renew') assert.equal(await sessions.startSession('ws'), 's');
    else await assert.rejects(sessions.startSession('ws'), mode === 'changed' ? /连接不匹配/ : /401/);
    assert.deepEqual(seen, mode === 'changed' || mode === 'runtime' ? ['oldGET','oldPOST'] :
      ['oldGET','oldPOST','newGET','newPOST']);
  }
});

test('a complete runtime read warms only the same Relay route and port for creation', async () => {
  let route = {
    workspaceId: 'ws', nodeId: 'n', runtimeId: 'r',
    access: { workspaceId: 'ws', profile: 'workspace_client_v1', token: 'scoped', expiresAt: Date.now() + 60000 },
    relay: { scope: { nodeId: 'n', runtimeId: 'r' }, frameKey: 'fixture', expiresAt: Date.now() + 60000 },
  };
  const seen: string[] = [];
  const connection = async () => route as never;
  const port: RelayConnectionRequestPort = async (_, __, body) => {
    const { path, method } = requestEnvelope(body);
    seen.push(method);
    if (!path.endsWith('/authentication')) return success();
    return new Response([frame('start', '{"status":200,"contentType":"application/json"}'),
      frame('chunk', '{"state":"authenticated"}'), '{"frame":"end"}'].join('\n'));
  };
  const transport = new RuntimeHttpTransport(connection, fetch, port);
  const create = (request: RelayConnectionRequestPort) => new WorkspaceHttpSessionAdapter(
    'ws', connection, {} as never, {} as never, fetch, request).startSession('ws');
  await transport.codingAgentAuthentication('ws');
  assert.equal(await create(port), 's');
  assert.deepEqual(seen.splice(0), ['GET', 'POST']);
  await create((...args) => port(...args));
  assert.deepEqual(seen.splice(0), ['GET', 'POST']);
  await transport.codingAgentAuthentication('ws');
  route = { ...route };
  await create(port);
  assert.deepEqual(seen, ['GET', 'GET', 'POST']);
});

test('directory completion warms only the matching workspace for the first session', async () => {
  const ids = ['one', 'two'];
  const expiresAt = Date.now() + 60_000;
  const accesses = ids.map(workspaceId => ({
    workspaceId, profile: 'workspace_client_v1' as const, token: workspaceId, expiresAt,
  }));
  const grant = {
    connection: {
      workspaceId: 'one', runtimeId: 'r', nodeId: 'n', access: { ...accesses[0] },
      relay: { scope: { nodeId: 'n', runtimeId: 'r' }, frameKey: 'fixture', expiresAt },
    } as never,
    accesses,
  };
  const calls: string[] = [];
  const port: RelayConnectionRequestPort = async (_, __, body) => {
    const { path, method } = requestEnvelope(body);
    const { access } = requestEnvelope(body);
    assert.equal(access.token, path.includes('/two/') ? 'two' : 'one');
    calls.push(method + ' ' + path.split('?')[0]);
    if (!path.endsWith('/session-directory')) return success();
    return new Response([
      frame('start', '{"status":200,"contentType":"application/json"}'),
      frame('chunk', JSON.stringify(ids.map(workspaceId => ({ workspaceId, sessions: [] })))),
      '{"frame":"end"}',
    ].join('\n'));
  };
  const routes = directoryRoutes(grant, 'r', ids);
  for (const patch of [{ profile: 'wrong' }, { workspaceId: 'two' }, { expiresAt: expiresAt + 1 }]) {
    const mismatch = { ...routes[0], access: { ...accesses[0], ...patch } };
    assert.throws(() => directoryRoutes({ ...grant, connection: mismatch as never }, 'r', ids), /连接不匹配/);
  }
  await readSessionDirectory(grant, port, new AbortController().signal);
  for (const route of routes) {
    const sessions = new WorkspaceHttpSessionAdapter(route.workspaceId, async () => route,
      {} as never, {} as never, fetch, port);
    assert.equal(await sessions.startSession(route.workspaceId), 's');
  }
  assert.deepEqual(calls, [
    'POST /praxis/v1/runtime/session-directory',
    'POST /praxis/v1/workspaces/one/sessions',
    'GET /praxis/v1/workspaces/two/events',
    'POST /praxis/v1/workspaces/two/sessions',
  ]);
});

test('Relay refuses a missing, expired or foreign workspace grant before transport', async () => {
  const { relayHttpRequest } = await import('@domainry/client-core');
  const grant = { workspaceId: 'one', profile: 'workspace_client_v1', token: 'scoped', expiresAt: Date.now() + 60000 };
  let requests = 0;
  for (const access of [undefined, { ...grant, workspaceId: 'two' }, { ...grant, expiresAt: 1 }]) {
    const route = {
      workspaceId: 'one', runtimeId: 'r', nodeId: 'n', access,
      relay: { scope: { nodeId: 'n', runtimeId: 'r' }, frameKey: 'fixture', expiresAt: Date.now() + 60000 },
    };
    await assert.rejects(relayHttpRequest(route as never, '/praxis/v1/workspaces/one/events', {}, async () => {
      requests++;
      return success();
    }), /工作区授权无效/);
  }
  assert.equal(requests, 0);
});

test('Relay grant renewal shares the cold-start budget and still probes after a heartbeat', async t => {
  const { relayHttpRequest } = await import('@domainry/client-core');
  const start = Date.now();
  let elapsed = 0;
  t.mock.method(Date, 'now', () => start + elapsed);
  t.mock.method(globalThis, 'setTimeout', (fn: () => void, delay: number) => {
    elapsed += delay;
    queueMicrotask(fn);
    return 1;
  });
  const route = {
    workspaceId: 'ws', runtimeId: 'r', nodeId: 'n',
    access: { workspaceId: 'ws', profile: 'workspace_client_v1', token: 'scoped', expiresAt: start + 60000 },
    relay: { scope: { nodeId: 'n', runtimeId: 'r' }, frameKey: 'fixture', expiresAt: start + 60000 },
  } as Parameters<typeof relayHttpRequest>[0];
  const times: number[] = [];
  const renew = t.mock.fn(async () => route);
  await assert.rejects(relayHttpRequest(route, '/test', {}, async () => {
    times.push(elapsed);
    return new Response(null, { status: 503 });
  }, renew), { status: 503 });
  assert.equal(renew.mock.callCount(), 1);
  assert.ok(times.length <= 9);
  assert.ok(elapsed >= 10000 && elapsed < 12000);
});

test('cloud Git diff preserves directory separators and binds the result to the requested file', async () => {
  const expiresAt = Date.now() + 60000;
  const route = {
    workspaceId: 'ws', nodeId: 'n', runtimeId: 'r',
    access: { workspaceId: 'ws', profile: 'workspace_client_v1', token: 'scoped', expiresAt },
    relay: { scope: { nodeId: 'n', runtimeId: 'r' }, frameKey: 'fixture', expiresAt },
  };
  const result = { path: 'src/a&b #.ts', before: 'head', after: 'index', isBinary: false };
  const seen: string[] = [];
  const transport = new RuntimeHttpTransport(async () => route as never, fetch, async (_, __, body) => {
    const { path, method } = requestEnvelope(body);
    assert.equal(method, 'GET');
    seen.push(path);
    return new Response([frame('start', '{"status":200,"contentType":"application/json"}'),
      frame('chunk', JSON.stringify(result)), '{"frame":"end"}'].join('\n'));
  });
  assert.deepEqual(await transport.gitFileDiff('ws', 'a/b', result.path, true), result);
  assert.deepEqual(await transport.gitFileDiff('ws', '', result.path, false), result);
  assert.deepEqual(seen, ['/praxis/v1/workspaces/ws/git?path=a/b&staged=src/a%26b%20%23.ts',
    '/praxis/v1/workspaces/ws/git?unstaged=src/a%26b%20%23.ts']);
  for (const name of ['../other', '/abs', 'a/.git/config', '.praxis/key', '']) {
    await assert.rejects(transport.gitFileDiff('ws', '', name, false), /路径无效/);
  }
  assert.equal(seen.length, 2);
  await assert.rejects(transport.gitFileDiff('ws', '', 'other', true), /不匹配/);
});
