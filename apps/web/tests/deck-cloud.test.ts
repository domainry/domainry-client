import assert from 'node:assert/strict';
import test from 'node:test';
import { ControlPlaneClient, RuntimeHttpTransport } from '@domainry/client-core';
import type { IdentitySession } from '../src/console_auth.js';

test.before(() => Object.defineProperty(globalThis, 'window', { value: {}, configurable: true }));
test.after(() => Reflect.deleteProperty(globalThis, 'window'));

test('Deck cloud access rejects invalid workspace names, missing Relay and foreign grants', async (t) => {
  const { cloudWorkspace } = await import('../src/enterprise/cloud.ts');
  const open = (id: string) => cloudWorkspace('https://example.invalid', {} as IdentitySession, id);
  for (const id of ['', 'a/b', 'a?b', '..', 'a'.repeat(129)]) assert.throws(() => open(id));
  const routes = [
    { workspaceId: 'other', access: {}, relay: {} },
    { workspaceId: 'ws', access: {}, endpoint: 'https://example.invalid' },
  ];
  const request = t.mock.method(ControlPlaneClient.prototype, 'workspaceConnection', async () => routes.shift());
  const cloud = open('ws');
  await assert.rejects(cloud.list(), /授权无效/);
  await assert.rejects(cloud.read('a'), /授权无效/);
  assert.equal(request.mock.callCount(), 2);
  cloud.close();
  await assert.rejects(cloud.list(), /已关闭/);
  assert.equal(request.mock.callCount(), 2);
});

test('concurrent cloud reads share one grant request and cannot continue after logout', async (t) => {
  const { cloudWorkspace } = await import('../src/enterprise/cloud.ts');
  const grant = Promise.withResolvers<object>();
  const request = t.mock.method(ControlPlaneClient.prototype, 'workspaceConnection', () => grant.promise);
  const cloud = cloudWorkspace('https://example.invalid', {} as IdentitySession, 'ws');
  const reads = [cloud.list(), cloud.read('a')];
  assert.equal(request.mock.callCount(), 1);
  cloud.close();
  grant.resolve({ workspaceId: 'ws', access: {}, relay: {} });
  await Promise.all(reads.map(read => assert.rejects(read, /授权无效/)));
});

test('Deck cloud reads only the assigned native catalog, directory and complete files', async t => {
  const { cloudWorkspace } = await import('../src/enterprise/cloud.ts');
  const cloud = cloudWorkspace('https://example.invalid', {} as IdentitySession, 'ws');
  t.mock.method(RuntimeHttpTransport.prototype, 'nativeCatalog', async (id: string) => {
    assert.equal(id, 'ws');
    return { agent: 'codex', models: [{ id: 'test', label: 'Test' }] };
  });
  t.mock.method(RuntimeHttpTransport.prototype, 'listFiles', async (id: string, path: string) => {
    assert.equal(id, 'ws');
    return { path, entries: [
      { kind: 'symlink', name: 'link' },
      { kind: 'file', name: '文档', sizeBytes: 6, modifiedAt: 42 },
    ] };
  });
  t.mock.method(RuntimeHttpTransport.prototype, 'readFile', async (id: string, path: string) => {
    assert.equal(id, 'ws');
    return { path, encoding: 'utf8', content: '内容', truncated: path === 'large' };
  });
  assert.deepEqual(await cloud.cliModels('codex'), [{ id: 'test', label: 'Test' }]);
  await assert.rejects(cloud.cliModels('claude'), /未分配/);
  assert.deepEqual(await cloud.files('listDirectory', ''), [
    { name: '文档', type: 'file', size: 6, mtime: 42, isDirectory: false },
  ]);
  assert.equal(await cloud.files('readFile', '文档'), '内容');
  assert.equal(await cloud.files('readFileBuffer', '文档'), Buffer.from('内容').toString('base64'));
  await assert.rejects(cloud.files('readFile', 'large'), /不完整/);
  await assert.rejects(cloud.files('delete', '文档'), /不支持/);
  cloud.close();
  await assert.rejects(cloud.files('readFile', '文档'), /abort/i);
});

