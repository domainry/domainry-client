import { describe, expect, it } from 'vitest';
import type { AgentUpstreamMessage } from '../../types/index.js';
import { ChatTurnStateMachine } from '../ChatTurnStateMachine.js';
import { agentMessageAdapter } from '../AgentMessageAdapter.js';

const usage = {
  input_tokens: 10,
  cache_creation_input_tokens: 0,
  cache_read_input_tokens: 0,
  output_tokens: 5,
};

describe('AgentMessageAdapter final phase', () => {
  it('persists and restores an explicit final phase', () => {
    const upstream: AgentUpstreamMessage<'complete_text'> = {
      type: 'complete_text',
      group_id: 'group-1',
      timestamp: '2026-07-17T03:00:09.000Z',
      body: {
        id: 'msg-final',
        parent_tool_use_id: null,
        text: 'Done.',
        phase: 'final',
        usage,
      },
    };

    const persisted = agentMessageAdapter.upstreamToPersisted(upstream, undefined);
    expect(persisted).toMatchObject({
      type: 'assistant',
      message: {
        content: [
          {
            type: 'text',
            id: 'msg-final',
            text: 'Done.',
            phase: 'final',
          },
        ],
      },
    });

    expect(
      persisted ? agentMessageAdapter.persistedToUptream(persisted, 'group-1', 42) : [],
    ).toEqual([
      expect.objectContaining({
        type: 'complete_text',
        body: expect.objectContaining({
          id: 'msg-final',
          text: 'Done.',
          phase: 'final',
          dbMsgId: 42,
        }),
      }),
    ]);
  });

  it('leaves legacy root assistant rows unmarked for UI success-state fallback', () => {
    const messages = agentMessageAdapter.persistedToUptream(
      {
        type: 'assistant',
        message: {
          role: 'assistant',
          content: [{ type: 'text', text: 'Legacy final answer.' }],
          usage,
        },
        parent_tool_use_id: null,
        timestamp: '2026-07-17T03:00:09.000Z',
      },
      'group-1',
      43,
    );

    expect(messages[0]).toMatchObject({
      type: 'complete_text',
      body: {
        parent_tool_use_id: null,
        text: 'Legacy final answer.',
      },
    });
    expect(
      messages[0]?.type === 'complete_text' ? messages[0].body.phase : undefined,
    ).toBeUndefined();
  });

  it('does not infer final phase for child assistant rows', () => {
    const messages = agentMessageAdapter.persistedToUptream(
      {
        type: 'assistant',
        message: {
          role: 'assistant',
          content: [{ type: 'text', text: 'Subagent answer.' }],
          usage,
        },
        parent_tool_use_id: 'parent-tool',
        timestamp: '2026-07-17T03:00:09.000Z',
      },
      'group-1',
      44,
    );

    expect(messages[0]).toMatchObject({
      type: 'complete_text',
      body: {
        parent_tool_use_id: 'parent-tool',
        text: 'Subagent answer.',
      },
    });
    expect(
      messages[0]?.type === 'complete_text' ? messages[0].body.phase : undefined,
    ).toBeUndefined();
  });
});

describe('AgentMessageAdapter thinking timing', () => {
  it('restores persisted thinking with its original duration', () => {
    const startTimestamp = '2026-07-27T00:35:11.600Z';
    const endTimestamp = '2026-07-27T00:39:06.341Z';
    const persisted = agentMessageAdapter.upstreamToPersisted(
      {
        type: 'tool_view',
        group_id: 'group-1',
        timestamp: endTimestamp,
        body: {
          id: 'thinking-1',
          name: 'thinking',
          started: true,
          finished: true,
          parent_tool_use_id: null,
          streaming_field: '',
          tool_body: { content: 'Long reasoning.' },
        },
      },
      startTimestamp,
    );
    expect(persisted).not.toBeNull();

    const messages = persisted
      ? agentMessageAdapter.persistedToUptream(persisted, 'group-1', 45)
      : [];
    const stateMachine = new ChatTurnStateMachine();
    const turn = messages.reduce(
      (state, message) =>
        stateMachine.reduce(state, {
          type: 'agent-stream',
          message,
        }),
      stateMachine.getInitialState('1'),
    );

    expect(turn.agentWorkingTree.messages).toEqual([
      expect.objectContaining({
        type: 'view',
        textType: 'thinking',
        status: 'finished',
        startAt: startTimestamp,
        endAt: endTimestamp,
      }),
    ]);
  });

  it('keeps legacy thinking without a start timestamp as one finished event', () => {
    const messages = agentMessageAdapter.persistedToUptream(
      {
        type: 'assistant',
        message: {
          role: 'assistant',
          content: [{ type: 'thinking', text: 'Legacy reasoning.' }],
        },
        parent_tool_use_id: null,
        timestamp: '2026-07-27T00:39:06.341Z',
      },
      'group-1',
      46,
    );

    expect(messages).toEqual([
      expect.objectContaining({
        type: 'tool_view',
        timestamp: '2026-07-27T00:39:06.341Z',
        body: expect.objectContaining({
          id: 'thinking-46-0',
          finished: true,
          tool_body: { content: 'Legacy reasoning.' },
        }),
      }),
    ]);
  });
});