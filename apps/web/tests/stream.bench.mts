// Run with pnpm exec tsx tests/stream.bench.mts. No network, model or WebView required.
import assert from 'node:assert/strict';
import type { ConversationTopicFrame } from '@zcode/shared/zcode-protocol-v4';
import type { GooseAcpEvent, GooseAcpRuntime } from '../src/zcode/praxisAcpRuntime.ts';

let flush: (() => void) | undefined;
Object.assign(globalThis, {
  window: {
    setTimeout(callback: () => void) { flush = callback; return 1; },
    clearTimeout() { flush = undefined; },
  },
});
const { createGooseAgentService } = await import('../src/zcode/zcodeAgentAdapter.ts');
let notify: (event: GooseAcpEvent) => void;
function send(sessionUpdate: 'user_message_chunk' | 'agent_message_chunk', messageId: string, text: string) {
  notify({ type: 'session.update', payload: {
    sessionId: 's', update: { sessionUpdate, messageId, content: { type: 'text', text } },
  }});
}
let done = Promise.withResolvers<{ stopReason: string }>();
const runtime = {
  server: { pid: 1 },
  session: { user: { user_id: 'test' } },
  subscribe(listener: typeof notify) { notify = listener; },
  promoteLocalSession() {},
  onSessionsChanged() {},
  async loadSession() {
    for (let i = 0; i < 1000; i++) {
      send('user_message_chunk', 'u' + i, 'example');
      send('agent_message_chunk', 'a' + i, 'Test reply '.repeat(50));
    }
    return { configOptions: [] };
  },
  prompt() { return done.promise; },
} as unknown as GooseAcpRuntime;

const agent = createGooseAgentService(runtime, '/praxis/workspaces/demo');
let last: ConversationTopicFrame | undefined;
let frames = 0;
let snapshots = 0;
agent.onDynamicConversationFrame()(event => {
  last = event.frame;
  if (last.payload.kind === 'snapshot') snapshots++;
  frames++;
});
await agent.subscribeConversationV4({ sessionId: 's' } as never);
await agent.sendConversationCommandV4({ envelope: {
  type: 'sendText', sessionId: 's', commandId: 'c', clientId: 't', payload: { text: 'test' },
}} as never);
frames = snapshots = 0;
const start = performance.now();
for (let batch = 0; batch < 100; batch++) {
  for (let i = 0; i < 10; i++) send('agent_message_chunk', 'answer', '0123456789');
  assert(flush);
  flush();
}
const projectionMs = performance.now() - start;
assert.equal(frames, 100);
assert(last);
console.log({ projectionMs, frames, snapshots, lastFrameBytes: Buffer.byteLength(JSON.stringify(last)) });
assert.equal(snapshots, 0);

frames = snapshots = 0;
const toolStart = performance.now();
for (let i = 0; i < 50; i++) {
  const toolCallId = 'tool' + i;
  notify!({type:'session.update',payload:{sessionId:'s',update:{
    sessionUpdate:'tool_call',toolCallId,name:'read',status:'in_progress',
  }}});
  notify!({type:'session.update',payload:{sessionId:'s',update:{
    sessionUpdate:'tool_call_update',toolCallId,status:'completed',rawOutput:'done',
  }}});
}
console.log({ toolMs:performance.now()-toolStart,frames,snapshots,lastFrameBytes:Buffer.byteLength(JSON.stringify(last)) });
assert.equal(frames,100);
assert.equal(snapshots,0);

done.resolve({stopReason:'end_turn'});
await done.promise;
frames = snapshots = 0;
const turnStart = performance.now();
for (let i=0;i<50;i++) {
  done = Promise.withResolvers<{stopReason:string}>();
  await agent.sendConversationCommandV4({envelope:{
    type:'sendText',sessionId:'s',commandId:'cmd'+i,clientId:'t',payload:{text:'follow-up'},
  }} as never);
  send('agent_message_chunk','reply'+i,'ok');
  done.resolve({stopReason:'end_turn'});
  await done.promise;
}
console.log({turnMs:performance.now()-turnStart,frames,snapshots,lastFrameBytes:Buffer.byteLength(JSON.stringify(last))});
assert.equal(frames,100);
assert.equal(snapshots,0);
