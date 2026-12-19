import { z } from 'zod';
import { appConfigSchema, remoteAbParamsSchema } from '../services/Configuration/configSchema.js';

export type AgentModelIcon =
  | 'claude'
  | 'openai'
  | 'codex'
  | 'opencode'
  | 'pi'
  | 'gemini'
  | 'kimi'
  | 'zai'
  | 'minimax'
  | 'anthropic'
  | 'openrouter'
  | 'deepseek'
  | 'qwen'
  | 'claudecode'
  | 'default';

/**
 * 应用中所有模型的统一描述
 */
export interface AgentModel {
  /** 模型唯一标识，如 `"claude-opus-4-6"` 或 `"byok:provider:model-id"` */
  key: string;
  /** UI 上展示的模型名称 */
  label: string;
  /** 模型图标 key，用于解析对应的视觉徽标 */
  icon: AgentModelIcon;
  /** 模型能力的详细描述（可选） */
  description?: string;
  /** 上下文窗口大小，如 `"200K"`、`"1M"` */
  contextWindow?: string;
  /** Model architecture limit reported by the server, in tokens. */
  theoreticalContextWindow?: number;
  /** Explicit server configuration, not an observed runtime allocation. */
  configuredContextWindow?: number;
  defaultMaxOutputTokens?: number;
  /** Full history compression trigger as a ratio of the effective input window. */
  compressionThresholdRatio?: number;
  /** 相对费用权重，用于 credits 计算（1 = 基准） */
  costMultiplier: number;
  /** fast mode 下的相对费用权重（1 = 基准） */
  fastModeCostMultiplier?: number;
  /** 模型名称下方的简短标语 */
  tagline: string;
  /** credits 消耗提示，如 `"About 140 model requests/100 credits"` */
  creditsDescription: string;
  /** 是否可选省略时默认为 `true` */
  enabled?: boolean;
  /** 是否支持调节 reasoning effort / thinking level */
  supportsReasoningEffort?: boolean;
  /** 可选的上下文窗口候选列表 */
  contextWindows?: Array<{ display: string; tokens: number }>;
  /** 是否支持 fast mode */
  supportsFastMode?: boolean;
  /** 是否支持 adaptive thinking */
  supportsAdaptiveThinking?: boolean;
  /** 未保存用户偏好时是否默认启用 thinking */
  defaultThinkingEnabled?: boolean;
  /** 是否支持图片输入 */
  supportsImages?: boolean;
  /** 可选的 reasoning effort 档位列表 */
  reasoningLevels?: Array<{ level: number; label: string; hideLabel?: boolean }>;
  /** 选中该模型时默认预选的 reasoning level 索引 */
  defaultReasoningLevel?: number;
  /** 可选的 effort 档位列表 */
  effortLevels?: Array<{ level: number; label: string }>;
  /** effort selector 默认档位 */
  defaultEffortLevel?: number;
  /** 标记为 beta / 实验性模型 */
  beta?: boolean;
  /** 为 `true` 时，reasoning effort 由后端自动决定 */
  autoReasoningEffort?: boolean;
  /**
   * 模型来源
   * - `'builtin'` – 应用内置
   * - `'byok'` – 用户通过 BYOK 配置添加
   * - `'cli'` – 俗称 BYOA，从外部 CLI agent（Codex、PI、ClaudeCode、OpenCode）发现的模型
   */
  source?: 'builtin' | 'byok' | 'cli';
  /** 提供该模型的 CLI agent 简称（如 `"Codex"`、`"PI"`） */
  cliAgentDisplayName?: string;
  /** 供应商名称（如 `"OpenRouter"`、`"Ollama"`） */
  providerLabel?: string;
  /** 团队 API 配置来源，用于在模型选择器中展示团队归属 */
  teamApiKeySource?: {
    teamId: string;
    teamName: string;
    configName?: string;
  };
  /** 当 {@link isCustom} 为 `true` 时的 BYOK provider 类型 */
  providerType?: ByokProviderType;
  /** 该模型所属的 BYOK provider 配置 ID */
  providerConfigId?: string;
  /** 用户通过 BYOK 添加的模型为 `true` */
  isCustom?: boolean;
  /** `true` when the BYOK model only has basic platform adaptation. */
  isBasicAdaptation?: boolean;
  /** provider 凭证的校验状态 */
  status?: 'valid' | 'invalid' | 'unknown';
  /** 为 `true` 时表示这是标准模型的 eco mode 变体 */
  isEcoModel?: boolean;
  /** 为 `true` 时表示该模型不计入额度限制（展示 Free 标签） */
  isLimitFree?: boolean;
}

