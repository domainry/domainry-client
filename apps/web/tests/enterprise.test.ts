import assert from 'node:assert/strict';
import test from 'node:test';
import { readSessionIndex, saveSessionIndex, sessionIndexKey } from '../src/zcode/sessionIndex.ts';

const storage = new Map<string, string>();
Object.assign(globalThis, {
  window: {},
  localStorage: {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  },
});

test('task index excludes titles, expires, and isolates users and runtime instances', () => {
  const key = (user = 'one', runtime = 'first') => sessionIndexKey('localhost',
    { tenantId: 'test', user: { user_id: user } } as Parameters<typeof sessionIndexKey>[1],
    { workspaceId: 'demo', createdAt: 10, activeRuntimeId: runtime } as Parameters<typeof sessionIndexKey>[2]);
  const row = { sessionId: 's', updatedAt: new Date().toISOString(), title: 'private' };
  saveSessionIndex(key(), [row]);
  assert.equal(storage.get(key())?.includes('private'), false);
  assert.deepEqual(readSessionIndex(key()), [{ ...row, title: null }]);
  assert.deepEqual(readSessionIndex(key('two')), []);
  assert.deepEqual(readSessionIndex(key('one', 'second')), []);
  storage.set(key(), JSON.stringify({ at: 0, items: [['s', row.updatedAt]] }));
  assert.deepEqual(readSessionIndex(key()), []);
  storage.set(key(), '{');
  assert.deepEqual(readSessionIndex(key()), []);
});

const workspacePath = '/praxis/workspaces/demo';
async function services(transport: object, workspaceFileVersion = (_id: string) => 0) {
  const { createPraxisServices } = await import('../src/zcode/praxisServices.js');
  const runtime = {
    workspaceFileVersion,
    primaryWorkspacePath: () => workspacePath,
    getWorkspaces: () => [],
    onWorkspacesChanged() {},
    onSessionsChanged() {},
    session: { user: { user_id: 'test' } },
    getTransport: async () => transport,
  };
  return createPraxisServices(runtime as unknown as Parameters<typeof createPraxisServices>[0], {} as Parameters<typeof createPraxisServices>[1], () => {});
}

test('a plain folder has no Git actions and refresh detects an initialized repository', async () => {
  let calls = 0;
  const { gitService } = await services({
    async gitStatus() {
      if (++calls === 1) return null;
      return {branch: null, head: null, changes: []};
    },
    async diff() { assert.fail('no patch for empty repository'); },
  });
  assert.equal((await gitService.getWorkspaceRepositoryInfo({ workspacePath })).kind, 'not-repository');
  assert.equal((await gitService.getRepositorySummary({ workspacePath })).isRepository, false);
  assert.equal(calls, 1);
  assert.equal((await gitService.refresh({ workspacePath })).summary.isRepository, true);
  assert.equal(calls, 2);
});

test('Git review uses one status and patch for both sections and opens only the selected file', async () => {
  let reads = 0;
  let diffs = 0;
  const { gitService } = await services({
    async gitStatus() {
      reads++;
      return { branch: 'test', head: 'abc', changes: [
        { path: 'demo.ts', status: ' M' }, { path: 'new', status: 'A ' },
        { path: 'note', status: '??' }, { path: 'both', status: 'MD' },
      ] };
    },
    async diff() {
      diffs++;
      return { patch: 'diff --git a/demo.ts b/demo.ts\n--- a/demo.ts\n+++ b/demo.ts\n@@ -1 +1 @@\n-41\n+42\ndiff --git a/new b/new\n--- /dev/null\n+++ b/new\n@@ -0,0 +1 @@\n+private\n', truncated: false };
    },
  });
  const page = await gitService.refresh({ workspacePath });
  assert.deepEqual(page.stagedChanges.map(c => c.repoRelativePath), ['new', 'both']);
  assert.deepEqual(page.unstagedChanges.map(c => c.repoRelativePath), ['demo.ts', 'note', 'both']);
  assert.equal(page.unstagedChanges[0]?.added, 1);
  assert.equal(page.unstagedChanges[0]?.removed, 1);
  assert.equal(page.unstagedChanges[1]?.isUntracked, true);
  const diff = await gitService.getDiff({ workspacePath, path: workspacePath + '/demo.ts' });
  assert.equal(diff.availability, 'patch');
  assert.doesNotMatch(diff.patch!, /private/);
  assert.equal(reads, 1);
  assert.equal(diffs, 1);
});

test('concurrent previews share a read, subsequent opens revalidate', async () => {
  let count = 0;
  const { fileService } = await services({
    async readFile() {
      count++;
      return { encoding: 'utf8', content: 'ok', sizeBytes: 2, truncated: false };
    },
  });
  const path = workspacePath + '/src/demo.ts';
  await Promise.all([fileService.readTextFile({ path }), fileService.readBinaryPreview({ path })]);
  assert.equal(count, 1);
  await fileService.readTextFile({ path });
  assert.equal(count, 2);
});

test('SSE delivers each Chinese delta before EOF with split UTF-8 and CRLF', async () => {
  const { RuntimeHttpTransport } = await import('@domainry/client-core');
  const stream = new TransformStream<Uint8Array, Uint8Array>();
  const writer = stream.writable.getWriter();
  const transport = new RuntimeHttpTransport(
    async () => ({ endpoint: 'http://localhost', access: { token: 'test' } } as never),
    async () => new Response(stream.readable),
  );
  const seen: string[] = [];
  const stop = transport.subscribeEvents('demo', 0, event => seen.push(event.eventId), assert.fail);
  try {
    for (const delta of ['你', '好']) {
      const bytes = new TextEncoder().encode('event: workspace_event\r\ndata: ' + JSON.stringify({ eventId: delta }) + '\r\n\r\n');
      for (const byte of bytes) await writer.write(Uint8Array.of(byte));
      assert.equal(seen.at(-1), delta);
    }
    assert.deepEqual(seen, ['你', '好']);
  } finally {
    stop();
    await writer.close();
  }
});

test('identical runtime session numbers stay in separate workspaces', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const ids = ['one', 'two'];
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    workspaces: ids.map(workspaceId => ({ workspaceId, status: 'ready' })),
    cachedRemoteSessions: new Map(ids.map(id => [id, [{ sessionId: '20261215_3', cwd: id }]])),
    remoteSessionsFetchedAt: new Map(ids.map(id => [id, Date.now()])),
    sessionToWorkspace: new Map(), remoteToLocalSession: new Map(), localToRemoteSession: new Map(),
    localSessions: new Map(), hiddenSessionIds: new Set(),
  });
  const { sessions } = await runtime.listSessions();
  assert.equal(sessions.length, 2);
  assert.notEqual(sessions[0].sessionId, sessions[1].sessionId);
  for (const { sessionId, cwd } of sessions) {
    assert.equal(runtime.sessionToWorkspace.get(sessionId), cwd);
    assert.equal(runtime.resolveRemoteSessionId(sessionId), '20261215_3');
  }
});

test('changing Codex login method keeps the original task and never starts an empty session', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const calls: string[] = [];
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    authMethods: new Map(), negotiatedTransports: new WeakSet(), authReads: new WeakMap(),
    authPollers: new Map([['ws', { sessionId: 'original' }]]),
    getTransport: async () => ({
      setCodingAgentAuthenticationMethod: async (ws: string, method: string) => calls.push(ws, method),
    }),
    dismissCodingAgentAuth: () => calls.push('dismiss'),
    cancel: async (id: string) => calls.push(id),
  });
  await runtime.switchCodingAgentAuthMethod('ws', 'chat-gpt-device-code');
  assert.deepEqual(calls, ['ws', 'chat-gpt-device-code', 'dismiss', 'original']);
  assert.equal(runtime.authMethods.get('ws'), 'chat-gpt-device-code');
});

test('live text and replay share a memory cursor and preserve order across a gap', async () => {
  const { WorkspaceEventController } = await import('@domainry/client-core');
  const event = (sequence: number) => ({
    sequence, sessionId: 's', data: { event: 'agent_session_update' },
  });
  const reads: number[] = [];
  let push!: (value: ReturnType<typeof event>) => void;
  const transport = {
    async listEvents(_: string, after: number) {
      reads.push(after);
      return { events: after ? [event(699), event(700)] : [event(1)], hasMore: false };
    },
    subscribeEvents(_: string, after: number, receive: typeof push) {
      push = receive;
      return () => {};
    },
  };
  const controller = new WorkspaceEventController('demo', transport as unknown as ConstructorParameters<typeof WorkspaceEventController>[1], {
    async approvalRequested() {}, async runFinished() {},
  });
  await controller.connect();
  for (let i = 1; i <= 698; i++) push(event(i));
  push(event(700));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(reads, [0, 698]);
  assert.deepEqual(controller.sessions.events.get('s')?.map(e => e.sequence), Array.from({ length: 700 }, (_, i) => i + 1));
  controller.disconnect();
});

test('a stalled catch-up read does not queue live text behind the network', async () => {
  const { WorkspaceEventController } = await import('@domainry/client-core');
  const event = { sequence: 1, sessionId: 's', data: { event: 'agent_session_update' } };
  let push!: (value: typeof event) => void;
  let release!: () => void;
  let reads = 0;
  const transport = {
    async listEvents() {
      if (++reads === 1) return { events: [], hasMore: false };
      await new Promise<void>(resolve => { release = resolve; });
      return { events: [event], hasMore: false };
    },
    subscribeEvents(_: string, after: number, receive: typeof push) {
      push = receive;
      return () => {};
    },
  };
  const controller = new WorkspaceEventController('demo', transport as unknown as ConstructorParameters<typeof WorkspaceEventController>[1], {
    async approvalRequested() {}, async runFinished() {},
  });
  await controller.connect();
  const recovery = controller.catchUp();
  assert.equal(controller.catchUp(), recovery);
  push(event);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(controller.sessions.events.get('s')?.length, 1);
  release();
  await recovery;
  assert.equal(controller.sessions.events.get('s')?.length, 1);
  controller.disconnect();
});

test('interrupted history retries a smaller page without replaying the prefix', async () => {
  const { WorkspaceEventController } = await import('@domainry/client-core');
  const calls: number[][] = [];
  const transport = {
    async listEvents(_: string, after: number, size: number) {
      calls.push([after, size]);
      if (calls.length === 2 || calls.length === 3) throw new Error('Relay HTTP stream closed before the end frame');
      return { events: [{ sequence: after + 1, sessionId: 's', data: { event: 'agent_session_update' } }], hasMore: after === 0 };
    },
    subscribeEvents: () => () => {},
  };
  const controller = new WorkspaceEventController('demo', transport as unknown as ConstructorParameters<typeof WorkspaceEventController>[1], {
    async approvalRequested() {}, async runFinished() {},
  });
  await controller.connect();
  assert.deepEqual(calls, [[0, 500], [1, 500], [1, 100], [1, 20]]);
  assert.deepEqual(controller.sessions.events.get('s')?.map(e => e.sequence), [1, 2]);
  controller.disconnect();
});

test('repeat sends skip method lookup until the runtime changes or reports lost authentication', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  let reads = 0;
  let state = 'authenticated';
  const create = () => ({ async codingAgentAuthentication() { reads++; return { state, method: 'chat-gpt' }; } });
  let transport = create();
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    workspaces: [], authMethods: new Map(), negotiatedTransports: new WeakSet(), authReads: new WeakMap(),
    getTransport: async () => transport, preferredCodexAuthMethod: () => 'chat-gpt',
  });
  await runtime.ensurePreferredCodexAuthMethod('ws');
  await runtime.ensurePreferredCodexAuthMethod('ws');
  assert.equal(reads, 1);
  transport = create();
  await runtime.ensurePreferredCodexAuthMethod('ws');
  assert.equal(reads, 2);
  state = 'idle';
  await runtime.checkCodingAgentAuth('ws');
  await runtime.ensurePreferredCodexAuthMethod('ws');
  assert.equal(reads, 4);
});

test('first prompt can finish during workspace replay, subsequent turns wait for run state', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  Object.assign(window, { setTimeout, clearTimeout });
  let release!: () => void;
  const replay = new Promise<void>(resolve => { release = resolve; });
  const events = new Map();
  let prompts = 0;
  const handle = {
    connected: false, watchedSessions: new Set(),
    controller: {
      connect: () => replay, sessions: { events }, runs: new (await import('@domainry/client-core')).RunStore(),
    },
    adapter: {
      startSession: async () => 's',
      async submitPrompt(sessionId: string) {
        const runId = 'run-' + (++prompts);
        events.set(sessionId, [
          { get sessionId() { throw new Error('scanned an earlier turn'); } },
          { sessionId, occurredAt: 1797359917376, data: { event: 'run_created', payload: { runId } } },
          { sessionId, occurredAt: 1797359925841, data: { event: 'run_status_changed', payload: { runId, current: 'completed' } } },
        ]);
        return { runId };
      },
    },
  };
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    sessionToWorkspace: new Map(), localSessions: new Map(), promptControllers: new Map(),
    localToRemoteSession: new Map(), remoteToLocalSession: new Map(), unsentSessions: new Set(), cachedRemoteSessions: new Map(),
    pendingApprovals: new Map(), pendingPrompts: new Map(), sessionActiveRuns: new Map(),
  });
  Object.assign(runtime, { ensureHandle: async () => handle, isExternalCodexWorkspace: () => false });
  const { sessionId } = await runtime.createSession(workspacePath, [], { draft: true });
  const first = runtime.prompt(sessionId, 'one');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(prompts, 1);
  const expected = { stopReason: 'end_turn', timing: { startedAt: 1797359917376, endedAt: 1797359925841 } };
  assert.deepEqual(await first, expected);
  const second = runtime.prompt(sessionId, 'two');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(prompts, 1);
  release();
  assert.deepEqual(await second, expected);
  assert.equal(prompts, 2);
});

test('a failed stop leaves the same turn running and retryable until acknowledged', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const results: unknown[] = [];
  const waiter = { runId: 'run', resolve: (r: unknown) => results.push(r) };
  let online = false;
  const handle = {
    adapter: { async stop(session: string, run: string) {
      assert.deepEqual([session, run], ['s', 'run']);
      if (!online) throw new Error('offline');
    } },
    controller: { async catchUp() {} },
  };
  const controller = new AbortController();
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    sessionToWorkspace: new Map([['local', 'ws']]), localToRemoteSession: new Map([['local', 's']]),
    promptControllers: new Map([['local', controller]]), pendingPrompts: new Map([['local', waiter]]),
    handles: new Map([['ws', handle]]), sessionActiveRuns: new Map(),
  });
  await assert.rejects(runtime.cancel('local'), /offline/);
  assert.equal(controller.signal.aborted, false);
  assert.equal(runtime.pendingPrompts.get('local'), waiter);
  assert.deepEqual(results, []);
  online = true;
  await runtime.cancel('local');
  assert.equal(runtime.pendingPrompts.size, 0);
  assert.deepEqual(results, [{ stopReason: 'cancelled' }]);
});

test('lost admission response survives restart, keeps its ID and does not cross users', async () => {
  const { pendingMessageStore } = await import('../src/zcode/praxisAcpRuntime.ts');
  const { WorkspaceHttpSessionAdapter, ControlPlaneClient } = await import('@domainry/client-core');
  const ids: string[] = [];
  const keys: string[] = [];
  const control = new ControlPlaneClient('http://localhost', async (_, init) => {
    const { messageId } = JSON.parse(String(init?.body));
    ids.push(messageId);
    keys.push(new Headers(init?.headers).get('idempotency-key')!);
    if (ids.length === 1) throw new Error('connection lost after admission');
    return Response.json({ sessionId: 's', workspaceId: 'ws', messageId, runId: 'run-' + messageId });
  });
  control.setSession({ controlToken: async () => 'test' } as never);
  const start = (user = 'u', createdAt = 1) => new WorkspaceHttpSessionAdapter('ws',
    async () => { throw new Error('unexpected relay request'); }, control,
    pendingMessageStore('localhost', { tenantId: 't', user: { user_id: user } } as never,
      { workspaceId: 'ws', createdAt } as never));
  await assert.rejects(start().submitPrompt('s', 'private body'), /connection lost/);
  assert.equal(Array.from(storage.values()).some(value => value.includes('private body')), false);
  assert.equal(await start('other').hasPendingPrompt('s'), false);
  assert.equal(await start('u', 2).hasPendingPrompt('s'), false);
  const resumed = start();
  assert.equal(await resumed.hasPendingPrompt('s'), true);
  await assert.rejects(resumed.submitPrompt('s', 'changed body'), /精确重试/);
  await resumed.submitPrompt('s', 'private body');
  assert.equal(ids.length, 2);
  assert.equal(ids[0], ids[1]);
  assert.equal(keys[0], keys[1]);
  assert.equal(await resumed.hasPendingPrompt('s'), false);
  await resumed.submitPrompt('s', 'private body');
  assert.notEqual(ids[1], ids[2]);
});

test('definitive policy denial clears only the rejected request', async () => {
  const { pendingMessageStore } = await import('../src/zcode/praxisAcpRuntime.ts');
  const { WorkspaceHttpSessionAdapter, ControlPlaneClient } = await import('@domainry/client-core');
  const control = new ControlPlaneClient('http://localhost', async () => new Response(null, { status: 403 }));
  control.setSession({ controlToken: async () => 'test' } as never);
  const sessions = new WorkspaceHttpSessionAdapter('ws', async () => { throw new Error('unexpected relay request'); },
    control, pendingMessageStore('localhost', { tenantId: 't', user: { user_id: 'u' } } as never,
      { workspaceId: 'ws', createdAt: 1 } as never));
  await assert.rejects(sessions.submitPrompt('s', 'blocked'), /403/);
  assert.equal(await sessions.hasPendingPrompt('s'), false);
});

test('session refresh preserves the last list on interruption and clears it on access loss', async t => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const workspace = { workspaceId: 'demo', createdAt: 20, activeRuntimeId: 'test' } as Parameters<typeof sessionIndexKey>[2];
  const session = { tenantId: 'test', user: { user_id: 'one' } } as Parameters<typeof sessionIndexKey>[1];
  const key = sessionIndexKey('localhost', session, workspace);
  const rows = [{ sessionId: 's', updatedAt: new Date().toISOString(), title: 'private' }];
  saveSessionIndex(key, rows);
  let status = 503;
  const handle = { workspace, directoryStarts: new Map([["s", {}]]), adapter: { async listSessions() { throw Object.assign(new Error(), { status }); } } };
  const cachedRemoteSessions = new Map([['demo', rows]]);
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    controlUrl: 'localhost', session, projects: new Map([['demo', []]]), cachedRemoteSessions, handles: new Map([['demo', handle]]),
    ensureHandle: async () => handle, remoteSessionsFetchedAt: new Map(), sessionRetries: new Map(),
    notifySessionsChanged() {},
  });
  const original = window.setTimeout;
  t.after(() => { window.setTimeout = original; });
  Object.assign(window, { setTimeout: () => 1 });
  await runtime.refreshSessionList('demo');
  assert.equal(cachedRemoteSessions.get('demo'), rows);
  assert.equal(readSessionIndex(key).length, 1);
  status = 403;
  await runtime.refreshSessionList('demo');
  assert.equal(cachedRemoteSessions.has('demo'), false);
  assert.equal(runtime.projects.has('demo'), false);
  assert.equal(handle.directoryStarts.size, 0);
  assert.deepEqual(readSessionIndex(key), []);
});

test('unsupported model changes never create a task or pretend to update the runtime', async () => {
  const { createGooseAgentService } = await import('../src/zcode/zcodeAgentAdapter.ts');
  const service = createGooseAgentService({
    subscribe() {}, onSessionsChanged() {}, server: { pid: 1 }, session: { user: { user_id: 'one' } },
  } as unknown as Parameters<typeof createGooseAgentService>[0], workspacePath);
  const selection = { providerId: 'goose', modelId: 'unavailable' };
  for (const [type, payload] of [
    ['createSession', { firstInput: { modelSelection: selection, text: 'hello' } }],
    ['sendText', { modelSelection: selection, text: 'hello' }],
    ['switchModelConfig', { model: selection.modelId, provider: 'goose', thought: 'high' }],
  ]) {
    const ack = await service.sendConversationCommandV4({
      workspacePath, envelope: { type, payload, sessionId: 'demo', commandId: type },
    } as Parameters<typeof service.sendConversationCommandV4>[0]);
    assert.equal(ack.status, 'rejected');
  }
});

test('a new task streams from a pre-creation revision and older history merges only once', async () => {
  const { WorkspaceEventController } = await import('@domainry/client-core');
  const reads: number[] = [];
  const seen: number[] = [];
  const history = [
    { sequence: 1, sessionId: 'old', data: { event: 'run_created', payload: { runId: 'r', status: 'running' } } },
    { sequence: 2, sessionId: 'old', data: { event: 'agent_session_update' } },
    { sequence: 3, sessionId: 'old', data: { event: 'run_status_changed', payload: { runId: 'r', current: 'completed' } } },
    { sequence: 4, sessionId: 'new', data: { event: 'agent_session_update' } },
  ];
  const transport = {
    async listEvents(_: string, after: number) {
      reads.push(after);
      return { events: history.slice(after), hasMore: false };
    },
    subscribeEvents(_: string, sequence: number) {
      assert.equal(sequence, 4);
      return () => {};
    },
  };
  const controller = new WorkspaceEventController('demo', transport as unknown as ConstructorParameters<typeof WorkspaceEventController>[1], {
    async approvalRequested() {}, async runFinished() {},
  });
  controller.onEvent(event => seen.push(event.sequence));
  await controller.connect(2);
  assert.deepEqual(reads, [2]);
  await Promise.all([controller.restoreHistory(), controller.restoreHistory()]);
  assert.deepEqual(reads, [2, 0]);
  assert.deepEqual(seen, [3, 4]);
  assert.equal(controller.runs.runs.get('r')?.status, 'completed');
  assert.deepEqual(controller.sessions.events.get('old')?.map(e => e.sequence), [1, 2, 3]);
  assert.deepEqual(controller.sessions.events.get('new')?.map(e => e.sequence), [4]);
  controller.disconnect();
});

