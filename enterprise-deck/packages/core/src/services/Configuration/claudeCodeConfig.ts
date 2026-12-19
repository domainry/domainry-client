import type {
  AgentModel,
  AgentModelIcon,
  ClaudeCodeAuthMode,
  ClaudeCodeCliConfig,
  ClaudeCodeProviderConfig,
  ClaudeCodeProviderId,
} from '../../types/config.js';
import type { HeadlessExternalAgentConfig } from '../Agent/shared/ExternalAgentTypes.js';

export const CLAUDE_CODE_MODEL_KEY_PREFIX = 'claudecode/';
export const CLAUDE_CODE_AGENT_ID = 'claude-code';
export const CLAUDE_CODE_DEFAULT_MODEL_ID = 'default';
export const CLAUDE_CODE_MODEL_KEY = `${CLAUDE_CODE_MODEL_KEY_PREFIX}${CLAUDE_CODE_DEFAULT_MODEL_ID}`;
export const CLAUDE_CODE_MODEL_ENV_KEYS = [
  'ANTHROPIC_MODEL',
  'ANTHROPIC_DEFAULT_HAIKU_MODEL',
  'ANTHROPIC_DEFAULT_SONNET_MODEL',
  'ANTHROPIC_DEFAULT_OPUS_MODEL',
  'CLAUDE_CODE_SUBAGENT_MODEL',
] as const;

function normalizeOptionalString(value?: string): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function normalizeModelNameList(modelNames?: Array<string | null | undefined>): string[] {
  const normalized = modelNames
    ?.map(modelName => modelName?.trim())
    .filter((modelName): modelName is string => !!modelName);

  return normalized ? [...new Set(normalized)] : [];
}

function formatClaudeCodeModelDisplayLabel(modelName: string): string {
  const trimmed = modelName.trim();
  if (!trimmed.includes('/')) {
    return trimmed;
  }
  return trimmed.split('/').at(-1) ?? trimmed;
}
export const CLAUDE_CODE_RESERVED_ENV_KEYS = [
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_AUTH_TOKEN',
  'ANTHROPIC_BASE_URL',
  ...CLAUDE_CODE_MODEL_ENV_KEYS,
] as const;

// ---------------------------------------------------------------------------
// Provider catalog types
// ---------------------------------------------------------------------------

export interface ClaudeCodeProviderModelPreset {
  id: string;
  label: string;
  icon: AgentModelIcon;
  enabledByDefault?: boolean;
}

type ClaudeCodeRoleModelKey = 'default' | 'sonnet' | 'opus' | 'haiku' | 'subagent';

export type ClaudeCodeProviderField =
  | 'apiKey'
  | 'baseUrl'
  | 'modelNames'
  | 'envOverrides'
  | 'authMode';

export interface ClaudeCodeProviderPreset {
  id: ClaudeCodeProviderId;
  label: string;
  icon: AgentModelIcon;
  apiKeyLabel: string;
  authMode: ClaudeCodeAuthMode;
  supportedAuthModes?: ClaudeCodeAuthMode[];
  fields: ClaudeCodeProviderField[];
  defaultBaseUrl?: string;
  defaultEnvOverrides?: Record<string, string>;
  defaultRoleModels?: {
    default?: string;
    sonnet?: string;
    opus?: string;
    haiku?: string;
    subagent?: string;
  };
  defaultModels?: string[];
  requiresModelNames?: boolean;
  note?: string;
  description?: string;
  getApiKeyUrl?: string;
  docsUrl?: string;
  setupGuideUrl?: string;
  models?: ClaudeCodeProviderModelPreset[];
  /** Whether this provider is hidden from the first-version UI (e.g. bedrock/vertex) */
  hidden?: boolean;
}

// ---------------------------------------------------------------------------
// Provider catalog
// ---------------------------------------------------------------------------

