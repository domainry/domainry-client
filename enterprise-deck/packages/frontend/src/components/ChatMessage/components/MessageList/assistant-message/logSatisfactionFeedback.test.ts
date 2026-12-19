import { beforeEach, describe, expect, it, vi } from 'vitest';

const { buildChatTelemetryExt, getChatTelemetryContext, telemetryLog } = vi.hoisted(() => ({
  buildChatTelemetryExt: vi.fn(),
  getChatTelemetryContext: vi.fn(),
  telemetryLog: vi.fn(),
}));

vi.mock('@/components/Chatbox/logChatbox', () => ({
  buildChatTelemetryExt,
  getChatTelemetryContext,
}));

vi.mock('@/services/TelemetryService', () => ({
  telemetryService: { log: telemetryLog },
}));

import { LogEntry } from '@/services/LogEntry';
import type { TelemetryContext } from '@/utils/telemetryUtils';
import { logSatisfactionFeedback } from './logSatisfactionFeedback';

const context = {
  session: { id: 'session-1' },
  project: undefined,
  workspace: { path: '/repo' },
} as unknown as TelemetryContext;

describe('logSatisfactionFeedback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    buildChatTelemetryExt.mockResolvedValue({
      session_id: 'session-1',
      parent_session_id: undefined,
      conversation_id: 'conversation-1',
      workspace: '/repo',
      input: 'hello',
      model: 'manual',
      commands: undefined,
      think_mode: 0,
      thinking: 0,
      fast: 0,
      context: '',
      effort_level: '',
      plan_mode: 0,
      subagents: [],
      skills: [],
      model_set: undefined,
      agent_mode: 3,
      plan_rules: undefined,
      workspace_mode: 'base',
      project_mode: 'local',
      project_id: undefined,
      project_path: undefined,
      project_name: undefined,
      project_from_source: undefined,
      project_from_template: undefined,
      auto_codereview: false,
      workspace_id: undefined,
      enable_smart_suggestions: true,
      channels: undefined,
      prompt_source: 'user',
      is_exist_steer: 0,
    });
    getChatTelemetryContext.mockReturnValue({ from: 'home', page: 'chat' });
  });

  it('logs a score display with complete ET-144 defaults', async () => {
    await logSatisfactionFeedback('display', 'satisfaction_score', context);

    expect(buildChatTelemetryExt).toHaveBeenCalledWith({
      session: context.session,
      project: undefined,
      workspace: context.workspace,
    });
    expect(telemetryLog).toHaveBeenCalledWith(LogEntry.satisfaction, {
      from: 'home',
      page: 'chat',
      type: 'display',
      target: 'satisfaction_score',
      ext: expect.objectContaining({
        session_id: 'session-1',
        parent_session_id: '',
        conversation_id: 'conversation-1',
        workspace: '/repo',
        input: 'hello',
        commands: '',
        model_set: {
          solution_name: '',
          Plan: [],
          Chat: [],
          Agent: [],
          isCombination: false,
          multi_model: 0,
          current_model_name: '',
          byok_model_supplier: '',
          byoa_supplier: '',
          enable_auto: 0,
          enable_ecomode: 0,
        },
        plan_rules: { rules_name: '', is_system: 0 },
        project_id: '',
        project_path: '',
        project_name: '',
        workspace_id: '',
        channels: '',
        auto_commit: false,
        auto_difflens: false,
        is_quote_send: 0,
        also_send_to_chat: 0,
        _interaction_id: '',
        _interaction_id_no: 1,
        is_with_backend: '',
        project_from_source: '',
        project_from_template: '',
      }),
    });
  });

  it('uses the explicit conversation id and appends submit fields without replacing the ET-11 base ext', async () => {
    await logSatisfactionFeedback('click', 'satisfaction_submit', context, {
      conversationId: 'turn-conversation-seed',
      businessExt: {
        score: 2,
        issue_type: 'other',
        comment: 'Needs more detail',
      },
    });

    expect(telemetryLog).toHaveBeenCalledWith(
      LogEntry.satisfaction,
      expect.objectContaining({
        type: 'click',
        target: 'satisfaction_submit',
        ext: expect.objectContaining({
          conversation_id: 'turn-conversation-seed',
          input: 'hello',
          score: 2,
          issue_type: 'other',
          comment: 'Needs more detail',
        }),
      }),
    );
  });

  it('does not reject when the ET-11 ext builder fails', async () => {
    buildChatTelemetryExt.mockRejectedValue(new Error('lookup failed'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    await expect(
      logSatisfactionFeedback('display', 'satisfaction_score', context),
    ).resolves.toBeUndefined();

    expect(telemetryLog).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});