test('one failed Git refresh does not trigger three retries and explicit refresh recovers immediately', async () => {
  let reads = 0;
  const { gitService } = await services({
    async gitStatus() {
      if (++reads === 1) throw new Error('unavailable');
      return { branch: 'main', head: 'abc', changes: [] };
    },
  });
  const failed = await gitService.refresh({ workspacePath });
  assert.equal(failed.summary.isRepository, false);
  assert.equal(reads, 1);
  const recovered = await gitService.refresh({ workspacePath });
  assert.equal(recovered.summary.branchName, 'main');
  assert.equal(reads, 2);
});

test('a removed workspace cannot fall through to another ready workspace', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    workspaces: [{ workspaceId: 'other', status: 'ready' }],
    handles: new Map([['other', { transport: {} }]]),
  });
  assert.equal(await runtime.getTransport('removed'), null);
  assert.equal(await runtime.getTransport('/praxis/workspaces/removed'), null);
});

test('reopening a task reads its own starting run, fills only earlier gaps and checks stale hints', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const { WorkspaceEventController } = await import('@domainry/client-core');
  const { readSessionStarts, saveSessionStarts } = await import('../src/zcode/sessionIndex.ts');
  const workspace = { workspaceId: 'demo', createdAt: 30, activeRuntimeId: 'abc' } as Parameters<typeof sessionIndexKey>[2];
  const session = { tenantId: 'test', user: { user_id: 'one' } } as Parameters<typeof sessionIndexKey>[1];
  const key = sessionIndexKey('localhost', session, workspace);
  const history = ['a', 'a', 'b', 'c', 'b', 'c'].map((sessionId, index) => ({
    sessionId, sequence: index + 1, data: { event: 'run_created', payload: { runId: 'r' + index } },
  }));
  const reads: number[][] = [];
  const replayed: number[] = [];
  const transport = {
    async listEvents(_: string, after: number, size: number) {
      reads.push([after, size]);
      return { events: history.slice(after, after + size), hasMore: after + size < history.length };
    },
    subscribeEvents() { return () => {}; },
  };
  const create = () => {
    const controller = new WorkspaceEventController('demo', transport as unknown as ConstructorParameters<typeof WorkspaceEventController>[1], {
      async approvalRequested() {}, async runFinished() {},
    });
    const handle = { workspace, controller, watchedSessions: new Set() };
    return Object.assign(Object.create(GooseAcpRuntime.prototype), {
      controlUrl: 'localhost', session, handles: new Map([['demo', handle]]), workspaces: [{ ...workspace, status: 'ready' }],
      sessionToWorkspace: new Map(['a','b','c'].map(id => [id, 'demo'])), localToRemoteSession: new Map(),
      forwardWorkspaceEvent: (_: string, e: { sequence: number }) => replayed.push(e.sequence),
    });
  };
  await create().loadSession('a', workspacePath);
  assert.deepEqual(replayed.splice(0), [1, 2]);
  assert.equal(readSessionStarts(key).get('c')?.sequence, 4);
  reads.length = 0;
  const cold = create();
  await cold.loadSession('c', workspacePath);
  assert.deepEqual(replayed.splice(0), [4, 6]);
  await cold.loadSession('b', workspacePath);
  assert.deepEqual(replayed.splice(0), [3, 5]);
  await cold.loadSession('a', workspacePath);
  assert.deepEqual(replayed.splice(0), [1, 2]);
  assert.deepEqual(reads, [[3, 500], [2, 1], [0, 2]]);
  saveSessionStarts(key, new Map([['b', { sequence: 4, runId: 'wrong', at: Date.now() }]]));
  await create().loadSession('b', workspacePath);
  assert.deepEqual(replayed.splice(0), [3, 5]);
  saveSessionStarts(key, new Map([['b', { sequence: 999, runId: 'r2', at: Date.now() }]]));
  await create().loadSession('b', workspacePath);
  assert.deepEqual(replayed.splice(0), [3, 5]);
  saveSessionStarts(key, new Map([['b', { sequence: 3, runId: 'r2', at: 0 }]]));
  assert.equal(readSessionStarts(key).size, 0);
});

test('history positions survive a break without keeping stale task lists', async () => {
  const { readSessionStarts, saveSessionStarts } = await import('../src/zcode/sessionIndex.ts');
  const at = Date.now() - 20 * 60_000;
  storage.set('break', JSON.stringify({ at, items: [['s', new Date(at).toISOString()]] }));
  saveSessionStarts('break', new Map([['s', { at, sequence: 42, runId: 'r' }]]));
  assert.deepEqual(readSessionIndex('break'), []);
  assert.equal(readSessionStarts('break').get('s')?.sequence, 42);
});

test('late catalog never overrides another workspace and a draft waits for model confirmation', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {} as ConstructorParameters<typeof GooseAcpRuntime>[1]);
  const delayed = Promise.withResolvers<void>();
  const entered = Promise.withResolvers<void>();
  const calls: unknown[] = [];
  const transport = {
    async codingAgentAuthentication() { return { state: 'authenticated' }; },
    async agentCatalog(workspaceId: string, sessionId?: string, modelId?: string) {
      if (workspaceId === 'old') {
        entered.resolve();
        await delayed.promise;
      }
      if (modelId) {
        calls.push([workspaceId, sessionId, modelId]);
        throw new Error('agent refused change');
      }
      return { workspaceId, sessionId: sessionId ?? null, models: ['a', 'b'], currentModelId: 'a', provider: 'codex-acp', canSwitch: true };
    },
  };
  Object.assign(runtime, {
    getTransport: async () => transport,
    ensureHandle: async () => ({ transport }),
    startRemoteSession: async () => 's',
  });
  const old = runtime.focusModels('/praxis/workspaces/old');
  await entered.promise;
  const { sessionId } = await runtime.createSession(workspacePath, [], { draft: true });
  await runtime.focusModels(workspacePath, sessionId);
  delayed.resolve();
  await old;
  assert.equal(runtime.catalog?.workspaceId, 'demo');
  assert.equal(runtime.canSelectModel('/praxis/workspaces/old', 'a'), false);
  assert.equal(await runtime.selectModel(sessionId, 'not-listed'), false);
  assert.equal(await runtime.selectModel(sessionId, 'b'), true);
  assert.equal(runtime.catalog?.sessionId, sessionId);
  await runtime.focusModels(workspacePath, sessionId);
  assert.equal(runtime.catalog?.sessionId, sessionId);
  assert.equal(calls.length, 0);
  await assert.rejects(runtime.prompt(sessionId, 'hello'), /agent refused change/);
  await assert.rejects(runtime.prompt(sessionId, 'hello'), /agent refused change/);
  assert.deepEqual(calls, [['demo','s','b'], ['demo','s','b']]);
});

test('transport rejects a mismatched session or unconfirmed model', async () => {
  const { RuntimeHttpTransport } = await import('@domainry/client-core');
  let id = 'other';
  const transport = new RuntimeHttpTransport(async () => ({
    endpoint: 'http://localhost', workspaceId: 'demo', access: { token: 'test' },
  }) as never, async () => Response.json({
    workspaceId: 'demo', sessionId: id, provider: 'codex-acp', models: ['a','b'], currentModelId: 'b', canSwitch: true,
  }));
  await assert.rejects(transport.agentCatalog('demo', 's', 'b'), /未确认/);
  id = 's';
  await assert.rejects(transport.agentCatalog('demo', 's', 'a'), /未确认/);
  assert.equal((await transport.agentCatalog('demo', 's', 'b')).currentModelId, 'b');
});

test('model menu uses the agent catalog and failed switches remain retryable', async () => {
  const { createPraxisServices } = await import('../src/zcode/praxisServices.js');
  const { createGooseAgentService } = await import('../src/zcode/zcodeAgentAdapter.ts');
  const requests: string[] = [];
  const runtime = {
    primaryWorkspacePath: () => workspacePath, getWorkspaces: () => [],
    onWorkspacesChanged() {}, onSessionsChanged() {}, subscribe() {},
    server: { pid: 1 }, session: { user: { user_id: 'one' } },
    catalog: { workspaceId: 'demo', currentModelId: 'a', models: ['a', 'b'], canSwitch: true },
    canSelectModel: (path: string, model: string) => path === workspacePath && model === 'b',
    selectModel: async (id: string, model: string) => {
      requests.push(id + '/' + model);
      return requests.length === 2;
    },
  } as unknown as Parameters<typeof createGooseAgentService>[0];
  const agent = createGooseAgentService(runtime, workspacePath);
  const services = createPraxisServices(runtime, agent, () => {});
  const view = await services.modelSelectionService.getView({ selection: null });
  assert.deepEqual(view.providers[0].models.map(model => model.modelId), ['a', 'b']);
  assert.equal(view.preferredSelection?.modelId, 'a');
  assert.equal(view.preferredSelection?.options?.reasoningLevel, '跟随模型');
  for (const [i, status] of ['rejected', 'accepted', 'accepted'].entries()) {
    const ack = await agent.sendConversationCommandV4({
      workspacePath, envelope: { type: 'switchModelConfig', sessionId: 's', commandId: String(i),
        payload: { model: 'b', provider: 'goose', thought: '跟随模型' } },
    } as Parameters<typeof agent.sendConversationCommandV4>[0]);
    assert.equal(ack.status, status);
  }
  assert.deepEqual(requests, ['s/b', 's/b']);
});

test('stream frames coalesce text, match full recovery and preserve pending chunks on completion', async t => {
  const { createGooseAgentService } = await import('../src/zcode/zcodeAgentAdapter.ts');
  const { applyConversationDeltas, conversationTopicFrameSchema } = await import('@zcode/shared/zcode-protocol-v4');
  const delays: number[] = [];
  const timers = new Map<number, () => void>();
  const oldWindow = globalThis.window;
  t.after(() => { globalThis.window = oldWindow; });
  globalThis.window = {
    setTimeout(callback: () => void, delay: number) { delays.push(delay); timers.set(1, callback); return 1; },
    clearTimeout(id: number) { timers.delete(id); },
  } as unknown as Window & typeof globalThis;
  const finished = Promise.withResolvers<{ stopReason: string }>();
  let emit: (event: unknown) => void;
  const runtime = {
    server: { pid: 1 }, session: { user: { user_id: 'test' } },
    subscribe(listener: typeof emit) { emit = listener; }, onSessionsChanged() {},
    promoteLocalSession() {}, prompt: () => finished.promise,
    loadSession: async () => ({ configOptions: [] }),
  } as unknown as Parameters<typeof createGooseAgentService>[0];
  const agent = createGooseAgentService(runtime, workspacePath);
  const frames: import('@zcode/shared/zcode-protocol-v4').ConversationTopicFrame[] = [];
  agent.onDynamicConversationFrame()(event => frames.push(event.frame));
  const { ack } = await agent.subscribeConversationV4({ sessionId: 's' } as never);
  await agent.sendConversationCommandV4({ envelope: {
    type: 'sendText', sessionId: 's', clientId: 'test', commandId: 'c', payload: { text: 'hello' },
  }} as never);
  const send = (text: string, sessionUpdate = 'agent_message_chunk') => emit({
    type: 'session.update', payload: { sessionId: 's', update: {
      sessionUpdate, messageId: 'm', content: { type: 'text', text },
    }},
  });
  const initial = frames[0]!.payload;
  assert(initial.kind === 'snapshot');
  const started = conversationTopicFrameSchema.parse(frames.at(-1));
  assert(started.payload.kind==='deltas');
  assert.equal(started.fromSeq,initial.snapshot.seq);
  let rendered = { ...applyConversationDeltas(initial.snapshot, started.payload.deltas), seq: started.toSeq };
  for (const parts of [['甲', '乙'], ['🙂', '丙'], ['丁', '戊']]) {
    send(parts[0]);
    send('thought', 'agent_thought_chunk');
    send(parts[1]);
    let secondId: string | undefined;
    if (parts[0] === '🙂') {
      const before = frames.length;
      const { ack: second } = await agent.subscribeConversationV4({ sessionId: 's' } as never);
      secondId = second.subscriptionId;
      await agent.resyncConversationV4({ subscriptionId: secondId } as never);
      assert.deepEqual(frames.slice(before).map(f => f.subscriptionId),
        [second.subscriptionId, second.subscriptionId]);
      const recovery = frames.at(-1)!.payload;
      assert(recovery.kind === 'snapshot');
      assert.equal(recovery.snapshot.rows.window.find(row => row.kind === 'assistantText')?.text, '甲乙🙂丙');
    }
    assert.equal(timers.size, 1);
    const beforeFlush = frames.length;
    timers.get(1)!();
    if (secondId) {
      assert.deepEqual(frames.slice(beforeFlush).map(f => f.subscriptionId), [ack.subscriptionId]);
      await agent.unsubscribeConversationV4({ subscriptionId: secondId } as never);
    }
    const frame = conversationTopicFrameSchema.parse(frames.at(-1));
    assert.equal(frame.fromSeq, rendered.seq);
    assert(frame.payload.kind === 'deltas');
    assert.equal(frame.payload.deltas.length, 3);
    rendered = { ...applyConversationDeltas(rendered, frame.payload.deltas), seq: frame.toSeq };
  }
  assert.deepEqual(delays, [0, 32, 32]);
  assert.equal(rendered.rows.window.find(row => row.kind === 'assistantText')?.text, '甲乙🙂丙丁戊');
  await agent.resyncConversationV4({ subscriptionId: ack.subscriptionId } as never);
  assert.deepEqual(frames.at(-1)!.payload, { kind: 'snapshot', snapshot: rendered });
  send('before tool');
  for (const [sessionUpdate,status] of [['tool_call','in_progress'],['tool_call_update',undefined],['tool_call_update','completed']]) {
    emit({type:'session.update',payload:{sessionId:'s',update:{
      sessionUpdate,toolCallId:'read',name:'read',status,rawOutput:'ok',
    }}});
    const frame=conversationTopicFrameSchema.parse(frames.at(-1));
    assert.equal(frame.fromSeq,rendered.seq);
    assert(frame.payload.kind==='deltas');
    rendered={...applyConversationDeltas(rendered,frame.payload.deltas),seq:frame.toSeq};
    assert.equal(rendered.rows.window.find(row=>row.kind==='toolCall')?.status,status==='completed'?'success':'running');
  }
  assert.equal(timers.size,0);
  await agent.resyncConversationV4({subscriptionId:ack.subscriptionId} as never);
  assert.deepEqual(frames.at(-1)!.payload,{kind:'snapshot',snapshot:rendered});
  send('last');
  finished.resolve({ stopReason: 'end_turn' });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(timers.size, 0);
  const ended = conversationTopicFrameSchema.parse(frames.at(-1));
  assert(ended.payload.kind === 'deltas');
  assert.equal(ended.fromSeq,rendered.seq);
  rendered = { ...applyConversationDeltas(rendered, ended.payload.deltas), seq: ended.toSeq };
  await agent.resyncConversationV4({subscriptionId:ack.subscriptionId} as never);
  const final = frames.at(-1)!.payload;
  assert(final.kind === 'snapshot');
  assert.deepEqual(rendered,final.snapshot);
  assert.equal(final.snapshot.rows.window.find(row => row.kind === 'assistantText')?.text, '甲乙🙂丙丁戊before toollast');
  assert.equal(final.snapshot.control.phase, 'completedSuccess');
  runtime.loadSession = async () => { throw new Error('offline'); };
  await assert.rejects(agent.restartSessionRuntime({sessionId:'s',workspacePath}), /offline/);
  await agent.resyncConversationV4({ subscriptionId: ack.subscriptionId } as never);
  const restored = frames.at(-1)!.payload;
  assert(restored.kind === 'snapshot');
  assert.equal(restored.snapshot.rows.window.find(row => row.kind === 'assistantText')?.text, '甲乙🙂丙丁戊before toollast');
});

test('cold session creation overlaps authorization and preserves the supplied title', async () => {
  const { GooseAcpRuntime } = await import("../src/zcode/praxisAcpRuntime.ts");
  const gate = Promise.withResolvers<void>();
  let checking = false;
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    cachedRemoteSessions: new Map(),
    isExternalCodexWorkspace: () => true,
    ensurePreferredCodexAuthMethod: async () => { checking = true; await gate.promise; },
  });
  const adapter = {
    startSession: async (ws: string, _signal: unknown, title: string) => {
      assert.equal(ws, 'demo');
      assert.equal(title, 'daily');
      assert(checking);
      gate.resolve();
      return 'id';
    },
  };
  assert.equal(await runtime.startRemoteSession({ adapter }, 'demo', undefined, 'daily'), 'id');
});

test('prefix pages overlap, retry in their own range and merge in order behind live events', async () => {
  const { WorkspaceEventController } = await import('@domainry/client-core');
  const first = Promise.withResolvers<void>();
  const reads: number[][] = [];
  const transport = {
    async listEvents(_: string, after: number, limit: number) {
      reads.push([after, limit]);
      if (after === 0 && limit === 500) {
        await first.promise;
        throw new Error('Relay HTTP stream closed before the end frame');
      }
      if (after === 500) first.resolve();
      const count = Math.min(limit, 1051 - after);
      return { events: Array.from({ length: count }, (_, i) => ({
        sequence: after + i + 1, sessionId: 's', data: { event: 'agent_session_update' },
      })), hasMore: after + count < 1051 };
    },
    subscribeEvents: () => () => {},
  };
  const controller = new WorkspaceEventController('demo', transport as never, {
    async approvalRequested() {}, async runFinished() {},
  });
  await controller.connect(1050);
  await Promise.all([controller.restoreHistory(), controller.restoreHistory(500)]);
  assert.deepEqual(reads, [[1050,500],[0,500],[500,500],[1000,50],[0,100],[100,100],[200,100],[300,100],[400,100]]);
  assert.deepEqual(controller.sessions.events.get('s')?.map(e => e.sequence),
    Array.from({ length: 1051 }, (_, i) => i + 1));
  assert.equal(controller.historyAfter, 0);
  controller.disconnect();
});

test('a missing prefix range cannot commit a partial history', async () => {
  const { WorkspaceEventController } = await import('@domainry/client-core');
  const controller = new WorkspaceEventController('demo', {
    async listEvents(_: string, after: number, limit: number) {
      return { events: after === 500 ? [] : Array.from({ length: limit }, (_, i) => ({
        sequence: after + i + 1, sessionId: 's', data: { event: 'agent_session_update' },
      })), hasMore: false };
    },
    subscribeEvents: () => () => {},
  } as never, { async approvalRequested() {}, async runFinished() {} });
  await controller.connect(501);
  await assert.rejects(controller.restoreHistory(), /历史不完整/);
  assert.equal(controller.historyAfter, 501);
  assert.equal(controller.sessions.events.get('s')?.[0]?.sequence, 502);
  controller.disconnect();
});

test('history renders a steer once without dropping identical new messages or streamed output', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const seen: string[] = [];
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    resolveUiSessionId: () => 's',
    emit: ({ payload }: {payload: {update: {content: {text: string}}}}) => seen.push(payload.update.content.text),
  });
  const replay = new Map<string, string>();
  const record = (id: string, role: string, steer = false) => runtime.forwardWorkspaceEvent('demo', {
    sessionId: 's', occurredAt: 1000,
    data: { event: 'agent_session_update', payload: { update: { body: {
      id, role, metadata: { steer }, content: [{type:'text', text:'A'}, {type:'text', text:'B'}],
    } } } },
  }, true, replay);
  record('u1', 'user');
  record('u1', 'user', true);
  assert.deepEqual(seen, ['A','B']);
  record('u2', 'user');
  record('a1', 'assistant');
  record('a1', 'assistant');
  assert.equal(seen.join(''), 'ABABABAB');
});

test('old session reads stop at the authoritative revision and later full replay remains unique', async () => {
  const { WorkspaceEventController } = await import('@domainry/client-core');
  const reads: number[][] = [];
  const history = Array.from({ length: 3001 }, (_, i) => ({
    sequence: i + 1, sessionId: i === 6 || i === 8 ? 'old' : 'other',
    data: { event: 'agent_session_update' },
  }));
  const controller = new WorkspaceEventController('demo', {
    async listEvents(_: string, after: number, limit: number) {
      reads.push([after,limit]);
      return { events: history.slice(after, after + limit), hasMore: after + limit < history.length };
    },
    subscribeEvents: () => () => {},
  } as never, { async approvalRequested() {}, async runFinished() {} });
  await controller.connect(3000);
  await controller.restoreSessionHistory('old', 6, async () => 9);
  assert.deepEqual(reads, [[3000,500],[6,3]]);
  assert.equal(controller.historyAfter, 3000);
  assert.deepEqual(controller.sessions.events.get('old')?.map(e => e.sequence), [7,9]);
  assert.equal(controller.sessions.events.get('other')?.length, 1);
  await controller.restoreHistory();
  assert.equal(controller.sessions.events.get('other')?.length, 2999);
  assert.deepEqual(controller.sessions.events.get('old')?.map(e => e.sequence), [7,9]);
  controller.disconnect();
});

