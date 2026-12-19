import type { AgentModel, CodexCliConfig } from '../../types/config.js';
import type { CodexListedModel } from '../Agent/appServer/CodexAppServerAdapter.js';
import type { AppServerExternalAgentConfig } from '../Agent/shared/ExternalAgentTypes.js';

export const CODEX_MODEL_KEY_PREFIX = 'codex/';
export const CODEX_MIN_SUPPORTED_VERSION = '0.80.0';

export interface CodexListedAgentModel {
  modelId: string;
  displayName?: string;
  hidden?: boolean;
  isDefault?: boolean;
  supportedReasoningEfforts?: string[];
  defaultReasoningEffort?: string;
  inputModalities?: string[];
}

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
}

export const CODEX_DEFAULT_CLI_CONFIG: CodexCliConfig = {
  transport: 'appServer',
  command: 'codex',
  env: {},
  enabled: false,
  models: {},
};

export function getMergedCodexCliConfig(config?: CodexCliConfig | null): CodexCliConfig {
  return {
    ...CODEX_DEFAULT_CLI_CONFIG,
    ...config,
    env: {
      ...(CODEX_DEFAULT_CLI_CONFIG.env ?? {}),
      ...(config?.env ?? {}),
    },
    models: {
      ...CODEX_DEFAULT_CLI_CONFIG.models,
      ...(config?.models ?? {}),
    },
  };
}

export function extractCodexCliVersion(versionOutput: string): string | null {
  const match = versionOutput.match(/\b(\d+\.\d+\.\d+)\b/);
  return match?.[1] ?? null;
}

function parseSemver(version: string): ParsedSemver | null {
  const match = version.match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) {
    return null;
  }

  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

function compareSemver(left: ParsedSemver, right: ParsedSemver): number {
  if (left.major !== right.major) {
    return left.major - right.major;
  }
  if (left.minor !== right.minor) {
    return left.minor - right.minor;
  }
  return left.patch - right.patch;
}

export function getCodexCliVersionRequirementError(versionOutput: string): string | null {
  const detectedVersion = extractCodexCliVersion(versionOutput);
  if (!detectedVersion) {
    const output = versionOutput.trim() || '<empty output>';
    return `Unable to determine Codex CLI version from "--version" output: ${output}. Verdent requires codex-cli ${CODEX_MIN_SUPPORTED_VERSION} or newer for app-server transport.`;
  }

  const parsedDetectedVersion = parseSemver(detectedVersion);
  const parsedMinimumVersion = parseSemver(CODEX_MIN_SUPPORTED_VERSION);
  if (!parsedDetectedVersion || !parsedMinimumVersion) {
    return `Unable to validate Codex CLI version ${detectedVersion}. Verdent requires codex-cli ${CODEX_MIN_SUPPORTED_VERSION} or newer for app-server transport.`;
  }

  if (compareSemver(parsedDetectedVersion, parsedMinimumVersion) < 0) {
    return `Unsupported Codex CLI version ${detectedVersion}. Verdent requires codex-cli ${CODEX_MIN_SUPPORTED_VERSION} or newer for app-server transport.`;
  }

  return null;
}

export function normalizeCodexListedModel(model: CodexListedModel): CodexListedAgentModel | null {
  const modelId =
    typeof model.model === 'string' && model.model.trim().length > 0
      ? model.model.trim()
      : typeof model.id === 'string' && model.id.trim().length > 0
        ? model.id.trim()
        : '';
  if (!modelId) {
    return null;
  }

  const displayName =
    typeof model.displayName === 'string' && model.displayName.trim().length > 0
      ? normalizeCodexModelDisplayName(model.displayName.trim())
      : undefined;

  const result: CodexListedAgentModel = {
    modelId,
    displayName,
    hidden: model.hidden === true,
    isDefault: model.isDefault === true,
  };

  const efforts = model.supportedReasoningEfforts;
  if (Array.isArray(efforts) && efforts.length > 0) {
    result.supportedReasoningEfforts = efforts.map(e => e.reasoningEffort);
    if (typeof model.defaultReasoningEffort === 'string') {
      result.defaultReasoningEffort = model.defaultReasoningEffort;
    }
  }

  if (Array.isArray(model.inputModalities) && model.inputModalities.length > 0) {
    result.inputModalities = model.inputModalities;
  }

  return result;
}

function normalizeCodexModelDisplayNameSegment(segment: string): string {
  if (!segment) {
    return segment;
  }

  if (segment.toLowerCase() === 'gpt') {
    return 'GPT';
  }

  if (/^\d+(\.\d+)*$/.test(segment)) {
    return segment;
  }

  if (/^[a-z]+$/i.test(segment)) {
    const lower = segment.toLowerCase();
    return `${lower[0].toUpperCase()}${lower.slice(1)}`;
  }

  return segment;
}