function message(sequence: number, role: string, text: string, userVisible = true, sessionId = 's') {
  return {
    workspaceId: 'ws', sessionId, sequence, occurredAt: 1000 + sequence, eventId: 'event-' + sequence,
    data: { event: 'agent_session_update', payload: { runId: 'run', update: {
      mediaType: 'application/vnd.praxis.goose.message+json',
      body: { role, id: role, metadata: { userVisible }, content: [{ type: 'text', text }] },
    } } },
  } as const;
}

test('cloud Deck replays only visible text from the selected conversation and disconnects on logout', async t => {
  const { cloudWorkspace } = await import('../src/enterprise/cloud.ts');
  const cloud = cloudWorkspace('https://example.invalid', {} as IdentitySession, 'ws');
  const rows = [message(1, 'user', '你好'), message(2, 'assistant', 'private', false),
    message(3, 'user', 'foreign', true, 'other'), message(4, 'assistant', '哈哈'),
    message(5, 'assistant', '哈哈'), {
      workspaceId: 'ws', sessionId: 's', sequence: 6, occurredAt: 1006, eventId: 'end',
      data: { event: 'run_status_changed', payload: { runId: 'run', current: 'completed' } },
    }];
  const pages = t.mock.method(RuntimeHttpTransport.prototype, 'listEvents', async (_: string, after: number) =>
    ({ workspaceId: 'ws', events: rows.slice(after, after + 3), hasMore: after === 0 }));
  const unsubscribe = t.mock.fn();
  t.mock.method(RuntimeHttpTransport.prototype, 'subscribeEvents', () => unsubscribe);
  const [a, b] = await Promise.all([cloud.turns('s'), cloud.turns('s')]);
  assert.equal(pages.mock.callCount(), 2);
  assert.deepEqual(a, b);
  assert.equal(a.length, 1);
  const rendered = JSON.stringify(a);
  assert.match(rendered, /你好/);
  assert.equal(rendered.split('哈哈').length, 3);
  assert.doesNotMatch(rendered, /private|foreign/);
  assert.equal(a[0]?.statusMessageId, 6);
  cloud.close();
  assert.equal(unsubscribe.mock.callCount(), 1);
  await assert.rejects(cloud.turns('s'));
});

test('cloud Deck rejects mismatched workspace, session and run owners', async () => {
  const { cloudTurns, cloudSummary } = await import('../src/enterprise/cloudHistory.ts');
  const event = message(1, 'user', 'private');
  assert.throws(() => cloudTurns('other', 's', [event]), /当前会话/);
  assert.throws(() => cloudTurns('ws', 'other', [event]), /当前会话/);
  const row = { workspaceId: 'ws', sessionId: 's', title: 'test', createdAt: 1, updatedAt: 2, lastRun: null };
  assert.throws(() => cloudSummary('other', row), /当前工作区/);
  const lastRun = { sessionId: 's', workspaceId: 'ws', status: 'running', runId: 'run' } as import('@praxis/protocol').Run;
  assert.throws(() => cloudSummary('ws', { ...row, lastRun: { ...lastRun, sessionId: 'other' } }));
  assert.equal(cloudSummary('ws', { ...row, lastRun }).runKey, 'run');
});

test('cloud Deck stops the selected run and rejects late confirmation after logout', async t => {
  const { WorkspaceHttpSessionAdapter } = await import('@domainry/client-core');
  const { cloudWorkspace } = await import('../src/enterprise/cloud.ts');
  const cloud = cloudWorkspace('https://example.invalid', {} as IdentitySession, 'ws');
  const confirmation = Promise.withResolvers<void>();
  const stop = t.mock.method(WorkspaceHttpSessionAdapter.prototype, 'stop', () => confirmation.promise);
  const waiting = cloud.stop('s', 'run');
  assert.deepEqual(stop.mock.calls[0]?.arguments, ['s', 'run']);
  cloud.close();
  confirmation.resolve();
  await assert.rejects(waiting);
});

