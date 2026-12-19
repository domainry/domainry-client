import {
  isAutoModelKey,
  parseAutoModelKey,
  type AutoRoutingMode,
  type UserMessageBody,
} from '@verdent/shared';
import type { ManagerModelsConfig } from '@verdent/main/types';
import { messageSerializer } from '@verdent/shared/functions';

import { normalizeManagerModelsConfig } from '@/components/HomePage/managerModelOptions';
import {
  findFirstCommandInUserMessage,
  findSkillsInUserMessage,
  findSubagentsInUserMessage,
} from '@/components/Chatbox/findChatData';
import { appController } from '@/models/AppController';
import type { ProjectModel } from '@/models/ProjectModel';
import type { SessionModel } from '@/models/SessionModel';
import type { WorkspaceModel } from '@/models/WorkspaceModel';
import { ipcService } from '@/services/IPCService';
import { getThinkModeFieldsFromMessage } from './thinkModeTelemetry';

export interface TelemetryContext {
  session: SessionModel | null;
  project?: ProjectModel;
  workspace?: WorkspaceModel;
}

export const getAgentMode = (mode: string | undefined): number => {
  if (mode === 'plan') return 1;
  if (mode === 'longrun') return 2;
  return 3;
};

export const getThinkMode = (message: UserMessageBody | undefined): number => {
  return message?.thinkLevel ?? 0;
};

export const getLastUserMessage = (session: SessionModel | null): UserMessageBody | undefined => {
  if (!session) return undefined;
  for (let i = session.chatTurns.length - 1; i >= 0; i--) {
    const msg = session.chatTurns[i].userMessage;
    if (msg) return msg;
  }
  return undefined;
};

export const getAgentSessionId = (session: SessionModel | null): string | undefined => {
  return session?.lastTurn?.agentSessionId ?? session?.agentSessionId ?? undefined;
};

export const getAutoRoutingCandidatesForTurn = (
  session: SessionModel | null | undefined,
  message: UserMessageBody | undefined,
): string[] | undefined => {
  if (!session || !message || session.lastTurn?.userMessage !== message) return undefined;
  return session.lastTurn.metadata?.autoRoutingExecution?.candidates;
};

export const getTeamContextTelemetryExt = () => {
  const { currentContext } = appController.user;

  return {
    team_id: currentContext.type === 'team' ? (currentContext.teamId ?? -1) : -1,
    account_type: currentContext.type,
  };
};

export interface SubagentInfo {
  id: string;
  name: string;
  desc: string;
  models: string[];
  tools: string[];
  mcp: string[];
  skills: string[];
  is_system: boolean;
  is_integration: boolean;
}

export const buildSubagents = async (
  message: UserMessageBody | undefined,
): Promise<SubagentInfo[]> => {
  const mentions = findSubagentsInUserMessage(message);
  if (mentions.length === 0) return [];

  try {
    const allSubagents = await ipcService.subagents.getSubagents();
    return mentions.map(mention => {
      const data = allSubagents.find(s => s.name === mention.name);
      return {
        id: data?.id ?? '',
        name: mention.name || '',
        desc: mention.description || '',
        models: data?.model ? [data.model] : [],
        tools: data?.tools ?? [],
        mcp: [],
        skills: [],
        is_system: data?.isInner === true,
        is_integration: data?.isPlugin === true,
      };
    });
  } catch {
    return mentions.map(mention => ({
      id: '',
      name: mention.name || '',
      desc: mention.description || '',
      models: [],
      tools: [],
      mcp: [],
      skills: [],
      is_system: false,
      is_integration: false,
    }));
  }
};

export interface SkillInfo {
  id: string;
  name: string;
  desc: string;
  is_system: boolean;
  is_integration: boolean;
}

export const buildSkills = async (message: UserMessageBody | undefined): Promise<SkillInfo[]> => {
  const mentions = findSkillsInUserMessage(message);
  if (mentions.length === 0) return [];

  try {
    const allSkills = await ipcService.skills.getSkills();
    return mentions.map(skill => {
      const data = allSkills.find(s => s.id === skill.skillId || s.name === skill.name);
      return {
        id: skill.skillId,
        name: skill.name,
        desc: skill.description || '',
        is_system: data?.isBuiltin === true,
        is_integration: data?.source === 'plugin',
      };
    });
  } catch {
    return mentions.map(skill => ({
      id: skill.skillId,
      name: skill.name,
      desc: skill.description || '',
      is_system: false,
      is_integration: false,
    }));
  }
};

export interface PlanRulesInfo {
  rules_name: string;
  is_system: number;
}