function normalizeCodexModelDisplayName(label: string): string {
  return label
    .split('-')
    .map(segment => normalizeCodexModelDisplayNameSegment(segment.trim()))
    .join('-');
}

export function buildDetectedCodexModelPreferences(
  models: CodexListedAgentModel[],
  options?: {
    existingDetectedModels?: Record<string, boolean>;
    userConfiguredModels?: Record<string, boolean>;
  },
): Record<string, boolean> {
  const existingDetectedModels = options?.existingDetectedModels ?? {};
  const userConfiguredModels = options?.userConfiguredModels ?? {};
  const hasExistingDetectedModels = Object.keys(existingDetectedModels).length > 0;
  const hasUserConfiguredModels = Object.keys(userConfiguredModels).length > 0;
  const shouldAutoEnableDefault = !hasExistingDetectedModels && !hasUserConfiguredModels;

  return Object.fromEntries(
    models.map(model => [
      model.modelId,
      existingDetectedModels[model.modelId] ??
        (shouldAutoEnableDefault && model.isDefault === true),
    ]),
  );
}

export function createCodexAgentModel(model: CodexListedAgentModel): AgentModel {
  const label = normalizeCodexModelDisplayName(model.displayName ?? model.modelId);
  const hasReasoning =
    Array.isArray(model.supportedReasoningEfforts) && model.supportedReasoningEfforts.length > 0;
  const supportsImages = Array.isArray(model.inputModalities)
    ? model.inputModalities.includes('image')
    : true;

  return {
    key: `${CODEX_MODEL_KEY_PREFIX}${model.modelId}`,
    label,
    icon: 'codex',
    source: 'cli',
    cliAgentDisplayName: 'Codex',
    description: `Runs ${label} through the local Codex CLI app-server transport while preserving Codex-native approvals and agent event streaming.`,
    contextWindow: '272K',
    costMultiplier: 0.61,
    tagline: `Codex transport with ${label}`,
    creditsDescription: 'Uses your local Codex CLI session',
    enabled: true,
    supportsReasoningEffort: hasReasoning,
    supportsImages,
    ...(hasReasoning
      ? {
          reasoningLevels: model.supportedReasoningEfforts!.map((effort, index) => ({
            level: index + 1,
            label: effort.charAt(0).toUpperCase() + effort.slice(1),
          })),
          ...(model.defaultReasoningEffort
            ? (() => {
                const idx = model.supportedReasoningEfforts!.indexOf(model.defaultReasoningEffort);
                return idx >= 0 ? { defaultReasoningLevel: idx + 1 } : {};
              })()
            : {}),
        }
      : {}),
  };
}

export function getCodexAgentModelsFromPreferences(
  models: Record<string, boolean> | undefined,
): AgentModel[] {
  const modelIds = Object.keys(models ?? {});
  if (modelIds.length === 0) {
    return [];
  }

  return getCodexAgentModels(modelIds.map(modelId => ({ modelId })));
}

export function getCodexAgentModels(models?: CodexListedAgentModel[]): AgentModel[] {
  const sourceModels = models ?? [];
  const seenModelIds = new Set<string>();
  return sourceModels
    .filter(model => model.hidden !== true)
    .filter(model => {
      if (seenModelIds.has(model.modelId)) {
        return false;
      }
      seenModelIds.add(model.modelId);
      return true;
    })
    .map(createCodexAgentModel);
}

export function isCodexModelSelectionEnabled(
  modelKey: string | undefined,
  config?: CodexCliConfig | null,
): boolean {
  if (!modelKey?.startsWith(CODEX_MODEL_KEY_PREFIX)) {
    return true;
  }

  const merged = getMergedCodexCliConfig(config);
  const modelId = modelKey.slice(CODEX_MODEL_KEY_PREFIX.length);
  return merged.enabled && (merged.models[modelId] ?? false);
}

export function createCodexExternalAgentConfig(
  config: CodexCliConfig,
  envOverrides?: Record<string, string>,
): AppServerExternalAgentConfig {
  const merged = getMergedCodexCliConfig(config);
  return {
    id: 'codex',
    name: 'Codex',
    type: 'app-server',
    executablePath: merged.command,
    status: merged.enabled ? 'available' : 'unconfigured',
    capabilities: [{ name: 'chat', supported: true }],
    config: {
      env: {
        ...(merged.env ?? {}),
        ...(envOverrides ?? {}),
      },
    },
  };
}