export const CLAUDE_CODE_PROVIDER_PRESETS: ClaudeCodeProviderPreset[] = [
  // ---- Anthropic first-party ----
  {
    id: 'anthropic',
    label: 'Anthropic',
    icon: 'anthropic',
    apiKeyLabel: 'Anthropic API Key',
    authMode: 'api-key',
    fields: ['apiKey'],
    defaultBaseUrl: 'https://api.anthropic.com',
    defaultEnvOverrides: {},
    description: 'Anthropic first-party API',
    getApiKeyUrl: 'https://platform.claude.com/settings/keys',
    docsUrl: 'https://platform.claude.com/docs/en/api/overview',
    models: [
      { id: 'sonnet', label: 'sonnet', icon: 'anthropic', enabledByDefault: true },
      { id: 'opus', label: 'opus', icon: 'anthropic', enabledByDefault: true },
      { id: 'haiku', label: 'haiku', icon: 'anthropic', enabledByDefault: true },
      { id: 'sonnet[1m]', label: 'sonnet[1m]', icon: 'anthropic', enabledByDefault: false },
      { id: 'opus[1m]', label: 'opus[1m]', icon: 'anthropic', enabledByDefault: false },
    ],
  },

  // ---- Anthropic-compatible (third-party generic) ----
  {
    id: 'anthropicCompatible',
    label: 'Anthropic-compatible',
    icon: 'default',
    apiKeyLabel: 'Auth Token',
    authMode: 'auth-token',
    supportedAuthModes: ['auth-token'],
    fields: ['apiKey', 'baseUrl'],
    description:
      'Use an Anthropic-compatible endpoint. Adjust Base URL and model variables manually.',
    defaultEnvOverrides: {
      ANTHROPIC_API_KEY: '',
      ANTHROPIC_AUTH_TOKEN: '',
      ANTHROPIC_DEFAULT_OPUS_MODEL: '',
      ANTHROPIC_DEFAULT_SONNET_MODEL: '',
      ANTHROPIC_DEFAULT_HAIKU_MODEL: '',
      CLAUDE_CODE_SUBAGENT_MODEL: '',
    },
  },

  // ---- OpenRouter ----
  {
    id: 'openrouter',
    label: 'OpenRouter',
    icon: 'openrouter',
    apiKeyLabel: 'OpenRouter API Key',
    authMode: 'auth-token',
    fields: ['apiKey'],
    defaultBaseUrl: 'https://openrouter.ai/api',
    defaultEnvOverrides: {},
    defaultRoleModels: {
      opus: 'anthropic/claude-opus-4.6',
      sonnet: 'anthropic/claude-sonnet-4.6',
      haiku: 'anthropic/claude-haiku-4.5',
      subagent: 'anthropic/claude-opus-4.6',
    },
    description: 'Claude Code via OpenRouter. Limited to Anthropic-compatible models.',
    getApiKeyUrl: 'https://openrouter.ai/workspaces/default/keys',
    docsUrl: 'https://openrouter.ai/docs/guides/coding-agents/claude-code-integration',
    setupGuideUrl: 'https://openrouter.ai/docs/guides/coding-agents/claude-code-integration',
    models: [
      { id: 'opus', label: 'Opus', icon: 'anthropic', enabledByDefault: true },
      { id: 'sonnet', label: 'Sonnet', icon: 'anthropic', enabledByDefault: true },
      { id: 'haiku', label: 'Haiku', icon: 'anthropic', enabledByDefault: false },
    ],
  },

  // ---- DeepSeek ----
  {
    id: 'deepseek',
    label: 'DeepSeek',
    icon: 'deepseek',
    apiKeyLabel: 'DeepSeek API Key',
    authMode: 'auth-token',
    fields: ['apiKey'],
    defaultBaseUrl: 'https://api.deepseek.com/anthropic',
    defaultEnvOverrides: {
      ANTHROPIC_MODEL: 'deepseek-v4-pro[1m]',
      CLAUDE_CODE_EFFORT_LEVEL: 'max',
    },
    defaultRoleModels: {
      default: 'deepseek-v4-pro[1m]',
      sonnet: 'deepseek-v4-pro[1m]',
      opus: 'deepseek-v4-pro[1m]',
      haiku: 'deepseek-v4-flash',
      subagent: 'deepseek-v4-flash',
    },
    description: 'DeepSeek Anthropic API for Claude Code',
    getApiKeyUrl: 'https://platform.deepseek.com/api_keys',
    docsUrl: 'https://api-docs.deepseek.com/guides/agent_integrations/claude_code',
    setupGuideUrl: 'https://api-docs.deepseek.com/guides/agent_integrations/claude_code',
    models: [
      {
        id: 'deepseek-v4-pro[1m]',
        label: 'DeepSeek V4 Pro [1M]',
        icon: 'default',
        enabledByDefault: true,
      },
      {
        id: 'deepseek-v4-flash',
        label: 'DeepSeek V4 Flash',
        icon: 'default',
        enabledByDefault: false,
      },
    ],
  },

  // ---- GLM CN ----
  {
    id: 'glmCn',
    label: 'GLM (CN)',
    icon: 'zai',
    apiKeyLabel: 'Z.AI API Key',
    authMode: 'auth-token',
    fields: ['apiKey'],
    defaultBaseUrl: 'https://open.bigmodel.cn/api/anthropic',
    defaultEnvOverrides: {
      API_TIMEOUT_MS: '3000000',
      ANTHROPIC_DEFAULT_HAIKU_MODEL: 'glm-4.5-air',
      ANTHROPIC_DEFAULT_SONNET_MODEL: 'glm-5-turbo',
      ANTHROPIC_DEFAULT_OPUS_MODEL: 'glm-5.1',
    },
    description: 'Zhipu GLM Code Plan-CN region',
    getApiKeyUrl: 'https://bigmodel.cn/usercenter/proj-mgmt/apikeys',
    docsUrl: 'https://docs.bigmodel.cn/cn/coding-plan/tool/claude',
    setupGuideUrl: 'https://docs.bigmodel.cn/cn/coding-plan/tool/claude',
    models: [{ id: 'glm-5', label: 'GLM-5', icon: 'zai', enabledByDefault: true }],
  },

  // ---- GLM Global ----
  {
    id: 'glmGlobal',
    label: 'GLM (Global)',
    icon: 'zai',
    apiKeyLabel: 'Z.AI API Key',
    authMode: 'auth-token',
    fields: ['apiKey'],
    defaultBaseUrl: 'https://api.z.ai/api/anthropic',
    defaultEnvOverrides: {
      API_TIMEOUT_MS: '3000000',
      ANTHROPIC_DEFAULT_HAIKU_MODEL: 'glm-4.5-air',
      ANTHROPIC_DEFAULT_SONNET_MODEL: 'glm-5-turbo',
      ANTHROPIC_DEFAULT_OPUS_MODEL: 'glm-5.1',
    },
    description: 'Zhipu GLM Code Plan-Global region',
    getApiKeyUrl: 'https://z.ai/manage-apikey/apikey-list',
    docsUrl: 'https://docs.z.ai/devpack/tool/claude',
    setupGuideUrl: 'https://docs.z.ai/devpack/tool/claude',
    models: [{ id: 'glm-5', label: 'GLM-5', icon: 'zai', enabledByDefault: true }],
  },

  // ---- Kimi ----
  {
    id: 'kimi',
    label: 'Kimi',
    icon: 'kimi',
    apiKeyLabel: 'Kimi API Key',
    authMode: 'api-key',
    fields: ['apiKey'],
    defaultBaseUrl: 'https://api.kimi.com/coding/',
    defaultEnvOverrides: {
      ENABLE_TOOL_SEARCH: 'false',
    },
    description: 'Kimi coding platform',
    getApiKeyUrl: 'https://www.kimi.com/code/console',
    docsUrl: 'https://www.kimi.com/code/docs/more/third-party-agents.html',
    models: [{ id: 'sonnet', label: 'Kimi', icon: 'kimi', enabledByDefault: true }],
  },

  // ---- Moonshot ----
  {
    id: 'moonshot',
    label: 'Moonshot',
    icon: 'kimi',
    apiKeyLabel: 'Moonshot API Key',
    authMode: 'auth-token',
    fields: ['apiKey'],
    defaultBaseUrl: 'https://api.moonshot.cn/anthropic',
    defaultEnvOverrides: {
      ENABLE_TOOL_SEARCH: 'false',
    },
    defaultRoleModels: {
      default: 'kimi-k2.5',
      sonnet: 'kimi-k2.5',
      opus: 'kimi-k2.5',
      haiku: 'kimi-k2.5',
    },
    description: 'Moonshot AI platform',
    getApiKeyUrl: 'https://platform.moonshot.cn/console/api-keys',
    docsUrl: 'https://platform.moonshot.cn/docs/guide/agent-support',
    models: [{ id: 'kimi-k2.5', label: 'Kimi K2.5', icon: 'kimi', enabledByDefault: true }],
  },

  // ---- MiniMax CN ----
  {
    id: 'minimaxCn',
    label: 'MiniMax (CN)',
    icon: 'minimax',
    apiKeyLabel: 'MiniMax API Key',
    authMode: 'auth-token',
    fields: ['apiKey'],
    defaultBaseUrl: 'https://api.minimaxi.com/anthropic',
    defaultEnvOverrides: {
      API_TIMEOUT_MS: '3000000',
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    },
    defaultRoleModels: {
      default: 'MiniMax-M2.7',
      sonnet: 'MiniMax-M2.7',
      opus: 'MiniMax-M2.7',
      haiku: 'MiniMax-M2.7',
    },
    description: 'MiniMax AI platform (CN)',
    getApiKeyUrl: 'https://platform.minimaxi.com/user-center/payment/token-plan',
    docsUrl: 'https://platform.minimaxi.com/docs/token-plan/claude-code',
    models: [
      { id: 'minimax-m2.7', label: 'MiniMax-M2.7', icon: 'minimax', enabledByDefault: true },
    ],
  },

  // ---- MiniMax Global ----
  {
    id: 'minimaxGlobal',
    label: 'MiniMax (Global)',
    icon: 'minimax',
    apiKeyLabel: 'MiniMax API Key',
    authMode: 'auth-token',
    fields: ['apiKey'],
    defaultBaseUrl: 'https://api.minimax.io/anthropic',
    defaultEnvOverrides: {
      API_TIMEOUT_MS: '3000000',
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    },
    defaultRoleModels: {
      default: 'MiniMax-M2.7',
      sonnet: 'MiniMax-M2.7',
      opus: 'MiniMax-M2.7',
      haiku: 'MiniMax-M2.7',
    },
    description: 'MiniMax AI platform (Global)',
    getApiKeyUrl: 'https://platform.minimax.io/user-center/payment/token-plan',
    docsUrl: 'https://platform.minimax.io/docs/token-plan/opencode',
    models: [
      { id: 'minimax-m2.7', label: 'MiniMax-M2.7', icon: 'minimax', enabledByDefault: true },
    ],
  },

  // ---- Volcengine Ark ----
  {
    id: 'volcengine',
    label: 'Volcengine Ark',
    icon: 'default',
    apiKeyLabel: 'Volcengine API Key',
    authMode: 'auth-token',
    fields: ['apiKey', 'modelNames'],
    defaultBaseUrl: 'https://ark.cn-beijing.volces.com/api/coding',
    defaultEnvOverrides: {},
    requiresModelNames: true,
    description: 'Volcengine Ark coding platform',
    getApiKeyUrl: 'https://console.volcengine.com/ark/region:ark+cn-beijing/openManagement',
    docsUrl: 'https://www.volcengine.com/docs/82379/1928262',
    hidden: true,
  },

  // ---- Xiaomi MiMo ----
  {
    id: 'xiaomiMimo',
    label: 'Xiaomi MiMo',
    icon: 'default',
    apiKeyLabel: 'MiMo API Key',
    authMode: 'auth-token',
    fields: ['apiKey'],
    defaultBaseUrl: 'https://api.xiaomimimo.com/anthropic',
    defaultEnvOverrides: {},
    defaultRoleModels: {
      default: 'mimo-v2-pro',
      sonnet: 'mimo-v2-pro',
      opus: 'mimo-v2-pro',
      haiku: 'mimo-v2-pro',
    },
    description: 'Xiaomi MiMo coding platform',
    getApiKeyUrl: 'https://platform.xiaomimimo.com/#/console/api-keys',
    docsUrl: 'https://platform.xiaomimimo.com/#/docs/integration/claudecode',
    models: [{ id: 'mimo-v2-pro', label: 'MiMo V2 Pro', icon: 'default', enabledByDefault: true }],
  },

  // ---- Xiaomi MiMo Token Plan ----
  {
    id: 'xiaomiMimoTokenPlan',
    label: 'Xiaomi MiMo (Token Plan)',
    icon: 'default',
    apiKeyLabel: 'MiMo API Key',
    authMode: 'auth-token',
    fields: ['apiKey'],
    defaultBaseUrl: 'https://token-plan-cn.xiaomimimo.com/anthropic',
    defaultEnvOverrides: {},
    defaultRoleModels: {
      default: 'mimo-v2-pro',
      sonnet: 'mimo-v2-pro',
      opus: 'mimo-v2-pro',
      haiku: 'mimo-v2-pro',
    },
    description: 'Xiaomi MiMo coding platform (Token Plan)',
    getApiKeyUrl: 'https://platform.xiaomimimo.com/#/console/plan-manage',
    docsUrl: 'https://platform.xiaomimimo.com/#/docs/integration/claudecode',
    models: [{ id: 'mimo-v2-pro', label: 'MiMo V2 Pro', icon: 'default', enabledByDefault: true }],
  },

  // ---- Aliyun Bailian ----
  {
    id: 'bailian',
    label: 'Aliyun Bailian',
    icon: 'default',
    apiKeyLabel: 'Bailian API Key',
    authMode: 'auth-token',
    fields: ['apiKey'],
    defaultBaseUrl: 'https://coding.dashscope.aliyuncs.com/apps/anthropic',
    defaultEnvOverrides: {},
    defaultRoleModels: {
      default: 'qwen3.5-plus',
      sonnet: 'qwen3.5-plus',
      opus: 'qwen3.5-plus',
      haiku: 'qwen3.5-plus',
    },
    defaultModels: [
      'qwen3.5-plus',
      'qwen3-coder-next',
      'qwen3-coder-plus',
      'kimi-k2.5',
      'glm-5',
      'glm-4.7',
      'MiniMax-M2.5',
    ],
    description: 'Aliyun Bailian coding platform',
    getApiKeyUrl: 'https://bailian.console.aliyun.com',
    docsUrl: 'https://help.aliyun.com/zh/model-studio/coding-plan',
    hidden: true,
    models: [
      { id: 'qwen3.5-plus', label: 'Qwen 3.5 Plus', icon: 'default', enabledByDefault: true },
      { id: 'qwen3-coder-plus', label: 'Qwen 3 Coder Plus', icon: 'default' },
    ],
  },

  // ---- AWS Bedrock ----
  {
    id: 'bedrock',
    label: 'AWS Bedrock',
    icon: 'default',
    apiKeyLabel: 'N/A',
    authMode: 'env-only',
    fields: ['envOverrides'],
    defaultEnvOverrides: {
      CLAUDE_CODE_USE_BEDROCK: '1',
      AWS_REGION: 'us-east-1',
      CLAUDE_CODE_SKIP_BEDROCK_AUTH: '1',
    },
    description: 'AWS Bedrock — uses IAM credentials from environment',
    docsUrl: 'https://docs.aws.amazon.com/bedrock/',
    hidden: true,
    models: [
      {
        id: 'bedrock-claude',
        label: 'Claude (Bedrock)',
        icon: 'anthropic',
        enabledByDefault: true,
      },
    ],
  },

  // ---- Google Vertex ----
  {
    id: 'vertex',
    label: 'Google Vertex',
    icon: 'default',
    apiKeyLabel: 'N/A',
    authMode: 'env-only',
    fields: ['envOverrides'],
    defaultEnvOverrides: {
      CLAUDE_CODE_USE_VERTEX: '1',
      CLOUD_ML_REGION: 'us-east5',
      CLAUDE_CODE_SKIP_VERTEX_AUTH: '1',
    },
    description: 'Google Vertex AI — uses GCP credentials from environment',
    docsUrl: 'https://cloud.google.com/vertex-ai/docs',
    hidden: true,
    models: [
      { id: 'vertex-claude', label: 'Claude (Vertex)', icon: 'anthropic', enabledByDefault: true },
    ],
  },

  // ---- Ollama ----
  {
    id: 'ollama',
    label: 'Ollama',
    icon: 'default',
    apiKeyLabel: 'N/A',
    // Ollama doesn't collect an API key from the user; the auth token is
    // hard-coded via defaultEnvOverrides. Treat it as env-only so the runtime
    // env builder skips the apiKey requirement.
    authMode: 'env-only',
    fields: ['baseUrl', 'modelNames'],
    defaultBaseUrl: 'http://localhost:11434',
    defaultEnvOverrides: {
      ANTHROPIC_AUTH_TOKEN: 'ollama',
    },
    requiresModelNames: true,
    description: 'Local Ollama instance',
    docsUrl: 'https://docs.ollama.com/integrations/claude-code',
    hidden: true,
  },

  // ---- LiteLLM ----
  {
    id: 'liteLlm',
    label: 'LiteLLM',
    icon: 'default',
    apiKeyLabel: 'LiteLLM API Key',
    authMode: 'api-key',
    fields: ['apiKey', 'baseUrl'],
    defaultBaseUrl: 'http://localhost:4000',
    defaultEnvOverrides: {},
    description: 'LiteLLM proxy',
    docsUrl: 'https://docs.litellm.ai/',
    hidden: true,
    defaultModels: ['sonnet', 'opus', 'haiku'],
  },
];

