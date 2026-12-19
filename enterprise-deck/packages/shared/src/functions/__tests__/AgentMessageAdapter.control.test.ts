import { describe, expect, it } from 'vitest';
import type { UserControlBody } from '../../types/message.js';
import { agentMessageAdapter } from '../AgentMessageAdapter.js';

const baseControl = {
  mode: 'normal' as const,
  agentModel: 'test-model',
  planModel: 'plan-model',
  reviewModel: 'review-model',
  thinkLevel: 0,
  toolUseId: 'tool-mcp-1',
};

describe('AgentMessageAdapter.controlBodyToDownstream', () => {
  it('maps submit_mcp_auth authorized to mcp_auth_input', () => {
    const controlBody = {
      ...baseControl,
      action: 'submit_mcp_auth' as const,
      input: { server_name: 'linear', status: 'authorized' as const },
    } satisfies UserControlBody<'submit_mcp_auth'>;

    const downstream = agentMessageAdapter.controlBodyToDownstream(controlBody);
    expect(downstream.action).toBe('submit_mcp_auth');
    expect(downstream.prompt.mcp_auth_input).toEqual({
      server_name: 'linear',
      status: 'authorized',
    });
  });

  it('maps submit_mcp_auth skipped to mcp_auth_input', () => {
    const controlBody = {
      ...baseControl,
      action: 'submit_mcp_auth' as const,
      input: { server_name: 'linear', status: 'skipped' as const },
    } satisfies UserControlBody<'submit_mcp_auth'>;

    const downstream = agentMessageAdapter.controlBodyToDownstream(controlBody);
    expect(downstream.action).toBe('submit_mcp_auth');
    expect(downstream.prompt.mcp_auth_input).toEqual({
      server_name: 'linear',
      status: 'skipped',
    });
  });

  it('forwards initiatedByManager into the downstream control prompt', () => {
    const controlBody = {
      ...baseControl,
      action: 'submit_plan' as const,
      initiatedByManager: true,
      input: { content: 'approve manager-generated plan' },
    } satisfies UserControlBody<'submit_plan'>;

    const downstream = agentMessageAdapter.controlBodyToDownstream(controlBody);
    expect(downstream.prompt.initiatedByManager).toBe(true);
  });

  it('does not synthesize initiatedByManager when the control body omits it', () => {
    const controlBody = {
      ...baseControl,
      action: 'submit_plan' as const,
      input: { content: 'approve manual plan' },
    } satisfies UserControlBody<'submit_plan'>;

    const downstream = agentMessageAdapter.controlBodyToDownstream(controlBody);
    expect(downstream.prompt).not.toHaveProperty('initiatedByManager');
  });

  it('preserves the complete user confirmation selection', () => {
    const controlBody = {
      ...baseControl,
      action: 'submit_user_confirmation' as const,
      input: { confirm_type: 'knowledge_apply', option_id: 'knowledge_apply' },
    } satisfies UserControlBody<'submit_user_confirmation'>;

    const downstream = agentMessageAdapter.controlBodyToDownstream(controlBody);
    expect(downstream.prompt).toMatchObject({
      confirm_type: 'knowledge_apply',
      option_id: 'knowledge_apply',
    });
  });
});

describe('AgentMessageAdapter.controlBodyToTraceUserQuery', () => {
  it('uses free-form content for submit_plan', () => {
    const controlBody = {
      ...baseControl,
      action: 'submit_plan' as const,
      input: { content: 'continue with the final plan' },
    } satisfies UserControlBody<'submit_plan'>;

    expect(agentMessageAdapter.controlBodyToTraceUserQuery(controlBody)).toBe(
      'continue with the final plan',
    );
  });

  it('flattens clarify answers into a best-effort query string', () => {
    const controlBody = {
      ...baseControl,
      action: 'submit_clarify' as const,
      input: {
        result: [
          {
            question: 'Scope?',
            answerList: [
              { type: 'select' as const, index: 0, text: 'Frontend only' },
              {
                type: 'custom' as const,
                content: [
                  {
                    type: 'paragraph' as const,
                    content: [{ type: 'text' as const, text: 'include tests' }],
                  },
                ],
              },
            ],
          },
        ],
      },
    } satisfies UserControlBody<'submit_clarify'>;

    expect(agentMessageAdapter.controlBodyToTraceUserQuery(controlBody)).toBe(
      'Frontend only\ninclude tests\n\n',
    );
  });

  it('returns empty string for skip_clarify', () => {
    const controlBody = {
      ...baseControl,
      action: 'skip_clarify' as const,
      input: undefined,
    } satisfies UserControlBody<'skip_clarify'>;

    expect(agentMessageAdapter.controlBodyToTraceUserQuery(controlBody)).toBe('');
  });
});