test('cloud history rejects mixed workspaces, pagination stalls and sequence gaps', async t => {
  const { cloudWorkspace } = await import('../src/enterprise/cloud.ts');
  const pages = [
    { workspaceId: 'ws', events: [{ ...message(1, 'user', 'hidden'), workspaceId: 'other' }] },
    { workspaceId: 'ws', events: [{ ...message(1, 'user', ''), data: {
      event: 'run_created', payload: { workspaceId: 'ws', sessionId: 'different', runId: 'r' },
    } }] },
    { workspaceId: 'ws', events: [], hasMore: true },
    { workspaceId: 'ws', events: [message(2, 'user', 'gap')] },
  ];
  t.mock.method(RuntimeHttpTransport.prototype, 'listEvents', async () => pages.shift());
  const cloud = cloudWorkspace('https://example.invalid', {} as IdentitySession, 'ws');
  await assert.rejects(cloud.turns('s'), /当前工作区/);
  await assert.rejects(cloud.turns('s'), /当前工作区/);
  await assert.rejects(cloud.turns('s'), /未前进/);
  await assert.rejects(cloud.turns('s'), /gap/);
  cloud.close();
});

test('cloud Codex device login is explicit, scoped and rejects untrusted challenges', async t => {
  const { cloudWorkspace } = await import('../src/enterprise/cloud.ts');
  const cloud = cloudWorkspace('https://example.invalid', {} as IdentitySession, 'ws');
  const challenge = { challengeId: 'login-a', message: 'TEST-CODE', url: 'https://auth.openai.com/codex/device' };
  const response = { provider: 'codex', method: 'chat-gpt-device-code', state: 'awaiting_user', challenge };
  const request = t.mock.method(RuntimeHttpTransport.prototype, 'nativeCodexAuth', async () => response);
  assert.equal(request.mock.callCount(), 0);
  assert.deepEqual(await cloud.codexAuth('start'), { state: 'awaiting_user', id: 'login-a', code: 'TEST-CODE' });
  assert.deepEqual(request.mock.calls[0]?.arguments, ['ws', 'start', undefined]);
  response.challenge = { ...challenge, url: challenge.url + '?redirect=external' };
  await assert.rejects(cloud.codexAuth('status'), /授权信息无效/);
  response.challenge = { ...challenge, message: 'TEST\nCODE' };
  await assert.rejects(cloud.codexAuth('status'), /授权信息无效/);
  response.state = 'authenticated';
  assert.deepEqual(await cloud.codexAuth('status'), { state: 'authenticated' });
  cloud.close();
  await assert.rejects(cloud.codexAuth('start'));
  assert.equal(request.mock.callCount(), 4);
});

test('cloud picker shares concurrent catalog reads but refreshes on Codex sign-in', async t => {
  const { cloudWorkspace } = await import('../src/enterprise/cloud.ts');
  const cloud = cloudWorkspace('https://example.invalid', {} as IdentitySession, 'ws');
  const first = Promise.withResolvers<object>();
  const signed = { agent: 'codex', models: [{ id: 'paid', label: 'Paid' }] };
  const list = t.mock.method(RuntimeHttpTransport.prototype, 'nativeCatalog', () => first.promise);
  const pending = [cloud.cliModels('codex'), cloud.cliModels('codex')];
  assert.equal(list.mock.callCount(), 1);
  t.mock.method(RuntimeHttpTransport.prototype, 'nativeCodexAuth', async () =>
    ({ provider: 'codex', method: 'chat-gpt-device-code', state: 'authenticated' }));
  await cloud.codexAuth('status');
  list.mock.mockImplementation(async () => signed);
  assert.deepEqual(await cloud.cliModels('codex'), signed.models);
  assert.equal(list.mock.callCount(), 2);
  cloud.close();
  first.resolve(signed);
  await Promise.all(pending.map(p => assert.rejects(p)));
});