/**
 * All canonical provider IDs (excluding legacy aliases).
 */
export const CLAUDE_CODE_PROVIDER_IDS = CLAUDE_CODE_PROVIDER_PRESETS.map(
  p => p.id,
) as ClaudeCodeProviderId[];

/**
 * Provider IDs visible in the Add Provider UI (excludes hidden providers like bedrock/vertex).
 */
export const CLAUDE_CODE_VISIBLE_PROVIDER_IDS = CLAUDE_CODE_PROVIDER_PRESETS.filter(
  p => !p.hidden,
).map(p => p.id) as ClaudeCodeProviderId[];

export const CLAUDE_AGENT_SDK_PACKAGE = '@anthropic-ai/claude-agent-sdk';
export const LEGACY_CLAUDE_AGENT_ACP_PACKAGE = '@zed-industries/claude-code-acp';

// ---------------------------------------------------------------------------
// Default config
// ---------------------------------------------------------------------------

export const DEFAULT_CLAUDE_CODE_CONFIG: ClaudeCodeCliConfig = {
  transport: 'agentSdk',
  command: 'claude',
  args: [],
  env: {},
  provider: 'anthropic',
  authMode: 'api-key',
  enabled: false,
  models: {
    [CLAUDE_CODE_DEFAULT_MODEL_ID]: true,
  },
};

