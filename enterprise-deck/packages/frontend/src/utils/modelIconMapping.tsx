import { AgentModelIcon } from '@verdent/main/types';

import {
  AnthropicColorIcon,
  BalanceIcon,
  ClaudecodeColorIcon,
  CodexColorIcon,
  DeepseekColorIcon,
  OpencodeColorIcon,
  OpenRouterColorIcon,
  PiColorIcon,
  QwenColorIcon,
} from '@verdent/design/icons';
import {
  ClaudeColorIcon,
  GeminiColorIcon,
  KimiIcon,
  MinimaxColorIcon,
  OpenaiIcon,
  ZaiIcon,
} from '../generated/icons';

export const getModelIcon = (iconName: AgentModelIcon): React.FC<{ className?: string }> => {
  switch (iconName) {
    case 'claudecode':
      return ClaudecodeColorIcon;
    case 'claude':
      return ClaudeColorIcon;
    case 'openai':
      return OpenaiIcon;
    case 'codex':
      return CodexColorIcon;
    case 'opencode':
      return OpencodeColorIcon;
    case 'pi':
      return PiColorIcon;
    case 'gemini':
      return GeminiColorIcon;
    case 'kimi':
      return KimiIcon;
    case 'zai':
      return ZaiIcon;
    case 'minimax':
      return MinimaxColorIcon;
    case 'anthropic':
      return AnthropicColorIcon;
    case 'openrouter':
      return OpenRouterColorIcon;
    case 'deepseek':
      return DeepseekColorIcon;
    case 'qwen':
      return QwenColorIcon;
    default:
      return BalanceIcon;
  }
};

export const inferIconFromModelId = (modelId: string): AgentModelIcon => {
  const id = modelId.toLowerCase();
  const isOpenAIReasoningModel = /(?:^|[-/])o(?:1|3|4)(?:$|[-/])/.test(id);
  if (id.includes('claude') || id.includes('anthropic')) return 'claude';
  if (id.includes('gpt') || id.includes('openai') || isOpenAIReasoningModel) return 'openai';
  if (id.includes('gemini') || id.includes('google')) return 'gemini';
  if (id.includes('kimi') || id.includes('moonshot')) return 'kimi';
  if (id.includes('minimax')) return 'minimax';
  if (id.includes('glm') || id.includes('zhipu') || id.includes('chatglm')) return 'zai';
  if (id.includes('deepseek')) return 'deepseek';
  if (id.includes('qwen')) return 'qwen';
  return 'default';
};

export const getModelIconByModelId = (
  modelId: string,
  fallback: AgentModelIcon = 'default',
): React.FC<{ className?: string }> => {
  const inferred = inferIconFromModelId(modelId);
  return getModelIcon(inferred !== 'default' ? inferred : fallback);
};

export const modelIconOptions: { value: AgentModelIcon; label: string }[] = [
  { value: 'claude', label: 'Claude' },
  { value: 'openai', label: 'OpenAI' },
  { value: 'gemini', label: 'Gemini' },
  { value: 'kimi', label: 'Kimi' },
  { value: 'zai', label: 'Zai' },
  { value: 'minimax', label: 'MiniMax' },
  { value: 'deepseek', label: 'DeepSeek' },
  { value: 'qwen', label: 'Qwen' },
  { value: 'default', label: 'Default' },
];