export const buildPlanRules = (message: UserMessageBody | undefined): PlanRulesInfo | undefined => {
  const first = message?.planRules?.[0];
  if (!first) return undefined;
  return {
    rules_name: first.name,
    is_system: first.type === 'builtin' ? 1 : 0,
  };
};

export interface ModelSet {
  usage_tier?: 'free_mode' | 'eco_mode' | 'prime_mode';
  solution_name: string;
  Plan: string[];
  Chat: string[];
  Agent: string[];
  isCombination: boolean;
  multi_model: number;
  current_model_name: string | string[];
  byok_model_supplier: string;
  byoa_supplier: string;
  enable_auto: number;
  enable_ecomode: number;
}

interface BuildModelSetOptions {
  includeUsageTier?: boolean;
}

const AUTO_MODEL_SET_NAMES: Record<AutoRoutingMode, string> = {
  lite: 'Efficiency',
  balance: 'Balanced',
  performance: 'Performance',
};

const getByokModelSupplier = (modelKey: string): string => {
  const model = appController.agentModels?.find(m => m.key === modelKey);
  if (!model || model.source !== 'byok') return '';

  // Map providerType to supplier name for telemetry
  switch (model.providerType) {
    case 'openai':
      return 'open_ai';
    case 'anthropic':
      return 'anthropic';
    case 'openrouter':
      return 'openrouter';
    default:
      return '';
  }
};

const getByoaSupplier = (modelKey: string): string => {
  if (modelKey.startsWith('claudecode/')) return 'claudecode';
  if (modelKey.startsWith('codex/')) return 'codex';
  if (modelKey.startsWith('pi/')) return 'pi';
  if (modelKey.startsWith('opencode/')) return 'opencode';

  const model = appController.agentModels?.find(m => m.key === modelKey);
  if (!model || model.source !== 'cli') return '';

  if (model.cliAgentDisplayName) {
    return model.cliAgentDisplayName.toLowerCase().replace(/\s+/g, '');
  }
  return '';
};

export const buildModelSet = (
  message: UserMessageBody | undefined,
  isMultiModelSubTask?: boolean,
  multiModelAllKeys?: string[],
  managerModelsOverride?: ManagerModelsConfig,
  autoRoutingCandidates?: string[],
  resolvedModelOverride?: string,
  options?: BuildModelSetOptions,
): ModelSet | undefined => {
  if (!message?.agentModel) return undefined;
  const agentModel = message.agentModel;
  const planModel = message.planModel ?? agentModel;
  const mode = message?.mode;
  const agentModels = agentModel.split(',').filter(Boolean);
  const planModels = planModel.split(',').filter(Boolean);
  const autoRoutingMode =
    parseAutoModelKey(agentModel) ?? parseAutoModelKey(planModel);
  const isAutoMode = autoRoutingMode !== undefined && isAutoModelKey(agentModel);
  const presetId = 'presetId' in message ? (message.presetId as string | undefined) : undefined;
  const preset = presetId ? appController.presetModel.findPreset(presetId) : undefined;
  const solutionName = preset?.name ?? presetId ?? agentModel;
  const managerModels = normalizeManagerModelsConfig(
    managerModelsOverride ?? appController.settings?.managerModels,
    appController.agentModels ?? [],
    appController.user.canUseByok,
    appController.settings?.internal?.unlockManagerModelSelection === true,
    appController.managerModelsCatalog,
    appController.managerCatalogDefaults ?? undefined,
  );
  const isManagerMode = mode === 'manager';
  const effectiveAgentModels = isManagerMode ? managerModels.workerAllowedModels : agentModels;
  const effectivePlanModels = isManagerMode ? [managerModels.primaryModel] : planModels;
  // Manager session: isCombination=false, solution_name & current_model_name = primaryModel
  const isCombination = isAutoMode
    ? true
    : isManagerMode
    ? false
    : preset
      ? true
      : effectiveAgentModels.length > 1 || effectivePlanModels.length > 1;

  const currentModelKey = isAutoMode
    ? (resolvedModelOverride ?? message.resolvedModel ?? '')
    : isManagerMode
    ? managerModels.primaryModel
    : mode === 'normal'
      ? agentModels[0]
      : planModels[0];
  const byokSupplier = currentModelKey ? getByokModelSupplier(currentModelKey) : '';
  const byoaSupplier = currentModelKey ? getByoaSupplier(currentModelKey) : '';

  return {
    ...(options?.includeUsageTier
      ? message.isFreeMode
        ? { usage_tier: 'free_mode' as const }
        : message.isEcoMode
          ? { usage_tier: 'eco_mode' as const }
          : message.isAutoMode || isAutoMode
            ? { usage_tier: 'prime_mode' as const }
            : {}
      : {}),
    solution_name: isAutoMode ? AUTO_MODEL_SET_NAMES[autoRoutingMode] : isManagerMode ? managerModels.primaryModel : solutionName,
    Plan: isAutoMode
      ? [...(autoRoutingCandidates ?? [])]
      : isMultiModelSubTask
        ? multiModelAllKeys || []
        : effectivePlanModels.filter(Boolean),
    Chat: isMultiModelSubTask ? multiModelAllKeys || [] : effectiveAgentModels.filter(Boolean),
    Agent: isAutoMode
      ? [...(autoRoutingCandidates ?? [])]
      : isMultiModelSubTask
        ? multiModelAllKeys || []
        : effectiveAgentModels.filter(Boolean),
    isCombination,
    multi_model: isAutoMode || isMultiModelSubTask ? 1 : 0,
    current_model_name: isAutoMode
      ? currentModelKey
      : isManagerMode
      ? managerModels.primaryModel
      : mode === 'normal'
        ? agentModel
        : planModel,
    byok_model_supplier: byokSupplier,
    byoa_supplier: byoaSupplier,
    enable_auto: isAutoMode || (isManagerMode && managerModels.workerMode === 'auto') ? 1 : 0,
    enable_ecomode: 0,
  };
};