test('cold historical session uses its own revision while live events start at the latest known run', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const { WorkspaceEventController } = await import('@domainry/client-core');
  const { saveSessionStarts } = await import('../src/zcode/sessionIndex.ts');
  const workspace = { workspaceId: 'demo', createdAt: 48, activeRuntimeId: 'cold' } as Parameters<typeof sessionIndexKey>[2];
  const session = { tenantId: 'test', user: { user_id: 'cold' } } as Parameters<typeof sessionIndexKey>[1];
  const key = sessionIndexKey('localhost', session, workspace);
  saveSessionStarts(key, new Map([
    ['short', { sequence: 900, runId: 'first', at: Date.now() }],
    ['latest', { sequence: 3588, runId: 'last', at: Date.now() }],
  ]));
  const reads: number[][] = [];
  const delivered: number[] = [];
  let revisionStarted = false;
  const controller = new WorkspaceEventController('demo', {
    async listEvents(_: string, after: number, limit: number) {
      await Promise.resolve();
      assert.ok(revisionStarted);
      const count = Math.min(3594 - after, limit);
      reads.push([after, count]);
      const events = Array.from({ length: count }, (_, index) => {
        const sequence = after + index + 1;
        const sessionId = sequence >= 3588 ? 'latest' : sequence <= 919 ? 'short' : 'other';
        return { sequence, sessionId, data: {
          event: 'run_created', payload: { runId: sequence === 900 ? 'first' : 'r' + sequence },
        } };
      });
      return { events, hasMore: after + count < 3594 };
    },
    subscribeEvents(_: string, after: number) { assert.equal(after, 3594); return () => {}; },
  } as never, { async approvalRequested() {}, async runFinished() {} });
  const handle = { workspace, controller, watchedSessions: new Set(),
    adapter: { sessionSequence: async (id: string) => { assert.equal(id, 'short'); revisionStarted = true; return 919; } },
  };
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    controlUrl: 'localhost', session, handles: new Map([['demo', handle]]), workspaces: [{ ...workspace, status: 'ready' }],
    sessionToWorkspace: new Map([['short', 'demo']]), localToRemoteSession: new Map(),
    forwardWorkspaceEvent: (_: string, event: {sequence: number}) => delivered.push(event.sequence),
  });
  await runtime.loadSession('short', workspacePath);
  assert.deepEqual(reads, [[3587,7],[899,20]]);
  assert.deepEqual(delivered, Array.from({length: 20}, (_, i) => 900 + i));
  controller.disconnect();
});

test('redacted external tool events show operation type and respect inner failures', async () => {
  const { GooseAcpRuntime, displayTaskTitle } = await import('../src/zcode/praxisAcpRuntime.ts');
  assert.equal(displayTaskTitle('问题 --- Resource:'), '问题');
  assert.equal(displayTaskTitle('问题 [Image attachment]'), '问题');
  assert.equal(displayTaskTitle('[demo.ts](./src/demo.ts)  解释'), 'demo.ts 解释');
  const seen: { name?: string; status: string; rawOutput?: string }[] = [];
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    pendingPrompts: new Map(), resolveUiSessionId: () => 's',
    emit: ({ payload }: { payload: { update: typeof seen[number] } }) => seen.push(payload.update),
  });
  const record = (block: object) => runtime.forwardWorkspaceEvent('demo', {
    sessionId: 's', occurredAt: 1000,
    data: { event: 'agent_session_update', payload: { update: { body: { role: 'assistant', content: [block] } } } },
  });
  record({ type: 'toolRequest', id: 'one', _meta: { 'goose.acp.kind': 'read' },
    toolCall: { status: 'success', value: { name: 'external_tool' } } });
  for (const isError of [false, true]) record({ type: 'toolResponse', id: 'one',
    toolResult: { status: 'success', value: { resultType: 'complete', content: [], isError } } });
  assert.equal(seen[0]?.name, '读取文件');
  assert.equal(seen[1]?.status, 'completed');
  assert.match(seen[1]?.rawOutput ?? '', /操作完成/);
  assert.equal(seen[2]?.status, 'failed');
  assert.match(seen[2]?.rawOutput ?? '', /操作失败/);
});

test('missing roots, mixed workspace inputs and unresolved attachments cannot submit incomplete prompts', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const { createGooseAgentService } = await import('../src/zcode/zcodeAgentAdapter.ts');
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    workspaces: [{ status: 'ready', workspaceId: 'demo' }], subscribe() {}, onSessionsChanged() {}, onModelsChanged() {},
    server: { pid: 1 }, session: { user: { user_id: 'test' } }, sessionToWorkspace: new Map(), localSessions: new Map(),
    prompt() { assert.fail('unexpected prompt'); },
  });
  await assert.rejects(runtime.createSession('', [], { draft: true }), /根目录/);
  const agent = createGooseAgentService(runtime, workspacePath);
  const issue = (type: string, payload: object, sessionId?: string, path = workspacePath) =>
    agent.sendConversationCommandV4({ workspacePath: path, envelope: {
      type, sessionId, payload, commandId: crypto.randomUUID(), clientId: 'test',
    }} as never);
  assert.equal((await issue('createSession', { firstInput: { text: 'hello', attachments: [{}] } })).status, 'rejected');
  assert.equal((await issue('createSession', { additionalDirectories: ['/other'] })).status, 'rejected');
  const ack = await issue('createSession', {});
  assert.equal(ack.status, 'accepted');
  const [id] = runtime.localSessions.keys();
  assert.equal((await issue('sendText', { text: 'hi' }, id, '/praxis/workspaces/other')).status, 'rejected');
  assert.equal((await issue('sendText', { text: 'hi', attachments: [{}] }, id)).status, 'rejected');
});

test('history uses server run timestamps and distinguishes cancellation, failure and completion', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const { createGooseAgentService } = await import('../src/zcode/zcodeAgentAdapter.ts');
  const base = 1797359917376;
  const history = ['completed', 'cancelled', 'failed'].flatMap((current, i) => {
    const started = base + i * 10000;
    const runId = 'r' + i;
    return [
      { sessionId: 's', occurredAt: started, data: { event: 'run_created', payload: { runId, status: 'queued' } } },
      { sessionId: 's', occurredAt: started + 120, data: { event: 'agent_session_update', payload: { runId,
        update: { body: { id: 'u' + i, role: 'user', created: Math.floor(started/1000), content: [{type:'text',text:'question'}] } } } } },
      { sessionId: 's', occurredAt: started + 8465, data: { event: 'run_status_changed', payload: { runId, current } } },
    ];
  });
  const handle = { workspace: {workspaceId:'demo', createdAt: 5000, activeRuntimeId: 'timeline'},
    connected: true, watchedSessions: new Set(), controller: {
      runs: new (await import('@domainry/client-core')).RunStore(),
      restoreHistory: async () => {}, sessions: { events: new Map([['s', history]]) },
    } };
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    controlUrl: 'localhost', session: {tenantId:'t',user:{user_id:'timeline'}}, server:{pid:1},
    handles: new Map([['demo', handle]]), sessionToWorkspace: new Map([['s','demo']]),
    workspaces: [{workspaceId:'demo',status:'ready'}], sessionActiveRuns: new Map(),
    localToRemoteSession: new Map(), resolveUiSessionId: () => 's',
    listeners: new Set(), onSessionsChanged() {}, onModelsChanged() {}, focusModels() {},
  });
  const agent = createGooseAgentService(runtime, workspacePath);
  const frames: import('@zcode/shared/zcode-protocol-v4').ConversationTopicFrame[] = [];
  agent.onDynamicConversationFrame()(event => frames.push(event.frame));
  await agent.subscribeConversationV4({ sessionId:'s' } as never);
  const result = frames.at(-1)!.payload;
  assert(result.kind === 'snapshot');
  const headers = result.snapshot.rows.window.filter(row => row.kind === 'turnHeader');
  assert.deepEqual(headers.map(h => h.state), ['completedSuccess','completedInterrupted','failed']);
  assert.deepEqual(headers.map(h => h.endedAt! - h.startedAt), [8465,8465,8465]);
});

test('file mentions coalesce refreshes, keep cached hits usable and isolate workspace roots', async () => {
  const { workspaceSearch } = await import('../src/zcode/workspaceFiles.ts');
  const reads: string[] = [];
  let added = false;
  const search = workspaceSearch(async (id, path) => {
    reads.push(id + '/' + path);
    const names = path ? [id + '.ts', ...(added ? ['中文 01.md'] : [])] : ['src', '.git'];
    return { path, entries: names.map(name => ({
      path: path ? path + '/' + name : name, name, sizeBytes: 0, modifiedAt: null, kind: path ? 'file' : 'directory',
    })) };
  });
  const find = (query: string, refresh = false, rootPath = workspacePath) =>
    search.searchWorkspaceFiles({rootPath, query, refresh});
  assert.equal((await find('DEMO'))[0]?.relativePath, 'src/demo.ts');
  added = true;
  const refresh = Promise.all([find('中', true), find('中文', true), find('01', true)]);
  assert.equal((await find('demo'))[0]?.name, 'demo.ts');
  assert.equal(reads.length, 2);
  for (const matches of await refresh) assert.equal(matches[0]?.relativePath, 'src/中文 01.md');
  assert.equal(reads.length, 4);
  assert.equal((await find('demo', false, '/praxis/workspaces/beta')).length, 0);
  assert.equal((await find('beta', false, '/praxis/workspaces/beta'))[0]?.name, 'beta.ts');
  assert.equal(reads.length, 6);
  const length = await search.listWorkspaceFilesLength({rootPath:workspacePath});
  assert.match(await search.listWorkspaceFilesRange({rootPath:workspacePath, offset:0, length}), /中文 01.md/);
  const mismatch = workspaceSearch(async () => ({ path: 'other', entries: [] }));
  await assert.rejects(mismatch.searchWorkspaceFiles({rootPath:workspacePath,query:'a'}), /不匹配/);
});

test('a missing session catalog cannot disable another session or break manual refresh', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {} as ConstructorParameters<typeof GooseAcpRuntime>[1]);
  const calls: (string | undefined)[] = [];
  let available = false;
  const transport = {
    async codingAgentAuthentication() { return { state: 'authenticated' }; },
    async agentCatalog(workspaceId: string, sessionId?: string) {
      calls.push(sessionId);
      if (sessionId === 'one' && !available) throw Object.assign(new Error('missing'), { status: 404 });
      return { workspaceId, sessionId: sessionId ?? null, models: ['a','b'], currentModelId: sessionId ? 'b' : 'a',
        provider: 'codex-acp', canSwitch: true };
    },
  };
  Object.assign(runtime, { getTransport: async () => transport, sessionToWorkspace: new Map([['one','demo'],['two','demo']]) });
  await runtime.focusModels(workspacePath, 'one');
  await runtime.focusModels(workspacePath, 'one');
  assert.deepEqual(calls, ['one']);
  await runtime.focusModels(workspacePath, 'two');
  assert.equal(runtime.selectedModel('two'), 'b');
  await runtime.focusModels(workspacePath, 'one');
  assert.equal(runtime.selectedModel('one'), undefined);
  available = true;
  assert.equal((await runtime.workspaceModels('demo'))?.currentModelId, 'a');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(runtime.selectedModel('one'), 'b');
  assert.deepEqual(calls, ['one', 'two', 'one', undefined, 'one']);
});

test('closing the desktop invalidates in-flight model reads', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {} as ConstructorParameters<typeof GooseAcpRuntime>[1]);
  const read = Promise.withResolvers<void>();
  Object.assign(runtime, { getTransport: async () => ({
    async agentCatalog() {
      await read.promise;
      return { workspaceId: 'demo', models: ['a'], currentModelId: 'a', canSwitch: false };
    },
  }) });
  const pending = runtime.focusModels(workspacePath);
  await Promise.resolve();
  runtime.close();
  read.resolve();
  await pending;
  assert.equal(runtime.catalog, undefined);
});

test('manual task workspace is scoped, still available and subordinate to an explicit target', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const make = (user = 'manual') => Object.assign(Object.create(GooseAcpRuntime.prototype), {
    session: { user: { user_id: user }, tenantId: 'tenant-a' }, controlUrl: 'local',
    workspaces: ['first', 'second'].map(workspaceId => ({ workspaceId, createdAt: 6, status: 'ready', activeRuntimeId: 'r' })),
    sessionToWorkspace: new Map([['example', 'second']]),
  });
  const runtime = make();
  runtime.rememberManualSession('example');
  assert.equal(make().primaryWorkspacePath(), '/praxis/workspaces/second');
  assert.equal(make('other').primaryWorkspacePath(), '/praxis/workspaces/first');
  runtime.requestedWorkspace = 'first';
  assert.equal(runtime.primaryWorkspacePath(), '/praxis/workspaces/first');
  assert.equal(runtime.validateWorkspaceTarget(), undefined);
  runtime.requestedWorkspace = 'missing';
  assert.throws(() => runtime.validateWorkspaceTarget(), /目标工作区不可用/);
  runtime.requestedWorkspace = null;
  assert.equal(runtime.validateWorkspaceTarget(), undefined);
  runtime.workspaces[1].createdAt = 7;
  assert.equal(runtime.primaryWorkspacePath(), '/praxis/workspaces/first');
  runtime.workspaces[1].createdAt = 6;
  runtime.workspaces[1].status = 'stopped';
  assert.equal(runtime.primaryWorkspacePath(), '/praxis/workspaces/first');
});

test('account preferences retain shortcut overrides and display flags only', async () => {
  const { readPreferences, savePreferences } = await import('../src/zcode/desktopPreferences.ts');
  const account = { controlUrl: 'origin-a', session: { user: { user_id: 'prefs' }, tenantId: 'one' } } as Parameters<typeof readPreferences>[0];
  const allowed = { shortcutBindings: { newTask: ['Alt+N'], command: [] }, messageStreamShowTodos: false };
  savePreferences(account, {}, { ...allowed, httpProxy: 'sensitive', enabledBuiltinAgentCliProviders: ['other'], arbitrary: true });
  assert.deepEqual(readPreferences(account), allowed);
  assert.deepEqual(readPreferences({ ...account, controlUrl: 'origin-b' }), {});
  assert.deepEqual(readPreferences({ ...account, session: { ...account.session, tenantId: 'two' } }), {});
  savePreferences(account, allowed, { shortcutBindings: undefined });
  assert.deepEqual(readPreferences(account), { messageStreamShowTodos: false });
});

test('opening an existing Codex conversation and sending share one read without starting login', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {} as ConstructorParameters<typeof GooseAcpRuntime>[1]);
  const pending = Promise.withResolvers<{ state: string }>();
  let reads = 0;
  let writes = 0;
  const transport = {
    async agentCatalog() { throw Object.assign(new Error('unavailable'), { status: 404 }); },
    codingAgentAuthentication() { reads++; return pending.promise; },
    async setCodingAgentAuthenticationMethod() { writes++; },
  };
  Object.assign(runtime, {
    getTransport: async () => transport, sessionToWorkspace: new Map([['one','demo']]),
    preferredCodexAuthMethod: () => 'chat-gpt',
  });
  await runtime.focusModels(workspacePath, 'one');
  assert.equal(reads, 1);
  const send = runtime.ensurePreferredCodexAuthMethod('demo');
  await Promise.resolve();
  assert.equal(reads, 1);
  pending.resolve({ state: 'authenticated' });
  await send;
  await runtime.ensurePreferredCodexAuthMethod('demo');
  assert.deepEqual({ reads, writes }, { reads: 1, writes: 0 });
});

test('opening history never initiates authentication or changes the preferred method', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {} as ConstructorParameters<typeof GooseAcpRuntime>[1]);
  let writes = 0;
  const transport = {
    async agentCatalog() { throw new Error('not connected'); },
    async codingAgentAuthentication() { return { state: 'idle', method: 'chat-gpt-device-code' }; },
    async setCodingAgentAuthenticationMethod() { writes++; },
  };
  Object.assign(runtime, {
    getTransport: async () => transport, sessionToWorkspace: new Map([['one','demo']]),
    preferredCodexAuthMethod: () => 'chat-gpt',
  });
  await runtime.focusModels(workspacePath, 'one');
  assert.equal(writes, 0);
  await runtime.ensurePreferredCodexAuthMethod('demo');
  assert.equal(writes, 1);
});

test('workspace connection retries transient issuance once across readers and never retries denied access', async t => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const oldWindow = globalThis.window;
  t.after(() => { globalThis.window = oldWindow; });
  const delays: number[] = [];
  globalThis.window = {
    setTimeout(fn: () => void, delay: number) { delays.push(delay); queueMicrotask(fn); return 1; },
  } as unknown as Window & typeof globalThis;
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', { user: { user_id: 'test' } } as ConstructorParameters<typeof GooseAcpRuntime>[1]);
  let calls = 0;
  let status = 503;
  Object.assign(runtime, { workspaces: [{ workspaceId: 'demo', status: 'ready' }],
    control: { workspaceConnection: async () => {
      calls++;
      throw Object.assign(new Error('unavailable, reference 503'), { status });
    } },
  });
  const transport = (await runtime.getTransport('demo'))!;
  await Promise.all([
    assert.rejects(transport.agentCatalog('demo'), /工作区暂时无法连接/),
    assert.rejects(transport.codingAgentAuthentication('demo'), /工作区暂时无法连接/),
  ]);
  assert.deepEqual(delays, [400]);
  assert.equal(calls, 2);
  status = 403;
  await assert.rejects(transport.agentCatalog('demo'), { status: 403 });
  assert.equal(calls, 3);
  assert.deepEqual(delays, [400]);
});

test('503 switches a stranded read to the fresh relay once without replaying a mutation', async () => {
  const { relayHttpRequest } = await import('@domainry/client-core');
  const route = (ticket: string) => ({
    workspaceId: 'demo', runtimeId: 'r', nodeId: 'n',
    access: { workspaceId: 'demo', profile: 'workspace_client_v1', token: 'scoped', expiresAt: Date.now() + 60000 },
    relay: { connectionTicket: ticket, endpoint: 'local', frameKey: 'test-key',
      expiresAt: Date.now() + 50000,
      scope: { runtimeId: 'r', nodeId: 'n', tenantId: 't', userId: 'u' } },
  }) as Parameters<typeof relayHttpRequest>[0];
  const seen: string[] = [];
  const request = async (_: string, ticket: string) => {
    seen.push(ticket);
    return new Response(null, { status: ticket === 'old' ? 503 : 404 });
  };
  let renewals = 0;
  const renew = async () => { renewals++; return route('new'); };
  await assert.rejects(relayHttpRequest(route('old'), '/test', {}, request, renew), { status: 404 });
  await assert.rejects(relayHttpRequest(route('old'), '/test', { method: 'POST' }, request, renew), { status: 503 });
  assert.equal(renewals, 1);
  assert.deepEqual(seen, ['old', 'old', 'old', 'old', 'new', 'old']);
  seen.length = 0;
  await assert.rejects(relayHttpRequest(route('old'), '/test', {}, request, async () => ({
    ...route('new'), runtimeId: 'different',
  })), /不匹配/);
  assert.deepEqual(seen, ['old', 'old', 'old', 'old']);
});

test('late workspace reads cannot replace a newer file index or Git snapshot', async () => {
  let version = 0;
  const delayed = Promise.withResolvers<void>();
  let reads = 0;
  const { fileService, gitService } = await services({
    async listFiles() {
      const name = version + '.ts';
      if (!version) await delayed.promise;
      return { path: '', entries: [{ name, path: name, kind: 'file', sizeBytes: 0, modifiedAt: null }] };
    },
    async gitStatus() {
      reads++;
      const branch = 'branch-' + version;
      if (!version) await delayed.promise;
      return { branch, changes: [] };
    },
    async readFile() {
      const content = String(version);
      if (!version) await delayed.promise;
      return { content, encoding: 'utf8', sizeBytes: 1, truncated: false };
    },
  }, () => version);
  const search = () => fileService.searchWorkspaceFiles({ rootPath: workspacePath, query: 'ts' });
  const read = () => fileService.readTextFile({ path: workspacePath + '/demo.ts' });
  const branch = () => gitService.getRepositorySummary({ workspacePath });
  const old = Promise.all([assert.rejects(search(), /已更新/), assert.rejects(read(), /已更新/), branch()]);
  await new Promise(resolve => setTimeout(resolve, 0));
  version++;
  assert.equal((await search())[0]?.name, '1.ts');
  assert.equal((await read()).content, '1');
  assert.equal((await branch()).branchName, 'branch-1');
  delayed.resolve();
  await old;
  assert.equal((await search())[0]?.name, '1.ts');
  assert.equal((await branch()).branchName, 'branch-1');
  assert.equal(reads, 2);
  version++;
  assert.equal((await search())[0]?.name, '2.ts');
  assert.equal((await branch()).branchName, 'branch-2');
});

test('binary preview passes the encoded payload through once', async () => {
  let reads = 0;
  const { fileService } = await services({
    async readFile() {
      return { encoding: 'base64', sizeBytes: 2, truncated: false, get content() { reads++; return 'AP8='; } };
    },
  });
  const preview = await fileService.readBinaryPreview({ path: workspacePath + '/test.png' });
  assert.equal(preview.dataBase64, 'AP8=');
  assert.equal(reads, 1);
});

test('Codex callback waits for confirmed login and never resends a consumed authorization code', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const forwarded: string[] = [];
  const states = [null, 'authenticating', 'authenticated'];
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    authPollers: new Map(),
    getTransport: async () => ({
      async forwardCodingAgentAuthenticationCallback(_: string, query: string) {
        forwarded.push(query);
        return 'complete';
      },
    }),
    checkCodingAgentAuth: async () => {
      const state = states.shift();
      return state ? { state } : null;
    },
  });
  const submit = (code: string) => runtime.submitCodingAgentOAuthCallback('demo', '?code=' + code + '&state=test&scope=openid');
  assert.equal(await submit('one'), 'complete');
  assert.equal(states.length, 0);
  await assert.rejects(submit('two'), /未能确认/);
  states.push('failed');
  await assert.rejects(submit('three'), /未能确认/);
  assert.deepEqual(forwarded, ['code=one&state=test', 'code=two&state=test', 'code=three&state=test']);
});

