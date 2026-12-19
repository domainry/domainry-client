import type { AgentModelIcon } from '@verdent/main/types';

export interface CliModelPresentationInput {
  modelKey?: string;
  key?: string;
  label?: string;
  icon: AgentModelIcon;
  providerLabel?: string;
}

const CLI_PROVIDER_DISPLAY_NAMES: Record<string, string> = {
  anthropic: 'Anthropic',
  claude: 'Anthropic',
  claudecode: 'Anthropic',
  'claude-code': 'Anthropic',
  openai: 'OpenAI',
  codex: 'OpenAI',
  google: 'Google',
  gemini: 'Google',
  openrouter: 'OpenRouter',
  'vercel-ai-gateway': 'Vercel AI Gateway',
  groq: 'Groq',
  cerebras: 'Cerebras',
  xai: 'xAI',
  zai: 'Z.ai',
  zhipu: 'Z.ai',
  glm: 'Z.ai',
  mistral: 'Mistral',
  minimax: 'MiniMax',
  'minimax-cn': 'MiniMax CN',
  huggingface: 'Hugging Face',
  deepseek: 'DeepSeek',
  deekseek: 'DeepSeek',
  moonshot: 'Moonshot',
  kimi: 'Kimi',
  'kimi-coding': 'Kimi Coding',
  together: 'Together AI',
  fireworks: 'Fireworks',
  perplexity: 'Perplexity',
  cohere: 'Cohere',
  dashscope: 'DashScope',
  bailian: 'Aliyun Bailian',
  volcengine: 'Volcengine Ark',
  baichuan: 'Baichuan',
  stepfun: 'StepFun',
  siliconflow: 'SiliconFlow',
  ollama: 'Ollama',
  lmstudio: 'LM Studio',
  vllm: 'vLLM',
  bedrock: 'AWS Bedrock',
  vertex: 'Google Vertex',
  litellm: 'LiteLLM',
};

const normalizeCliProviderId = (providerId: string): string =>
  providerId.trim().toLowerCase().replace(/_/g, '-');

const getCliProviderLabel = (providerId: string | undefined): string | undefined => {
  const trimmedProviderId = providerId?.trim();
  if (!trimmedProviderId) return undefined;

  return (
    CLI_PROVIDER_DISPLAY_NAMES[normalizeCliProviderId(trimmedProviderId)] ?? trimmedProviderId
  );
};

const getCliProviderIdFromModelKey = (modelKey: string | undefined): string | undefined => {
  const trimmedModelKey = modelKey?.trim();
  if (!trimmedModelKey) return undefined;

  if (trimmedModelKey.startsWith('pi/')) {
    return trimmedModelKey.slice('pi/'.length).split(':')[0];
  }

  if (trimmedModelKey.startsWith('opencode/')) {
    return trimmedModelKey.slice('opencode/'.length).split('/')[0];
  }

  const claudeCodePrefix = trimmedModelKey.startsWith('claudecode/')
    ? 'claudecode/'
    : trimmedModelKey.startsWith('claude-code/')
      ? 'claude-code/'
      : undefined;
  if (claudeCodePrefix) {
    const parts = trimmedModelKey.slice(claudeCodePrefix.length).split('/');
    return parts.length > 1 ? parts[0] : undefined;
  }

  return undefined;
};

const getCliProviderIdFromLabel = (label: string | undefined): string | undefined => {
  const trimmedLabel = label?.trim();
  if (!trimmedLabel) return undefined;

  const colonIndex = trimmedLabel.indexOf(':');
  if (colonIndex > 0) return trimmedLabel.slice(0, colonIndex);

  const slashIndex = trimmedLabel.indexOf('/');
  return slashIndex > 0 ? trimmedLabel.slice(0, slashIndex) : undefined;
};

export const getCliModelProviderLabel = (
  model: CliModelPresentationInput,
): string | undefined => {
  if (model.providerLabel?.trim()) return model.providerLabel.trim();

  const providerId =
    getCliProviderIdFromModelKey(model.modelKey ?? model.key) ??
    getCliProviderIdFromLabel(model.label);
  return getCliProviderLabel(providerId) ?? getCliProviderLabel(model.icon);
};