test('Deck cloud submits through Control only after native binding and Codex login are confirmed', async t => {
  const { WorkspaceHttpSessionAdapter } = await import('@domainry/client-core');
  const { cloudWorkspace } = await import('../src/enterprise/cloud.ts');
  const cloud = cloudWorkspace('https://example.invalid', {} as IdentitySession, 'ws');
  const cli = { agent: 'codex/default', options: { model: 'test', effort: 'medium' } };
  const content = [{ type: 'text' as const, text: 'hello' }];
  let state = 'idle';
  t.mock.method(RuntimeHttpTransport.prototype, 'nativeCodexAuth', async () =>
    ({ provider: 'codex', method: 'chat-gpt-device-code', state }));
  const start = t.mock.method(WorkspaceHttpSessionAdapter.prototype, 'startSession', async () => 's');
  let echo!: (event: ReturnType<typeof message>) => void;
  const prompt = t.mock.method(ControlPlaneClient.prototype, 'promptConversation',
    async (workspaceId: string, sessionId: string, messageId: string) => {
      echo(message(1, 'user', 'hello'));
      return { workspaceId, sessionId, messageId, runId: 'run' };
    });
  assert.equal(cloud.unavailableReason('codex/default'), undefined);
  assert.match(cloud.unavailableReason('claudecode/default')!, /原生 Codex/);
  await assert.rejects(cloud.create('test', cli), /登录/);
  await assert.rejects(cloud.create('test', { agent: 'claudecode/default' }), /原生 Codex/);
  assert.equal(start.mock.callCount(), 0);
  state = 'authenticated';
  const id = await cloud.create('test', cli);
  assert.deepEqual(start.mock.calls[0]?.arguments[4], cli.options);
  const binding = { workspaceId: 'ws', sessionId: 's', nativeCli: 'codex', ...cli.options };
  const request = t.mock.method(WorkspaceHttpSessionAdapter.prototype as any, 'request', async () => ({}));
  await assert.rejects(cloud.send(id, cli, content), /未确认/);
  for (const invalid of [{ sessionId: 'another' }, { workspaceId: 'other' }, { model: 5 }, { model: null }, { effort: [] }]) {
    request.mock.mockImplementation(async () => ({ ...binding, ...invalid }));
    await assert.rejects(cloud.binding(id));
  }
  request.mock.mockImplementation(async () => binding);
  assert.deepEqual(await cloud.binding(id), cli.options);
  await assert.rejects(cloud.send(id, { ...cli, options: { model: 'other' } }, content), /其他模型/);
  assert.equal(prompt.mock.callCount(), 0);
  t.mock.method(RuntimeHttpTransport.prototype, 'listEvents', async () => ({ workspaceId: 'ws', events: [], hasMore: false }));
  t.mock.method(RuntimeHttpTransport.prototype, 'subscribeEvents', (_ws, _after, notify) => {
    echo = notify;
    return () => {};
  });
  const accepted = await cloud.send(id, cli, content);
  assert.equal(accepted.runId, 'run');
  assert.equal(accepted.msgId, 1);
  assert.equal(prompt.mock.callCount(), 1);
  const args = prompt.mock.calls[0]!.arguments;
  assert.deepEqual(args.slice(0, 2), ['ws', 's']);
  assert.match(String(args[2]), /^msg_/);
  assert.deepEqual(args[3], content);
  let mismatch = true;
  const steer = t.mock.method(ControlPlaneClient.prototype, 'steerConversation',
    async (workspaceId: string, sessionId: string, runId: string, messageId: string) =>
      ({ workspaceId, sessionId, runId, messageId: mismatch ? 'wrong' : messageId }));
  await assert.rejects(cloud.steer(id, 'old', 1, cli, content), /runningSteerTargetInactive/);
  await assert.rejects(cloud.steer(id, 'run', 2, cli, content), /runningSteerTargetInactive/);
  assert.equal(steer.mock.callCount(), 0);
  await assert.rejects(cloud.steer(id, 'run', 1, cli, content), /回执/);
  mismatch = false;
  await cloud.steer(id, 'run', '1', cli, content);
  assert.deepEqual(steer.mock.calls[1]!.arguments, steer.mock.calls[0]!.arguments);
  const replayed = new Promise<void>(resolve => {
    const unsubscribe = cloud.onEvent(event => {
      if (event.sequence === 4) {
        unsubscribe();
        resolve();
      }
    });
  });
  echo(message(2, 'assistant', 'before'));
  echo(message(3, 'user', 'also test'));
  echo(message(4, 'assistant', 'after'));
  await replayed;
  const turns = await cloud.turns(id);
  assert.equal(turns.length, 1);
  assert.match(JSON.stringify(turns[0]), /before.*userSteer.*also test.*after/);
  cloud.close();
});