// ---------------------------------------------------------------------------
// Preset lookup
// ---------------------------------------------------------------------------

export function getClaudeCodeProviderPreset(
  providerId: ClaudeCodeProviderId | undefined,
): ClaudeCodeProviderPreset {
  return (
    CLAUDE_CODE_PROVIDER_PRESETS.find(preset => preset.id === providerId) ??
    CLAUDE_CODE_PROVIDER_PRESETS[0]
  );
}

// ---------------------------------------------------------------------------
// Provider config resolution
// ---------------------------------------------------------------------------

export function getClaudeCodeProviderConfig(
  config: ClaudeCodeCliConfig | null | undefined,
  providerId: ClaudeCodeProviderId | undefined,
): ClaudeCodeProviderConfig {
  const resolvedProviderId =
    providerId ?? config?.provider ?? DEFAULT_CLAUDE_CODE_CONFIG.provider ?? 'anthropic';
  const providerConfig = config?.providerConfigs?.[resolvedProviderId];
  const forcedAuthMode =
    resolvedProviderId === 'anthropicCompatible' ? 'auth-token' : providerConfig?.authMode;

  return {
    ...providerConfig,
    authMode: forcedAuthMode,
    credentialSource: providerConfig?.credentialSource,
    baseUrl: normalizeOptionalString(providerConfig?.baseUrl),
    envOverrides: providerConfig?.envOverrides,
    modelNames: providerConfig?.modelNames,
    roleModels: providerConfig?.roleModels,
  };
}

