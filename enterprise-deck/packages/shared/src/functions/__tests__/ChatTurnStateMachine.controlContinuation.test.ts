import { describe, expect, it } from 'vitest';
import type { AgentUpstreamMessage, ChatTurnData, UserControlBody } from '../../types/index.js';
import { ChatTurnStateMachine } from '../ChatTurnStateMachine.js';

function toolUse(id: string): AgentUpstreamMessage<'tool_use'> {
  return {
    type: 'tool_use',
    group_id: 'group-1',
    timestamp: '2026-10-30T00:00:00.000Z',
    body: {
      id,
      name: 'knowledge_apply_edit',
      started: true,
      finished: true,
      parent_tool_use_id: null,
      streaming_field: '',
      tool_body: {
        libraryId: `klib_${'1'.repeat(32)}`,
        pageId: `kpage_${'2'.repeat(32)}`,
        suggestionId: `ksuggest_${'3'.repeat(32)}`,
        expectedSuggestionRevision: 1,
        expectedDraftRevision: 4,
      },
    },
  };
}

function toolResult(id: string): AgentUpstreamMessage<'tool_result'> {
  return {
    type: 'tool_result',
    group_id: 'group-1',
    timestamp: '2026-10-30T00:00:01.000Z',
    body: {
      id,
      name: 'knowledge_apply_edit',
      is_error: false,
      parent_tool_use_id: null,
      tool_body: {
        content: JSON.stringify({
          kind: 'knowledge_apply_result',
          suggestionId: `ksuggest_${'3'.repeat(32)}`,
          status: 'accepted',
          draftRevision: 5,
        }),
      },
    },
  };
}

describe('ChatTurnStateMachine control continuation routing', () => {
  it('routes the resumed tool result back to the turn that owns the interactive tool', () => {
    const machine = new ChatTurnStateMachine();
    const toolCallId = 'knowledge-apply-1';
    let originalTurn = machine.getInitialState('user-1');
    originalTurn = machine.reduce(originalTurn, {
      type: 'agent-stream',
      message: toolUse(toolCallId),
    });

    const controlBody: UserControlBody<'submit_user_confirmation'> = {
      action: 'submit_user_confirmation',
      toolUseId: toolCallId,
      input: {
        confirm_type: 'knowledge_apply',
        option_id: 'knowledge_apply',
      },
      thinkLevel: 0,
    };
    const controlEvent = {
      type: 'user-control' as const,
      message: controlBody,
      messageId: 2,
    };
    originalTurn = machine.applyUserControlToTurn(originalTurn, controlEvent);
    const controlTurn = machine.reduce(machine.getInitialState('control-2'), controlEvent);

    const reduction = machine.reduceAgentUpstreamMessageInTurns(
      [originalTurn, controlTurn],
      toolResult(toolCallId),
    );

    expect(reduction?.turnIndex).toBe(0);
    const originalTool = reduction?.nextState.agentWorkingTree.messages[0];
    expect(originalTool).toMatchObject({
      id: toolCallId,
      type: 'toolCall',
      toolStatus: 'success',
      userPendingStatus: 'done',
    });
    expect(originalTool?.type === 'toolCall' ? originalTool.toolResult : undefined).toContain(
      '"draftRevision":5',
    );
    expect(controlTurn.agentWorkingTree.messages).toEqual([]);
  });

  it('keeps continuation assistant text in the latest control turn', () => {
    const machine = new ChatTurnStateMachine();
    const turns = [
      machine.getInitialState('user-1'),
      machine.getInitialState('control-2'),
    ] satisfies ChatTurnData[];
    const message: AgentUpstreamMessage<'complete_text'> = {
      type: 'complete_text',
      group_id: 'group-1',
      timestamp: '2026-10-30T00:00:02.000Z',
      body: {
        id: 'assistant-final',
        parent_tool_use_id: null,
        text: 'The draft was updated.',
      },
    };

    const reduction = machine.reduceAgentUpstreamMessageInTurns(turns, message);

    expect(reduction?.turnIndex).toBe(1);
    expect(reduction?.nextState.agentWorkingTree.messages[0]).toMatchObject({
      type: 'view',
      text: 'The draft was updated.',
    });
  });
});
