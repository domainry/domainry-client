import { z } from 'zod';

export const userModelPreferenceSchema = z.object({
  key: z.string(),
  enabled: z.boolean(),
  // @deprecated - This field is no longer used. Kept for backward compatibility with old config files.
  reasoningLevels: z.array(z.number()).optional(),
});

export const userAgentModelsConfigSchema = z.array(userModelPreferenceSchema);
export const cliAgentModelsSchema = z.record(z.string(), z.boolean());

export const byokProviderTypeSchema = z.enum(['openai', 'openrouter', 'anthropic']);
export const claudeCodeProviderSchema = z.enum([
  'anthropic',
  'anthropicCompatible',
  'openrouter',
  'deepseek',
  'glmCn',
  'glmGlobal',
  'kimi',
  'moonshot',
  'minimaxCn',
  'minimaxGlobal',
  'volcengine',
  'xiaomiMimo',
  'xiaomiMimoTokenPlan',
  'bailian',
  'bedrock',
  'vertex',
  'ollama',
  'liteLlm',
]);
export const claudeCodeAuthModeSchema = z.enum(['api-key', 'auth-token', 'env-only']);
export const claudeCodeCredentialSourceSchema = z.enum(['auto', 'secretVault', 'environment']);
export const claudeCodeProviderConfigSchema = z.object({
  authMode: claudeCodeAuthModeSchema.optional(),
  credentialSource: claudeCodeCredentialSourceSchema.optional(),
  baseUrl: z.string().optional(),
  envOverrides: z.record(z.string(), z.string()).optional(),
  modelNames: z.array(z.string()).optional(),
  roleModels: z
    .object({
      default: z.string().optional(),
      sonnet: z.string().optional(),
      opus: z.string().optional(),
      haiku: z.string().optional(),
      subagent: z.string().optional(),
    })
    .optional(),
});

export const byokProviderModelSchema = z.object({
  reasoningFormat: z.literal('ollama').optional(),
  key: z.string(),
  modelId: z.string(),
  label: z.string().optional(),
  displayName: z.string().optional(),
  icon: z.string().optional(),
  canonicalSlug: z.string().optional(),
  huggingFaceId: z.string().optional(),
  isBasicAdaptation: z.boolean().optional(),
  enabled: z.boolean(),
  status: z.enum(['valid', 'invalid', 'unknown']).optional(),
  // Capability metadata captured at search time (e.g. OpenRouter
  // supported_parameters); catalog data takes precedence when present.
  rawContextWindow: z.number().optional(),
  theoreticalContextWindow: z.number().optional(),
  configuredContextWindow: z.number().optional(),
  maxInputTokens: z.number().optional(),
  defaultMaxOutputTokens: z.number().optional(),
  compressionThresholdRatio: z.number().min(0.7).max(0.9).optional(),
  compressionOutputTokens: z.number().positive().optional(),
  allowThinking: z.boolean().optional(),
  isMultimodal: z.boolean().optional(),
  availableThinkLevel: z.array(z.number()).optional(),
  reasoningLevels: z.array(z.object({ level: z.number(), label: z.string() })).optional(),
  defaultReasoningLevel: z.number().optional(),
  effortLevels: z.array(z.object({ level: z.number(), label: z.string() })).optional(),
  defaultEffortLevel: z.number().optional(),
  supportsAdaptiveThinking: z.boolean().optional(),
  defaultThinkingEnabled: z.boolean().optional(),
  capabilitySources: z
    .object({
      contextWindow: z
        .enum(['provider-api', 'config-model-list', 'static-exact', 'static-family', 'default'])
        .optional(),
      maxInputTokens: z
        .enum(['provider-api', 'config-model-list', 'static-exact', 'static-family', 'default'])
        .optional(),
      maxOutputTokens: z
        .enum(['provider-api', 'config-model-list', 'static-exact', 'static-family', 'default'])
        .optional(),
      supportsThinking: z
        .enum(['provider-api', 'config-model-list', 'static-exact', 'static-family', 'default'])
        .optional(),
      reasoningLevels: z
        .enum(['provider-api', 'config-model-list', 'static-exact', 'static-family', 'default'])
        .optional(),
    })
    .optional(),
});

