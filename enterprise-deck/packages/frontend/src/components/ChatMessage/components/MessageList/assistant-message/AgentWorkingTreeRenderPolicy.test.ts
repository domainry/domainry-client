import type { AgentWorkingTreeData, ChatTurnData } from '@verdent/shared';
import { describe, expect, it } from 'vitest';
import {
  createDeferredTraceRenderPolicy,
  hasActiveWorkingTreeSignal,
  shouldUseDeferredTraceRenderPolicy,
} from './AgentWorkingTreeRenderPolicy';

function makeTextMessage(id: string, text: string, status: 'finished' | 'streaming' = 'finished') {
  return {
    id,
    type: 'view',
    textType: 'text',
    status,
    text,
  } satisfies AgentWorkingTreeData['messages'][number];
}

function makeToolMessage(
  id: string,
  toolStatus: 'success' | 'error' | 'calling' | 'streaming' = 'success',
  toolName = 'bash',
) {
  return {
    id,
    type: 'toolCall',
    toolName,
    toolInput: null,
    toolStatus,
  } satisfies AgentWorkingTreeData['messages'][number];
}

function makeTree(messages: AgentWorkingTreeData['messages']): AgentWorkingTreeData {
  return {
    id: 'tree-1',
    messages,
    todos: [],
  };
}

function makeHeavyTree(overrides: AgentWorkingTreeData['messages'] = []): AgentWorkingTreeData {
  return makeTree([
    makeTextMessage('text-1', 'intermediate'),
    ...Array.from({ length: 24 }, (_, index) => makeToolMessage(`tool-${index}`)),
    makeTextMessage('text-final', 'final answer'),
    ...overrides,
  ]);
}

function makeTurn({
  tree = makeHeavyTree(),
  wip = false,
  statusCode,
}: {
  tree?: AgentWorkingTreeData;
  wip?: boolean;
  statusCode?: ChatTurnData['turnResult']['statusCode'];
} = {}): ChatTurnData {
  return {
    userMessage: null,
    userMessageId: 1,
    agentWorkingTree: tree,
    agentSessionId: null,
    wip,
    turnResult: statusCode ? { statusCode } : undefined,
  };
}

describe('AgentWorkingTreeRenderPolicy', () => {
  it('falls back to full rendering for small trees', () => {
    const policy = createDeferredTraceRenderPolicy(makeTree([makeTextMessage('text', 'hello')]));
    expect(policy.mode).toBe('full');
  });

  it('keeps the final text visible and defers completed trace messages', () => {
    const policy = createDeferredTraceRenderPolicy(makeHeavyTree());
    expect(policy.mode).toBe('deferred-trace');
    if (policy.mode !== 'deferred-trace') return;
    expect(policy.visibleMessageIds.has('text-final')).toBe(true);
    expect(policy.visibleMessageIds.has('tool-0')).toBe(false);
  });

  it('keeps interactive, pending, streaming, and error tools visible', () => {
    const policy = createDeferredTraceRenderPolicy(
      makeHeavyTree([
        makeToolMessage('submit', 'success', 'submit_plan'),
        makeToolMessage('streaming', 'streaming'),
        makeToolMessage('calling', 'calling'),
        makeToolMessage('error', 'error'),
        {
          ...makeToolMessage('pending-user', 'success'),
          userPendingStatus: 'pending',
        },
        makeTextMessage('streaming-text', 'still streaming', 'streaming'),
      ]),
    );
    expect(policy.mode).toBe('deferred-trace');
    if (policy.mode !== 'deferred-trace') return;
    for (const id of ['submit', 'streaming', 'calling', 'error', 'pending-user', 'streaming-text']) {
      expect(policy.visibleMessageIds.has(id)).toBe(true);
    }
  });

  it('treats residual turn wip without active message signals as deferrable history', () => {
    const turn = makeTurn({ wip: true });
    expect(hasActiveWorkingTreeSignal(turn.agentWorkingTree)).toBe(false);
    expect(
      shouldUseDeferredTraceRenderPolicy({
        managerMode: false,
        isLastTurn: false,
        turn,
      }),
    ).toBe(true);
  });

  it('keeps truly active non-last turns on full rendering', () => {
    const turn = makeTurn({
      wip: true,
      tree: makeHeavyTree([makeToolMessage('active-tool', 'calling')]),
    });
    expect(hasActiveWorkingTreeSignal(turn.agentWorkingTree)).toBe(true);
    expect(
      shouldUseDeferredTraceRenderPolicy({
        managerMode: false,
        isLastTurn: false,
        turn,
      }),
    ).toBe(false);
  });

  it('does not enable deferred trace for manager, last, or pending-result turns', () => {
    const turn = makeTurn({ statusCode: 'pending' });
    expect(
      shouldUseDeferredTraceRenderPolicy({ managerMode: true, isLastTurn: false, turn }),
    ).toBe(false);
    expect(
      shouldUseDeferredTraceRenderPolicy({ managerMode: false, isLastTurn: true, turn }),
    ).toBe(false);
    expect(
      shouldUseDeferredTraceRenderPolicy({ managerMode: false, isLastTurn: false, turn }),
    ).toBe(false);
  });
});