test('long turns skip prior events before admission, recover a silent stream and release timers on runtime replacement', async t => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const original = globalThis.window;
  t.after(() => { globalThis.window = original; });
  const timers = new Map<number, () => Promise<void>>();
  globalThis.window = {
    setTimeout(fn: () => Promise<void>, delay: number) { timers.set(delay, fn); return delay; },
    clearTimeout(id: number) { timers.delete(id); },
  } as unknown as Window & typeof globalThis;
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {} as ConstructorParameters<typeof GooseAcpRuntime>[1]);
  const history = Array.from({ length: 10000 }, (_, sequence) => ({ sequence, sessionId: 's', data: { event: 'agent_session_update' } }));
  let oldRows = 0;
  const tracked = new Proxy(history, {
    get(target, key, receiver) {
      if (typeof key === 'string' && Number(key) < 10000) oldRows++;
      return Reflect.get(target, key, receiver);
    },
  });
  let recovery = 0;
  const handle = {
    workspace: { activeRuntimeId: 'old', createdAt: 1 },
    connected: true, watchedSessions: new Set(),
    controller: {
      historyAfter: 0, sessions: { events: new Map([['s', tracked]]) }, runs: new (await import('@domainry/client-core')).RunStore(),
      async catchUp() { recovery++; }, disconnect() {},
    },
    adapter: { async submitPrompt() { return { runId: 'new' }; }, close() {} },
  };
  const active = new Map([['other', { runId: 'unrelated', status: 'running' }]]);
  Object.assign(runtime, {
    handles: new Map([['demo', handle]]), sessionActiveRuns: active,
    sessionToWorkspace: new Map([['s', 'demo'], ['other', 'beta']]),
    isExternalCodexWorkspace: () => false, ensureHandle: async () => handle,
    control: { workspaceCommand: async () => ({ result: 'workspace_list', data: { items: [] } }) },
  });
  const result = runtime.prompt('s', 'test');
  await new Promise(resolve => setImmediate(resolve));
  active.set('s', { runId: 'new', status: 'running' });
  for (let i = 0; i < 10; i++) {
    history.push({ sequence: history.length, sessionId: 's', data: { event: 'agent_session_update' } });
    await timers.get(2000)!();
  }
  assert.equal(recovery, 0);
  await timers.get(2000)!();
  assert.equal(recovery, 1);
  assert.equal(oldRows, 1); // Initial watchdog cursor only.
  const rejected = assert.rejects(result, /运行结果未确认/);
  await runtime.refreshWorkspaces();
  await rejected;
  assert.deepEqual([...active.keys()], ['other']);
  assert.equal(runtime.workspaceFileVersion('demo'), 1);
  assert.equal(timers.size, 0);
});

test('active run lookup isolates sessions and ignores a late terminal event for an older run', async () => {
  const { RunStore } = await import('@domainry/client-core');
  const store = new RunStore();
  type Run = Parameters<typeof store.applyCreated>[0];
  type Change = Parameters<typeof store.applyStatus>[0];
  store.applyCreated({ sessionId: 'left', runId: 'old', status: 'running' } as Run);
  store.applyCreated({ sessionId: 'right', runId: 'other', status: 'queued' } as Run);
  store.applyCreated({ sessionId: 'left', runId: 'new', status: 'running' } as Run);
  store.applyStatus({ runId: 'old', current: 'completed' } as Change);
  assert.equal(store.activeForSession('left')?.runId, 'new');
  store.applyStatus({ runId: 'new', current: 'awaiting_input' } as Change);
  assert.equal(store.activeForSession('left')?.status, 'awaiting_input');
  store.applyStatus({ runId: 'new', current: 'cancelled' } as Change);
  assert.equal(store.activeForSession('left'), undefined);
  assert.equal(store.runs.get('new')?.status, 'cancelled');
  assert.equal(store.activeForSession('right')?.runId, 'other');
});

test('follow-ups wait for the actual turn, support reorder/delete, pause and revalidate workspace before resume', async () => {
  const { createGooseAgentService } = await import('../src/zcode/zcodeAgentAdapter.ts');
  const { applyConversationDeltas, conversationTopicFrameSchema } = await import('@zcode/shared/zcode-protocol-v4');
  let scope = 'runtime1';
  const prompts: string[] = [];
  let gate = Promise.withResolvers<{stopReason:string; timing?: { startedAt: number; endedAt: number }}>();
  const agent = createGooseAgentService({
    server: { pid: 1 }, session: { user: { user_id: 'test' } },
    subscribe() {}, onSessionsChanged() {}, attachmentScope: () => scope,
    promoteLocalSession() {}, loadSession: async () => ({ configOptions: [] }),
    prompt(_: string, text: string) {
      prompts.push(text);
      gate = Promise.withResolvers<{stopReason:string}>();
      return gate.promise;
    },
  } as unknown as Parameters<typeof createGooseAgentService>[0], workspacePath);
  const frames: import('@zcode/shared/zcode-protocol-v4').ConversationTopicFrame[] = [];
  agent.onDynamicConversationFrame()(event => frames.push(event.frame));
  await agent.subscribeConversationV4({ sessionId: 's' } as never);
  const snapshot = () => {
    const initial=frames[0]!.payload;
    assert(initial.kind==='snapshot');
    let view=initial.snapshot;
    for(const frame of frames.slice(1)) {
      const {payload,fromSeq,toSeq}=conversationTopicFrameSchema.parse(frame);
      assert(payload.kind==='deltas');
      assert.equal(fromSeq,view.seq);
      view={...applyConversationDeltas(view,payload.deltas),seq:toSeq};
    }
    return view;
  };
  const send = (commandId: string, type = 'sendText', payload: object = { text: commandId }) =>
    agent.sendConversationCommandV4({ envelope: { type, sessionId: 's', clientId: 'desktop', commandId, payload }} as never);
  const beforeModeChange = frames.length;
  assert.equal((await send('guide', 'setFollowupMode', { mode: 'guide' })).status, 'rejected');
  assert.equal((await send('queue', 'setFollowupMode', { mode: 'queue' })).status, 'accepted');
  assert.equal(snapshot().config.followupMode, 'queue');
  assert.equal(frames.length, beforeModeChange);
  await send('a');
  assert.equal(snapshot().inputRouting.mode, 'enqueue');
  await assert.rejects(agent.restartSessionRuntime({sessionId:'s',workspacePath}), /请等待当前回复/);
  const b = await send('b');
  assert.deepEqual(b.result, { type: 'inputAccepted', inputId: 'b', delivery: 'queue' });
  assert.deepEqual(await send('b'), b);
  await send('c');
  await send('d');
  await send('e');
  await send('move','reorderQueueItem',{queueItemId:'d',beforeQueueItemId:'b'});
  await send('delete','deleteQueueItem',{queueItemId:'c'});
  assert.deepEqual(snapshot().queue.items.map(i=>i.text), ['d','b','e']);
  assert.deepEqual(prompts, ['a']);
  gate.resolve({stopReason:'end_turn', timing: { startedAt: 1797359917376, endedAt: 1797359925841 }});
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(prompts, ['a','d']);
  const done = snapshot().rows.window.find(r => r.kind === 'turnHeader');
  assert.equal(done?.startedAt, 1797359917376);
  assert.equal(done?.endedAt, 1797359925841);
  assert.deepEqual(snapshot().rows.window.filter(r=>r.kind==='turnHeader').map(r=>r.state),['completedSuccess','running']);
  assert.deepEqual(snapshot().queue.items.map(i=>i.text),['b','e']);
  gate.resolve({stopReason:'cancelled'});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(snapshot().queue.pauseReason, 'stopped');
  await assert.rejects(agent.restartSessionRuntime({sessionId:'s',workspacePath}), /请等待当前回复/);
  assert.equal(snapshot().inputRouting.mode, 'choice');
  await send('resume','setAutoDrain',{autoDrain:true});
  assert.deepEqual(prompts, ['a','d','b']);
  gate.reject(new Error('offline'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(snapshot().queue.pauseReason, 'error');
  scope = 'runtime2';
  await send('resume2','setAutoDrain',{autoDrain:true});
  assert.deepEqual(prompts, ['a','d','b']);
  assert.equal(snapshot().queue.autoDrain, false);
  assert.match(snapshot().control.lastError!.message, /工作区已变更/);
});

test('an edit lock holds the queue and immediate delivery waits for confirmed cancellation', async () => {
  const { createGooseAgentService } = await import('../src/zcode/zcodeAgentAdapter.ts');
  const prompts: string[] = [];
  let gate = Promise.withResolvers<{stopReason:string}>();
  let allowStop = false;
  const agent = createGooseAgentService({
    server: { pid: 1 }, session: { user: { user_id: 'test' } },
    subscribe() {}, onSessionsChanged() {}, attachmentScope: () => 'runtime',
    promoteLocalSession() {}, loadSession: async () => ({ configOptions: [] }),
    prompt(_: string, text: string) {
      prompts.push(text);
      gate = Promise.withResolvers<{stopReason:string}>();
      return gate.promise;
    },
    async cancel() {
      if (!allowStop) throw new Error('offline');
      gate.resolve({ stopReason: 'cancelled' });
    },
  } as unknown as Parameters<typeof createGooseAgentService>[0], workspacePath);
  await agent.subscribeConversationV4({ sessionId: 's' } as never);
  const send = (commandId: string, type = 'sendText', payload: object = { text: commandId }) =>
    agent.sendConversationCommandV4({ envelope: { type, sessionId: 's', clientId: 'desktop', commandId, payload }} as never);
  await send('a');
  await send('b');
  const target = {queueItemId:'b',editorId:'editor'};
  await send('lock','lockQueueItemEdit',target);
  gate.resolve({stopReason:'end_turn'});
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(prompts,['a']);
  assert.equal((await send('delete','deleteQueueItem',target)).status,'rejected');
  await send('edit','editQueueItem',{...target,newText:'edited'});
  assert.deepEqual(prompts,['a','edited']);
  await send('c');
  await send('d');
  assert.equal((await send('now1','sendQueuedNow',{queueItemId:'d'})).status,'rejected');
  assert.deepEqual(prompts,['a','edited']);
  allowStop = true;
  await send('now2','sendQueuedNow',{queueItemId:'d'});
  assert.deepEqual(prompts,['a','edited','d']);
  await send('now3','sendText',{text:'instant',requestedDelivery:'startNow'});
  assert.deepEqual(prompts,['a','edited','d','instant']);
  gate.resolve({stopReason:'end_turn'});
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(prompts,['a','edited','d','instant','c']);
  gate.resolve({stopReason:'end_turn'});
});

test('history throughput recovers after an interrupted page without skipping or repeating events', async () => {
  const { WorkspaceEventController } = await import('@domainry/client-core');
  const reads: number[] = [];
  const transport = {
    async listEvents(_: string, after: number, limit: number) {
      reads.push(limit);
      if (reads.length <= 2) throw new Error('Relay HTTP stream closed before the end frame');
      const count = Math.min(limit, 1540 - after);
      return {
        events: Array.from({ length: count }, (_, i) => ({
          sequence: after + i + 1, sessionId: 's', data: { event: 'agent_session_update' },
        })),
        hasMore: after + count < 1540,
      };
    },
    subscribeEvents: () => () => {},
  };
  const controller = new WorkspaceEventController('demo', transport as never, {
    async approvalRequested() {}, async runFinished() {},
  });
  await controller.connect();
  assert.deepEqual(reads.slice(0, 7), [500, 100, 20, 20, 20, 20, 40]);
  assert.equal(reads.length, 20);
  assert.deepEqual(controller.sessions.events.get('s')?.map(e => e.sequence),
    Array.from({ length: 1540 }, (_, i) => i + 1));
  controller.disconnect();
});

test('run timings distinguish reply text from tool activity and exclude unrelated or private content', async () => {
  const { createRunTimings } = await import('../src/zcode/runTimings.ts');
  const events: object[] = [];
  const add = (occurredAt: number, event: string, runId: string, extra: object, sessionId = 'demo') =>
    events.push({ occurredAt, sessionId, data: { event, payload: { runId, ...extra } } });
  const update = (body: object) => ({ update: { body } });
  add(200,'run_created','r',{status:'queued'});
  add(210,'agent_session_update','r',update({role:'user',content:[{type:'text',text:'private'}]}));
  add(250,'agent_session_update','r',update({role:'assistant',content:[{type:'thinking',text:'private'}]}));
  add(300,'run_created','r',{status:'queued'},'other');
  add(350,'agent_session_update','r',update({role:'assistant',content:[{type:'text',text:'reply'}],
    metadata:{inference:{provider:'codex-acp',requestedModel:'current',extra:'private'}}}));
  add(400,'agent_session_update','r',update({sessionUpdate:'agent_message_chunk',content:{type:'text',text:'more'}}));
  add(500,'run_status_changed','r',{current:'completed'});
  add(600,'run_created','next',{status:'running'});
  add(650,'run_status_changed','next',{current:'cancelled'});
  const timeline = createRunTimings('demo');
  for (const event of events) timeline.append(event as never);
  assert.deepEqual(timeline.snapshot(), [
    {runId:'next', started:600, status:'cancelled', totalMs:50, textUpdates:0},
    {runId:'r', started:200, status:'completed', firstTextMs:150, totalMs:300, textUpdates:2, provider:'codex-acp', requestedModel:'current'},
  ]);
});

test('connectivity cannot report success when Codex is unreachable or needs authentication', async () => {
  for (const state of ['authenticated', 'awaiting_user', 'offline']) {
    const { zcodeTaskService } = await services({
      async codingAgentAuthentication() {
        if (state === 'offline') throw new Error('unavailable');
        return {state};
      },
    });
    assert.equal((await zcodeTaskService.checkCodexConnectivity()).reachable, state === 'authenticated');
  }
});

test('live timing panel reuses history, batches deltas, closes cleanly and rejects other workspaces', async t => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const original = globalThis.window;
  t.after(() => { globalThis.window = original; });
  globalThis.window = {setTimeout, clearTimeout} as unknown as Window & typeof globalThis;
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {} as ConstructorParameters<typeof GooseAcpRuntime>[1]);
  let listener: ((event: unknown) => void) | undefined;
  const handle = {
    watchedSessions: new Set(['s']),
    controller: {
      sessions: { events: new Map() },
      onEvent(fn: typeof listener) { listener = fn; return () => { listener = undefined; }; },
    },
  };
  Object.assign(runtime, { ensureHandle: async () => handle, handles: new Map([['demo',handle]]),
    sessionToWorkspace: new Map([['s','demo']]) });
  const ac = new AbortController();
  const results: number[] = [];
  const watch = (path: string) => runtime.watchSessionTimings('s',path,false,
    rows => results.push(rows[0]?.textUpdates ?? -1), ac.signal);
  await assert.rejects(watch('/praxis/workspaces/other'), /不匹配/);
  await watch(workspacePath);
  const emit = (event: string, payload: object) => listener?.({sessionId:'s', occurredAt:100, data:{event,payload:{runId:'r',...payload}}});
  emit('run_created',{status:'running'});
  for (let i=0; i<200; i++) emit('agent_session_update',{update:{body:{role:'assistant',content:[{type:'text',text:'a'}]}}});
  assert.deepEqual(results,[-1,0]);
  emit('run_status_changed',{current:'completed'});
  assert.deepEqual(results,[-1,0,200]);
  ac.abort();
  assert.equal(listener, undefined);
});

test('draft reads the focused workspace catalog once and ignores the previous pane response', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {} as ConstructorParameters<typeof GooseAcpRuntime>[1]);
  const delayed = Promise.withResolvers<void>();
  const calls: string[] = [];
  const transport = {
    async agentCatalog(workspaceId: string, sessionId?: string) {
      calls.push(workspaceId + '/' + (sessionId ?? 'draft'));
      if (workspaceId === 'demo') await delayed.promise;
      return { workspaceId, sessionId: sessionId ?? null, models: [workspaceId], currentModelId: workspaceId,
        provider: 'codex-acp', canSwitch: true };
    },
  };
  Object.assign(runtime, { getTransport: async () => transport });
  const first = runtime.focusModels(workspacePath);
  await Promise.resolve();
  const settings = runtime.workspaceModels('demo');
  const again = runtime.focusModels(workspacePath);
  await Promise.resolve();
  assert.deepEqual(calls, ['demo/draft']);
  await runtime.focusModels('/praxis/workspaces/beta');
  delayed.resolve();
  await Promise.all([first, settings, again]);
  assert.equal(runtime.catalog?.currentModelId, 'beta');
  assert.equal(runtime.canSelectModel(workspacePath, 'demo'), false);
  await runtime.focusModels(workspacePath);
  assert.equal(runtime.catalog?.currentModelId, 'demo');
  assert.deepEqual(calls, ['demo/draft', 'beta/draft', 'demo/draft']);
});

test('returning to a pane during a model switch reads the confirmed selection without a second GET', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {} as ConstructorParameters<typeof GooseAcpRuntime>[1]);
  const gate = Promise.withResolvers<void>();
  const started = Promise.withResolvers<void>();
  const calls: string[] = [];
  const transport = {
    async codingAgentAuthentication() { return {state:'authenticated'}; },
    async agentCatalog(workspaceId: string, sessionId?: string, model?: string) {
      calls.push(model ?? 'read');
      if (model) { started.resolve(); await gate.promise; }
      return {workspaceId,sessionId,models:['a','b'],currentModelId:model ?? 'a',provider:'codex-acp',canSwitch:true};
    },
  };
  Object.assign(runtime, { getTransport: async () => transport, sessionToWorkspace: new Map([['s','demo']]) });
  await runtime.focusModels(workspacePath, 's');
  const changing = runtime.selectModel('s', 'b');
  await started.promise;
  const focus = runtime.focusModels(workspacePath, 's');
  await Promise.resolve();
  gate.resolve();
  assert(await changing);
  await focus;
  assert.equal(runtime.selectedModel('s'), 'b');
  assert.deepEqual(calls, ['read','b']);
});

test('usage counts run outcomes, excludes non-replies and handles append and history replacement', async () => {
  const { collectUsage, summarizeUsage } = await import('../src/zcode/workspaceUsage.ts');
  const now = new Date(2026,11,16,12);
  const time = now.getTime();
  const history: never[] = [];
  const event = (id: string, at: number, event: string, data: object) => history.push({
    sessionId:'s', occurredAt: time + at, data: { event, payload: {runId:id,...data} },
  } as never);
  const sessions = new Map([['s', history]]);
  event('a',-86400000,'run_created',{status:'running'});
  event('a',-86399800,'run_status_changed',{current:'failed'});
  event('b',-3000,'run_created',{status:'running'});
  const first = collectUsage(sessions);
  assert.equal(summarizeUsage(first,1,now).pending,1);
  event('b',-2800,'agent_session_update',{update:{body:{role:'assistant',content:[{type:'text',text:'private'}]}}});
  event('b',-2100,'run_status_changed',{current:'completed'});
  event('c',-1800,'run_created',{status:'running'});
  event('c',-1300,'run_status_changed',{current:'completed'});
  event('d',-1000,'run_created',{status:'running'});
  event('d',-900,'run_status_changed',{current:'cancelled'});
  const second = collectUsage(sessions);
  assert(!JSON.stringify(second).includes('private'));
  assert.deepEqual(summarizeUsage(second,1,now),{
    completed:2, failed:0, cancelled:1, pending:0, firstMs:200,totalMs:700,replies:1,
  });
  assert.equal(summarizeUsage(first,0,now).pending,1);
  assert.equal(summarizeUsage(collectUsage(sessions),7,now).failed,1);
  sessions.set('s',history.slice(2));
  assert.equal(summarizeUsage(collectUsage(sessions),0,now).failed,0);
});

test('workspace usage defaults to local events only and refuses stale runtime results', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {} as ConstructorParameters<typeof GooseAcpRuntime>[1]);
  let reads = 0;
  const handle = { connected:true, disposed:false, controller:{
    historyAfter:100, sessions:{events:new Map()},
    async catchUp(){ reads++; },async restoreHistory(){ this.historyAfter=0; },
  }};
  Object.assign(runtime,{handles:new Map([['demo',handle]]),ensureHandle:async()=>handle});
  assert.deepEqual(await runtime.workspaceUsage('beta',false),{rows:[],complete:false});
  assert.equal((await runtime.workspaceUsage('demo',false)).complete,false);
  assert.equal(reads,0);
  assert.equal((await runtime.workspaceUsage('demo',true)).complete,true);
  assert.equal(reads,1);
  handle.disposed=true;
  await assert.rejects(runtime.workspaceUsage('demo',false),/连接已关闭/);
});