export type ByokProviderType = 'openai' | 'openrouter' | 'anthropic';
export type ClaudeCodeProviderId =
  | 'anthropic'
  | 'anthropicCompatible'
  | 'openrouter'
  | 'deepseek'
  | 'glmCn'
  | 'glmGlobal'
  | 'kimi'
  | 'moonshot'
  | 'minimaxCn'
  | 'minimaxGlobal'
  | 'volcengine'
  | 'xiaomiMimo'
  | 'xiaomiMimoTokenPlan'
  | 'bailian'
  | 'bedrock'
  | 'vertex'
  | 'ollama'
  | 'liteLlm';
export type ClaudeCodeAuthMode = 'api-key' | 'auth-token' | 'env-only';
export type ClaudeCodeCredentialSource = 'auto' | 'secretVault' | 'environment';
export type CliAgentModelPreferences = Record<string, boolean>;
export type CliAgentId = 'codex' | 'claudeCode' | 'pi' | 'openCode';

export interface ClaudeCodeProviderConfig {
  authMode?: ClaudeCodeAuthMode;
  credentialSource?: ClaudeCodeCredentialSource;
  baseUrl?: string;
  envOverrides?: Record<string, string>;
  modelNames?: string[];
  roleModels?: {
    default?: string;
    sonnet?: string;
    opus?: string;
    haiku?: string;
    subagent?: string;
  };
}

export interface ManagerRoutingOverrideEntry {
  model: string;
  thinkLevel: number;
}

export type ManagerRoutingOverrides = Partial<
  Record<
    | 'luna-l2-simple'
    | 'sonnet-l1-quick'
    | 'sonnet-l2-standard'
    | 'opus-l3-complex'
    | 'codex-l2-fastbuild'
    | 'gpt-l3-plan'
    | 'gemini-l2-context',
    ManagerRoutingOverrideEntry
  >
>;

export interface ManagerModelsConfig {
  primaryModel: string;
  managerAllowedModels: string[];
  workerAllowedModels: string[];
  workerMode?: 'manual' | 'auto';
  /**
   * Optional per-key overrides for the 7-tier model routing map used by the
   * manager-mode dispatch predictor. Only keys present here are overridden;
   * unspecified keys keep their default mapping.
   */
  routingOverrides?: ManagerRoutingOverrides;
}

export interface CodexCliConfig {
  transport: 'appServer';
  command: string;
  env?: Record<string, string>;
  enabled: boolean;
  models: CliAgentModelPreferences;
}

export interface ClaudeCodeCliConfig {
  transport: 'agentSdk' | 'acp';
  command: string;
  args: string[];
  env?: Record<string, string>;
  provider?: ClaudeCodeProviderId;
  authMode?: ClaudeCodeAuthMode;
  activeProviders?: ClaudeCodeProviderId[];
  providerConfigs?: Partial<Record<ClaudeCodeProviderId, ClaudeCodeProviderConfig>>;
  enabled: boolean;
  models: CliAgentModelPreferences;
}

export type ClaudeCodeConnectionTestStatus = 'idle' | 'success' | 'error';

export interface ClaudeCodeAuthStatus {
  providerId?: ClaudeCodeProviderId;
  hasApiKey: boolean;
  storedInSecretVault: boolean;
  processEnvKeyDetected: boolean;
  credentialSource?: ClaudeCodeCredentialSource;
  lastTestStatus: ClaudeCodeConnectionTestStatus;
  lastTestError?: string;
}

export interface ClaudeCodeConnectionTestInput
  extends Pick<
    ClaudeCodeCliConfig,
    'transport' | 'command' | 'args' | 'env' | 'provider' | 'providerConfigs' | 'enabled' | 'models'
  > {
  apiKey?: string;
}

export interface PiRpcConfig {
  transport: 'rpc';
  command: string;
  args: string[];
  env?: Record<string, string>;
  enabled: boolean;
  models: CliAgentModelPreferences;
}

export interface OpenCodeCliConfig {
  transport: 'acp';
  command: string;
  args: string[];
  env?: Record<string, string>;
  enabled: boolean;
  models: CliAgentModelPreferences;
}

export interface CliAgentsConfig {
  codex?: CodexCliConfig;
  claudeCode?: ClaudeCodeCliConfig;
  pi?: PiRpcConfig;
  openCode?: OpenCodeCliConfig;
}

export type CodexCliConfigPatch = Partial<CodexCliConfig>;
export type ClaudeCodeCliConfigPatch = Partial<ClaudeCodeCliConfig>;
export type PiRpcConfigPatch = Partial<PiRpcConfig>;
export type OpenCodeCliConfigPatch = Partial<OpenCodeCliConfig>;