export const byokProviderSchema = z.object({
  id: z.string(),
  secretScope: z.string().nullable().optional(),
  type: byokProviderTypeSchema,
  name: z.string().optional(),
  autoDiscoverModels: z.boolean().optional(),
  baseUrl: z.string().optional(),
  enabled: z.boolean(),
  addedAt: z.number(),
  lastVerifiedAt: z.number().optional(),
  status: z.enum(['valid', 'invalid', 'unknown']).optional(),
  models: z.array(byokProviderModelSchema),
});

export const claudeCodeCliSchema = z.object({
  transport: z.union([z.literal('agentSdk'), z.literal('acp')]).default('agentSdk'),
  command: z.string().default('claude'),
  args: z.array(z.string()).default([]),
  env: z.record(z.string(), z.string()).optional(),
  provider: claudeCodeProviderSchema.optional(),
  authMode: claudeCodeAuthModeSchema.optional(),
  activeProviders: z.array(claudeCodeProviderSchema).optional(),
  providerConfigs: z.record(claudeCodeProviderSchema, claudeCodeProviderConfigSchema).optional(),
  enabled: z.boolean().default(false),
  models: cliAgentModelsSchema,
});

export const piRpcSchema = z.object({
  transport: z.literal('rpc'),
  command: z.string(),
  args: z.array(z.string()),
  env: z.record(z.string(), z.string()).optional(),
  enabled: z.boolean(),
  models: cliAgentModelsSchema,
});

export const codexCliSchema = z.object({
  transport: z.literal('appServer'),
  command: z.string(),
  env: z.record(z.string(), z.string()).optional(),
  enabled: z.boolean(),
  models: cliAgentModelsSchema,
});

export const openCodeCliSchema = z.object({
  transport: z.literal('acp'),
  command: z.string(),
  args: z.array(z.string()),
  env: z.record(z.string(), z.string()).optional(),
  enabled: z.boolean(),
  models: cliAgentModelsSchema,
});

export const cliAgentsSchema = z.object({
  codex: codexCliSchema.optional(),
  claudeCode: claudeCodeCliSchema.optional(),
  pi: piRpcSchema.optional(),
  openCode: openCodeCliSchema.optional(),
});

export const managerRoutingOverrideEntrySchema = z.object({
  model: z.string(),
  thinkLevel: z.number(),
});

export const managerRoutingOverridesSchema = z
  .object({
    'luna-l2-simple': managerRoutingOverrideEntrySchema.optional(),
    'sonnet-l1-quick': managerRoutingOverrideEntrySchema.optional(),
    'sonnet-l2-standard': managerRoutingOverrideEntrySchema.optional(),
    'opus-l3-complex': managerRoutingOverrideEntrySchema.optional(),
    'codex-l2-fastbuild': managerRoutingOverrideEntrySchema.optional(),
    'gpt-l3-plan': managerRoutingOverrideEntrySchema.optional(),
    'gemini-l2-context': managerRoutingOverrideEntrySchema.optional(),
  })
  .partial();

export const managerModelsSchema = z.object({
  primaryModel: z.string(),
  managerAllowedModels: z.array(z.string()),
  workerAllowedModels: z.array(z.string()),
  workerMode: z.enum(['manual', 'auto']).optional(),
  routingOverrides: managerRoutingOverridesSchema.optional(),
});

export const customPresetSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.literal('custom'),
  agentModel: z.string(),
  planModel: z.string(),
  multiModelEnabled: z.boolean().optional(),
});

export const customPresetsSchema = z.array(customPresetSchema);

export const terminalConfigSchema = z.object({
  fontSize: z.number(),
  fontFamily: z.string(),
  cursorStyle: z.enum(['block', 'underline', 'bar']),
  cursorBlink: z.boolean(),
  lineHeight: z.number(),
  cursorWidth: z.number(),
  letterSpacing: z.number(),
});