test('reply reactions survive replay, reject stale targets and never persist message text', async () => {
  const { createGooseAgentService } = await import('../src/zcode/zcodeAgentAdapter.ts');
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const { conversationTopicFrameSchema } = await import('@zcode/shared/zcode-protocol-v4');
  const account = {tenantId:'tenant',user:{user_id:'u'}};
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', account as never);
  let emit: (event:unknown)=>void;
  Object.assign(runtime,{
    sessionToWorkspace:new Map([['s','demo']]),workspaces:[{workspaceId:'demo',createdAt:42}],
    subscribe(listener:typeof emit) { emit=listener; },
    async loadSession(sessionId:string,_path:string,reset:()=>void) {
      reset();
      for (const runId of ['r1','r2']) emit({type:'session.update', payload:{sessionId,runId,update:{
        sessionUpdate:'agent_message_chunk',messageId:'reused',content:{type:'text',text:'private reply'},
      }}});
      return {};
    },
  });
  const agent = createGooseAgentService(runtime,workspacePath);
  const frames: unknown[] = [];
  agent.onDynamicConversationFrame()(event=>frames.push(event.frame));
  await agent.subscribeConversationV4({sessionId:'s'} as never);
  const snapshot=()=>{
    const {payload}=conversationTopicFrameSchema.parse(frames.at(-1));
    assert(payload.kind==='snapshot');
    return payload.snapshot;
  };
  const initial=snapshot();
  const [a,b]=initial.rows.window;
  assert(a?.kind==='assistantText' && b?.kind==='assistantText' && a.entityId && b.entityId);
  assert.notEqual(a.entityId,b.entityId);
  const key=runtime.reactionKey('s',a.entityId)!;
  const mark=(id:string,s:typeof initial,feedback:string|null,entityId=a.entityId)=>agent.sendConversationCommandV4({
    workspacePath,envelope:{type:'setAssistantFeedback',sessionId:'s',commandId:id,clientId:'desktop',
      baseRevision:s.revision,baseLogEpoch:s.logEpoch,payload:{target:{rowId:a.rowId,entityId},feedback}},
  } as never);
  assert.equal((await mark('bad',initial,'like',b.entityId)).status,'rejected');
  assert.equal((await mark('ok',initial,'like')).status,'accepted');
  assert.equal(storage.get(key),'like');
  assert(!key.includes('private reply'));
  const delta=conversationTopicFrameSchema.parse(frames.at(-1)).payload;
  assert(delta.kind==='deltas' && delta.deltas[0]?.op==='row.upserted');
  assert.equal((await mark('late',initial,'dislike')).status,'rejected');
  await agent.restartSessionRuntime({sessionId:'s',workspacePath});
  const reloaded=snapshot();
  const row=reloaded.rows.window[0];
  assert(row?.kind==='assistantText' && row.feedback==='like');
  account.user.user_id='other';
  assert.notEqual(runtime.reactionKey('s',a.entityId),key);
  account.user.user_id='u';
  assert.equal((await mark('undo',reloaded,null)).status,'accepted');
  assert(!storage.has(key));
});

test('session prefix reads share in-flight and complete ranges but retry failures and earlier requests', async () => {
  const { WorkspaceEventController } = await import('@domainry/client-core');
  const reads: number[][] = [];
  let fail = true;
  const controller = new WorkspaceEventController('demo', {
    async listEvents(_: string, after: number, limit: number) {
      reads.push([after, limit]);
      if (after === 6 && fail) throw new Error('offline');
      const count = after === 3000 ? 1 : limit;
      return { events: Array.from({ length: count }, (_, i) => ({
        sequence: after + i + 1, sessionId: 'old', data: { event: 'agent_session_update' },
      })), hasMore: false };
    },
    subscribeEvents: () => () => {},
  } as never, { async approvalRequested() {}, async runFinished() {} });
  await controller.connect(3000);
  let revisions = 0;
  const read = (after = 6) => controller.restoreSessionHistory('old', after, async () => { revisions++; return 9; });
  await assert.rejects(read(), /offline/);
  fail = false;
  await Promise.all([read(), read(), read(7)]);
  await read();
  assert.equal(revisions, 2);
  assert.deepEqual(reads, [[3000, 500], [6, 3], [6, 3]]);
  await read(4);
  assert.equal(revisions, 3);
  assert.deepEqual(controller.sessions.events.get('old')?.map(e => e.sequence), [5,6,7,8,9,3001]);
  controller.disconnect();
});

test('reloading 1540 historical events needs no additional gateway reads and retains live updates', async () => {
  const { WorkspaceEventController } = await import('@domainry/client-core');
  const pages: number[][] = [];
  let tail = 6338;
  const controller = new WorkspaceEventController('demo', {
    async listEvents(_: string, after: number, limit: number) {
      pages.push([after, limit]);
      const count = Math.min(limit, tail - after);
      return { events: Array.from({ length: count }, (_, i) => {
        const sequence = after + i + 1;
        return { sequence, sessionId: sequence <= 5187 || sequence === 6339 ? 'old' : 'latest',
          data: { event: 'agent_session_update' } };
      }), hasMore: after + count < tail };
    },
    subscribeEvents: () => () => {},
  } as never, { async approvalRequested() {}, async runFinished() {} });
  await controller.connect(6300);
  let revisions = 0;
  const reload = () => controller.restoreSessionHistory('old', 3647, async () => {
    revisions++;
    return 5187;
  });
  await reload();
  assert.deepEqual(pages, [[6300,500], [3647,500], [4147,500], [4647,500], [5147,40]]);
  tail++;
  await controller.catchUp();
  await reload();
  await reload();
  assert.equal(revisions, 1);
  assert.equal(pages.length, 6);
  assert.deepEqual(pages.at(-1), [6338,500]);
  assert.deepEqual(controller.sessions.events.get('old')?.map(e => e.sequence),
    [...Array.from({ length: 1540 }, (_, i) => i + 3648), 6339]);
  controller.disconnect();
});

test('adjacent history uses saved end only to expand reads and includes events beyond it', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const { WorkspaceEventController } = await import('@domainry/client-core');
  const { saveSessionStarts, readSessionStarts } = await import('../src/zcode/sessionIndex.ts');
  const workspace = { workspaceId: 'demo', createdAt: 93, activeRuntimeId: 'adjacent' } as Parameters<typeof sessionIndexKey>[2];
  const session = { tenantId: 'test', user: { user_id: 'adjacent' } } as Parameters<typeof sessionIndexKey>[1];
  const key = sessionIndexKey('localhost', session, workspace);
  const reads: number[] = [];
  const create = () => {
    const controller = new WorkspaceEventController('demo', {
      async listEvents(_: string, after: number, limit: number) {
        reads.push(after);
        const events = Array.from({ length: Math.min(limit, 1113 - after) }, (_, i) => {
          const sequence = after + i + 1;
          return { sequence, sessionId: sequence === 1112 ? 'latest' : 'old',
            data: { event: 'run_created', payload: { runId: 'r' + sequence } } };
        });
        return { events, hasMore: after + events.length < 1113 };
      },
      subscribeEvents: () => () => {},
    } as never, { async approvalRequested() {}, async runFinished() {} });
    const handle = { workspace, controller, watchedSessions: new Set(), adapter: {
      sessionSequence: async () => { reads.push(-1); return 1113; },
    } };
    return Object.assign(Object.create(GooseAcpRuntime.prototype), {
      controlUrl: 'localhost', session, handles: new Map([['demo', handle]]), workspaces: [{ ...workspace, status: 'ready' }],
      sessionToWorkspace: new Map([['old', 'demo']]), localToRemoteSession: new Map(),
      forwardWorkspaceEvent: () => {},
    });
  };
  for (const lastSequence of [500, 1111, 9000]) {
    saveSessionStarts(key, new Map([
      ['old', { sequence: 2, runId: 'r2', lastSequence, at: Date.now() }],
      ['latest', { sequence: 1112, runId: 'r1112', at: Date.now() }],
    ]));
    await create().loadSession('old', workspacePath);
    assert.deepEqual(reads.splice(0), lastSequence < 1111 ? [1111,-1,1,501,1001] : [1111,1,501,1001]);
    assert.equal(readSessionStarts(key).get('old')?.lastSequence, 1113);
  }
});

test('a confirmed replacement supersedes a rejected first-turn draft model', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {} as ConstructorParameters<typeof GooseAcpRuntime>[1]);
  const changes: string[] = [];
  const transport = {
    async codingAgentAuthentication() { return { state: 'authenticated' }; },
    async agentCatalog(workspaceId: string, sessionId?: string, model?: string) {
      if (model) changes.push(model);
      if (model === 'b') throw new Error('agent refused change');
      return { workspaceId, sessionId: sessionId ?? null, models: ['a','b'], currentModelId: 'a', provider: 'codex-acp', canSwitch: true };
    },
  };
  Object.assign(runtime, {
    getTransport: async () => transport,
    ensureHandle: async () => ({
      transport, watchedSessions: new Set(), connected: true,
      controller: { runs: { activeForSession: () => undefined } },
      adapter: { async submitPrompt() { throw new Error('reached submit'); } },
    }),
    startRemoteSession: async () => 's',
    isExternalCodexWorkspace: () => false,
  });
  const { sessionId } = await runtime.createSession(workspacePath, [], { draft: true });
  await runtime.focusModels(workspacePath, sessionId);
  assert(await runtime.selectModel(sessionId, 'b'));
  await assert.rejects(runtime.prompt(sessionId, 'hello'), /agent refused change/);
  assert(await runtime.selectModel(sessionId, 'a'));
  await assert.rejects(runtime.prompt(sessionId, 'hello'), /reached submit/);
  assert.deepEqual(changes, ['b','a']);
});

test('settings read shares authorization lookup without starting login or hiding a missing catalog', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {} as ConstructorParameters<typeof GooseAcpRuntime>[1]);
  const calls: string[] = [];
  const transport = {
    async codingAgentAuthentication() { calls.push('state'); return { state: 'authenticated' }; },
    async agentCatalog() { calls.push('models'); throw Object.assign(new Error(), { status: 404 }); },
  };
  Object.assign(runtime, { getTransport: async () => transport });
  const [auth, another] = await Promise.all([
    runtime.workspaceAuthState('demo'), runtime.workspaceAuthState('demo'),
    assert.rejects(runtime.workspaceModels('demo'), { status: 404 }),
  ]);
  assert.equal(auth, 'authenticated');
  assert.equal(another, auth);
  assert.deepEqual(calls, ['state', 'models']);
  assert.equal(runtime.catalog, undefined);
});

test('tool approval only lets the matching session stop that exact run', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  Object.assign(window, { setTimeout, clearTimeout });
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {tenantId:'t', user:{user_id:'u'}} as never);
  let runId='r';
  const stopped: string[][]=[];
  const handle={disposed:false,adapter:{close(){},async stop(...args:string[]){stopped.push(args);}},
    controller:{disconnect(){},runs:{activeForSession:()=>({runId})}}};
  Object.assign(runtime,{handles:new Map([['demo',handle]])});
  const receive=(data:object)=>(runtime as unknown as {forwardWorkspaceEvent(ws:string,event:unknown):void})
    .forwardWorkspaceEvent('demo',{sessionId:'s',data:{event:'approval_requested',payload:data}});
  const toolRequest={workspaceId:'demo',sessionId:'s',runId,expiresAt:Date.now()+120000};
  const id=JSON.stringify(['demo','open']);
  try {
    for(const mismatch of [{workspaceId:'other'},{sessionId:'other'},{runId:'other'},{expiresAt:0}]) {
      receive({approvalId:'open',toolRequest:{...toolRequest,...mismatch}});
      assert.equal(await runtime.respondPermission(id,'stop-run'),false);
    }
    receive({approvalId:'open',toolRequest});
    runId='next';
    assert.equal(await runtime.respondPermission(id,'stop-run'),false);
    runId='r';
    assert.equal(await runtime.respondPermission(id,'approve'),false);
    assert.equal(await runtime.respondPermission(id,'stop-run'),true);
    assert.equal(await runtime.respondPermission(id,'stop-run'),false);
    assert.deepEqual(stopped,[['s','r']]);
  } finally {runtime.close();}
});

test('reopening an active run resumes the same stream, ignores other completions and settles once', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const { createGooseAgentService } = await import('../src/zcode/zcodeAgentAdapter.ts');
  const { conversationTopicFrameSchema } = await import('@zcode/shared/zcode-protocol-v4');
  const { RunStore } = await import('@domainry/client-core');
  Object.assign(window, { setTimeout, clearTimeout });
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {tenantId:'t',user:{user_id:'u'}} as never);
  const started = Date.now()-5000;
  const run = { sessionId:'s', runId:'r', status:'running', startedAt:null };
  const message = (role:string,text:string) => ({
    sessionId:'s', occurredAt:started, data:{event:'agent_session_update',payload:{runId:'r',
      update:{body:{id:role,role,content:[{type:'text',text}]}}}},
  });
  const approval = { approvalId:'open', version:1, toolRequest: {
    workspaceId:'demo', sessionId:'s', runId:'r', expiresAt:Date.now()+120000,
    capability:'external_agent_action', minimumRisk:'critical', provider:'codex-acp',
  }};
  const history = [
    {sessionId:'s',occurredAt:started,data:{event:'run_created',payload:run}},
    message('user','hello'), message('assistant','part1'),
    {sessionId:'s',data:{event:'approval_requested',payload:{...approval,approvalId:'previous'}}},
    {sessionId:'s',data:{event:'approval_requested',payload:approval}},
  ];
  const runs = new RunStore();
  runs.applyCreated(run as never);
  const handle = {adapter:{close(){}},connected:true,watchedSessions:new Set(),controller:{disconnect(){},async catchUp(){},runs,approvals:{pending:new Map([['open',approval]])},sessions:{events:new Map([['s',history]])}}};
  const attempts: string[][] = [];
  Object.assign(handle.adapter, {stop: async (...args: string[]) => {
    attempts.push(args);
    throw new Error('offline');
  }});
  Object.assign(runtime,{
    remoteToLocalSession:new Map([[JSON.stringify(["demo","s"]),"s"]]), sessionToWorkspace:new Map([["s","demo"]]), handles:new Map([['demo',handle]]),
    ensureHandle:async()=>handle, prepareHistory:async()=>{}, isExternalCodexWorkspace:()=>false,
  });
  const agent=createGooseAgentService(runtime,workspacePath);
  const frames: unknown[]=[];
  agent.onDynamicConversationFrame()(event=>frames.push(event.frame));
  const {ack}=await agent.subscribeConversationV4({sessionId:'s'} as never);
  const snapshot=async()=>{
    await agent.resyncConversationV4({subscriptionId:ack.subscriptionId} as never);
    const {payload}=conversationTopicFrameSchema.parse(frames.at(-1));
    assert(payload.kind==='snapshot');
    return payload.snapshot;
  };
  try {
    const initial=await snapshot();
    assert.equal(initial.control.phase,'running');
    assert.equal(initial.control.canStop,true);
    assert.equal(initial.control.activeWorks[0]?.startedAt,started);
    assert.equal(initial.inputRouting.mode,'enqueue');
    const interactionId=JSON.stringify(['demo','open']);
    assert.deepEqual(initial.pendingInteractions.map(item=>item.interactionId),[interactionId]);
    const permission=initial.pendingInteractions[0].payload;
    assert(permission.kind==='permission');
    assert.deepEqual(permission.options.map(o=>o.optionId),['stop-run']);
    const resolve=(id:string, sessionId='s', optionId='stop-run')=>agent.sendConversationCommandV4({
      workspacePath,envelope:{type:'resolveInteraction',sessionId,clientId:'test',commandId:id,
      payload:{interactionId,answer:{optionId}}},
    } as never);
    assert.equal((await resolve('wrong','other')).status,'rejected');
    assert.equal((await resolve('forged','s','approve')).status,'rejected');
    assert.deepEqual(attempts,[]);
    assert.equal((await resolve('failed')).status,'rejected');
    assert.deepEqual(attempts,[['s','r']]);
    assert.equal((await snapshot()).pendingInteractions.length,1);
    const emit=(event:unknown)=> (runtime as unknown as { forwardWorkspaceEvent(ws:string,ev:unknown):void }).forwardWorkspaceEvent('demo',event);
    emit({sessionId:'s',data:{event:'approval_requested',payload:approval}});
    assert.equal((await snapshot()).pendingInteractions.length,1);
    emit({sessionId:'s',data:{event:'approval_resolved',payload:{approvalId:'open'}}});
    assert.equal((await snapshot()).pendingInteractions.length,0);
    const finish=(runId:string)=>emit({sessionId:'s',data:{event:'run_status_changed',payload:{runId,current:'completed'}}});
    finish('older');
    assert.equal((await snapshot()).control.phase,'running');
    emit(message('assistant','part2'));
    finish('r');
    await new Promise(resolve=>setImmediate(resolve));
    const end=await snapshot();
    assert.equal(end.control.phase,'completedSuccess');
    assert.equal(end.control.canStop,false);
    assert.equal(end.inputRouting.mode,'startNow');
    assert.deepEqual(end.rows.window.filter(row=>row.kind==='assistantText').map(row=>[row.text,row.state]),[['part1part2','complete']]);
  } finally {
    runtime.close();
  }
});

const gitPatch = { patch: 'diff --git a/demo b/demo\n--- a/demo\n+++ b/demo\n@@ -1 +1 @@\n-old\n+new\n', truncated: false };

test('concurrent Git refreshes share a patch retry after a temporary relay error', async () => {
  let reads = 0;
  let diffs = 0;
  const { gitService } = await services({
    async gitStatus() {
      reads++;
      return { branch: 'main', changes: [{ path: 'demo', status: ' M' }] };
    },
    async diff() {
      if (++diffs === 1) throw Object.assign(new Error('relay'), { status: 503 });
      return gitPatch;
    },
  });
  const pages = await Promise.all([gitService.refresh({ workspacePath }), gitService.refresh({ workspacePath })]);
  assert.deepEqual(pages.map(page => page.unstagedChanges[0]?.added), [1, 1]);
  assert.equal(reads, 1);
  assert.equal(diffs, 2);
});

test('Git refresh discards both sections and branch when the workspace changes during diff', async () => {
  let version = 0;
  let diffs = 0;
  const { gitService } = await services({
    async gitStatus() {
      return { branch: 'branch-' + version, changes: [{ path: 'demo', status: version ? 'A ' : ' M' }] };
    },
    async diff() {
      if (++diffs === 1) version++;
      return gitPatch;
    },
  }, () => version);
  const page = await gitService.refresh({ workspacePath });
  assert.equal(page.summary.branchName, 'branch-1');
  assert.deepEqual(page.unstagedChanges, []);
  assert.equal(page.stagedChanges[0]?.removed, 1);
  assert.equal(diffs, 2);
});

test('failed Git patches never produce zero totals or retry forbidden requests', async () => {
  for (const status of [403, 502]) {
    let diffs = 0;
    const { gitService } = await services({
      async gitStatus() { return { branch: 'main', changes: [{ path: 'demo', status: ' M' }] }; },
      async diff() {
        diffs++;
        throw Object.assign(new Error('private details'), { status });
      },
    });
    await assert.rejects(gitService.refresh({ workspacePath }), /^Error: 读取 Git 差异失败，请刷新后重试$/);
    assert.equal(diffs, status === 403 ? 1 : 2);
  }
});

test('cold newest session overlaps immutable pages and keeps the live tail in order', async t => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const { WorkspaceEventController } = await import('@domainry/client-core');
  const { saveSessionStarts } = await import('../src/zcode/sessionIndex.ts');
  const workspace = { workspaceId: 'demo', createdAt: 107, activeRuntimeId: 'newest' } as Parameters<typeof sessionIndexKey>[2];
  const session = { tenantId: 'test', user: { user_id: 'newest' } } as Parameters<typeof sessionIndexKey>[1];
  const key = sessionIndexKey('localhost', session, workspace);
  for (const lastSequence of [2377, 9000]) {
    saveSessionStarts(key, new Map([['newest', { sequence: 101, runId: 'r', lastSequence, at: Date.now() }]]));
    let pending = 0, peak = 0, subscribed = 0, pages = 0;
    const controller = new WorkspaceEventController('demo', {
      async listEvents(_: string, after: number, limit: number) {
        pages++;
        peak = Math.max(peak, ++pending);
        await new Promise(resolve => setTimeout(resolve, 20));
        pending--;
        const events = Array.from({ length: Math.min(limit, 2400 - after) }, (_, i) => {
          const sequence = after + i + 1;
          return { sequence, sessionId: sequence <= 100 ? 'other' : 'newest',
            data: sequence === 101 ? { event: 'run_created', payload: { runId: 'r', sessionId: 'newest', status: 'running' } }
              : sequence === 2400 ? { event: 'run_status_changed', payload: { runId: 'r', current: 'completed' } }
              : { event: 'agent_session_update', payload: { runId: 'r' } } };
        });
        return { events, hasMore: after + events.length < 2400 };
      },
      subscribeEvents(_: string, after: number) { subscribed = after; return () => {}; },
    } as never, { async approvalRequested() {}, async runFinished() {} });
    const handle = { workspace, controller, watchedSessions: new Set() };
    const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
      controlUrl: 'localhost', session, handles: new Map([['demo', handle]]), workspaces: [{ ...workspace, status: 'ready' }],
      sessionToWorkspace: new Map([['newest', 'demo']]), localToRemoteSession: new Map(),
      forwardWorkspaceEvent: () => {}, pendingPrompts: new Map(),
    });
    const start = performance.now();
    await runtime.loadSession('newest', workspacePath);
    const elapsed = Math.round(performance.now() - start);
    assert.equal(subscribed, 2400);
    assert.equal(controller.runs.activeForSession('newest'), undefined);
    assert.equal(controller.runs.runs.get('r')?.status, 'completed');
    assert.deepEqual(controller.sessions.events.get('newest')?.map(e => e.sequence),
      Array.from({ length: 2300 }, (_, i) => i + 101));
    controller.disconnect();
    if (lastSequence === 2377) {
      assert.equal(pages, 5);
      t.diagnostic('peak=' + peak + ', elapsed=' + elapsed);
      assert.equal(peak, 4);
    }
  }
});

test('first live completion records a bounded history hint without persisting content', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const { readSessionStarts } = await import('../src/zcode/sessionIndex.ts');
  const workspace = { workspaceId: 'demo', status: 'ready', createdAt: 108, activeRuntimeId: 'live' };
  const session = { tenantId: 'test', user: { user_id: 'live' } };
  const runtime = new GooseAcpRuntime('http://localhost', session as never);
  Object.assign(runtime, { workspaces: [workspace], forwardWorkspaceEvent() {} });
  await runtime.getTransport('demo');
  const handle = (runtime as any).handles.get('demo');
  handle.watchedSessions.add('s');
  handle.transport.listEvents = async () => ({ hasMore: false, events: [
    { sequence: 1, sessionId: 's', data: { event: 'run_created', payload: { runId: 'r', sessionId: 's', status: 'running' } } },
    { sequence: 2, sessionId: 's', data: { event: 'agent_session_update', payload: { text: 'private reply' } } },
    { sequence: 3, sessionId: 's', data: { event: 'run_status_changed', payload: { runId: 'r', current: 'completed' } } },
  ] });
  handle.transport.subscribeEvents = () => () => {};
  await handle.controller.connect();
  const key = sessionIndexKey('http://localhost', session as never, workspace as never);
  assert.equal(readSessionStarts(key).get('s')?.lastSequence, 3);
  assert.equal(storage.get(key + ':starts')?.includes('private reply'), false);
  handle.controller.disconnect();
});

