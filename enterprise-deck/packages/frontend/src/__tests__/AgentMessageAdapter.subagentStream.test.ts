import type { AgentUpstreamMessage } from '@verdent/shared';
import { agentMessageAdapter } from '../../../shared/src/functions/AgentMessageAdapter';

describe('AgentMessageAdapter subagent stream identity', () => {
  it('preserves subagent_stream_id across persistence and replay', () => {
    const upstream: AgentUpstreamMessage<'complete_text'> = {
      type: 'complete_text',
      group_id: 'turn-1',
      timestamp: '2026-07-27T00:00:00.000Z',
      body: {
        id: 'sub-d1-run-a:msg-1',
        parent_tool_use_id: 'parent-tool',
        subagent_stream_id: 'sub-d1-run-a',
        subagent_index: 2,
        text: 'Workspace',
      },
    };

    const persisted = agentMessageAdapter.upstreamToPersisted(upstream, undefined);
    expect(persisted).toMatchObject({
      type: 'assistant',
      parent_tool_use_id: 'parent-tool',
      subagent_stream_id: 'sub-d1-run-a',
      subagent_index: 2,
    });

    const replayed = agentMessageAdapter.persistedToUptream(persisted!, 'turn-1', 42);
    expect(replayed).toHaveLength(1);
    expect(replayed[0]).toMatchObject({
      type: 'complete_text',
      body: {
        id: 'sub-d1-run-a:msg-1',
        parent_tool_use_id: 'parent-tool',
        subagent_stream_id: 'sub-d1-run-a',
        subagent_index: 2,
        text: 'Workspace',
        dbMsgId: 42,
      },
    });
  });

  it('infers subagent_index from legacy persisted text ids', () => {
    const replayed = agentMessageAdapter.persistedToUptream(
      {
        type: 'assistant',
        message: {
          role: 'assistant',
          content: [
            {
              type: 'text',
              id: 'sub-d1-run-b:msg-3:subagent-1',
              text: 'Still working',
            },
          ],
        },
        parent_tool_use_id: 'parent-tool',
        subagent_stream_id: 'sub-d1-run-b',
      },
      'turn-1',
      44,
    );

    expect(replayed[0]).toMatchObject({
      type: 'complete_text',
      body: {
        subagent_stream_id: 'sub-d1-run-b',
        subagent_index: 1,
      },
    });
  });

  it('preserves subagent_stream_id on both replayed thinking lifecycle messages', () => {
    const upstream: AgentUpstreamMessage<'tool_view'> = {
      type: 'tool_view',
      group_id: 'turn-1',
      timestamp: '2026-07-27T00:00:01.000Z',
      body: {
        id: 'sub-d1-run-a:think-1',
        name: 'thinking',
        started: true,
        finished: true,
        parent_tool_use_id: 'parent-tool',
        subagent_stream_id: 'sub-d1-run-a',
        streaming_field: '',
        tool_body: { content: 'Checking files' },
      },
    };

    const persisted = agentMessageAdapter.upstreamToPersisted(
      upstream,
      '2026-07-27T00:00:00.000Z',
    );
    const replayed = agentMessageAdapter.persistedToUptream(persisted!, 'turn-1', 43);

    expect(replayed).toHaveLength(2);
    expect(replayed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'tool_view',
          body: expect.objectContaining({
            finished: false,
            subagent_stream_id: 'sub-d1-run-a',
          }),
        }),
        expect.objectContaining({
          type: 'tool_view',
          body: expect.objectContaining({
            finished: true,
            subagent_stream_id: 'sub-d1-run-a',
          }),
        }),
      ]),
    );
  });
});