/**
 * Build the Advanced Options JSON (extra env overrides) for a provider.
 * Includes role model env vars so users can view and edit them.
 * Auth keys and Base URL are still managed by dedicated UI fields.
 */
export function buildProviderAdvancedEnvJson(
  providerId: ClaudeCodeProviderId,
  providerConfig?: ClaudeCodeProviderConfig | null,
): Record<string, string> {
  const preset = getClaudeCodeProviderPreset(providerId);
  const authKeys = new Set<string>([
    'ANTHROPIC_API_KEY',
    'ANTHROPIC_AUTH_TOKEN',
    'ANTHROPIC_BASE_URL',
  ]);
  const baseEnv = Object.fromEntries(
    Object.entries(preset.defaultEnvOverrides ?? {}).filter(([key]) => !authKeys.has(key)),
  ) as Record<string, string>;

  // User overrides take precedence
  if (providerConfig?.envOverrides) {
    Object.assign(
      baseEnv,
      Object.fromEntries(
        Object.entries(providerConfig.envOverrides).filter(([key]) => !authKeys.has(key)),
      ) as Record<string, string>,
    );
  }

  // Include role model env vars (user config overrides preset defaults)
  const roleModels = { ...preset.defaultRoleModels, ...providerConfig?.roleModels };
  if (roleModels.opus) baseEnv.ANTHROPIC_DEFAULT_OPUS_MODEL = roleModels.opus;
  if (roleModels.sonnet) baseEnv.ANTHROPIC_DEFAULT_SONNET_MODEL = roleModels.sonnet;
  if (roleModels.haiku) baseEnv.ANTHROPIC_DEFAULT_HAIKU_MODEL = roleModels.haiku;
  if (roleModels.subagent) baseEnv.CLAUDE_CODE_SUBAGENT_MODEL = roleModels.subagent;

  return baseEnv;
}

/**
 * Parse an Advanced Options JSON back into a ClaudeCodeProviderConfig update.
 * Extracts known env keys into structured fields, keeps the rest as envOverrides.
 */
