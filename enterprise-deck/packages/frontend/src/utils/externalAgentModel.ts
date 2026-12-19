import type { MentionPage } from '@/components/RichTextEditor/MentionCommand/MentionContext';

export const EXTERNAL_AGENT_MODEL_PREFIXES = {
  codex: 'codex',
  claudeCode: 'claudecode',
  pi: 'pi',
  opencode: 'opencode',
} as const;

const EXTERNAL_AGENT_RESTRICTED_MENTION_PAGES: MentionPage[] = [
  'fs',
  'subagent',
  'task',
  'plan',
  'skill',
  'terminal',
  'project',
  'project-workspace',
];

export function isExternalAgentModelKey(modelKey?: string): boolean {
  if (!modelKey) {
    return false;
  }

  return Object.values(EXTERNAL_AGENT_MODEL_PREFIXES).some(prefix =>
    modelKey.startsWith(`${prefix}/`),
  );
}

export function getExternalRestrictedMentionPages(): MentionPage[] {
  return [...EXTERNAL_AGENT_RESTRICTED_MENTION_PAGES];
}

export function normalizeChatboxStateForExternalAgentModel(
  modelKey: string | undefined,
  state: {
    mode: 'plan' | 'normal' | 'manager' | 'longrun';
    multiModel: boolean;
    selectedMultiModels: string[];
    selectedPlanRulesCount: number;
  },
): {
  mode: 'plan' | 'normal' | 'manager' | 'longrun';
  multiModel: boolean;
  selectedMultiModels: string[];
  clearMultiModelThinkLevels: boolean;
  clearPlanRules: boolean;
} {
  if (!isExternalAgentModelKey(modelKey)) {
    return {
      mode: state.mode,
      multiModel: state.multiModel,
      selectedMultiModels: [...state.selectedMultiModels],
      clearMultiModelThinkLevels: false,
      clearPlanRules: false,
    };
  }

  return {
    mode: state.mode === 'manager' || state.mode === 'longrun' ? state.mode : 'normal',
    multiModel: false,
    selectedMultiModels: [],
    clearMultiModelThinkLevels: state.multiModel || state.selectedMultiModels.length > 0,
    clearPlanRules: state.selectedPlanRulesCount > 0,
  };
}
