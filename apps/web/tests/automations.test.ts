import assert from 'node:assert/strict';
import test from 'node:test';
import type { GooseAcpRuntime } from '../src/zcode/praxisAcpRuntime.ts';

Object.assign(globalThis, { window: { setTimeout: (...args: Parameters<typeof setTimeout>) => setTimeout(...args), clearTimeout: (id: number) => clearTimeout(id) } });
const { workspaceAutomations, nextTrigger } = await import('../src/zcode/workspaceAutomations.ts');
const path = '/praxis/workspaces/demo';
const now = +new Date(2026, 11, 16, 2, 0, 0);
const rule = { unit: 'minute' as const, interval: 1, hour: 0, minute: 0, anchorAt: now };
const input = { title: 'test', workspacePath: path, projectId: null, prompt: 'hello', cronExpr: '* * * * *', scheduleRule: rule };
function fixture(dispatch: Parameters<typeof workspaceAutomations>[1]) {
  const scope = new AbortController();
  const ws = { workspaceId: 'demo', createdAt: 1, spec: { codingAgentProvider: 'codex-acp' }, status: 'ready', activeRuntimeId: 'first' };
  const runtime = { lifetime: scope.signal, workspaceProjects: () => [], getWorkspaces: () => [ws] } as unknown as GooseAcpRuntime;
  return { service: workspaceAutomations(runtime, dispatch), scope, ws };
}

test('timer dispatches once and stops on logout with no duplicate while busy', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now });
  const gate = Promise.withResolvers<'succeeded'>();
  let calls = 0;
  const { service, scope } = fixture(async (job, active, started) => {
    assert(active());
    assert.equal(job.prompt, 'hello');
    calls++;
    started('s');
    return gate.promise;
  });
  const job = await service.createAutomation(input);
  const target = { automationId: job.automationId, workspacePath: path };
  job.prompt = 'changed externally';
  t.mock.timers.tick(59999);
  assert.equal(calls, 0);
  t.mock.timers.tick(1);
  assert.equal(calls, 1);
  assert.equal((await service.runAutomationNow(target)).status, 'duplicate');
  t.mock.timers.tick(60000);
  assert.equal(calls, 1);
  gate.resolve('succeeded');
  await new Promise(resolve => setImmediate(resolve));
  const runs = await service.listAutomationRuns(target);
  assert.equal(runs[0]?.dispatchStatus, 'skipped');
  assert.equal(runs[1]?.outcome, 'succeeded');
  assert.equal(runs[1]?.sessionId, 's');
  scope.abort();
  t.mock.timers.tick(60000);
  assert.equal(calls, 1);
  assert.deepEqual(await service.listAllAutomations(), []);
});

test('workspace and runtime replacement never redirect an automation', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now });
  let calls = 0;
  const { service, ws, scope } = fixture(async () => { calls++; return 'succeeded'; });
  await assert.rejects(service.createAutomation({ ...input, projectId: 'other' }));
  await assert.rejects(service.createAutomation({ ...input, mode: 'yolo' }));
  const job = await service.createAutomation(input);
  const target = { automationId: job.automationId, workspacePath: path };
  await assert.rejects(service.runAutomationNow({ ...target, workspacePath: '/praxis/workspaces/other' }));
  await service.setAutomationEnabled({ ...target, enabled: false });
  t.mock.timers.tick(60000);
  assert.equal(calls, 0);
  await service.updateAutomation({ ...target, prompt: 'edited' });
  await service.setAutomationEnabled({ ...target, enabled: true });
  ws.activeRuntimeId = 'replacement';
  t.mock.timers.tick(60000);
  assert.equal(calls, 0);
  assert.equal((await service.listAllAutomations())[0]?.lifecycleStatus, 'failed');
  await service.deleteAutomation(target);
  assert.deepEqual(await service.listAllAutomations(), []);
  scope.abort();
});

test('calendar supports anchored steps, weekdays and skipped short months', () => {
  const next = (patch: object) => nextTrigger({ ...input, scheduleRule: { ...rule, ...patch } }, now);
  assert.equal(next({ interval: 5 }), now + 300000);
  assert.equal(next({ unit: 'weekly', weekdays: [5], hour: 10 }), +new Date(2026, 11, 18, 10));
  assert.equal(next({ unit: 'monthly', monthDays: [31] }), +new Date(2026, 11, 31));
  assert.equal(next({ unit: 'yearly', months: [2], monthDays: [29] }), +new Date(2028, 1, 29));
  assert.equal(nextTrigger({ cronExpr: '0 9 * * 1-5' }, now), +new Date(2026, 11, 16, 9));
  assert.throws(() => next({ interval: 0 }));
});

test('pause during session creation skips submission without failing the plan', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now });
  const gate = Promise.withResolvers<void>();
  const { service, scope, ws } = fixture(async (_, active) => {
    await gate.promise;
    if (!active()) throw new Error('paused');
    return 'succeeded';
  });
  ws.spec.codingAgentProvider = '';
  await assert.rejects(service.createAutomation(input));
  ws.spec.codingAgentProvider = 'codex-acp';
  await assert.rejects(service.createAutomation({ ...input, endAt: NaN }));
  await assert.rejects(service.createAutomation({ ...input, title: '字'.repeat(86) }));
  const job = await service.createAutomation(input);
  const target = { automationId: job.automationId, workspacePath: path };
  t.mock.timers.tick(60000);
  await service.setAutomationEnabled({ ...target, enabled: false });
  gate.resolve();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal((await service.listAutomationRuns(target))[0]?.dispatchStatus, 'skipped');
  const [paused] = await service.listAllAutomations();
  assert.equal(paused?.lifecycleStatus, 'paused');
  assert.equal(paused?.runCount, 0);
  scope.abort();
});
