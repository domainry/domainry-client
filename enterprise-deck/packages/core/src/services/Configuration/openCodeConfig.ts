import type { AgentModel, OpenCodeCliConfig } from '../../types/config.js';
import type { AcpExternalAgentConfig } from '../Agent/shared/ExternalAgentTypes.js';
import { inferCliAgentModelIcon } from './cliAgentModelIcon.js';

export const OPENCODE_MODEL_KEY_PREFIX = 'opencode/';
export const OPENCODE_AGENT_ID = 'openCode';
export const OPENCODE_REASONING_LEVELS = [
  { level: 1, label: 'Low' },
  { level: 2, label: 'Medium' },
  { level: 3, label: 'High' },
] as const;
export const OPENCODE_EFFORT_LEVELS = ['low', 'medium', 'high'] as const;

export interface OpenCodeListedModel {
  provider: string;
  modelId: string;
}

export const OPENCODE_DEFAULT_CLI_CONFIG: OpenCodeCliConfig = {
  transport: 'acp',
  command: 'opencode',
  args: ['acp'],
  env: {},
  enabled: false,
  models: {},
};

export function getMergedOpenCodeCliConfig(config?: OpenCodeCliConfig | null): OpenCodeCliConfig {
  return {
    ...OPENCODE_DEFAULT_CLI_CONFIG,
    ...config,
    args: [...(config?.args ?? OPENCODE_DEFAULT_CLI_CONFIG.args)],
    env: {
      ...(OPENCODE_DEFAULT_CLI_CONFIG.env ?? {}),
      ...(config?.env ?? {}),
    },
    models: {
      ...OPENCODE_DEFAULT_CLI_CONFIG.models,
      ...(config?.models ?? {}),
    },
  };
}

export function isOpenCodeModelKey(modelKey?: string): boolean {
  return !!modelKey && modelKey.startsWith(OPENCODE_MODEL_KEY_PREFIX);
}

export function getOpenCodeModelIdFromKey(modelKey?: string): string | null {
  if (!isOpenCodeModelKey(modelKey)) {
    return null;
  }
  const modelId = modelKey!.slice(OPENCODE_MODEL_KEY_PREFIX.length).trim();
  return modelId.length > 0 ? modelId : null;
}

export function isOpenCodeModelSelectionEnabled(
  modelKey: string | undefined,
  config?: OpenCodeCliConfig | null,
): boolean {
  if (!isOpenCodeModelKey(modelKey)) {
    return true;
  }

  const merged = getMergedOpenCodeCliConfig(config);
  const modelId = modelKey!.slice(OPENCODE_MODEL_KEY_PREFIX.length);
  return merged.enabled && (merged.models[modelId] ?? false);
}

export function parseOpenCodeModelsOutput(output: string): OpenCodeListedModel[] {
  return output
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const separatorIndex = line.indexOf('/');
      if (separatorIndex <= 0 || separatorIndex === line.length - 1) {
        return null;
      }
      return {
        provider: line.slice(0, separatorIndex).trim(),
        modelId: line.slice(separatorIndex + 1).trim(),
      };
    })
    .filter((entry): entry is OpenCodeListedModel => entry !== null);
}

export function createOpenCodeAgentModel(model: OpenCodeListedModel): AgentModel {
  const fullId = `${model.provider}/${model.modelId}`;
  const iconSource =
    model.provider === 'opencode' ? model.provider : `${model.provider}/${model.provider}`;
  return {
    key: `${OPENCODE_MODEL_KEY_PREFIX}${fullId}`,
    label: fullId,
    icon: inferCliAgentModelIcon(iconSource, 'opencode'),
    source: 'cli',
    cliAgentDisplayName: 'OpenCode',
    description: `Runs ${fullId} through the local OpenCode CLI.`,
    contextWindow: 'Local',
    costMultiplier: 1,
    tagline: 'Local OpenCode CLI transport',
    creditsDescription: 'Uses your local OpenCode CLI setup',
    enabled: true,
    supportsReasoningEffort: true,
    supportsImages: false,
    reasoningLevels: [...OPENCODE_REASONING_LEVELS],
  };
}

export function createOpenCodeExternalAgentConfig(
  config: OpenCodeCliConfig,
  projectPath: string,
  envOverrides?: Record<string, string>,
): AcpExternalAgentConfig {
  const mergedConfig = getMergedOpenCodeCliConfig(config);
  return {
    id: OPENCODE_AGENT_ID,
    name: 'OpenCode',
    type: 'acp',
    executablePath: mergedConfig.command,
    status: mergedConfig.enabled ? 'available' : 'unconfigured',
    capabilities: [{ name: 'chat', supported: true }],
    config: {
      transport: mergedConfig.transport,
      args: mergedConfig.args,
      env: {
        ...mergedConfig.env,
        ...(envOverrides ?? {}),
      },
      cwd: projectPath,
      normalizer: 'opencode',
    },
  };
}
