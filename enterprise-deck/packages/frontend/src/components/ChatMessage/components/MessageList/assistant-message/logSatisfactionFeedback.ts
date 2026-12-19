import {
  buildChatTelemetryExt,
  getChatTelemetryContext,
} from '@/components/Chatbox/logChatbox';
import { LogEntry } from '@/services/LogEntry';
import { telemetryService } from '@/services/TelemetryService';
import { buildProjectTelemetryExt } from '@/utils/projectTelemetryExt';
import type { TelemetryContext } from '@/utils/telemetryUtils';

export type SatisfactionTelemetryTarget =
  | 'satisfaction_page'
  | 'satisfaction_score'
  | 'satisfaction_submit'
  | 'satisfaction_skip';

export interface SatisfactionTelemetryBusinessExt {
  score?: 1 | 2 | 3 | 4 | 5;
  issue_type?: string;
  comment?: string;
}

export interface SatisfactionTelemetryOptions {
  conversationId?: string;
  businessExt?: SatisfactionTelemetryBusinessExt;
}

const EMPTY_MODEL_SET = {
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
};

export async function logSatisfactionFeedback(
  type: 'display' | 'click',
  target: SatisfactionTelemetryTarget,
  context: TelemetryContext,
  options: SatisfactionTelemetryOptions = {},
): Promise<void> {
  try {
    const { businessExt = {}, conversationId } = options;
    const session = context.session ?? undefined;
    const baseExt = await buildChatTelemetryExt({
      session,
      project: context.project,
      workspace: context.workspace,
    });
    const { from, page } = getChatTelemetryContext(session);
    const projectExt = buildProjectTelemetryExt(context.project, {
      includeBackendField: true,
    });

    telemetryService.log(LogEntry.satisfaction, {
      from,
      page,
      type,
      target,
      ext: {
        ...baseExt,
        session_id: baseExt.session_id ?? '',
        parent_session_id: baseExt.parent_session_id ?? '',
        conversation_id: conversationId || baseExt.conversation_id || '',
        workspace: baseExt.workspace ?? '',
        commands: baseExt.commands ?? '',
        skills: baseExt.skills ?? [],
        subagents: baseExt.subagents ?? [],
        model_set: baseExt.model_set ?? EMPTY_MODEL_SET,
        plan_rules: baseExt.plan_rules ?? { rules_name: '', is_system: 0 },
        project_id: baseExt.project_id ?? '',
        project_path: baseExt.project_path ?? '',
        project_name: projectExt.project_name ?? '',
        workspace_id: baseExt.workspace_id ?? '',
        channels: baseExt.channels ?? '',
        project_from_source: projectExt.project_from_source ?? '',
        project_from_template: projectExt.project_from_template ?? '',
        auto_commit: false,
        auto_difflens: false,
        is_quote_send: 0,
        also_send_to_chat: 0,
        _interaction_id: '',
        _interaction_id_no: 1,
        is_with_backend: projectExt.is_with_backend ?? '',
        ...businessExt,
      },
    });
  } catch (error) {
    console.warn('[Telemetry] Satisfaction feedback log failed:', error);
  }
}