test('cloud branch reads stay scoped to the selected repository and reject invalid paths', async t => {
  const { cloudWorkspace } = await import('../src/enterprise/cloud.ts');
  const cloud = cloudWorkspace('https://example.invalid', {} as IdentitySession, 'ws');
  const branches = { branches: [{ name: 'main', isCurrent: true }], detached: false };
  const list = t.mock.method(RuntimeHttpTransport.prototype, 'gitBranches', async () => branches);
  assert.deepEqual(await cloud.files('git:listBranches', '子目录/repo', { content: 'remote' }), branches);
  assert.deepEqual(list.mock.calls[0]?.arguments, ['ws', '子目录/repo', true]);
  list.mock.restore();
  await assert.rejects(cloud.files('git:listBranches', '../other'), /路径无效/);
  cloud.close();
});

test('native failures show a safe message and never expose the runtime error body', async () => {
  const { cloudTurns } = await import('../src/enterprise/cloudHistory.ts');
  const [turn] = cloudTurns('ws', 's', [message(1, 'user', 'prompt'), {
    ...message(2, 'assistant', ''),
    data: { event: 'run_status_changed', payload: { runId: 'run', previous: 'running', current: 'failed',
      error: { code: 'native_codex_failed', message: 'private', retryable: false } } },
  }]);
  assert.match(JSON.stringify(turn), /检查云端登录/);
  assert.doesNotMatch(JSON.stringify(turn), /private/);
});

test('cloud tool replay preserves order and status without CLI arguments, output or reasoning', async () => {
  const { cloudTurns } = await import('../src/enterprise/cloudHistory.ts');
  const tool = (sequence: number, id: string, block: object, runId = 'run') => {
    const row = message(sequence, 'assistant', '');
    return { ...row, data: { ...row.data, payload: { runId, update: {
      ...row.data.payload.update, body: { role: 'assistant', content: [{ id, ...block }] },
    } } } };
  };
  const id = crypto.randomUUID();
  const edit = crypto.randomUUID();
  const permission = crypto.randomUUID();
  const request = tool(3, id, {
    type: 'toolRequest', _meta: { 'goose.acp.kind': 'execute' }, toolCall: { arguments: 'private-cmd' },
  });
  const result = { type: 'toolResponse', toolResult: {
    status: 'success', value: { isError: true, content: ['private-output'] },
  } };
  const rows = [
    message(1, 'user', 'hello'), message(2, 'assistant', 'before'), request, request,
    tool(4, id, result, 'other'), tool(5, id, result), tool(6, id, result),
    tool(7, id, { type: 'thinking', text: 'private-reasoning' }),
    tool(8, edit, { type: 'toolRequest', _meta: { 'goose.acp.kind': 'edit' } }),
    tool(9, edit, { type: 'toolResponse', toolResult: { status: 'success', value: { isError: false } } }),
    tool(10, permission, { type: 'toolRequest', _meta: { 'goose.acp.kind': 'permissions' } }),
    tool(11, permission, { type: 'toolResponse', toolResult: { status: 'success', value: {
      isError: true, structuredContent: { reason: 'workspace_permission_denied', detail: 'private-detail' },
    } } }),
    message(12, 'assistant', 'after'),
  ];
  const turns = cloudTurns('ws', 's', rows as unknown as import('@praxis/protocol').WorkspaceEvent[]);
  const messages = turns[0]!.agentWorkingTree.messages;
  assert.deepEqual(messages.map(m => m.type === 'toolCall' ? [m.toolName, m.toolStatus] : m.text),
    ['before', ['bash', 'error'], ['apply_patch', 'success'], ['mcp_Codex_permissions', 'error'], 'after']);
  const denied = messages[3];
  assert.equal(denied?.type === 'toolCall' && denied.toolResult, '云端工作区已拒绝额外权限');
  assert.doesNotMatch(JSON.stringify(turns), /private-/);
});

