import type { AgentModel, PiRpcConfig } from '../../types/config.js';
import type { RpcExternalAgentConfig } from '../Agent/shared/ExternalAgentTypes.js';
import { inferCliAgentModelIcon } from './cliAgentModelIcon.js';

export const PI_MODEL_KEY_PREFIX = 'pi/';
export const PI_AGENT_ID = 'pi';

export interface PiModelSelection {
  provider: string;
  modelId: string;
}

export interface PiListedModel {
  provider: string;
  modelId: string;
  contextWindow?: string;
  maxOutput?: string;
  thinking?: boolean;
  images?: boolean;
}

export const PI_DEFAULT_RPC_CONFIG: PiRpcConfig = {
  transport: 'rpc',
  command: 'pi',
  args: ['--mode', 'rpc', '--no-session'],
  env: {},
  enabled: false,
  models: {},
};

export function getMergedPiRpcConfig(config?: PiRpcConfig | null): PiRpcConfig {
  return {
    ...PI_DEFAULT_RPC_CONFIG,
    ...config,
    args: [...(config?.args ?? PI_DEFAULT_RPC_CONFIG.args)],
    env: {
      ...(PI_DEFAULT_RPC_CONFIG.env ?? {}),
      ...(config?.env ?? {}),
    },
    models: {
      ...PI_DEFAULT_RPC_CONFIG.models,
      ...(config?.models ?? {}),
    },
  };
}

export function isPiModelKey(modelKey?: string): boolean {
  return !!modelKey && modelKey.startsWith(PI_MODEL_KEY_PREFIX);
}

function parsePiBoolean(value: string | undefined): boolean | undefined {
  if (!value) return undefined;
  if (value === 'yes') return true;
  if (value === 'no') return false;
  return undefined;
}

export function parsePiListModelsOutput(output: string): PiListedModel[] {
  const lines = output
    .split(/\r?\n/)
    .map(line => line.trimEnd())
    .filter(line => line.trim().length > 0);

  const headerIndex = lines.findIndex(line => line.trim().startsWith('provider'));
  if (headerIndex === -1) {
    return [];
  }

  return lines
    .slice(headerIndex + 1)
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => line.split(/\s{2,}|\t+/).map(part => part.trim()))
    .filter(parts => parts.length >= 2)
    .map(parts => ({
      provider: parts[0],
      modelId: parts[1],
      contextWindow: parts[2],
      maxOutput: parts[3],
      thinking: parsePiBoolean(parts[4]),
      images: parsePiBoolean(parts[5]),
    }));
}

export function getPiListModelsText(stdout: string, stderr?: string): string {
  const trimmedStdout = stdout.trim();
  if (trimmedStdout) {
    return stdout;
  }

  return stderr ?? '';
}

export const PI_REASONING_LEVELS = [
  { level: 1, label: 'Minimal' },
  { level: 2, label: 'Low' },
  { level: 3, label: 'Medium' },
  { level: 4, label: 'High' },
] as const;

export const PI_EFFORT_LEVELS = ['minimal', 'low', 'medium', 'high'] as const;

export function createPiAgentModel(model: PiListedModel): AgentModel {
  const fullId = `${model.provider}:${model.modelId}`;
  const hasReasoning = model.thinking === true;
  return {
    key: `${PI_MODEL_KEY_PREFIX}${fullId}`,
    label: fullId,
    icon: inferCliAgentModelIcon(fullId, 'pi'),
    source: 'cli',
    cliAgentDisplayName: 'PI',
    description: `Runs ${fullId} through the local PI RPC transport.`,
    contextWindow: model.contextWindow || 'Local',
    costMultiplier: 1,
    tagline: 'Local PI RPC transport',
    creditsDescription: 'Uses your local PI CLI setup',
    enabled: true,
    supportsReasoningEffort: hasReasoning,
    supportsImages: model.images === true,
    ...(hasReasoning ? { reasoningLevels: [...PI_REASONING_LEVELS] } : {}),
  };
}

export function isPiModelSelectionEnabled(
  modelKey: string | undefined,
  config?: PiRpcConfig | null,
): boolean {
  if (!isPiModelKey(modelKey)) {
    return true;
  }

  const merged = getMergedPiRpcConfig(config);
  const modelId = modelKey!.slice(PI_MODEL_KEY_PREFIX.length);
  return merged.enabled && (merged.models[modelId] ?? false);
}

export function getPiModelSelectionFromModelKey(modelKey?: string): PiModelSelection | null {
  if (!isPiModelKey(modelKey)) {
    return null;
  }

  const selection = modelKey!.slice(PI_MODEL_KEY_PREFIX.length).trim();
  const separatorIndex = selection.indexOf(':');
  if (separatorIndex <= 0 || separatorIndex === selection.length - 1) {
    return null;
  }

  const provider = selection.slice(0, separatorIndex).trim();
  const modelId = selection.slice(separatorIndex + 1).trim();
  if (!provider || !modelId) {
    return null;
  }

  return {
    provider,
    modelId,
  };
}

export function createPiExternalAgentConfig(
  config: PiRpcConfig,
  selection: PiModelSelection | null,
  projectPath: string,
  envOverrides?: Record<string, string>,
): RpcExternalAgentConfig {
  const mergedConfig = getMergedPiRpcConfig(config);
  const args = [...mergedConfig.args];
  if (selection?.provider) {
    args.push('--provider', selection.provider);
  }
  if (selection?.modelId) {
    args.push('--model', selection.modelId);
  }

  return {
    id: PI_AGENT_ID,
    name: 'PI',
    type: 'rpc',
    executablePath: mergedConfig.command,
    status: mergedConfig.enabled ? 'available' : 'unconfigured',
    capabilities: [{ name: 'chat', supported: true }],
    config: {
      args,
      env: {
        ...mergedConfig.env,
        ...(envOverrides ?? {}),
      },
      cwd: projectPath,
      provider: selection?.provider,
      modelId: selection?.modelId,
    },
  };
}
