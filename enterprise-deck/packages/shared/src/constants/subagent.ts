export const BUILTIN_SUBAGENT_NAMES = {
  REVIEWER: 'Reviewer',
  MULTI_MODEL_PLANNER: 'Multi-model-planner',
  VERDENT_HELPER: 'Verdent-helper',
} as const;

/**
 * Mapping from builtin subagent type (internal key) to display name.
 * Shared between main process and renderer.
 */
export const BUILTIN_SUBAGENT_DISPLAY_NAMES: Record<string, string> = {
  general: 'General',
  Verifier: 'Verifier',
  'Verdent-helper': 'Verdent Helper',
  Reviewer: 'Reviewer',
  'Multi-model-planner': 'Multi-Model Planner',
  'plan-reviewer': 'Plan Reviewer',
};