test('cloud sidebar, model picker and login share one connection attempt and restore after failure', async t => {
  const { WorkspaceHttpSessionAdapter } = await import('@domainry/client-core');
  const { cloudWorkspace } = await import('../src/enterprise/cloud.ts');
  const cloud = cloudWorkspace('https://example.invalid', {} as IdentitySession, 'ws');
  const probe = Promise.withResolvers<never>();
  const list = t.mock.method(WorkspaceHttpSessionAdapter.prototype, 'listConversations', () => probe.promise);
  const models = t.mock.method(RuntimeHttpTransport.prototype, 'nativeCatalog', async () => ({ agent: 'codex', models: [] }));
  const status = t.mock.method(RuntimeHttpTransport.prototype, 'nativeCodexAuth', async () => ({
    provider: 'codex', method: 'chat-gpt-device-code', state: 'idle',
  }));
  const sidebar = t.mock.fn();
  const reads = [cloud.openSidebar(sidebar), cloud.cliModels('codex'), cloud.codexAuth('status')];
  probe.reject(Error('503'));
  await Promise.all(reads.map(read => assert.rejects(read, /工作区连接失败/)));
  assert.equal(list.mock.callCount(), 1);
  assert.equal(sidebar.mock.callCount(), 0);
  assert.equal(models.mock.callCount() + status.mock.callCount(), 0);
  list.mock.mockImplementation(async () => [
    { workspaceId: 'ws', sessionId: 'restored', title: 'Task', createdAt: 1, updatedAt: 1, lastRun: null },
  ]);
  await Promise.all([cloud.cliModels('codex'), cloud.codexAuth('status')]);
  assert.equal(sidebar.mock.calls[0]?.arguments[0][0].id, 'restored');
  assert.equal(list.mock.callCount(), 2);
  assert.equal(models.mock.callCount(), 1);
  assert.equal(status.mock.callCount(), 1);
  cloud.close();
});

test('cloud Git projects preserve repository-relative changes and both status columns', async t => {
  const { cloudWorkspace } = await import('../src/enterprise/cloud.ts');
  const { WorkspaceFiles } = await import('../src/enterprise/files.ts');
  const cloud = cloudWorkspace('https://example.invalid', {} as IdentitySession, 'ws');
  const files = new WorkspaceFiles(cloud, () => {});
  const root = cloud.authorizedDirectory;
  const dir = root + '/项目/repo';
  const list = t.mock.method(RuntimeHttpTransport.prototype, 'gitRepositories', async () => ['repo']);
  const tree = await files.git('getTree', [1, root + '/项目']) as any;
  assert.deepEqual(list.mock.calls[0].arguments, ['ws', '项目']);
  assert.deepEqual(tree.roots.map((r: any) => r.gitRepoPath), [dir]);
  t.mock.method(RuntimeHttpTransport.prototype, 'gitStatus', async (id: string, path: string) => {
    assert.equal(id, 'ws');
    if (!path) return null;
    assert.equal(path, '项目/repo');
    return { branch: 'main', head: 'abcd1234', remoteUrl: null, changes: [
      { status: 'MD', path: 'both' }, { status: '??', path: 'new' },
      { status: 'UU', path: 'conflict' }, { status: 'A ', path: 'add' },
    ] };
  });
  assert.equal(await files.git('getGitStatus', [1, root]), null);
  const changes = await files.git('getGitStatus', [1, dir]) as any;
  assert.deepEqual(changes.staged.map((f: any) => f.path), ['both', 'add']);
  assert.deepEqual(changes.unstaged, [{ path: 'both', status: 'deleted', staged: false }]);
  assert.equal(changes.untracked[0].path, 'new');
  assert.equal(changes.conflicted[0].conflictType, 'UU');
  assert.equal(await files.git('getCurrentBranchName', [1, dir]), 'main');
  assert.equal(await files.git('getHeadCommit', [1, dir]), 'abcd1234');
  await assert.rejects(files.git('getTree', [1, '/workspaces/other']), /当前工作区/);
  await assert.rejects(files.git('stageFiles', [1, dir, ['both']]), /不支持/);
  list.mock.restore();
  await assert.rejects(cloud.files('git:getTree', '../other'), /路径无效/);
  cloud.close();
});