test('task sidebar starts all ready workspace reads together and coalesces refreshes', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  let release!: () => void;
  const first = new Promise<void>(resolve => { release = resolve; });
  const started: string[] = [];
  const ids = ['first', 'second', 'third'];
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    workspaces: ids.map(workspaceId => ({ workspaceId, status: 'ready' })),
    cachedRemoteSessions: new Map(ids.map(id => [id, []])),
    sessionReads: new Map(), sessionRetries: new Map(), remoteSessionsFetchedAt: new Map(),
    localSessions: new Map(), hiddenSessionIds: new Set(),
    async refreshSessionList(id: string) {
      started.push(id);
      if (id === 'first') await first;
    },
  });
  const page = runtime.listSessions();
  const repeated = runtime.listSessions();
  assert.deepEqual(started, ids);
  await Promise.all([page, repeated]);
  release();
  await Promise.all(runtime.sessionReads.values());
  assert.equal(runtime.sessionReads.size, 0);
});

test('sidebar shares one directory read per runtime across concurrent refreshes', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const reads: string[][] = [];
  const ids = ['a', 'b', 'c', 'd'];
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    workspaces: ids.map((workspaceId, i) => ({ workspaceId, status: 'ready', activeRuntimeId: i < 2 ? 'r1' : 'r2' })),
    cachedRemoteSessions: new Map(ids.map(id => [id, []])),
    sessionReads: new Map(), sessionRetries: new Map(), remoteSessionsFetchedAt: new Map(),
    localSessions: new Map(), hiddenSessionIds: new Set(),
    async readDirectory(id: string, group: string[]) {
      reads.push([id, ...group]);
      return new Set(group);
    },
    async refreshSessionList(id: string, pending: Promise<Set<string>>) {
      assert.ok((await pending).has(id));
    },
  });
  await Promise.all([runtime.listSessions(), runtime.listSessions(), ...runtime.sessionReads.values()]);
  assert.deepEqual(reads, [['r1','a','b'], ['r2','c','d']]);
});

test('cold history uses the runtime directory range and validates the first run', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const workspace = { workspaceId: 'range', createdAt: 20, activeRuntimeId: 'r' };
  const range = { sequence: 6301, lastSequence: 9538, runId: 'first', at: Date.now() };
  const reads: number[] = [];
  const events = [{ sequence: 6301, data: { event: 'run_created', payload: { runId: 'first' } } }, { sequence: 9538 }];
  const handle = { workspace, directoryStarts: new Map([['s', range]]), controller: {
    sessions: { events: new Map([['s', events]]) }, historyAfter: 9300,
    async restoreHistory(after = 0) { reads.push(after); },
  }};
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    controlUrl: 'localhost', session: { tenantId: 'test', user: {user_id: 'cold'} }, handles: new Map([['range', handle]]),
    async connectEvents(_: unknown, after: number) { reads.push(after); },
  });
  await runtime.prepareHistory('range', 's', handle);
  assert.deepEqual(reads, [9300, 6300]);
  range.runId = 'stale';
  await runtime.prepareHistory('range', 's', handle);
  assert.deepEqual(reads.slice(2), [9300, 6300, 0]);
});

test('projects bind a primary folder without creating workspaces or reading files on the home lookup', async () => {
  const { workspaceProjects } = await import('../src/zcode/workspaceProjects.ts');
  const root = '/praxis/workspaces/demo';
  const calls: object[] = [];
  const runtime = {
    primaryWorkspacePath: () => root,
    getWorkspaces: () => [{ workspaceId: 'demo', status: 'ready' }],
    workspaceProjects: () => [{ workspaceId: 'demo', id: 'p1', roots: [root + '/src', root + '/lib'] }],
    changeProject: async (ws: string, change: object) => { calls.push({ ws, change }); return 'p1'; },
  } as unknown as Parameters<typeof workspaceProjects>[0];
  let reads = 0;
  const service = workspaceProjects(runtime, async () => [], async () => {
    reads++;
    return { path: '', entries: [] };
  });
  assert.equal((await service.readDirectory()).path, root);
  assert.equal(reads, 0);
  await service.readDirectory({ path: root });
  assert.equal(reads, 1);
  await assert.rejects(service.readDirectory({ path: root + '/../other' }));
  await assert.rejects(service.saveProject({ name: 'bad', roots: ['/praxis/workspaces/other/src'] }));
  assert.equal(calls.length, 0);
  await service.saveProject({ name: 'two', id: 'p1', primaryRoot: root + '/lib' });
  assert.deepEqual(calls, [{ ws: 'demo', change: {
    action: 'save', name: 'two', id: 'p1', pinned: false, roots: ['lib', 'src'],
  } }]);
  assert.deepEqual(await service.prepareSession({ projectId: 'p1' }), {
    workspacePath: root + '/src', additionalDirectories: [root + '/lib'], projectId: 'p1',
  });
  assert.equal((await service.prepareSession()).projectId, null);
});

test('the fifth history range starts while the first range is still pending', async () => {
  const { WorkspaceEventController } = await import('@domainry/client-core');
  const slow = Promise.withResolvers<void>();
  const starts: number[] = [];
  const controller = new WorkspaceEventController('demo', {
    async listEvents(_: string, after: number, limit: number) {
      starts.push(after);
      if (after === 0) await slow.promise;
      return { events: Array.from({ length: Math.min(2501 - after, limit) }, (_, i) => ({
        sequence: after + i + 1, sessionId: 's', data: { event: 'agent_session_update' },
      })), hasMore: false };
    },
    subscribeEvents: () => () => {},
  } as never, { async approvalRequested() {}, async runFinished() {} });
  await controller.connect(2500);
  const read = controller.restoreHistory();
  await new Promise(resolve => setImmediate(resolve));
  const overlapped = starts.includes(2000);
  slow.resolve();
  await read;
  assert.ok(overlapped);
  assert.equal(controller.sessions.events.get('s')?.length, 2501);
  controller.disconnect();
});

test('a short session loads alongside the live tail only within a verified directory snapshot', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const { WorkspaceEventController } = await import('@domainry/client-core');
  const tail = Promise.withResolvers<void>();
  const reads: number[][] = [];
  const controller = new WorkspaceEventController('range', {
    async listEvents(_: string, after: number, limit: number) {
      reads.push([after, limit]);
      if (after === 1999) await tail.promise;
      return { events: Array.from({ length: Math.min(2000 - after, limit) }, (_, i) => {
        const sequence = after + i + 1;
        return { sequence, sessionId: sequence <= 7 ? 'old' : sequence <= 9 ? 'other' : 'new',
          data: { event: 'run_created', payload: { runId: 'r' + sequence } } };
      }), hasMore: false };
    },
    subscribeEvents: () => () => {},
  } as never, { async approvalRequested() {}, async runFinished() {} });
  const revisions: string[] = [];
  const handle = {
    controller, workspace: { workspaceId: 'range', createdAt: 20, activeRuntimeId: 'r' },
    adapter: { async sessionSequence(id: string) { revisions.push(id); return 9; } },
    directoryStarts: new Map([['old', { sequence: 4, lastSequence: 7, runId: 'r4' }],
      ['other', { sequence: 8, lastSequence: 9, runId: 'r8' }],
      ['new', { sequence: 10, lastSequence: 2000, runId: 'r10' }]]),
  };
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    controlUrl: 'localhost', session: { tenantId: 'test', user: { user_id: 'parallel' } },
    handles: new Map([['range', handle]]),
  });
  const ready = runtime.prepareHistory('range', 'old', handle);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(reads, [[1999, 500], [3, 4]]);
  assert.equal(controller.sessions.events.has('old'), false);
  tail.resolve();
  await ready;
  assert.deepEqual(controller.sessions.events.get('old')?.map(e => e.sequence), [4, 5, 6, 7]);
  assert.deepEqual(revisions, []);
  handle.directoryStarts.delete('new');
  await runtime.prepareHistory('range', 'other', handle);
  assert.deepEqual(revisions, ['other']);
  controller.disconnect();
});

test('cold long history reserves a lane for the live connection and waits before publishing', async () => {
  const { WorkspaceEventController } = await import('@domainry/client-core');
  const tail = Promise.withResolvers<void>();
  const pages = Promise.withResolvers<void>();
  const reads: number[] = [];
  const controller = new WorkspaceEventController('demo', {
    async listEvents(_: string, after: number, limit: number) {
      reads.push(after);
      await (after === 2000 ? tail : pages).promise;
      return { events: Array.from({ length: Math.min(2001 - after, limit) }, (_, i) => ({
        sequence: after + i + 1, sessionId: 's', data: { event: 'agent_session_update' },
      })), hasMore: false };
    },
    subscribeEvents: () => () => {},
  } as never, { async approvalRequested() {}, async runFinished() {} });
  const live = controller.connect(2000, true);
  const history = controller.restoreHistory(0, live);
  assert.deepEqual(reads, [2000, 0, 500, 1000]);
  pages.resolve();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(reads, [2000, 0, 500, 1000, 1500]);
  assert.equal(controller.sessions.events.size, 0);
  tail.resolve();
  await Promise.all([live, history]);
  assert.equal(controller.sessions.events.get('s')?.length, 2001);
  controller.disconnect();
});

test('cold task placeholders never open project or detached directories as root tasks', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const workspace = { workspaceId: 'demo', createdAt: 20, activeRuntimeId: 'test' } as Parameters<typeof sessionIndexKey>[2];
  const session = { tenantId: 'test', user: { user_id: 'root-only' } } as Parameters<typeof sessionIndexKey>[1];
  const key = sessionIndexKey('localhost', session, workspace);
  const updatedAt = new Date().toISOString();
  const handle = { workspace, directoryStarts: new Map() };
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    controlUrl: 'localhost', session, handles: new Map([['demo', handle]]),
    ensureHandle: async () => handle, cachedRemoteSessions: new Map(), remoteSessionsFetchedAt: new Map(),
    notifySessionsChanged() {},
  });
  await runtime.refreshSessionList('demo', Promise.resolve(new Map([['demo', [
    { sessionId: 'inside', projectId: 'p', directory: 'secret-folder', updatedAt },
    { sessionId: 'detached', directory: 'another', updatedAt },
    { sessionId: 'root', updatedAt },
  ]]])));
  assert.deepEqual(readSessionIndex(key), [{ sessionId: 'root', updatedAt, title: null }]);
  assert.equal(storage.get(key)?.includes('secret-folder'), false);
  assert.equal(runtime.cachedRemoteSessions.get('demo').length, 3);
});

test('a folderless project creates only an explicitly named workspace child', async () => {
  const { workspaceProjects } = await import('../src/zcode/workspaceProjects.ts');
  const root = '/praxis/workspaces/demo';
  const changes: object[] = [];
  const runtime = {
    primaryWorkspacePath: () => root,
    getWorkspaces: () => [{ workspaceId: 'demo', status: 'ready' }],
    workspaceProjects: () => changes.length ? [{ workspaceId: 'demo', id: 'p', roots: [root + '/代码'] }] : [],
    async changeProject(_: string, input: object) { changes.push(input); return 'p'; },
  } as unknown as Parameters<typeof workspaceProjects>[0];
  const service = workspaceProjects(runtime, async () => [], async () => { throw Error('unexpected listing'); });
  for (const name of ['', '  ', '.private', 'a/b', 'a\\b', '工'.repeat(86)]) {
    await assert.rejects(service.saveProject({ name, roots: [], defaultName: '新项目' }));
  }
  assert.equal(changes.length, 0);
  await service.saveProject({ name: ' 代码 ', roots: [] });
  await assert.rejects(service.saveProject({ name: '代码', roots: [] }), /已属于/);
  await assert.rejects(service.saveProject({ id: 'p', roots: [] }), /保留/);
  assert.deepEqual(changes, [{ action: 'save', id: undefined, name: '代码', pinned: false, roots: [] }]);
});

test('long streams time out on inactivity only, excluding replay and other runs', async t => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const original = { setTimeout: window.setTimeout, clearTimeout: window.clearTimeout };
  t.after(() => Object.assign(window, original));
  const timers = new Map<number, { fire: () => void; delay: number }>();
  let id = 0;
  Object.assign(window, {
    setTimeout(fire: () => void, delay: number) { timers.set(++id, { fire, delay }); return id; },
    clearTimeout(key: number) { timers.delete(key); },
  });
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    pendingPrompts: new Map(), resolveUiSessionId: () => 's', isExternalCodexWorkspace: () => false,
    emit() {},
  });
  const handle = { controller: { sessions: { events: new Map() } } };
  const waiting = runtime.waitForRun(handle, 'ws', 's', 's', 'real');
  const currentTimer = () => timers.get(runtime.pendingPrompts.get('s').timer)!;
  const update = (runId: string, replaying: boolean) => runtime.forwardWorkspaceEvent('ws', {
    sessionId: 's', data: { event: 'agent_session_update', payload: {
      runId, update: { body: { sessionUpdate: 'agent_message_chunk' } },
    } },
  }, replaying);
  now = 290_000;
  update('real', false);
  assert.equal(id, 2);
  now = 300_000;
  currentTimer().fire();
  assert.equal(currentTimer().delay, 290_000);
  now = 580_000;
  update('real', true);
  update('other', false);
  now = 590_000;
  currentTimer().fire();
  await assert.rejects(waiting, /连续 5 分钟/);
  assert.equal(runtime.pendingPrompts.size, 0);
});

test('new project sessions reuse the workspace snapshot even if the latest task is empty', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const cursors: number[] = [];
  let lookups = 0;
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    cachedRemoteSessions: new Map([['demo', [{ sessionId: 'empty' }]]]),
    isExternalCodexWorkspace: () => false,
    connectEvents: async (_: unknown, cursor: number) => { cursors.push(cursor); },
  });
  const handle = {
    directoryStarts: new Map([['a', { lastSequence: 900 }], ['b', { lastSequence: 42 }]]),
    adapter: {
      async sessionSequence() { lookups++; return 27; },
      async startSession(_ws: string, _signal: unknown, _title: unknown, project: object) {
        assert.deepEqual(project, { id: 'p', directory: 'src' });
        return 'created';
      },
    },
  };
  const create = () => runtime.startRemoteSession(handle, 'demo', undefined, undefined, 'p', workspacePath + '/src');
  await create();
  assert.equal(lookups, 0);
  handle.directoryStarts.clear();
  await create();
  assert.equal(lookups, 1);
  assert.deepEqual(cursors, [900, 27]);
});

test('managed PR confirmation targets one run, uses control authority and never replays on timeout', async () => {
  const { ControlPlaneClient } = await import('@domainry/client-core');
  const input = { action: 'publish' as const, paths: ['README.md'], proof: 'preview', until: 1234 };
  let calls = 0;
  const control = new ControlPlaneClient('http://localhost', async (url, init) => {
    calls++;
    assert.equal(String(url), 'http://localhost/api/code/v1/workspaces/ws/sessions/session/runs/run/github-publication');
    assert.equal(init?.credentials, 'omit');
    assert.equal(init?.method, 'POST');
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer control');
    assert.deepEqual(JSON.parse(String(init?.body)), input);
    throw new Error('timeout');
  });
  control.setSession({ controlToken: async () => 'control' } as never);
  await assert.rejects(control.githubPublication('ws', 'session', 'run', input), /timeout/);
  assert.equal(calls, 1);
});

test('secondary project files require consent, are deduplicated and sent as scoped text resources', async () => {
  const { workspaceAttachments } = await import('../src/zcode/workspaceAttachments.ts');
  const target = { workspacePath: workspacePath + '/main', sessionId: 's' };
  const link = '[net.csv](' + workspacePath + '/extra folder/net.csv)';
  const reads: string[] = [];
  let allow = false;
  const files = workspaceAttachments({
    lifetime: new AbortController().signal,
    attachmentScope: () => 'owner',
    sessionProject: () => ({ roots: [target.workspacePath, workspacePath + '/extra folder'] }),
    getTransport: async () => ({ readFile: async (_: string, path: string) => {
      reads.push(path);
      return { path, encoding: 'utf8', content: 'a,80' };
    }}),
  } as never, async paths => {
    assert.deepEqual(paths, ['extra folder/net.csv']);
    assert.deepEqual(reads, []);
    return allow;
  });
  assert.deepEqual(await files.projectFiles(target, '[a](./a) [b](' + target.workspacePath + '/b)', 16), []);
  await assert.rejects(files.projectFiles(target, link, 0), /16/);
  await assert.rejects(files.projectFiles(target, link, 16), /取消/);
  allow = true;
  const refs = await files.projectFiles(target, link + ' ' + link, 16);
  assert.deepEqual(reads, ['extra folder/net.csv']);
  assert.deepEqual(files.resolve(target, refs, link), [{ type: 'resource',
    resource: { uri: 'attachment://local/net.csv', mimeType: 'text/plain', text: 'a,80' } }]);
});

test('project references fail closed across workspace, project and account changes', async () => {
  const { workspaceAttachments } = await import('../src/zcode/workspaceAttachments.ts');
  const target = { workspacePath: workspacePath + '/main', sessionId: 's' };
  let owner = 'first', active = true, approvals = 0, reads = 0;
  const files = workspaceAttachments({
    lifetime: new AbortController().signal,
    attachmentScope: () => owner,
    sessionProject: () => active ? { roots: [target.workspacePath, workspacePath + '/extra'] } : undefined,
    getTransport: async () => ({ readFile: async (_: string, path: string) => {
      reads++;
      if (path.endsWith('deleted')) active = false;
      return { path: path.endsWith('wrong') ? 'other' : path, encoding: path.endsWith('binary') ? 'base64' : 'utf8',
        truncated: path.endsWith('clipped'), content: 'data' };
    }}),
  } as never, async () => {
    if (++approvals === 1) owner = 'second';
    return true;
  });
  const send = (path: string) => files.projectFiles(target, '[a](' + path + ')', 16);
  for (const path of ['/praxis/workspaces/other/a', workspacePath + '/extra2/a', workspacePath + '/extra/../a',
    workspacePath + '/extra/.git/config']) await assert.rejects(send(path), /当前/);
  assert.equal(approvals, 0);
  await assert.rejects(send(workspacePath + '/extra/a'), /当前/);
  assert.equal(reads, 0);
  for (const name of ['wrong', 'binary', 'clipped']) await assert.rejects(send(workspacePath + '/extra/' + name), /UTF-8/);
  await assert.rejects(send(workspacePath + '/extra/deleted'), /当前/);
});

test('first input with a secondary file stays a draft until approval', async () => {
  const { createGooseAgentService } = await import('../src/zcode/zcodeAgentAdapter.ts');
  const { workspaceAttachments } = await import('../src/zcode/workspaceAttachments.ts');
  const path = workspacePath + '/main';
  let approved = false;
  const prompts: unknown[] = [], discarded: string[] = [];
  const runtime = {
    subscribe() {}, onSessionsChanged() {}, lifetime: new AbortController().signal,
    server: { pid: 1 }, session: { user: { user_id: 'test' } },
    attachmentScope: () => 'owner', sessionProject: () => ({ roots: [path, workspacePath + '/reports'] }),
    async createSession(_: string, dirs: string[], options: {draft:boolean}) {
      assert.equal(options.draft, true);
      assert.deepEqual(dirs, []);
      return { sessionId: approved ? 'send' : 'cancel' };
    },
    async deleteSession(id: string) { discarded.push(id); },
    promoteLocalSession() {},
    getTransport: async () => ({ readFile: async (_: string, path: string) => {
      assert.ok(approved);
      return { path, encoding: 'utf8', content: '80' };
    }}),
    async prompt(_: string, blocks: unknown) { prompts.push(blocks); return { stopReason: 'end_turn' }; },
  } as never;
  const agent = createGooseAgentService(runtime, path, workspaceAttachments(runtime, async () => approved));
  const text = '[net.csv](' + workspacePath + '/reports/net.csv)';
  const submit = () => agent.sendConversationCommandV4({ workspacePath: path, envelope: {
    type: 'createSession', payload: { firstInput: { text } }, commandId: crypto.randomUUID(), clientId: 'test',
  }} as never);
  assert.equal((await submit()).status, 'rejected');
  assert.deepEqual(discarded, ['cancel']);
  assert.deepEqual(prompts, []);
  approved = true;
  assert.equal((await submit()).status, 'accepted');
  assert.deepEqual(prompts, [[{ type: 'text', text }, { type: 'resource',
    resource: { uri: 'attachment://local/net.csv', mimeType: 'text/plain', text: '80' } }]]);
});

test('draft file lookup uses its own project roots without fetching the task list', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const { workspaceProjects } = await import('../src/zcode/workspaceProjects.ts');
  const path = workspacePath + '/main';
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    workspaces: [{ status: 'ready', workspaceId: 'demo' }],
    sessionToWorkspace: new Map(), localSessions: new Map(), localToRemoteSession: new Map(),
    cachedRemoteSessions: new Map(), projects: new Map([['demo', [{ id: 'p', roots: ['main', 'extra'] }]]]),
  });
  const { sessionId } = await runtime.createSession(path, [], { draft: true });
  const service = workspaceProjects(runtime, async () => assert.fail('unexpected task lookup'), async () => assert.fail());
  const resolve = (workspacePath: string) => service.resolveSessionDirectories({ taskId: sessionId, workspacePath });
  assert.deepEqual(await resolve(path), { projectId: 'p', workspacePath: path, additionalDirectories: [workspacePath + '/extra'] });
  assert.equal((await resolve(workspacePath)).projectId, null);
  runtime.projects.get('demo')[0].deleted = true;
  assert.equal((await resolve(path)).projectId, null);
});