export function parseAdvancedEnvJsonToProviderConfig(
  envJson: Record<string, string>,
): Partial<ClaudeCodeProviderConfig> {
  const result: Partial<ClaudeCodeProviderConfig> = {};
  const envOverrides: Record<string, string> = {};

  for (const [key, value] of Object.entries(envJson)) {
    switch (key) {
      case 'ANTHROPIC_BASE_URL':
        result.baseUrl = value;
        break;
      case 'ANTHROPIC_DEFAULT_OPUS_MODEL':
        result.roleModels = { ...result.roleModels, opus: value };
        break;
      case 'ANTHROPIC_DEFAULT_SONNET_MODEL':
        result.roleModels = { ...result.roleModels, sonnet: value };
        break;
      case 'ANTHROPIC_DEFAULT_HAIKU_MODEL':
        result.roleModels = { ...result.roleModels, haiku: value };
        break;
      case 'CLAUDE_CODE_SUBAGENT_MODEL':
        result.roleModels = { ...result.roleModels, subagent: value };
        break;
      default:
        envOverrides[key] = value;
        break;
    }
  }

  if (Object.keys(envOverrides).length > 0) {
    result.envOverrides = envOverrides;
  }

  return result;
}

// ---------------------------------------------------------------------------
// Model key helpers
// ---------------------------------------------------------------------------

export function isClaudeCodeModelKey(modelKey?: string): boolean {
  return !!modelKey && modelKey.startsWith(CLAUDE_CODE_MODEL_KEY_PREFIX);
}

export function getClaudeCodeModelIdFromKey(modelKey?: string): string | null {
  if (!isClaudeCodeModelKey(modelKey)) {
    return null;
  }

  const modelId = modelKey!.slice(CLAUDE_CODE_MODEL_KEY_PREFIX.length).trim();
  if (modelId.length === 0) {
    return null;
  }
  return modelId;
}

export function getClaudeCodeModelProviderId(modelKey?: string): ClaudeCodeProviderId | null {
  if (!isClaudeCodeModelKey(modelKey)) {
    return null;
  }
  const rest = modelKey!.slice(CLAUDE_CODE_MODEL_KEY_PREFIX.length);
  const slashIndex = rest.indexOf('/');
  if (slashIndex === -1) {
    return null;
  }
  const rawProviderId = rest.slice(0, slashIndex);
  if (CLAUDE_CODE_PROVIDER_IDS.includes(rawProviderId as ClaudeCodeProviderId)) {
    return rawProviderId as ClaudeCodeProviderId;
  }
  return null;
}

export function getClaudeCodeRuntimeModelId(modelKey?: string): string | null {
  if (!isClaudeCodeModelKey(modelKey)) {
    return null;
  }

  const rest = modelKey!.slice(CLAUDE_CODE_MODEL_KEY_PREFIX.length);
  const slashIndex = rest.indexOf('/');
  if (slashIndex === -1) {
    return null;
  }

  return normalizeOptionalString(rest.slice(slashIndex + 1)) ?? null;
}

// ---------------------------------------------------------------------------
// Config merge
// ---------------------------------------------------------------------------

export function getMergedClaudeCodeConfig(
  config?: ClaudeCodeCliConfig | null,
): ClaudeCodeCliConfig {
  const provider = config?.provider ?? DEFAULT_CLAUDE_CODE_CONFIG.provider ?? 'anthropic';
  const providerConfig = getClaudeCodeProviderConfig(config, provider);
  const normalizedProviderConfigs = {
    ...(config?.providerConfigs ?? {}),
    [provider]: providerConfig,
  };

  return {
    ...DEFAULT_CLAUDE_CODE_CONFIG,
    ...config,
    transport: 'agentSdk',
    command: normalizeClaudeCodeAgentSdkCommand(config?.command),
    args: normalizeClaudeCodeAgentSdkArgs(config?.args),
    env: {
      ...(DEFAULT_CLAUDE_CODE_CONFIG.env ?? {}),
      ...(config?.env ?? {}),
    },
    providerConfigs: normalizedProviderConfigs,
    provider,
    authMode: config?.authMode ?? getClaudeCodeProviderPreset(provider).authMode,
    activeProviders: getActiveClaudeCodeProviders(config),
    models: {
      ...DEFAULT_CLAUDE_CODE_CONFIG.models,
      ...(config?.models ?? {}),
    },
  };
}

function normalizeClaudeCodeAgentSdkCommand(command?: string): string {
  const trimmed = command?.trim();
  if (!trimmed || trimmed === 'npx') {
    return DEFAULT_CLAUDE_CODE_CONFIG.command;
  }
  return trimmed;
}

function normalizeClaudeCodeAgentSdkArgs(args?: string[]): string[] {
  const resolvedArgs = [...(args ?? DEFAULT_CLAUDE_CODE_CONFIG.args)];
  return resolvedArgs.filter(
    arg =>
      arg !== LEGACY_CLAUDE_AGENT_ACP_PACKAGE &&
      arg !== '@agentclientprotocol/claude-agent-acp' &&
      arg !== '-y',
  );
}