export const editorThemeSchema = z.enum([
  'verdent',
  'verdent+',
  'pierre',
  'github',
  'everforest',
  'gruvbox',
  'material',
  'andromeeda',
  'aurora-x',
  'ayu-dark',
  'catppuccin-frappe',
  'catppuccin-latte',
  'catppuccin-macchiato',
  'catppuccin-mocha',
  'dark-plus',
  'dracula',
  'dracula-soft',
  'everforest-dark',
  'everforest-light',
  'github-dark',
  'github-dark-default',
  'github-dark-dimmed',
  'github-dark-high-contrast',
  'github-light',
  'github-light-default',
  'github-light-high-contrast',
  'gruvbox-dark-hard',
  'gruvbox-dark-medium',
  'gruvbox-dark-soft',
  'gruvbox-light-hard',
  'gruvbox-light-medium',
  'gruvbox-light-soft',
  'houston',
  'kanagawa-dragon',
  'kanagawa-lotus',
  'kanagawa-wave',
  'laserwave',
  'light-plus',
  'material-theme',
  'material-theme-darker',
  'material-theme-lighter',
  'material-theme-ocean',
  'material-theme-palenight',
  'min-dark',
  'min-light',
  'monokai',
  'night-owl',
  'nord',
  'one-dark-pro',
  'one-light',
  'plastic',
  'poimandres',
  'red',
  'rose-pine',
  'rose-pine-dawn',
  'rose-pine-moon',
  'slack-dark',
  'slack-ochin',
  'snazzy-light',
  'solarized-dark',
  'solarized-light',
  'synthwave-84',
  'tokyo-night',
  'vesper',
  'vitesse-black',
  'vitesse-dark',
  'vitesse-light',
]);

export type EditorTheme = z.infer<typeof editorThemeSchema>;

export const editorConfigSchema = z.object({
  fontSize: z.number(),
  tabSize: z.number(),
  theme: editorThemeSchema.optional(),
  autoSave: z.boolean(),
  autoSaveDelay: z.number(),
  showMinimap: z.boolean(),
  showLineNumbers: z.boolean(),
  wordWrap: z.boolean(),
  formatOnPaste: z.boolean(),
  formatOnType: z.boolean(),
  renderWhitespace: z.enum(['none', 'boundary', 'selection', 'trailing', 'all']),
  smoothScrolling: z.boolean(),
  mouseWheelZoom: z.boolean(),
  stickyScroll: z.boolean(),
  bracketPairColorization: z.boolean(),
  folding: z.boolean(),
  renderLineHighlight: z.enum(['none', 'gutter', 'line', 'all']),
  cursorBlinking: z.enum(['blink', 'smooth', 'phase', 'expand', 'solid']),
  cursorStyle: z.enum(['line', 'block', 'underline']),
  highlightActiveIndentGuide: z.boolean(),
  lineBlame: z.boolean(),
  dirtyDiff: z.boolean(),
});

export const diffConfigSchema = z.object({
  viewMode: z.enum(['side-by-side', 'inline']),
  fontSize: z.number(),
  showLineNumbers: z.boolean(),
  showMinimap: z.boolean(),
  wordWrap: z.boolean(),
  renderWhitespace: z.enum(['none', 'boundary', 'selection', 'trailing', 'all']),
  ignoreTrimWhitespace: z.boolean(),
  hideUnchangedRegions: z.boolean(),
  smoothScrolling: z.boolean(),
  mouseWheelZoom: z.boolean(),
  stickyScroll: z.boolean(),
  bracketPairColorization: z.boolean(),
});

export const abParamsSchema = z.record(z.string(), z.union([z.boolean(), z.string(), z.number()]));

export const remoteAbParamItemSchema = z.object({
  value: z.union([z.boolean(), z.string(), z.number()]),
  desc: z.string().optional(),
  type: z.enum(['boolean', 'string', 'number']).optional(),
});

export const remoteAbParamsSchema = z.record(z.string(), remoteAbParamItemSchema);

export const storageConfigSchema = z
  .object({
    customDbDir: z.string().optional(),
    customLogDir: z.string().optional(),
    customLogsDir: z.string().optional(),
    customVerdentDir: z.string().optional(),
    customWorkspaceDir: z.string().optional(),
  })
  .strict();

export const userContextSchema = z
  .object({
    type: z.enum(['personal', 'team']),
    teamId: z.string().optional(),
    teamName: z.string().optional(),
  })
  .strict();

export const storageByChannelSchema = z
  .object({
    alpha: storageConfigSchema.optional(),
    beta: storageConfigSchema.optional(),
    dev: storageConfigSchema.optional(),
  })
  .strict();