test('a transient desktop catalog failure recovers on the same draft without another focus event', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {} as ConstructorParameters<typeof GooseAcpRuntime>[1]);
  let reads = 0;
  const transport = { async agentCatalog(workspaceId: string, session?: string, model?: string) {
    assert.equal(session, undefined);
    assert.equal(model, undefined);
    if (++reads === 1) throw '工作区请求失败';
    return { workspaceId, models: ['a', 'b'], currentModelId: 'b', canSwitch: true };
  }};
  Object.assign(runtime, { getTransport: async () => transport });
  await runtime.focusModels(workspacePath);
  assert.equal(reads, 2);
  assert.equal(runtime.catalog?.currentModelId, 'b');
});

test('catalog recovery stops on pane disposal and never retries permission failures', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {} as ConstructorParameters<typeof GooseAcpRuntime>[1]);
  const first = Promise.withResolvers<void>();
  const pane = new AbortController();
  let reads = 0;
  const transport = { async agentCatalog() {
    if (++reads === 1) { first.resolve(); throw Object.assign(new Error('offline'), { status: 502 }); }
    throw Object.assign(new Error('denied'), { status: 403 });
  }};
  Object.assign(runtime, { getTransport: async () => transport });
  const load = runtime.focusModels(workspacePath, undefined, pane.signal);
  await first.promise;
  await new Promise(resolve => setImmediate(resolve));
  pane.abort();
  await load;
  assert.equal(reads, 1);
  await runtime.focusModels(workspacePath);
  assert.equal(reads, 2);
});

test('enterprise market only renders approved same-tenant metadata and distinguishes an empty response', async () => {
  const { approvedPlugins } = await import('../src/zcode/enterpriseCatalog.ts');
  const item = { tenant_id: 'a', plugin_key: 'one', kind: 'skill', name: 'One', status: 'approved', endpoint_url: 'private' };
  assert.deepEqual(approvedPlugins({ items: [item] }, 'a'), [{ key: 'one', kind: 'skill', name: 'One', version: '', description: '' }]);
  assert.deepEqual(approvedPlugins({ items: null, total: 0 }, 'a'), []);
  for (const items of [[{ ...item, status: 'blocked' }], [{ ...item, tenant_id: 'b' }], [item, item], null]) {
    assert.throws(() => approvedPlugins({ items }, 'a'), /无效/);
  }
});

test('task titles show file names without internal paths, even when truncated', async () => {
  const { displayTaskTitle } = await import('../src/zcode/praxisAcpRuntime.ts');
  assert.equal(displayTaskTitle('[net.csv](/praxis/workspaces/ws/reports/net.csv)  统计'), 'net.csv 统计');
  assert.equal(displayTaskTitle('[中文 01.md](/praxis/workspaces/ws/reports/中文...'), '中文 01.md');
  assert.equal(displayTaskTitle('[外部](https://example.org)'), '[外部](https://example.org)');
});

test('the focused pane reloads models after the same workspace reconnects and ignores other changes', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {} as ConstructorParameters<typeof GooseAcpRuntime>[1]);
  let workspace = {workspaceId:'demo',status:'ready',createdAt:1,activeRuntimeId:'one',spec:{displayName:'demo'}};
  let reads=0;
  const transport = {async codingAgentAuthentication(){return {state:'authenticated'};}, async agentCatalog(workspaceId:string, sessionId:string){
    assert.equal(sessionId,'s');
    reads++;
    return {workspaceId, models:['a'],currentModelId:'a',canSwitch:true};
  }};
  Object.assign(runtime, {sessionToWorkspace:new Map([['s','demo']]), listSessions: async()=>[],
    control:{ workspaceCommand: async()=>({result:'workspace_list',data:{items:[workspace]}}) },
    getTransport:async()=>workspace.status==='ready'?transport:null});
  await runtime.refreshWorkspaces();
  let pending=runtime.focusModels(workspacePath,'s');
  await pending;
  const unwatch=runtime.watchModelWorkspace(workspacePath,'s',()=>{pending=runtime.focusModels(workspacePath,'s');});
  workspace={...workspace,status:'provisioning'};
  await runtime.refreshWorkspaces();
  assert.equal(await runtime.focusModels(workspacePath,'s'),'unavailable');
  workspace={...workspace,status:'ready'};
  await runtime.refreshWorkspaces();
  await pending;
  assert.equal(reads,2);
  workspace={...workspace,spec:{displayName:'rename'}};
  await runtime.refreshWorkspaces();
  await pending;
  assert.equal(reads,2);
  workspace={...workspace,activeRuntimeId:'two'};
  await runtime.refreshWorkspaces();
  await pending;
  assert.equal(reads,3);
  unwatch();
  workspace={...workspace,activeRuntimeId:'three'};
  await runtime.refreshWorkspaces();
  await pending;
  assert.equal(reads,3);
});

test('a prolonged catalog outage stops at five reads and allows a manual reload', async t => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {} as ConstructorParameters<typeof GooseAcpRuntime>[1]);
  const timers: number[] = [];
  t.mock.method(globalThis, 'setTimeout', (callback: () => void, delay: number) => {
    timers.push(delay);
    queueMicrotask(callback);
  });
  let reads = 0;
  const transport = { async agentCatalog(workspaceId: string) {
    if (++reads <= 5) throw new Error('Relay 请求失败（503）');
    return { workspaceId, models: ['a'], currentModelId: 'a', canSwitch: true };
  }};
  Object.assign(runtime, { getTransport: async () => transport });
  assert.equal(await runtime.focusModels(workspacePath), 'unavailable');
  assert.equal(reads, 5);
  assert.deepEqual(timers, [300, 1200, 3000, 6000]);
  await runtime.focusModels(workspacePath);
  assert.equal(runtime.catalog?.currentModelId, 'a');
  assert.equal(reads, 6);
});

test('a cold multi-page project history overlaps live catch-up without reading unrelated pages', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const { WorkspaceEventController } = await import('@domainry/client-core');
  for (const [first, last, end, live, expected] of [
    [10134, 10148, 10246, 10245, [10133]],
    [6301, 9538, 10246, 10245, [6300, 6800, 7300, 7800, 8300, 8800, 9300]],
    [9547, 10203, 10246, 10046, [9546]],
    [501, 1500, 1500, 1000, [500]],
    [501, 1500, 1501, 1500, [500, 1000]],
  ] as const) {
    const tail = Promise.withResolvers<void>();
    const requests: number[] = [];
    const controller = new WorkspaceEventController('range', {
      async listEvents(_: string, after: number, limit: number) {
        requests.push(after);
        if (first === 10134 && after === 10133) assert.equal(limit, 15);
        if (after === live) await tail.promise;
        const events = Array.from({ length: Math.min(end + 1 - after, limit) }, (_, i) => {
          const sequence = after + i + 1;
          return { sequence, sessionId: sequence <= last || sequence === end + 1 ? 'old' : 'other',
            data: { event: 'run_created', payload: { runId: 'r' + sequence, status: 'completed' } } };
        });
        return { events, hasMore: after + events.length < end + 1 };
      },
      subscribeEvents: () => () => {},
    } as never, { async approvalRequested() {}, async runFinished() {} });
    const handle = {
      controller, workspace: { workspaceId: 'range', createdAt: 119, activeRuntimeId: 'r' },
      directoryStarts: new Map([['old', { sequence: first, lastSequence: last, runId: 'r' + first }],
        ['other', { sequence: end, lastSequence: end, runId: 'other' }]]),
    };
    const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
      controlUrl: 'localhost', session: { tenantId: 'test', user: { user_id: 'cold-' + end } },
      handles: new Map([['range', handle]]),
    });
    const ready = runtime.prepareHistory('range', 'old', handle);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(requests, [live, ...expected]);
    assert.equal(controller.sessions.events.has('old'), false);
    tail.resolve();
    await ready;
    const sequences = controller.sessions.events.get('old')!.map(event => event.sequence);
    assert.deepEqual(sequences, [...Array.from({ length: last - first + 1 }, (_, i) => first + i), end + 1]);
    const completed = [live, ...expected];
    if (end - live === 500) completed.push(end);
    assert.deepEqual(requests, completed);
    await runtime.prepareHistory('range', 'old', handle);
    assert.deepEqual(requests, completed);
    controller.disconnect();
  }
});

test('new and restored tasks can start Codex authorization with a saved model only when login is required', async () => {
  const { GooseAcpRuntime, DEFAULT_GOOSE_MODEL } = await import('../src/zcode/praxisAcpRuntime.ts');
  const { createPraxisServices } = await import('../src/zcode/praxisServices.js');
  const { createGooseAgentService } = await import('../src/zcode/zcodeAgentAdapter.ts');
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', { user: { user_id: 'one' } } as never);
  let status = 409;
  let authReads = 0;
  const transport = {
    async agentCatalog() {
      await new Promise(resolve => setImmediate(resolve));
      if (status) throw Object.assign(new Error('unavailable'), { status });
      return { workspaceId: 'demo', models: ['a', 'b'], currentModelId: 'a', canSwitch: true };
    },
    async codingAgentAuthentication() { authReads++; return { state: 'idle' }; },
  };
  Object.assign(runtime, { getTransport: async () => transport });
  const services = createPraxisServices(runtime, createGooseAgentService(runtime, workspacePath), () => {});
  const selection = { providerId: 'goose', modelId: 'b', options: { reasoningLevel: '跟随模型' } };
  const read = () => services.modelSelectionService.getView({ selection });
  await runtime.focusModels(workspacePath);
  assert.equal((await read()).effectiveSelection?.modelId, DEFAULT_GOOSE_MODEL);
  Object.assign(runtime, { sessionToWorkspace: new Map([['restored', 'demo']]) });
  await runtime.focusModels(workspacePath, 'restored');
  assert.equal(authReads, 2);
  assert.match((await read()).providers[0]!.providerName, /Codex.*授权/);
  assert.equal(runtime.selectedModel('restored'), DEFAULT_GOOSE_MODEL);
  assert.equal((await read()).effectiveSelection?.modelId, DEFAULT_GOOSE_MODEL);
  assert.equal(runtime.selectedModel('other'), undefined);
  status = 403;
  await runtime.focusModels(workspacePath, 'restored');
  assert.equal(runtime.selectedModel('restored'), undefined);
  assert.equal((await read()).effectiveSelection, null);
  await runtime.focusModels(workspacePath);
  assert.equal((await read()).effectiveSelection, null);
  status = 0;
  await runtime.focusModels(workspacePath);
  assert.equal((await read()).effectiveSelection?.modelId, 'b');
});

test('one directory response publishes one complete task index across four workspaces', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const ids = ['one', 'two', 'three', 'four'];
  const workspaces = ids.map(workspaceId => ({ workspaceId, status: 'ready', activeRuntimeId: 'local' }));
  const handles = new Map(workspaces.map(workspace => [workspace.workspaceId, { workspace, directoryStarts: new Map() }]));
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    workspaces, handles, session: { tenantId: 'qa', user: { user_id: 'index' } },
    cachedRemoteSessions: new Map(), sessionReads: new Map(), sessionRetries: new Map(),
    remoteSessionsFetchedAt: new Map(), localSessions: new Map(), hiddenSessionIds: new Set(),
    sessionListeners: new Set(), remoteToLocalSession: new Map(), localToRemoteSession: new Map(),
    sessionToWorkspace: new Map(),
    async ensureHandle(id: string) { return handles.get(id); },
    async readDirectory() { return new Map(ids.map(id => [id, [{sessionId: 's', title: id}]])); },
  });
  const notifications: number[] = [];
  runtime.onSessionsChanged(() => notifications.push(runtime.remoteSessionsFetchedAt.size));
  await runtime.listSessions();
  await Promise.all(runtime.sessionReads.values());
  assert.deepEqual(notifications, [4]);
  assert.equal((await runtime.listSessions()).sessions.length, 4);
});

test('subscribing or recovering a task index does not replay other subscriptions', async () => {
  const { createGooseAgentService } = await import('../src/zcode/zcodeAgentAdapter.ts');
  const runtime = {
    server: { pid: 1 }, session: { user: { user_id: 'test' } },
    subscribe() {}, onSessionsChanged() {},
    async listSessions() { return { sessions: [] }; },
  };
  const agent = createGooseAgentService(runtime as never, workspacePath);
  const frames: string[] = [];
  agent.onDynamicSessionsIndexFrame()(event => frames.push(event.subscriptionId));
  const a = await agent.subscribeSessionsIndexV4({ workspacePath } as never);
  const b = await agent.subscribeSessionsIndexV4({ workspacePath: workspacePath + '/src' } as never);
  await agent.resyncSessionsIndexV4({ subscriptionId: b.ack.subscriptionId } as never);
  assert.deepEqual(frames, [a.ack.subscriptionId, b.ack.subscriptionId, b.ack.subscriptionId]);
});

test('market requires per-client digests and keeps older installations in the update view',async()=>{
 const {clientReports,installState,toolResult}=await import('../src/zcode/enterpriseCatalog.ts');
 const digest='a'.repeat(64);
 const item={key:'notes',name:'Notes',version:'2',kind:'skill',description:'',installed:true,digest};
 const data={clients:['codex','claude','antigravity','verdent'].map((client,i)=>({client,available:i!==3,failed:false,installed:i===0?{notes:'b'.repeat(64)}:{}}))};
 const status=clientReports(data);
 assert.deepEqual(installState(item,status),{current:0,count:3,mine:true,update:true,complete:false});
 assert.equal(installState(item,[]).mine,false);
 status[1].installed.notes=digest;
 assert.equal(installState(item,status).current,1);
 assert.throws(()=>clientReports({clients:[...status,status[0]]}));
 assert.equal(toolResult('{"content":[{"type":"text","text":"Done"}]}'),'Done');
});

test('history batches adjacent assistant fragments without crossing messages, runs or tool events', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const fragment = (text: string, id = 'a', runId = 'r') => ({
    sessionId: 's', occurredAt: 1000, data: { event: 'agent_session_update', payload: {
      runId, update: { body: { id, role: 'assistant', content: [{ type: 'text', text }] } },
    } },
  });
  const history = [
    ...Array.from({ length: 560 }, (_, i) => fragment(i % 2 ? '行\n' : '  ')),
    fragment('b', 'b'), fragment('另一次', 'b', 'r2'),
    { sessionId: 's', data: { event: 'tool' } }, fragment('继续', 'b', 'r2'),
    fragment('no-id', ''), fragment('no-id', ''),
  ];
  const handle = { watchedSessions: new Set(), controller: {
    runs: { activeForSession: () => undefined }, sessions: { events: new Map([['s', history]]) },
  } };
  const received: unknown[] = [];
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    sessionToWorkspace: new Map([['s', 'demo']]), localToRemoteSession: new Map(),
    ensureHandle: async () => handle, prepareHistory: async () => {},
    forwardWorkspaceEvent: (_: string, event: unknown) => received.push(event),
  });
  await runtime.loadSession('s', workspacePath);
  assert.equal(received.length, 7);
  assert.deepEqual(received[0], fragment('  行\n'.repeat(280)));
  assert.deepEqual(received.slice(1), history.slice(560));
  assert.deepEqual(history[0], fragment('  '));
});

test('directory search fills free slots behind a slow sibling and keeps breadth-first ordering', async () => {
  const { workspaceSearch } = await import('../src/zcode/workspaceFiles.ts');
  const started: string[] = [];
  let release!: () => void;
  const slow = new Promise<void>(resolve => { release = resolve; });
  let active = 0;
  let peak = 0;
  const names = ['a', 'b', 'c', 'd', 'e', 'f'];
  const search = workspaceSearch(async (_id, path) => {
    started.push(path);
    peak = Math.max(peak, ++active);
    if (path === 'a') await slow;
    else await Promise.resolve();
    active--;
    return { path, entries: (path ? ['index.ts'] : names).map(name => ({
      path: path ? path + '/' + name : name, name, kind: path ? 'file' : 'directory', sizeBytes: 0, modifiedAt: null,
    })) };
  });
  const result = search.searchWorkspaceFiles({ rootPath: workspacePath, query: '.ts' });
  await new Promise(resolve => setImmediate(resolve));
  release();
  assert.deepEqual(started, ['', ...names]);
  assert.equal(peak, 4);
  assert.deepEqual((await result).map(e => e.relativePath), names.map(n => n + '/index.ts'));
});

test('first search reuses the open project directory but refresh and version changes read new entries', async () => {
  let version = 0;
  const reads: string[] = [];
  const { fileService } = await services({
    async listFiles(_id: string, path: string) {
      reads.push(path);
      const name = reads.length + '.ts';
      return { path, entries: [{ name, path: path + '/' + name, kind: 'file', sizeBytes: 1, modifiedAt: null }] };
    },
  }, () => version);
  const rootPath = workspacePath + '/src';
  const search = (refresh = false) => fileService.searchWorkspaceFiles({ rootPath, query: '.ts', refresh });
  await fileService.readdir({ path: rootPath });
  assert.equal((await search())[0]?.name, '1.ts');
  assert.equal((await search(true))[0]?.name, '2.ts');
  version++;
  assert.equal((await search())[0]?.name, '3.ts');
  assert.deepEqual(reads, ['src', 'src', 'src']);
});

test('overlapping session ranges reuse verified pages without publishing unrelated messages', async () => {
  const { WorkspaceEventController } = await import('@domainry/client-core');
  const reads: number[][] = [];
  const history = Array.from({ length: 1610 }, (_, i) => {
    const sequence = i + 1;
    const sessionId = sequence >= 877 && sequence <= 1006 ? 'short'
      : sequence <= 807 || sequence === 1020 ? 'first' : 'latest';
    return { sequence, sessionId, data: { event: 'agent_session_update' } };
  });
  const controller = new WorkspaceEventController('demo', {
    async listEvents(_: string, after: number, limit: number) {
      reads.push([after, limit]);
      return { events: history.slice(after, after + limit), hasMore: after + limit < history.length };
    },
    subscribeEvents: () => () => {},
  } as never, { async approvalRequested() {}, async runFinished() {} });
  await controller.connect(1500);
  await controller.restoreSessionHistory('first', 0, 1020);
  assert.equal(controller.sessions.events.has('short'), false);
  assert.equal(controller.historyAfter, 1500);
  reads.length = 0;
  await controller.restoreSessionHistory('short', 876, 1006);
  assert.deepEqual(reads, []);
  await controller.restoreHistory(807);
  assert.deepEqual(reads, [[1020, 480]]);
  await controller.restoreHistory();
  for (const id of ['short', 'first', 'latest']) {
    assert.deepEqual(controller.sessions.events.get(id), history.filter(e => e.sessionId === id));
  }
  controller.disconnect();
});

test('history overlap trims a cached suffix and is discarded on disconnect', async () => {
  const { WorkspaceEventController } = await import('@domainry/client-core');
  const reads: number[][] = [];
  const controller = new WorkspaceEventController('demo', {
    async listEvents(_: string, after: number, limit: number) {
      reads.push([after, limit]);
      return { events: Array.from({ length: Math.min(1001 - after, limit) }, (_, i) => ({
        sequence: after + i + 1, sessionId: (after + i) % 2 ? 'a' : 'b',
        data: { event: 'agent_session_update' },
      })), hasMore: false };
    },
    subscribeEvents: () => () => {},
  } as never, { async approvalRequested() {}, async runFinished() {} });
  await controller.connect(1000);
  await controller.restoreSessionHistory('a', 200, 400);
  reads.length = 0;
  await controller.restoreSessionHistory('b', 100, 399);
  assert.deepEqual(reads, [[100, 100]]);
  assert.equal(controller.sessions.events.get('b')?.filter(e => e.sequence < 1000).length, 150);
  controller.disconnect();
  await controller.connect();
  reads.length = 0;
  await controller.restoreSessionHistory('a', 200, 400);
  assert.deepEqual(reads, [[200, 200]]);
  controller.disconnect();
});

test('cold sidebar waits for the first directory but cached rows never wait for a slow runtime', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  let release!: () => void;
  const fast = new Promise<void>(resolve => { release = resolve; });
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    workspaces: ['slow', 'fast'].map(workspaceId => ({ workspaceId, status: 'ready' })),
    cachedRemoteSessions: new Map([['slow', []], ['fast', []]]),
    sessionReads: new Map(), sessionRetries: new Map(), remoteSessionsFetchedAt: new Map(),
    projects: new Map(), localSessions: new Map(), hiddenSessionIds: new Set(),
    remoteToLocalSession: new Map(), localToRemoteSession: new Map(), sessionToWorkspace: new Map(),
    lifetime: new AbortController().signal,
    async refreshSessionList(id: string) {
      if (id === 'slow') return new Promise<void>(() => {});
      await fast;
      runtime.cachedRemoteSessions.set(id, [{ sessionId: 'one', title: 'Ready', cwd: '/fast' }]);
      runtime.remoteSessionsFetchedAt.set(id, Date.now());
    },
  });
  const cold = runtime.listSidebarSessions();
  assert.deepEqual((await runtime.listSessions()).sessions, []);
  release();
  assert.equal((await cold).sessions[0].title, 'Ready');
  assert.equal((await runtime.listSidebarSessions()).sessions[0].title, 'Ready');
});

