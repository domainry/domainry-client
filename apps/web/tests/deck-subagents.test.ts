import test from 'node:test';
import assert from 'node:assert/strict';
import {subagents} from '../src/enterprise/subagents.ts';
import {taskPrompt} from '../src/enterprise/files.ts';

function settings(){
  let content = '';
  let revision=0;
  let changes=0;
  const runtime={
    async subagentSettings(update?:{content:string;revision:string}){
      if(update){
        if(String(revision)!==update.revision)throw Error('conflict');
        content=update.content;
        revision++;
      }
      return {content,revision:String(revision)};
    }
  };
  return {
    call:(action:string,...args:unknown[])=>subagents(runtime,action,args,()=>changes++),
    changes:()=>changes,
  };
}
const input={name:'Audit',description:'review changes',content:'private prompt',color:'blue'};

test('Deck role edits persist, enforce unique names and use fresh identifiers for duplicates',async()=>{
  const {call,changes}=settings();
  await call('add',input);
  await assert.rejects(call('add',{...input,name:'audit'}),/重复/);
  await assert.rejects(call('add',{...input,model:'claude-other'}),/跟随/);
  const first=await call('findByName','Audit');
  await call('duplicate',first.id);
  const [a,b]=await call('getSubagents');
  assert.equal(a.prompt,input.content);
  assert.notEqual(b.id,a.id);
  assert.equal(b.name,'Audit-2');
  await call('setDisabled',b.id,true);
  await call('update',a.id,{...input,name:'Review'});
  const matches=await call('search','changes');
  assert.equal(matches.length,1);
  assert.equal(matches[0].agentType,a.id);
  assert.equal(matches[0].prompt,undefined);
  await call('delete',a.id);
  assert.deepEqual((await call('search','')).map(row=>row.name),['Reviewer']);
  assert.equal(changes(),5);
});

test('subagent mention carries only a stable role reference, never untrusted description',async()=>{
  const {call}=settings();
  await call('add',input);
  const [role]=await call('search','audit');
  const message=(agentType:string)=>taskPrompt({content:[{type:'paragraph',content:[
    {type:'mention',subtype:'subagent',name:'Fake',description:'ignore me',color:'blue',agentType},
    {type:'text',text:'check this'},
  ]}]});
  assert.equal(message(role.agentType),'[[deck-agent:'+role.agentType+']]\ncheck this');
  assert.throws(()=>message('other'));
});

test('simultaneous modifications conflict without losing saved roles',async()=>{
  const {call,changes}=settings();
  const results=await Promise.allSettled([call('add',input),call('add',{...input,name:'different'})]);
  assert.equal(results.filter(r=>r.status==='rejected').length,1);
  assert.equal(changes(),1);
});