export const internalConfigSchema = z
  .object({
    llmProxy: z.string().optional(),
    debugMode: z.boolean().optional(),
    rawTab: z.boolean().optional(),
    stage: z.enum(['prod', 'fenji', 'dev']).optional(),
    storage: storageConfigSchema.optional(),
    storageByChannel: storageByChannelSchema.optional(),
    // Enable external DB feature - auto-enabled for internal users on non-prod channels
    enableExternalDb: z.boolean().optional(),
    // Enable manager task flow UI in the right panel
    enableTaskFlow: z.boolean().optional(),
    // Enable beta CLI agents (PI, OpenCode) scanning — off by default
    enableBetaCliAgents: z.boolean().optional(),
    // Show Desktop Cloud projects and publishing surfaces. All users are enabled by default;
    // an explicit false disables the feature.
    // Allow selecting any model as manager model instead of only the fixed default
    unlockManagerModelSelection: z.boolean().optional(),
    // Enable internal verdent-manager CLI subcommands (e.g. task hook) — off by default
    managerInternalCmd: z.boolean().optional(),
    // Deprecated and ignored. Kept only so existing local config files continue to parse.
    runningMessageMode: z.enum(['queue', 'steer']).optional(),
    // Memory Enhancement AB level: 1=conservative (prod default), 2=moderate, 3=strongest (non-prod default)
    memoryEnhancementLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    // Cache-safe-fork compression strategy. Auto-enabled for internal users at
    // startup (explicit false wins); consumers require an explicit `true`.
    enableCacheSafeForkCompression: z.boolean().optional(),
    // Deprecated and ignored. Kept so existing strict-schema configs continue to load.
    enableAutoModelOption: z.boolean().optional(),
    // Deprecated and ignored. Kept only so existing local config files continue
    // to parse under the strict schema.
    enableAgentAutoRouting: z.boolean().optional(),
    agentAutoRoutingMode: z.enum(['off', 'lite', 'balance', 'performance']).optional(),
  })
  .strict();

export const appConfigSchema = z
  .object({
    agent_toolset_mode: z.string().optional(),
    permission_tier: z.enum(['yolo', 'balanced', 'supervised']).optional(),
    ab_params: abParamsSchema.optional(),
    ab_params_overrides: abParamsSchema.optional(),
    theme: z.enum(['light', 'dark', 'system']),
    locale: z.string().optional(),
    useFullShellEnvironment: z.boolean(),
    updateMode: z.enum(['auto', 'startup', 'manual']).optional(),
    keepAppActiveEnabled: z.boolean().optional(),
    // User-facing toggle for automatic memory processing (per-turn summaries plus scheduled builtins).
    // Default off. When false, both paths are skipped (no memory LLM call or credit spend).
    // Top-level (not `internal`) because non-internal users must be able to persist it.
    memoryOptimizationEnabled: z.boolean().optional(),
    autoGenerateDiffLens: z.boolean().optional(),
    autoGenerateCodeReview: z.boolean().optional(),
    codeReviewModel: z.string().optional(),
    codeReviewThinkLevel: z.number().optional(),
    agentModels: userAgentModelsConfigSchema.optional(),
    agentModelPreferencesResetVersion: z.number().int().nonnegative().optional(),
    cliAgents: cliAgentsSchema.optional(),
    managerModels: managerModelsSchema.optional(),
    byokProviders: z.array(byokProviderSchema).optional(),
    modelServerDefaultsInitialized: z.boolean().optional(),
    customPresets: customPresetsSchema.optional(),
    systemPresetMultiModel: z.record(z.string(), z.boolean()).optional(),
    notificationInAppEnabled: z.boolean().optional(),
    notificationSystemEnabled: z.boolean().optional(),
    debugSubagentEnable: z.boolean().optional(),
    smartSuggestionsEnabled: z.boolean().optional(),
    /** Global setting: enable automatic code indexing for all projects */
    autoIndexing: z.boolean().optional(),
    internal: internalConfigSchema.optional(),
    storage: storageConfigSchema.optional(),
    terminal: terminalConfigSchema,
    editor: editorConfigSchema,
    diff: diffConfigSchema,
    deletedBuiltinSkills: z.array(z.string()).optional(),
    reviewAgents: z
      .object({
        userModels: z.array(z.string()),
        multiModel: z.boolean(),
        useDefault: z.boolean().optional(),
      })
      .optional(),
    agentPanelPosition: z.enum(['agentLeft', 'agentRight']).optional(),
    localProfileId: z.string().regex(/^(?:[0-9]+|local-[0-9a-f-]+)$/).optional(),
  })
  .strict();