test('Codex run completion releases polling after callback failure or device confirmation', async t => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const previous = globalThis.window;
  t.after(() => { globalThis.window = previous; });
  const timers = new Set<number>();
  let id = 0;
  globalThis.window = {
    setTimeout() { timers.add(++id); return id; },
    clearTimeout(timer: number) { timers.delete(timer); },
  } as unknown as Window & typeof globalThis;
  for (const flow of ['callback', 'device', 'failed', 'superseded']) {
    const auth = { state: 'awaiting_user', challenge: { challengeId: 'one' } };
    const response = Promise.withResolvers<string>();
    const transport = {
      async codingAgentAuthentication() { return auth; },
      async resolveCodingAgentAuthentication() { return { state: 'authenticating' }; },
      forwardCodingAgentAuthenticationCallback() { return response.promise; },
    };
    const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
      workspaces: [], authPollers: new Map(), negotiatedTransports: new WeakSet(),
      authReads: new WeakMap(), codingAgentAuthListeners: new Set(), getTransport: async () => transport,
    });
    const finish = runtime.startCodingAgentAuthPolling('ws', 's');
    await new Promise(resolve => setImmediate(resolve));
    let next: (() => void) | undefined;
    if (flow === 'device') {
      await runtime.resolveCodingAgentChallenge('ws', 'one', 'accept');
    } else {
      const callback = runtime.submitCodingAgentOAuthCallback('ws', '?code=test&state=test');
      await new Promise(resolve => setImmediate(resolve));
      if (flow === 'superseded') next = runtime.startCodingAgentAuthPolling('ws', 'next');
      if (flow === 'failed') {
        auth.state = 'failed';
        response.resolve('rejected');
      } else response.reject(new Error('offline'));
      await assert.rejects(callback);
    }
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(timers.size, flow === 'failed' ? 0 : 1, flow);
    finish();
    if (next) {
      assert.equal(runtime.authPollers.get('ws')?.sessionId, 'next');
      next();
    }
    assert.equal(timers.size, 0, flow);
    assert.equal(runtime.authPollers.size, 0, flow);
    assert.equal(runtime.getCodingAgentAuth()?.auth.state, flow === 'failed' ? 'failed' : undefined, flow);
  }
});

test('Codex cancellation confirms run stop before rejecting login, leaving a failed stop retryable', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const calls: string[] = [];
  const stopped = Promise.withResolvers<void>();
  const owner = {
    sessionId: 's', stop() { calls.push('clear'); },
    pause() { return new AbortController().signal; }, resume() { calls.push('resume'); },
  };
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    authPollers: new Map([['ws', owner]]),
    getTransport: async () => ({
      async resolveCodingAgentAuthentication() { calls.push('reject login'); },
    }),
    async cancel(id: string) { calls.push('stop ' + id); await stopped.promise; },
  });
  const action = runtime.resolveCodingAgentChallenge('ws', 'one', 'cancel');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, ['stop s']);
  stopped.resolve();
  await action;
  assert.deepEqual(calls, ['stop s', 'clear', 'reject login']);
  calls.length = 0;
  runtime.cancel = async () => { throw Error('offline'); };
  await assert.rejects(runtime.resolveCodingAgentChallenge('ws', 'two', 'cancel'), /offline/);
  assert.deepEqual(calls, ['resume']);
});

test('new conversations inherit only their own workspace default and confirm other selections', async () => {
  const { createGooseAgentService } = await import('../src/zcode/zcodeAgentAdapter.ts');
  const changes: string[] = [];
  const runtime = {
    server: { pid: 1 }, session: { user: { user_id: 'test' } },
    subscribe() {}, onSessionsChanged() {}, promoteLocalSession() {},
    catalog: { workspaceId: 'demo', sessionId: null as string | null, currentModelId: 'a' },
    canSelectModel: () => true,
    async createSession() { return { sessionId: crypto.randomUUID() }; },
    async selectModel(_: string, model: string) { changes.push(model); return true; },
    async prompt() { return { stopReason: 'end_turn' }; },
  };
  const agent = createGooseAgentService(runtime as never, workspacePath);
  const create = async (modelId: string, draft: boolean) => {
    const modelSelection = { providerId: 'goose', modelId };
    const payload = draft ? { config: { modelSelection } } : { firstInput: { modelSelection, text: 'hello' } };
    const result = await agent.sendConversationCommandV4({ workspacePath, envelope: {
      type: 'createSession', payload, commandId: crypto.randomUUID(), clientId: 'test',
    }} as never);
    assert.equal(result.status, 'accepted');
  };
  await create('a', true);
  await create('a', false);
  assert.deepEqual(changes, []);
  await create('b', true);
  await create('b', false);
  runtime.catalog.sessionId = 'other-session';
  await create('a', false);
  assert.deepEqual(changes, ['b', 'b', 'a']);
});

test('model changes respect the runtime session lock, share duplicate writes and serialize different selections', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {} as ConstructorParameters<typeof GooseAcpRuntime>[1]);
  const read = Promise.withResolvers<void>();
  const write = Promise.withResolvers<void>();
  const calls: string[] = [];
  const transport = {
    async codingAgentAuthentication() { return { state: "authenticated" }; },
    async agentCatalog(workspaceId: string, sessionId?: string, model?: string) {
      calls.push(model ?? 'read');
      if (calls.length === 2) await read.promise;
      if (model === 'b') await write.promise;
      return { workspaceId, sessionId, models: ['a', 'b'], currentModelId: model ?? 'a', provider: 'codex-acp', canSwitch: true };
    },
  };
  Object.assign(runtime, { getTransport: async () => transport, sessionToWorkspace: new Map([['s', 'demo']]) });
  await runtime.focusModels(workspacePath, 's');
  const refresh = runtime.focusModels(workspacePath, 's');
  await Promise.resolve();
  const first = runtime.selectModel('s', 'b');
  const repeat = runtime.selectModel('s', 'b');
  const last = runtime.selectModel('s', 'a');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, ['read', 'read']);
  read.resolve();
  await refresh;
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, ['read', 'read', 'b']);
  write.resolve();
  assert.deepEqual(await Promise.all([first, repeat, last]), [true, true, true]);
  assert.deepEqual(calls, ['read', 'read', 'b', 'a']);
  assert(await runtime.selectModel('s', 'b'));
  assert.equal(runtime.selectedModel('s'), 'b');
});

test('live terminal times use the matching run even when its creation arrives after admission', async t => {
  const { GooseAcpRuntime, PromptFailure } = await import('../src/zcode/praxisAcpRuntime.ts');
  const original = { setTimeout: window.setTimeout, clearTimeout: window.clearTimeout };
  t.after(() => Object.assign(window, original));
  Object.assign(window, { setTimeout, clearTimeout });
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    pendingApprovals: new Map(), pendingPrompts: new Map(), sessionActiveRuns: new Map(),
    resolveUiSessionId: () => 's', isExternalCodexWorkspace: () => false,
  });
  const handle = { controller: { sessions: { events: new Map() } } };
  const timing = { startedAt: 1797359917376, endedAt: 1797359925841 };
  for (const current of ['completed', 'failed', 'cancelled']) {
    const runId = 'run-' + current;
    const waiting = runtime.waitForRun(handle, 'demo', 's', 's', runId);
    const emit = (event: string, id: string, occurredAt: number) => runtime.forwardWorkspaceEvent('demo', {
      sessionId: 's', occurredAt, data: { event, payload: { runId: id, current, status: 'queued' } },
    });
    emit('run_created', runId, timing.startedAt);
    emit('run_created', 'other', timing.startedAt + 500);
    emit('run_status_changed', 'other', timing.endedAt - 500);
    emit('run_status_changed', runId, timing.endedAt);
    if (current === 'failed') {
      await assert.rejects(waiting, error => {
        assert(error instanceof PromptFailure);
        assert.deepEqual(error.timing, timing);
        return true;
      });
    } else {
      assert.deepEqual(await waiting, { stopReason: current === 'completed' ? 'end_turn' : 'cancelled', timing });
    }
    assert.equal(runtime.pendingPrompts.size, 0);
  }
});

test('a draft switched back to its default only skips the model write while that default is confirmed', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {} as ConstructorParameters<typeof GooseAcpRuntime>[1]);
  const writes: string[] = [];
  let current = 'a';
  let created = 0;
  const transport = {
    async codingAgentAuthentication() { return { state: 'authenticated' }; },
    async agentCatalog(workspaceId: string, sessionId?: string, model?: string) {
      if (model) writes.push(model);
      return { workspaceId, sessionId: sessionId ?? null, models: ['a','b'], currentModelId: model ?? current, provider: 'codex-acp', canSwitch: true };
    },
  };
  Object.assign(runtime, {
    getTransport: async () => transport,
    ensureHandle: async () => ({
      transport, watchedSessions: new Set(), connected: true,
      controller: { runs: { activeForSession: () => undefined } },
      adapter: { async submitPrompt() { throw new Error('reached submit'); } },
    }),
    startRemoteSession: async () => 'session-' + (++created),
    isExternalCodexWorkspace: () => false,
  });
  for (const next of ['a', 'b']) {
    const { sessionId } = await runtime.createSession(workspacePath, [], { draft: true });
    await runtime.focusModels(workspacePath, sessionId);
    assert(await runtime.selectModel(sessionId, 'b'));
    assert(await runtime.selectModel(sessionId, 'a'));
    current = next;
    await runtime.focusModels(workspacePath, sessionId);
    assert.equal(runtime.selectedModel(sessionId), 'a');
    await assert.rejects(runtime.prompt(sessionId, 'test'), /reached submit/);
    assert.deepEqual(writes, next === 'a' ? [] : ['a']);
  }
});

test('single-file Git preview skips repository patches for unchanged or mixed files', async () => {
  let diffs = 0;
  const { gitService } = await services({
    async gitStatus() { return { branch: 'main', changes: [{ path: 'demo', status: ' M' }, { path: 'mixed', status: 'MM' }] }; },
    async diff() { diffs++; return gitPatch; },
  });
  for (const name of ['clean', 'mixed']) {
    const result = await gitService.getDiff({ workspacePath, path: workspacePath + '/' + name });
    assert.equal(result.availability, 'unavailable');
  }
  assert.equal(diffs, 0);
});

test('single-file Git preview shares temporary relay recovery and rechecks changed versions', async () => {
  let version = 0;
  const reads: number[] = [];
  let diffs = 0;
  const { gitService } = await services({
    async gitStatus() {
      reads.push(version);
      return { branch: 'main', changes: version === 2 ? [] : [{ path: 'demo', status: ' M' }] };
    },
    async diff() {
      if (++diffs === 1) throw Object.assign(new Error('relay'), { status: 503 });
      if (diffs === 3) version++;
      return gitPatch;
    },
  }, () => version);
  const preview = () => gitService.getDiff({ workspacePath, path: workspacePath + '/demo' });
  const results = await Promise.all([preview(), preview()]);
  assert.deepEqual(results.map(r => r.patch), [gitPatch.patch, gitPatch.patch]);
  assert.equal(diffs, 2);
  version = 1;
  assert.equal((await preview()).availability, 'unavailable');
  assert.deepEqual(reads, [0, 1, 2]);
  assert.equal(diffs, 3);
});

test('promoting a new task keeps workspace models visible until its own catalog arrives', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {} as ConstructorParameters<typeof GooseAcpRuntime>[1]);
  const delay = Promise.withResolvers<void>();
  let requests = 0;
  const transport = {
    async codingAgentAuthentication() { return { state: "authenticated" }; },
    async agentCatalog(workspaceId: string, sessionId?: string) {
      if (++requests > 1) await delay.promise;
      const model = requests === 1 ? 'first' : 'updated';
      return { workspaceId, sessionId: sessionId ?? null, models: [model], currentModelId: model,
        provider: 'codex-acp', canSwitch: true };
    },
  };
  Object.assign(runtime, { getTransport: async () => transport });
  await runtime.focusModels(workspacePath);
  const { sessionId } = await runtime.createSession(workspacePath, [], { draft: true });
  runtime.promoteLocalSession(sessionId, 'first message');
  const changes: (string | undefined)[] = [];
  runtime.onModelsChanged(() => changes.push(runtime.catalog?.currentModelId));
  const opening = runtime.focusModels(workspacePath, sessionId);
  assert.equal(runtime.catalog?.currentModelId, 'first');
  delay.resolve();
  await opening;
  assert.deepEqual(changes, ['updated']);
  assert.equal(runtime.canSelectModel(workspacePath, 'first'), false);
  const other = runtime.focusModels('/praxis/workspaces/beta');
  assert.equal(runtime.catalog, undefined);
  await other;
});

test('a missing directory cursor does not serialize session creation behind revision lookup', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const gate = Promise.withResolvers<number>();
  const calls: string[] = [];
  const runtime = Object.assign(Object.create(GooseAcpRuntime.prototype), {
    cachedRemoteSessions: new Map([['demo', [{ sessionId: 'previous' }]]]),
    isExternalCodexWorkspace: () => false,
    connectEvents: async (_: unknown, after: number) => calls.push('connect:' + after),
  });
  const handle = {
    directoryStarts: new Map(),
    adapter: {
      async sessionSequence(id: string) { calls.push(id); return gate.promise; },
      async startSession() { calls.push('create'); return 'new'; },
    },
  };
  const pending = runtime.startRemoteSession(handle, 'demo');
  await Promise.resolve();
  assert.deepEqual(calls, ['previous', 'create']);
  gate.resolve(45);
  assert.equal(await pending, 'new');
  assert.deepEqual(calls, ['previous', 'create', 'connect:45']);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(runtime.startRemoteSession(handle, 'demo', controller.signal), { name: 'AbortError' });
  assert.equal(calls.length, 3);
});

test('a newly selected session hands off the confirmed catalog once on the same transport', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  for (const replaceTransport of [false, true]) {
    const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', {} as ConstructorParameters<typeof GooseAcpRuntime>[1]);
    const calls: string[] = [];
    let transport = {
      async agentCatalog(workspaceId: string, sessionId?: string, model?: string) {
        calls.push(model ?? (sessionId ? 'session' : 'workspace'));
        return { workspaceId, sessionId: sessionId ?? null, models: ['a', 'b'], currentModelId: model ?? 'a',
          provider: 'codex-acp', canSwitch: true };
      },
    };
    Object.assign(runtime, {
      getTransport: async () => transport, ensureHandle: async () => ({ transport }),
      isExternalCodexWorkspace: () => false, startRemoteSession: async () => 's',
    });
    await runtime.focusModels(workspacePath);
    const { sessionId } = await runtime.createSession(workspacePath);
    assert(await runtime.selectModel(sessionId, 'b'));
    if (replaceTransport) transport = { ...transport };
    await runtime.focusModels(workspacePath, sessionId);
    assert.equal(runtime.selectedModel(sessionId), replaceTransport ? 'a' : 'b');
    assert.deepEqual(calls, replaceTransport ? ['workspace', 'b', 'session'] : ['workspace', 'b']);
    await runtime.focusModels(workspacePath, sessionId);
    assert.equal(runtime.selectedModel(sessionId), 'a');
    assert.equal(calls.length, replaceTransport ? 4 : 3);
  }
});

test('history model lookup distinguishes pending selection from confirmed unavailability', async () => {
  const { GooseAcpRuntime } = await import('../src/zcode/praxisAcpRuntime.ts');
  const { createPraxisServices } = await import('../src/zcode/praxisServices.js');
  const { createGooseAgentService } = await import('../src/zcode/zcodeAgentAdapter.ts');
  const runtime = new GooseAcpRuntime('http://127.0.0.1:31800', { user: { user_id: 'one' } } as never);
  const gate = Promise.withResolvers<void>();
  const transport = {
    async agentCatalog(workspaceId: string, sessionId?: string) {
      if (sessionId) await gate.promise;
      if (sessionId === 'denied') throw Object.assign(new Error('denied'), { status: 403 });
      return { workspaceId, sessionId: sessionId ?? null, models: ['a'], currentModelId: 'a', canSwitch: true };
    },
  };
  Object.assign(runtime, { sessionToWorkspace: new Map([['other','demo'], ['denied','demo']]),
    getTransport: async () => transport, isExternalCodexWorkspace: () => false });
  const services = createPraxisServices(runtime, createGooseAgentService(runtime, workspacePath), () => {});
  const view = () => services.modelSelectionService.getView({
    selection: { providerId: 'goose', modelId: 'b', options: { reasoningLevel: '跟随模型' } },
  });
  await runtime.focusModels(workspacePath);
  const load = runtime.focusModels(workspacePath, 'other');
  const pending = await view();
  assert.equal(pending.selectionIssue, undefined);
  assert.equal(pending.effectiveSelection, null);
  gate.resolve();
  await load;
  assert.equal((await view()).selectionIssue, 'model-not-found');
  await runtime.focusModels(workspacePath, 'denied');
  assert.equal((await view()).selectionIssue, 'model-not-found');
});

test('opening history preserves task times and only republishes changed index metadata', async () => {
  const { createGooseAgentService } = await import('../src/zcode/zcodeAgentAdapter.ts');
  const updatedAt = '2026-01-01T00:00:00Z';
  let emit!: (event: unknown) => void;
  let rename = false;
  const runtime = {
    server: { pid: 1 }, session: { user: { user_id: 'test' } },
    subscribe(listener: typeof emit) { emit = listener; }, onSessionsChanged() {},
    async listSessions() { return { sessions: [{ sessionId: 'old', cwd: workspacePath, title: 'Old', updatedAt }] }; },
    selectedModel: () => 'luna', catalog: { canSwitch: true },
    async loadSession(sessionId: string, _cwd: string, reset: () => void) {
      reset();
      const send = (update: object) => emit({ type: 'session.update', payload: { sessionId, update } });
      send({ sessionUpdate: 'user_message_chunk', content: { type: 'text', text: 'hello' } });
      send({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'reply' } });
      if (rename) send({ sessionUpdate: 'session_info_update', title: 'Updated' });
      return { configOptions: [] };
    },
  };
  const agent = createGooseAgentService(runtime as never, workspacePath);
  const frames: Array<{ title: string; lastActivityAt: number }[]> = [];
  agent.onDynamicSessionsIndexFrame()(event => {
    const payload = event.frame.payload;
    if (payload.kind === 'snapshot') frames.push(payload.snapshot.sessions);
  });
  const { ack } = await agent.subscribeSessionsIndexV4({ workspacePath } as never);
  await agent.subscribeConversationV4({ sessionId: 'old' } as never);
  assert.equal(frames.length, 1);
  await agent.resyncSessionsIndexV4({ subscriptionId: ack.subscriptionId } as never);
  assert.deepEqual(frames[1], frames[0]);
  rename = true;
  await agent.restartSessionRuntime({ sessionId: 'old', workspacePath });
  assert.equal(frames.length, 3);
  assert.equal(frames.at(-1)?.[0]?.title, 'Updated');
  assert.equal(frames.at(-1)?.[0]?.lastActivityAt, Date.parse(updatedAt));
  assert.equal(Object.hasOwn(frames.at(-1)![0]!, 'lastAssistantPreview'), false);
});

test('confirmed model change sends one state delta without copying long history', async () => {
  const { createGooseAgentService } = await import('../src/zcode/zcodeAgentAdapter.ts');
  const { applyConversationDeltas, conversationTopicFrameSchema } = await import('@zcode/shared/zcode-protocol-v4');
  let notify!: () => void;
  let emit!: (event: unknown) => void;
  let model = 'a';
  const runtime = {
    server: { pid: 1 }, session: { user: { user_id: 'test' } },
    subscribe(listener: typeof emit) { emit = listener; }, onSessionsChanged() {},
    onModelsChanged(listener: () => void) { notify = listener; },
    selectedModel: () => model, catalog: { canSwitch: true },
    canSelectModel: () => true,
    async selectModel(_: string, next: string) { model = next; notify(); return true; },
    async loadSession(sessionId: string, _cwd: string, reset: () => void) {
      reset();
      for (const sessionUpdate of ['user_message_chunk', 'agent_message_chunk']) {
        const text = sessionUpdate === 'user_message_chunk' ? 'hello' : 'x'.repeat(100000);
        emit({ type: 'session.update', payload: { sessionId, update: {
          sessionUpdate, content: { type: 'text', text },
        }}});
      }
      return { configOptions: [] };
    },
  };
  const agent = createGooseAgentService(runtime as never, workspacePath);
  const frames: import('@zcode/shared/zcode-protocol-v4').ConversationTopicFrame[] = [];
  agent.onDynamicConversationFrame()(event => frames.push(event.frame));
  const { ack } = await agent.subscribeConversationV4({ sessionId: 's' } as never);
  const initial = frames.shift()!.payload;
  assert(initial.kind === 'snapshot');
  const result = await agent.sendConversationCommandV4({ workspacePath, envelope: {
    type: 'switchModelConfig', sessionId: 's', commandId: 'change',
    payload: { model: 'b', provider: 'goose', thought: '跟随模型' },
  }} as never);
  assert.equal(result.status, 'accepted');
  assert(!JSON.stringify(frames).includes('x'.repeat(100000)));
  assert.equal(frames.length, 1);
  const change = conversationTopicFrameSchema.parse(frames[0]);
  assert.equal(change.fromSeq, initial.snapshot.seq);
  assert(change.payload.kind === 'deltas');
  const view = { ...applyConversationDeltas(initial.snapshot, change.payload.deltas), seq: change.toSeq };
  assert.equal(view.config.model, 'b');
  runtime.catalog.canSwitch = false;
  notify();
  const lock = conversationTopicFrameSchema.parse(frames[1]);
  assert(lock.payload.kind === 'deltas');
  const locked = { ...applyConversationDeltas(view, lock.payload.deltas), seq: lock.toSeq };
  assert.equal(locked.availability.switchModelConfig.allowed, false);
  await agent.resyncConversationV4({ subscriptionId: ack.subscriptionId } as never);
  assert.deepEqual(frames.at(-1)!.payload, { kind: 'snapshot', snapshot: locked });
});
