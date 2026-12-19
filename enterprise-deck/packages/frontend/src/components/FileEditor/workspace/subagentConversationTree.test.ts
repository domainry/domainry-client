import type {
  AgentWorkingTreeData,
  AgentWorkingTreeToolCallMessage,
  AgentWorkingTreeViewMessage,
} from '@verdent/shared';
import { describe, expect, it } from 'vitest';

import { analyzeAgentProcessTree } from '../../ChatMessage/components/MessageList/assistant-message/analyzeAgentProcessTree';
import {
  createSubagentConversationTree,
  createSubagentResultFallbackTree,
  ensureSubagentFinalResult,
} from './subagentConversationTree';

function textMessage(
  id: string,
  subagentIndex: number,
  phase?: 'final',
): AgentWorkingTreeViewMessage {
  return {
    id,
    type: 'view',
    parentToolUseId: 'spawn-parent',
    subagentIndex,
    textType: 'text',
    phase,
    status: 'finished',
    text: id,
  };
}

function toolMessage(
  id: string,
  subagentIndex: number,
  parentToolUseId: string,
): AgentWorkingTreeToolCallMessage {
  return {
    id,
    type: 'toolCall',
    parentToolUseId,
    subagentIndex,
    toolName: 'file_read',
    toolInput: null,
    toolStatus: 'success',
  };
}

describe('createSubagentConversationTree', () => {
  it('isolates one batched subagent and promotes its final output to the conversation root', () => {
    const source: AgentWorkingTreeData = {
      id: 'spawn-tree',
      todos: [],
      messages: [
        textMessage('first-process', 0),
        toolMessage('first-tool', 0, 'spawn-parent'),
        toolMessage('first-nested-tool', 0, 'first-tool'),
        textMessage('first-summary', 0, 'final'),
        textMessage('second-process', 1),
        textMessage('second-summary', 1, 'final'),
      ],
    };

    const conversationTree = createSubagentConversationTree(source, {
      parentToolReqId: 'spawn-parent',
      subagentIndex: 0,
      filterBySubagentIndex: true,
    });

    expect(conversationTree.messages.map(message => message.id)).toEqual([
      'first-process',
      'first-tool',
      'first-nested-tool',
      'first-summary',
    ]);
    expect(
      conversationTree.messages
        .filter(message => message.type === 'view' || message.type === 'toolCall')
        .map(message => message.parentToolUseId),
    ).toEqual([null, null, 'first-tool', null]);

    const analysis = analyzeAgentProcessTree(conversationTree);
    expect(analysis.finalMessageId).toBe('first-summary');
    expect(analysis.finalTree.messages.map(message => message.id)).toEqual(['first-summary']);
    expect(analysis.processTree.messages.map(message => message.id)).toEqual([
      'first-process',
      'first-tool',
      'first-nested-tool',
    ]);
  });

  it('rebases an already-filtered fallback tree without dropping legacy unindexed messages', () => {
    const fallbackTree: AgentWorkingTreeData = {
      id: 'fallback',
      todos: [],
      messages: [
        {
          ...textMessage('legacy-summary', 0, 'final'),
          subagentIndex: undefined,
        },
      ],
    };

    const conversationTree = createSubagentConversationTree(fallbackTree, {
      parentToolReqId: 'spawn-parent',
    });

    expect(conversationTree.messages).toHaveLength(1);
    expect(analyzeAgentProcessTree(conversationTree).finalMessageId).toBe('legacy-summary');
  });

  it('restores the matching final result when a tab was opened before a batch completed', () => {
    const staleTree: AgentWorkingTreeData = {
      id: 'stale-tab-tree',
      todos: [],
      messages: [textMessage('second-process', 1)],
    };
    const resultTree = createSubagentResultFallbackTree({
      toolReqId: 'spawn-parent',
      subagentIndex: 1,
      toolResult: [
        '[Test one] First result',
        '[Test two] Second result',
        '[Design three] Third result',
      ].join('\n\n---\n\n'),
    });

    const restoredTree = ensureSubagentFinalResult(staleTree, resultTree);

    expect(restoredTree?.messages.map(message => message.id)).toEqual([
      'second-process',
      'spawn-parent:1:final-fallback',
    ]);
    expect(analyzeAgentProcessTree(restoredTree as AgentWorkingTreeData).finalMessageId).toBe(
      'spawn-parent:1:final-fallback',
    );
    expect(
      restoredTree?.messages.find(message => message.id === 'spawn-parent:1:final-fallback'),
    ).toMatchObject({
      text: 'Second result',
      phase: 'final',
      status: 'finished',
    });
  });
});
