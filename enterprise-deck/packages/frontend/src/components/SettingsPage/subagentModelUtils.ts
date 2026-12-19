export const MULTI_MODEL_MIN = 2;
export const MULTI_MODEL_MAX = 3;
export const BUILTIN_MULTI_MODEL_AGENT_TYPES = new Set(['Multi-model-planner', 'Reviewer']);

export const normalizeSubagentMultiModelValue = (
  currentValue: string | undefined,
  candidateKeys: string[],
): string => {
  const currentKeys = (currentValue || '').split(',').filter(Boolean);
  const nextKeys = currentKeys.filter(key => candidateKeys.includes(key)).slice(0, MULTI_MODEL_MAX);
  const targetCount = Math.min(
    Math.max(currentKeys.length, MULTI_MODEL_MIN),
    MULTI_MODEL_MAX,
    candidateKeys.length,
  );

  for (const key of candidateKeys) {
    if (nextKeys.length >= targetCount) break;
    if (!nextKeys.includes(key)) {
      nextKeys.push(key);
    }
  }

  return nextKeys.join(',');
};