test('sidebar follows delegated runs before opening a task and ignores stale snapshots', { timeout: 3000 }, async t => {
  const { WorkspaceHttpSessionAdapter } = await import('@domainry/client-core');
  const { cloudWorkspace } = await import('../src/enterprise/cloud.ts');
  const cloud = cloudWorkspace('https://example.invalid', {} as IdentitySession, 'ws');
  t.after(() => cloud.close());
  const row = (sessionId: string, runId: string) => ({
    workspaceId: 'ws', sessionId, title: sessionId, createdAt: 1, updatedAt: 2,
    lastRun: { workspaceId: 'ws', sessionId, runId, status: 'running', startedAt: 1, finishedAt: null, error: null },
  });
  const created = (sequence: number, sessionId: string, runId: string) => ({
    ...message(sequence, 'user', '', true, sessionId),
    data: { event: 'run_created', payload: row(sessionId, runId).lastRun },
  });
  const initial = row('s', 'old');
  const secondRead = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let reads = 0;
  t.mock.method(WorkspaceHttpSessionAdapter.prototype, 'listConversations', async () => {
    if (++reads === 1) return [initial];
    if (reads === 2) {
      secondRead.resolve();
      await release.promise;
    }
    return [row('assigned', 'new'), row('s', 'next')];
  });
  const subscription = Promise.withResolvers<(event: unknown) => void>();
  const unsubscribe = t.mock.fn();
  t.mock.method(RuntimeHttpTransport.prototype, 'listEvents', async () => ({
    workspaceId: 'ws', events: [created(1, 's', 'first'), created(2, 's', 'old')], hasMore: false,
  }));
  t.mock.method(RuntimeHttpTransport.prototype, 'subscribeEvents', (_ws, _after, notify) => {
    subscription.resolve(notify);
    return unsubscribe;
  });
  const received: unknown[] = [];
  const synced = Promise.withResolvers<void>();
  await cloud.openSidebar(() => {}, entry => {
    received.push([entry.id, entry.runKey, entry.status]);
    if (received.length === 2) synced.resolve();
  });
  const send = await subscription.promise;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(reads, 1);
  send(created(3, 'assigned', 'new'));
  await secondRead.promise;
  send({ ...message(4, 'user', '', true, 'assigned'), data: {
    event: 'run_status_changed', payload: { runId: 'new', previous: 'running', current: 'completed', error: null },
  } });
  send(created(5, 's', 'next'));
  await new Promise(resolve => setImmediate(resolve));
  release.resolve();
  await synced.promise;
  assert.deepEqual(received, [['assigned', undefined, 'completed'], ['s', 'next', 'running']]);
  assert.equal(reads, 3);
  cloud.close();
  assert.equal(unsubscribe.mock.callCount(), 1);
});

test('closing a workspace drops an in-flight assignment list and unsubscribes', { timeout: 2000 }, async t => {
  const { WorkspaceHttpSessionAdapter } = await import('@domainry/client-core');
  const { cloudWorkspace } = await import('../src/enterprise/cloud.ts');
  const cloud = cloudWorkspace('https://example.invalid', {} as IdentitySession, 'ws');
  t.after(() => cloud.close());
  const started = Promise.withResolvers<void>();
  const finish = Promise.withResolvers<void>();
  const run = { workspaceId: 'ws', sessionId: 's', runId: 'delegated', status: 'running' };
  const row = { workspaceId: 'ws', sessionId: 's', lastRun: run, title: 'assignment', createdAt: 1, updatedAt: 1 };
  let first = true;
  t.mock.method(WorkspaceHttpSessionAdapter.prototype, 'listConversations', async () => {
    if (first) { first = false; return []; }
    started.resolve();
    await finish.promise;
    return [row];
  });
  const off = t.mock.fn();
  t.mock.method(RuntimeHttpTransport.prototype, 'listEvents', async () => ({
    workspaceId: 'ws', events: [{ ...message(1, 'user', ''), data: { event: 'run_created', payload: run } }], hasMore: false,
  }));
  t.mock.method(RuntimeHttpTransport.prototype, 'subscribeEvents', () => off);
  const publish = t.mock.fn();
  await cloud.turns('s');
  await cloud.openSidebar(() => {}, publish);
  await started.promise;
  assert.equal(cloud.activeRun('s'), 'delegated');
  cloud.close();
  finish.resolve();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(off.mock.callCount(), 1);
  assert.equal(publish.mock.callCount(), 0);
});