export function getClaudeCodeProviderModelEntries(
  providerId: ClaudeCodeProviderId,
  config?: ClaudeCodeCliConfig | null,
): ClaudeCodeProviderModelPreset[] {
  const preset = getClaudeCodeProviderPreset(providerId);
  const providerConfig = config ? getClaudeCodeProviderConfig(config, providerId) : undefined;
  const configuredModelNames = normalizeModelNameList(providerConfig?.modelNames);
  const roleModels = { ...preset.defaultRoleModels, ...providerConfig?.roleModels };

  if (configuredModelNames.length > 0) {
    return configuredModelNames.map(modelName => ({
      id: modelName,
      label: formatClaudeCodeModelDisplayLabel(modelName),
      icon: preset.icon,
      enabledByDefault: true,
    }));
  }

  if (preset.models && preset.models.length > 0) {
    return preset.models.map(model => ({
      ...model,
      label: roleModels[model.id as ClaudeCodeRoleModelKey]
        ? formatClaudeCodeModelDisplayLabel(roleModels[model.id as ClaudeCodeRoleModelKey] ?? '')
        : model.label,
    }));
  }

  const roleModelEntries = normalizeModelNameList([
    roleModels.default,
    roleModels.opus,
    roleModels.sonnet,
    roleModels.haiku,
    roleModels.subagent,
  ]);

  if (roleModelEntries.length > 0) {
    return roleModelEntries.map(modelName => ({
      id: modelName,
      label: formatClaudeCodeModelDisplayLabel(modelName),
      icon: preset.icon,
      enabledByDefault: true,
    }));
  }

  return normalizeModelNameList(preset.defaultModels).map(modelName => ({
    id: modelName,
    label: formatClaudeCodeModelDisplayLabel(modelName),
    icon: preset.icon,
    enabledByDefault: true,
  }));
}

// ---------------------------------------------------------------------------
// Env key helpers
// ---------------------------------------------------------------------------

export function getReservedClaudeCodeEnvKeys(env?: Record<string, string>): string[] {
  if (!env) {
    return [];
  }

  const reserved = new Set<string>(CLAUDE_CODE_RESERVED_ENV_KEYS);
  return Object.keys(env).filter(key => reserved.has(key));
}

export function stripReservedClaudeCodeEnv(
  env?: Record<string, string>,
): Record<string, string> | undefined {
  if (!env) {
    return undefined;
  }

  const reserved = new Set<string>(CLAUDE_CODE_RESERVED_ENV_KEYS);
  const sanitizedEntries = Object.entries(env).filter(([key]) => !reserved.has(key));

  return Object.fromEntries(sanitizedEntries);
}

// ---------------------------------------------------------------------------
// Model selection
// ---------------------------------------------------------------------------

export function isClaudeCodeModelSelectionEnabled(
  modelKey: string | undefined,
  config?: ClaudeCodeCliConfig | null,
): boolean {
  if (!isClaudeCodeModelKey(modelKey)) {
    return true;
  }

  const merged = getMergedClaudeCodeConfig(config);
  const modelId = getClaudeCodeModelIdFromKey(modelKey);
  if (!merged.enabled || !modelId) {
    return false;
  }

  const explicitPreference = merged.models[modelId];
  if (explicitPreference !== undefined) {
    return explicitPreference;
  }

  if (modelId === CLAUDE_CODE_DEFAULT_MODEL_ID) {
    return DEFAULT_CLAUDE_CODE_CONFIG.models[CLAUDE_CODE_DEFAULT_MODEL_ID] ?? false;
  }

  const providerId = getClaudeCodeModelProviderId(modelKey);
  const runtimeModelId = getClaudeCodeRuntimeModelId(modelKey);
  if (!providerId || !runtimeModelId) {
    return false;
  }

  return (
    getClaudeCodeProviderModelEntries(providerId, merged).find(model => model.id === runtimeModelId)
      ?.enabledByDefault ?? false
  );
}

// ---------------------------------------------------------------------------
// External agent config
// ---------------------------------------------------------------------------