export type CliAgentsConfigPatch = {
  codex?: CodexCliConfigPatch | null;
  claudeCode?: ClaudeCodeCliConfigPatch | null;
  pi?: PiRpcConfigPatch | null;
  openCode?: OpenCodeCliConfigPatch | null;
};

export interface AvailableCliAgent {
  id: CliAgentId;
  label: string;
  description: string;
  icon: AgentModelIcon;
}

export interface ByokCatalogModel {
  reasoningFormat?: 'ollama';
  modelId: string;
  label: string;
  icon: AgentModelIcon;
  canonicalSlug?: string;
  huggingFaceId?: string;
  externalIds?: Partial<
    Record<
      ByokProviderType,
      {
        modelIds?: string[];
        canonicalSlugs?: string[];
        huggingFaceIds?: string[];
      }
    >
  >;
  isCustom?: boolean;
  isBasicAdaptation?: boolean;
  contextWindow?: string;
  contextWindows?: Array<{ display: string; tokens: number }>;
  description?: string;
  enabledByDefault?: boolean;
  rawContextWindow?: number;
  theoreticalContextWindow?: number;
  configuredContextWindow?: number;
  maxInputTokens?: number;
  defaultMaxOutputTokens?: number;
  /** Full history compression trigger, constrained to 0.7-0.9. */
  compressionThresholdRatio?: number;
  compressionOutputTokens?: number;
  allowThinking?: boolean;
  availableThinkLevel?: number[];
  reasoningLevels?: Array<{ level: number; label: string }>;
  defaultReasoningLevel?: number;
  effortLevels?: Array<{ level: number; label: string }>;
  defaultEffortLevel?: number;
  supportsAdaptiveThinking?: boolean;
  defaultThinkingEnabled?: boolean;
  isMultimodal?: boolean;
  capabilitySources?: ByokCapabilitySources;
}

export type ByokCapabilitySource =
  | 'provider-api'
  | 'config-model-list'
  | 'static-exact'
  | 'static-family'
  | 'default';

export interface ByokCapabilitySources {
  contextWindow?: ByokCapabilitySource;
  maxInputTokens?: ByokCapabilitySource;
  maxOutputTokens?: ByokCapabilitySource;
  supportsThinking?: ByokCapabilitySource;
  reasoningLevels?: ByokCapabilitySource;
}

export interface ByokProviderCatalogEntry {
  type: ByokProviderType;
  label: string;
  icon: AgentModelIcon;
  getApiKeyUrl?: string;
  apiKeyLabel?: string;
  baseUrlLabel?: string;
  defaultBaseUrl?: string;
  baseUrlOptions?: string[];
  models: ByokCatalogModel[];
}

export interface ByokCatalogState {
  hasByok: boolean;
  providers: ByokProviderCatalogEntry[];
}

export interface ByokProviderModelConfig extends ByokCatalogModel {
  key: string;
  enabled: boolean;
  displayName?: string;
  status?: 'valid' | 'invalid' | 'unknown';
}

export interface ByokProviderConfig {
  id: string;
  secretScope?: string | null;
  type: ByokProviderType;
  name?: string;
  autoDiscoverModels?: boolean;
  displayName: string;
  icon: AgentModelIcon;
  baseUrl?: string;
  enabled: boolean;
  addedAt: number;
  lastVerifiedAt?: number;
  status?: 'valid' | 'invalid' | 'unknown';
  models: ByokProviderModelConfig[];
}

export interface ByokSaveProviderInput {
  id?: string;
  type: ByokProviderType;
  name?: string;
  autoDiscoverModels?: boolean;
  apiKey: string;
  modelIds: string[];
  models?: ByokCatalogModel[];
  baseUrl?: string;
  enabled?: boolean;
}

export interface TeamApiKeyStateConfig {
  teamId: string;
  teamName?: string;
  configId?: string;
  configName?: string;
  providerId?: string;
  /** BYOK API protocol format persisted with the team configuration. */
  protocol?: string;
  providerLabel?: string;
  baseUrl?: string;
  enabled: boolean;
  enabledModelIds: string[];
}

export interface UserModelPreference {
  key: string;
  enabled: boolean;
  /** @deprecated This field is no longer used. Kept for backward compatibility with old config files. */
  reasoningLevels?: number[];
}

export type UserAgentModelsConfig = UserModelPreference[];

export type AppConfig = z.infer<typeof appConfigSchema>;

export type AppConfigPatch = Omit<
  Partial<AppConfig>,
  'cliAgents' | 'managerModels' | 'internal'
> & {
  cliAgents?: CliAgentsConfigPatch;
  managerModels?: Partial<ManagerModelsConfig>;
  internal?: Partial<NonNullable<AppConfig['internal']>>;
};

export type RemoteAbParams = z.infer<typeof remoteAbParamsSchema>;
