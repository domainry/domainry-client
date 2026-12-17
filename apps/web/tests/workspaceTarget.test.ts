import test from 'node:test';
import assert from 'node:assert/strict';
import { prioritizeWorkspace, retryWorkspaceRead, workspaceStartupMessage, WorkspaceTargetError } from '../src/zcode/workspaceTarget.ts';
import type {Workspace} from '@praxis/protocol';
const first = {workspaceId:'one',status:'ready',activeRuntimeId:'runtime'} as Workspace;
const target = {...first,workspaceId:'two'};
test('workspace link wins over the first ready item and supports later pages',async()=>{
 const none=async()=>undefined;
 assert.deepEqual(await prioritizeWorkspace([first,target],null,none),[first,target]);
 assert.deepEqual(await prioritizeWorkspace([first,target],'two',none),[target,first]);
 assert.deepEqual(await prioritizeWorkspace([first],'two',async id=>id==='two'?target:undefined),[target,first]);
});
test('unavailable or mismatched link never silently opens another workspace',async()=>{
 for(const item of [first,undefined,{...target,status:'stopped' as const}]){
 await assert.rejects(prioritizeWorkspace([first],'two',async()=>item),WorkspaceTargetError);
 }
});

test('startup retries a fast gateway failure once and preserves the requested workspace', async () => {
  let calls = 0;
  const result = await retryWorkspaceRead(() => prioritizeWorkspace([first], 'two', async () => {
    if (++calls === 1) throw Object.assign(new Error(), { status: 502 });
    return target;
  }));
  assert.equal(calls, 2);
  assert.equal(result[0], target);
  calls = 0;
  await assert.rejects(retryWorkspaceRead(async () => {
    calls++;
    throw '工作区请求失败';
  }), /工作区请求失败/);
  assert.equal(calls, 2);
});

test('workspace authorization errors never imply bad login credentials or retry automatically', async () => {
  for (const error of ['工作区授权失败（401）', Object.assign(new Error('502'), { status: 403 })]) {
    let calls = 0;
    await assert.rejects(retryWorkspaceRead(async () => {
      calls++;
      throw error;
    }), e => e === error);
    assert.equal(calls, 1);
    assert.match(workspaceStartupMessage(error), /授权已失效|访问权限/);
  }
});

test('only a known transient workspace state schedules bounded reconnects', async () => {
  const { workspaceRetryDelay } = await import('../src/zcode/workspaceTarget.ts');
  for (const status of ['starting', 'pending', 'unavailable', 'failed', 'stopped', 'deleting'] as const) {
    const failure = await prioritizeWorkspace([{ ...target, status }], 'two', async () => undefined)
      .catch(error => error);
    assert.ok(failure instanceof WorkspaceTargetError);
    const retry = ['starting', 'pending', 'unavailable'].includes(status);
    assert.deepEqual([0, 1, 2, 3, 4].map(i => workspaceRetryDelay(failure, i)),
      retry ? [2000, 4000, 8000, 12000, undefined] : Array(5).fill(undefined));
    assert.equal(workspaceStartupMessage(failure, retry).includes('自动重连'), retry);
    assert.ok(!workspaceStartupMessage(failure).includes('自动重连'));
  }
  assert.equal(workspaceRetryDelay(new WorkspaceTargetError(), 0), undefined);
  assert.equal(workspaceRetryDelay(Object.assign(new Error(), { status: 403 }), 0), undefined);
});

test('shared runtime outage is distinct from empty, deliberately stopped or partially ready workspaces', async () => {
  const { waitingForRuntime } = await import('../src/zcode/workspaceTarget.ts');
  const down = { ...first, status: 'unavailable' as const };
  assert.equal(waitingForRuntime([]), false);
  assert.equal(waitingForRuntime([down, target]), false);
  assert.equal(waitingForRuntime([{ ...first, status: 'stopped' }]), false);
  assert.equal(waitingForRuntime([down, { ...target, status: 'starting' }]), true);
  assert.equal(waitingForRuntime([down]), true);
});