export function createClaudeCodeExternalAgentConfig(
  config: ClaudeCodeCliConfig,
  envOverrides?: Record<string, string>,
): HeadlessExternalAgentConfig {
  const merged = getMergedClaudeCodeConfig(config);
  return {
    id: CLAUDE_CODE_AGENT_ID,
    name: 'Claude Code',
    type: 'headless',
    executablePath: CLAUDE_AGENT_SDK_PACKAGE,
    status: merged.enabled ? 'available' : 'unconfigured',
    capabilities: [{ name: 'chat', supported: true }],
    config: {
      env: {
        ...(stripReservedClaudeCodeEnv(merged.env) ?? {}),
        ...(envOverrides ?? {}),
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Reasoning levels
// ---------------------------------------------------------------------------

export const CLAUDE_CODE_REASONING_LEVELS = [
  { level: 1, label: 'Low' },
  { level: 2, label: 'Medium' },
  { level: 3, label: 'High' },
  { level: 4, label: 'XHigh' },
  { level: 5, label: 'Max' },
] as const;

export const CLAUDE_CODE_EFFORT_LEVELS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;

// ---------------------------------------------------------------------------
// Agent model generation
// ---------------------------------------------------------------------------

export function getClaudeCodeAgentModels(config?: ClaudeCodeCliConfig | null): AgentModel[] {
  const activeProviders = getActiveClaudeCodeProviders(config);

  if (activeProviders.length === 0) {
    return getClaudeCodeLegacyAgentModels();
  }

  const models: AgentModel[] = [];
  for (const providerId of activeProviders) {
    const preset = getClaudeCodeProviderPreset(providerId);
    const providerModels = getClaudeCodeProviderModelEntries(providerId, config);
    for (const modelPreset of providerModels) {
      const modelKey = `${CLAUDE_CODE_MODEL_KEY_PREFIX}${providerId}/${modelPreset.id}`;
      models.push({
        key: modelKey,
        label: modelPreset.label,
        icon: 'claudecode',
        source: 'cli',
        cliAgentDisplayName: 'Claude Code',
        providerLabel: preset.label,
        description: `Runs Claude Code through ${preset.label} provider.`,
        contextWindow: 'Local',
        costMultiplier: 1,
        tagline: `${preset.label} provider via local Claude Agent SDK runtime`,
        creditsDescription: `Uses your ${preset.label} API key`,
        enabled: true,
        supportsImages: false,
        supportsReasoningEffort: true,
        reasoningLevels: [...CLAUDE_CODE_REASONING_LEVELS],
      });
    }
  }

  if (models.length === 0) {
    return getClaudeCodeLegacyAgentModels();
  }

  return models;
}

function getClaudeCodeLegacyAgentModels(): AgentModel[] {
  const defaultPreset = getClaudeCodeProviderPreset(DEFAULT_CLAUDE_CODE_CONFIG.provider);
  return [
    {
      key: CLAUDE_CODE_MODEL_KEY,
      label: 'Claude Code',
      icon: 'claudecode',
      source: 'cli',
      description:
        'Runs Claude Code through the local Claude Agent SDK. Supports Anthropic-compatible providers such as OpenRouter, GLM, MiniMax, Kimi, and custom endpoints via Verdent-managed credentials.',
      contextWindow: 'Local',
      costMultiplier: 1,
      tagline: 'Local Claude Agent SDK runtime for Anthropic-compatible providers',
      creditsDescription: `Uses your Claude Code ${defaultPreset.label} or compatible provider setup`,
      enabled: true,
      supportsImages: false,
      supportsReasoningEffort: true,
      reasoningLevels: [...CLAUDE_CODE_REASONING_LEVELS],
    },
  ];
}

export function getActiveClaudeCodeProviders(
  config?: ClaudeCodeCliConfig | null,
): ClaudeCodeProviderId[] {
  if (config?.activeProviders && config.activeProviders.length > 0) {
    return [...new Set(config.activeProviders)];
  }
  return [];
}

// ---------------------------------------------------------------------------
// Runtime environment builder (provider-bound)
// ---------------------------------------------------------------------------

/**
 * Build the runtime environment for a specific provider.
 * This is the provider-bound version that resolves env from preset + user config.
 */
export function buildProviderRuntimeEnv(
  providerId: ClaudeCodeProviderId,
  providerConfig?: ClaudeCodeProviderConfig | null,
  apiKey?: string | null,
  options?: {
    selectedModelId?: string | null;
  },
): Record<string, string> {
  const preset = getClaudeCodeProviderPreset(providerId);
  const authMode = providerConfig?.authMode ?? preset.authMode;
  const env: Record<string, string> = {};

  // 1. Apply preset default env overrides
  if (preset.defaultEnvOverrides) {
    Object.assign(env, preset.defaultEnvOverrides);
  }

  // 2. Apply user-configured env overrides
  if (providerConfig?.envOverrides) {
    Object.assign(env, providerConfig.envOverrides);
  }

  // 3. Apply auth key
  if (apiKey) {
    if (authMode === 'auth-token') {
      env.ANTHROPIC_AUTH_TOKEN = apiKey;
      env.ANTHROPIC_API_KEY = '';
    } else if (authMode === 'api-key') {
      env.ANTHROPIC_API_KEY = apiKey;
      env.ANTHROPIC_AUTH_TOKEN = '';
    }
    // env-only: no key injection
  }

  // 4. Apply base URL
  const baseUrl = providerConfig?.baseUrl?.trim() ?? preset.defaultBaseUrl;
  if (baseUrl) {
    env.ANTHROPIC_BASE_URL = baseUrl;
  }

  // 5. Apply role models
  const roleModels = providerConfig?.roleModels ?? preset.defaultRoleModels;
  if (roleModels?.opus) env.ANTHROPIC_DEFAULT_OPUS_MODEL = roleModels.opus;
  if (roleModels?.sonnet) env.ANTHROPIC_DEFAULT_SONNET_MODEL = roleModels.sonnet;
  if (roleModels?.haiku) env.ANTHROPIC_DEFAULT_HAIKU_MODEL = roleModels.haiku;
  if (roleModels?.subagent) env.CLAUDE_CODE_SUBAGENT_MODEL = roleModels.subagent;

  const selectedModelId = normalizeOptionalString(options?.selectedModelId ?? undefined);
  if (providerId === 'ollama' && selectedModelId) {
    // Ollama's Claude Code integration expects an explicit runtime model selection.
    // Mirror the selected model into Ollama-compatible defaults so the agent
    // does not fall back to Anthropic's built-in sonnet aliases.
    if (!env.ANTHROPIC_DEFAULT_OPUS_MODEL) env.ANTHROPIC_DEFAULT_OPUS_MODEL = selectedModelId;
    if (!env.ANTHROPIC_DEFAULT_SONNET_MODEL) {
      env.ANTHROPIC_DEFAULT_SONNET_MODEL = selectedModelId;
    }
    if (!env.ANTHROPIC_DEFAULT_HAIKU_MODEL) env.ANTHROPIC_DEFAULT_HAIKU_MODEL = selectedModelId;
    if (!env.CLAUDE_CODE_SUBAGENT_MODEL) env.CLAUDE_CODE_SUBAGENT_MODEL = selectedModelId;
  }

  return env;
}

/**
 * Detect process environment variables relevant to Claude Code providers.
 */
export function detectProcessEnvKeys(): {
  hasApiKey: boolean;
  hasAuthToken: boolean;
  hasBaseUrl: boolean;
} {
  return {
    hasApiKey: !!process.env.ANTHROPIC_API_KEY?.trim(),
    hasAuthToken: !!process.env.ANTHROPIC_AUTH_TOKEN?.trim(),
    hasBaseUrl: !!process.env.ANTHROPIC_BASE_URL?.trim(),
  };
}
