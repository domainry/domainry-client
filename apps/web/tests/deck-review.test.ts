import assert from 'node:assert/strict';
import test from 'node:test';
import {reviewRequest, reviewTurn} from '../src/enterprise/review.ts';
import {forkHistory, type Session} from '../src/enterprise/history.ts';

const changes = {truncated:false, files:[{path:'a.ts',status:'M',original:'old',modified:'new',additions:1,deletions:1}]};
const report = '**Explanation**: review\n### P1\n#### Issue';
const options = {model:'chosen', effort:'high', approvalMode:'full' as const, readOnly:false};

test('review uses the original change and persists only a current, successfully saved report',async()=>{
  const turn = {userMessageId:101,statusMessageId:102,changes,metadata:{},userMessage:{agentModel:'codex/default',cliOptions:options}};
  const session = {id:'local',status:'completed',turns:[turn]} as unknown as Session;
  const controller = new AbortController();
  let current = true, fail = true, count = 0;
  const run = (user=101)=>reviewTurn({
    projectForSession:()=>({id:1,path:'/demo',name:'demo'}),
    reviewChanges:async(root,agent,cli,text)=>{
      count++;
      assert.equal(root,'/demo');
      assert.equal(agent,'codex/default');
      assert.deepEqual(cli,options);
      assert.match(text,/"before":\["old"\],"after":\["new"\]/);
      return report;
    },
  },{checkCurrent:async()=>{},write:async()=>{if(fail)throw Error('stale history');}},
    session,user,102,controller.signal,()=>current);
  await assert.rejects(run(99),/本机变更/);
  assert.throws(()=>reviewRequest({...changes,truncated:true}),/不完整/);
  assert.throws(()=>reviewRequest({...changes,files:[]}),/不完整/);
  await assert.rejects(run(),/stale history/);
  assert.deepEqual(turn.metadata,{});
  fail=false;
  assert.equal(await run(),report);
  assert.equal(session.turns[0]?.metadata?.stepChangesCodeReview?.localReport,report);
  session.turns[0]!.nativeTaskId='done';
  const copy=forkHistory(session,102,'copy');
  assert.equal(copy.turns[0]?.metadata?.stepChangesCodeReview,undefined);
  assert.equal(session.turns[0]?.metadata?.stepChangesCodeReview?.localReport,report);
  current=false;
  await assert.rejects(run(),/重新审查/);
  controller.abort();
  await assert.rejects(run(),/abort/i);
  assert.equal(count,2);
});

test('detached reviews isolate both CLI sessions and never inherit full access',async t=>{
  Object.defineProperty(globalThis,'window',{configurable:true,value:{__TAURI_INTERNALS__:{}}});
  t.after(()=>{Reflect.deleteProperty(globalThis,'window')});
  const {LocalCodeRuntime}=await import('../src/zcode/localCodeRuntime.ts');
  const runtime=new LocalCodeRuntime('http://localhost',{tenantId:'t',user:{user_id:'u'}} as ConstructorParameters<typeof LocalCodeRuntime>[1]);
  const ids=new Set<string>();
  for(const agent of ['codex/default','claudecode/default'] as const){
    const event=agent==='codex/default'?{type:'item.completed',item:{type:'agent_message',text:report}}:{type:'result',result:report};
    Object.assign(runtime,{ready:async()=>{},deckProjects:[{id:1,path:'/demo'}],onProgress:()=>assert.fail(),
      request:async(path:string,body:any)=>{
        if(path==='tasks'){
          ids.add(body.sessionId);
          assert.deepEqual(body.cliOptions,{review:true,readOnly:true,model:'chosen',effort:'high'});
          assert.equal(body.forkTaskId,undefined);
          return {...body,taskId:'task'};
        }
        return {status:'completed',events:path.endsWith('events/0')?[]:[JSON.stringify(event)]};
      }});
    assert.equal(await runtime.reviewChanges('/demo',agent,options,'review',new AbortController().signal),report);
  }
  assert.equal(ids.size,2);
});

test('discard or stop while a review runs prevents a stale history write',async()=>{
  for(const mode of ['stop','discard']){
    const turn={userMessageId:10,statusMessageId:11,changes,userMessage:{agentModel:'claudecode/default'}};
    const session={id:'local',status:'completed',turns:[turn]} as unknown as Session;
    const controller=new AbortController();
    await assert.rejects(reviewTurn({
      projectForSession:()=>({id:1,path:'/demo',name:'demo'}),
      reviewChanges:async()=>{
        if(mode==='stop') controller.abort();
        else turn.changes={...changes,files:[]};
        return report;
      },
    },{checkCurrent:async()=>{},write:async()=>assert.fail()},session,10,11,controller.signal,()=>true),
    mode==='stop'?/abort/i:/重新审查/);
    assert.equal(session.turns[0]?.metadata,undefined);
  }
});