test('cloud search scopes filename and text hits and drops results after logout', async t => {
  const { cloudWorkspace } = await import('../src/enterprise/cloud.ts');
  const { WorkspaceFiles } = await import('../src/enterprise/files.ts');
  const cloud = cloudWorkspace('https://example.invalid', {} as IdentitySession, 'ws');
  const files = new WorkspaceFiles(cloud, () => {});
  const scope = cloud.authorizedDirectory + '/工程';
  const search = t.mock.method(RuntimeHttpTransport.prototype, 'searchWorkspace', async () => ({
    result: [{ path: '代码/', name: '代码', isDirectory: true }],
  }));
  const names = () => files.invoke('searchFiles', [1, { projectPath: scope, query: '代码' }]);
  assert.deepEqual(await names(), { result: [{ path: '代码/', name: '代码', isDirectory: true }] });
  assert.deepEqual(search.mock.calls[0]!.arguments, ['ws', '工程', false, { query: '代码' }]);
  search.mock.mockImplementation(async () => ({ result: [{ name: 'a', path: '../a' }] }));
  await assert.rejects(names(), /结果无效/);
  const grep = () => files.invoke('grepSearch', [1, { searchPath: scope, regex: 'a' }]);
  const hits = (filePath: string) => ({ success: true, contentMatches: [{ filePath, content: 'a' }] });
  for (const path of ['工程2/a', '/工程/a', '工程/../a', '工程/.praxis/config', '工程/a\\b']) {
    search.mock.mockImplementation(async () => hits(path));
    await assert.rejects(grep(), /不属于当前目录/);
  }
  search.mock.mockImplementation(async () => hits('工程/a'));
  assert.deepEqual(await grep(), hits(scope + '/a'));
  const pending = Promise.withResolvers<unknown>();
  search.mock.mockImplementation(() => pending.promise);
  const late = grep();
  cloud.close();
  pending.resolve(hits('工程/a'));
  await assert.rejects(late, /abort/i);
});

test('workspace search rejects invalid scopes and oversized Relay requests before authorization', async () => {
  const runtime = new RuntimeHttpTransport(async () => { throw Error('unexpected authorization'); });
  for (const path of ['a/../b', '.praxis', 'test/.git', '/secret', 'a//b']) {
    await assert.rejects(runtime.searchWorkspace('ws', path, false, {}), /路径无效|隐藏目录/);
  }
  await assert.rejects(runtime.searchWorkspace('ws', '', false, { query: '字'.repeat(1000) }), /条件过长/);
  await assert.rejects(runtime.searchWorkspace('ws', '字'.repeat(500), false, {}), /路径过长/);
});

test('cloud Git history forwards pagination and renamed paths to the selected repository', async t => {
  const { cloudWorkspace } = await import('../src/enterprise/cloud.ts');
  const cloud = cloudWorkspace('https://example.invalid', {} as IdentitySession, 'ws');
  const hash = 'a'.repeat(40);
  await assert.rejects(cloud.files('git:getCommitHistory', 'repo', { content: '[1,-1]' }), /分页/);
  await assert.rejects(cloud.files('git:getCommitFileList', 'repo', { content: 'HEAD' }), /参数/);
  await assert.rejects(cloud.files('git:getCommitFileDiff', 'repo', { content: hash, target: '../x' }), /路径/);
  const history = t.mock.method(RuntimeHttpTransport.prototype, 'gitHistory', async () => [{ hash }]);
  const commit = t.mock.method(RuntimeHttpTransport.prototype, 'gitCommit', async () => []);
  await cloud.files('git:getCommitHistory', 'repo', { content: '[20,40]' });
  await cloud.files('git:getCommitFileDiff', 'repo', { content: hash, target: 'new', paths: ['old'] });
  assert.deepEqual(history.mock.calls[0]?.arguments, ['ws', 'repo', 20, 40]);
  assert.deepEqual(commit.mock.calls[0]?.arguments, ['ws', 'repo', hash, 'new', 'old']);
  cloud.close();
});
