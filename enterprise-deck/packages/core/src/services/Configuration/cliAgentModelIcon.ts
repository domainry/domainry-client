import type { AgentModelIcon } from '../../types/config.js';

export function inferCliAgentModelIcon(
  identifier: string,
  fallback: AgentModelIcon = 'default',
): AgentModelIcon {
  const normalized = identifier.toLowerCase();
  const isOpenAIReasoningModel = /(?:^|[-/])o(?:1|3|4)(?:$|[-/])/.test(normalized);

  if (normalized.includes('claude') || normalized.includes('anthropic')) return 'anthropic';
  if (normalized.includes('openrouter')) return 'openrouter';
  if (normalized.includes('gpt') || normalized.includes('openai') || isOpenAIReasoningModel) {
    return 'openai';
  }
  if (normalized.includes('gemini') || normalized.includes('google')) return 'gemini';
  if (normalized.includes('kimi') || normalized.includes('moonshot')) return 'kimi';
  if (normalized.includes('minimax')) return 'minimax';
  if (normalized.includes('glm') || normalized.includes('z.ai') || normalized.includes('zhipu')) {
    return 'zai';
  }

  return fallback;
}