export interface BaseTelemetryExt {
  session_id: string | undefined;
  parent_session_id: string | undefined;
  conversation_id: string;
  workspace: string;
  input: string;
  model: string;
  commands: string | undefined;
  think_mode: number;
  plan_mode: number;
  subagents: SubagentInfo[];
  skills: SkillInfo[];
  model_set: ModelSet | undefined;
  agent_mode: number;
  plan_rules: PlanRulesInfo | undefined;
  workspace_mode: string;
  project_id: string | number | undefined;
  project_path: string | undefined;
  auto_commit: boolean;
  auto_difflens: boolean;
  auto_codereview: boolean;
  workspace_id: string | undefined;
  enable_smart_suggestions: boolean;
}

export const buildBaseTelemetryExt = async (ctx: TelemetryContext): Promise<BaseTelemetryExt> => {
  const { session, project, workspace } = ctx;
  const lastUserMessage = getLastUserMessage(session);
  const agentSessionId = getAgentSessionId(session);
  const autoRoutingCandidates = getAutoRoutingCandidatesForTurn(session, lastUserMessage);

  return {
    session_id: session?.id,
    ...getTeamContextTelemetryExt(),
    parent_session_id: session?.parentSessionId ?? undefined,
    conversation_id: agentSessionId ?? '',
    workspace: workspace?.path ?? project?.path ?? '',
    input: lastUserMessage ? messageSerializer.userMessageToText(lastUserMessage) : '',
    model: 'manual',
    commands: findFirstCommandInUserMessage(lastUserMessage)?.command,
    think_mode: getThinkMode(lastUserMessage),
    plan_mode: lastUserMessage?.mode === 'plan' ? 1 : 0,
    subagents: await buildSubagents(lastUserMessage),
    skills: await buildSkills(lastUserMessage),
    model_set: buildModelSet(lastUserMessage, undefined, undefined, undefined, autoRoutingCandidates),
    agent_mode: getAgentMode(lastUserMessage?.mode),
    plan_rules: buildPlanRules(lastUserMessage),
    workspace_mode: workspace?.type ?? 'base',
    project_id: project?.id,
    project_path: project?.path,
    auto_commit: false,
    auto_difflens: false,
    auto_codereview: appController.settings?.autoGenerateCodeReview ?? false,
    workspace_id: workspace?.id,
    enable_smart_suggestions: appController.settings?.smartSuggestionsEnabled ?? true,
  };
};

/**
 * Lightweight telemetry context — no session/project required.
 * Use when the caller doesn't have (or doesn't need) full session context.
 */
export const getSimpleTelemetryExt = () => {
  const project = appController.activeProject;
  const session = project?.activeSession;
  const workspace = project?.activeWorkspace;
  const lastUserMessage = getLastUserMessage(session ?? null);
  return {
    session_id: session?.id ?? '',
    ...getTeamContextTelemetryExt(),
    ...getThinkModeFieldsFromMessage(lastUserMessage),
    parent_session_id: session?.parentSessionId ?? undefined,
    conversation_id: session?.lastTurn?.agentSessionId ?? '',
    workspace: workspace?.path ?? project?.path ?? '',
    workspace_mode: workspace?.type ?? 'base',
    project_mode: project?.type === 'remote' ? 'remote' : 'local',
    project_id: project?.id,
    project_path: project?.path,
    workspace_id: workspace?.id,
    auto_codereview: appController.settings?.autoGenerateCodeReview ?? false,
    enable_smart_suggestions: appController.settings?.smartSuggestionsEnabled ?? true,
  };
};
