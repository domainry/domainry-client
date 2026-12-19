import { getByokProviderLabel } from '@/utils/byokProviderLabel';
import type { AgentModel, ManagerModelsConfig } from '@verdent/main/types';

export const MANAGER_BASE_MODEL_KEY = 'claude-opus-4-8';

// Offline fallback ordering only. The catalog (`/config/model_list`,
// `manager_model_config[].is_default`) is the source of truth for the default
// manager primary; these ids are used when the catalog is unavailable.
const MANAGER_ELIGIBLE_MODEL_IDS = ['claude-opus-4-8', 'claude-opus-4-7', 'claude-opus-4-6'];

/**
 * Catalog-driven defaults sourced from `/config/model_list`
 * (`is_default` / `default_worker`). When present these take precedence over
 * the hardcoded fallback constants below.
 */
export interface ManagerCatalogDefaults {
  primaryModel?: string;
  workerAllowedModels?: string[];
}

// Offline fallback only. The catalog is the source of truth for both the
// default manager primary and the default worker pool. `gpt-5.4` remains the
// default worker model when the catalog is unavailable.
export const DEFAULT_MANAGER_MODELS_CONFIG: ManagerModelsConfig = {
  primaryModel: MANAGER_BASE_MODEL_KEY,
  managerAllowedModels: ['claude-opus-4-8', 'claude-sonnet-4-6'],
  workerAllowedModels: [
    'gpt-5.4',
    'claude-sonnet-4-6',
    'claude-opus-4-6',
    'gpt-5.3-codex',
    'gemini-3.1-pro-preview',
    'gemini-3-flash-preview',
    'claude-haiku-4-5@20251001',
  ],
  workerMode: 'auto',
};

const LEGACY_DEFAULT_WORKER_POOLS = [
  [
    'claude-sonnet-4-6',
    'claude-opus-4-6',
    'gpt-5.4',
    'gpt-5.3-codex',
    'gemini-3.1-pro-preview',
    'gemini-3-flash-preview',
    'claude-haiku-4-5@20251001',
  ],
];

export interface ManagerModelMenuOption extends AgentModel {
  providerLabel?: string;
}

export const getUnrestrictedManagerModels = <T extends Pick<AgentModel, 'key'>>(
  models: T[],
  restrictedModelKeys: readonly string[],
): T[] => {
  const restrictedKeys = new Set(restrictedModelKeys);
  return models.filter(model => !restrictedKeys.has(model.key));
};

const dedupeKeys = (keys: string[]): string[] => Array.from(new Set(keys.filter(Boolean)));

const isSameOrderedKeys = (left: string[] | undefined, right: string[]): boolean =>
  !!left && left.length === right.length && left.every((key, index) => key === right[index]);

const isDefaultWorkerPool = (keys: string[] | undefined): boolean =>
  !keys ||
  keys.length === 0 ||
  isSameOrderedKeys(keys, DEFAULT_MANAGER_MODELS_CONFIG.workerAllowedModels) ||
  LEGACY_DEFAULT_WORKER_POOLS.some(pool => isSameOrderedKeys(keys, pool));

const normalizeAllowedKeys = (keys: string[] | undefined, availableKeys: Set<string>): string[] =>
  dedupeKeys((keys ?? []).filter(key => availableKeys.has(key)));

const normalizeBuiltinManagerModelKey = (key: string): string =>
  key.trim().toLowerCase().replace(/\./g, '-');

const normalizeManagerModelKey = (key: string): string => {
  if (key.startsWith('byok:')) {
    return normalizeBuiltinManagerModelKey(key.split(':').slice(2).join(':'));
  }
  if (key.startsWith('team:')) {
    // team:<teamId>:<configId>:<modelId> or team:<teamId>:<modelId>
    const parts = key.split(':');
    return normalizeBuiltinManagerModelKey(parts[parts.length - 1] ?? key);
  }
  return normalizeBuiltinManagerModelKey(key);
};

const isManagerEligibleByModelId = (key: string): boolean => {
  const normalized = normalizeManagerModelKey(key);
  return MANAGER_ELIGIBLE_MODEL_IDS.some(id => normalized.includes(id));
};

// Align with backend `resolveManagerPrimaryModelKey` in
// packages/main/src/services/Core/Configuration/managerModelsConfig.ts:
// prefer an exact builtin match first, then fall back to a normalized
// compatibility match so BYOK Opus keys (e.g. `byok:anthropic:claude-opus-4-7`)
// are still recognized.
const getPreferredManagerPrimaryKey = (
  keys: Set<string>,
  catalogDefaults?: ManagerCatalogDefaults,
): string | undefined => {
  const keyList = Array.from(keys);
  // Catalog-defined default wins when available among the current keys.
  const catalogPrimary = catalogDefaults?.primaryModel;
  if (catalogPrimary) {
    const exact = keyList.find(key => key === catalogPrimary);
    if (exact) return exact;
    const normalizedTarget = normalizeManagerModelKey(catalogPrimary);
    const compatible = keyList.find(key => normalizeManagerModelKey(key).includes(normalizedTarget));
    if (compatible) return compatible;
  }
  for (const id of MANAGER_ELIGIBLE_MODEL_IDS) {
    const exactMatch = keyList.find(key => normalizeBuiltinManagerModelKey(key) === id);
    if (exactMatch) return exactMatch;
    const compatibleMatch = keyList.find(key => normalizeManagerModelKey(key).includes(id));
    if (compatibleMatch) return compatibleMatch;
  }
  return undefined;
};

export const isManagerPrimaryModelCandidate = (
  model: Pick<AgentModel, 'key' | 'label' | 'source' | 'isCustom' | 'isLimitFree'>,
  catalogKeys?: Set<string>,
): boolean => {
  if (model.source === 'cli') return false;

  // The Free model is a complete routing mode for Manager sessions: both the
  // manager and every dispatched worker must use it. Keep it selectable even
  // when arbitrary manager-model selection is locked.
  if (model.isLimitFree) return true;

  // Every configured direct model can be used by the manager.
  if (model.isCustom) {
    return true;
  }

  // Built-in models: catalog controls visibility when available.
  if (catalogKeys) {
    return catalogKeys.has(model.key);
  }

  // Offline fallback for built-in models.
  return isManagerEligibleByModelId(model.key);
};

const isCliAgentModel = (model: Pick<AgentModel, 'source'>): boolean => model.source === 'cli';

const modelSortOrder = (model: AgentModel, catalogOrder?: Map<string, number>): number => {
  if (model.isCustom) return -1; // BYOK always first
  if (catalogOrder) {
    const order = catalogOrder.get(model.key);
    if (order !== undefined) return order;
    return 10000; // Not in catalog, put last
  }
  if (isCliAgentModel(model)) return 1; // BYOA second
  return 2; // Built-in last
};

export const getManagerModelMenuOptions = (
  models: AgentModel[],
  _byokEnabled: boolean,
): ManagerModelMenuOption[] =>
  models
    .map(model => ({
      ...model,
      providerLabel: model.isCustom
        ? (model.providerLabel ?? getByokProviderLabel(model.providerType))
        : undefined,
    }))
    .sort((a, b) => modelSortOrder(a) - modelSortOrder(b));

export const getManagerPrimaryModelMenuOptions = (
  models: AgentModel[],
  byokEnabled: boolean,
  unlocked = false,
  catalogModels?: AgentModel[] | null,
  currentPrimaryKey?: string,
): ManagerModelMenuOption[] => {
  const catalogKeys = catalogModels?.length ? new Set(catalogModels.map(m => m.key)) : undefined;
  const catalogOrder = catalogModels?.length
    ? new Map(catalogModels.map((m, i) => [m.key, i]))
    : undefined;

  const options = models.map(model => ({
    ...model,
    providerLabel: model.isCustom
      ? (model.providerLabel ?? getByokProviderLabel(model.providerType))
      : undefined,
  }));

  const filtered = unlocked
    ? options.filter(option => !isCliAgentModel(option))
    : options.filter(option => isManagerPrimaryModelCandidate(option, catalogKeys));

  return filtered.sort((a, b) => modelSortOrder(a, catalogOrder) - modelSortOrder(b, catalogOrder));
};

export const normalizeManagerModelsConfig = (
  config: Partial<ManagerModelsConfig> | null | undefined,
  models: Pick<AgentModel, 'key' | 'label' | 'source' | 'isCustom' | 'isLimitFree'>[],
  _byokEnabled = true,
  unlocked = false,
  catalogModels?: AgentModel[] | null,
  catalogDefaults?: ManagerCatalogDefaults,
): ManagerModelsConfig => {
  const availableKeys = new Set(models.map(model => model.key));
  const orderedKeys = models.map(model => model.key);
  const workerMode: 'manual' | 'auto' =
    config?.workerMode ?? DEFAULT_MANAGER_MODELS_CONFIG.workerMode ?? 'auto';

  const catalogKeys = catalogModels?.length ? new Set(catalogModels.map(m => m.key)) : undefined;

  const primaryCandidateKeys = unlocked && workerMode !== 'auto'
    ? new Set(models.filter(model => !isCliAgentModel(model)).map(model => model.key))
    : new Set(
        models
          .filter(model => isManagerPrimaryModelCandidate(model, catalogKeys))
          .map(model => model.key),
      );

  // Prefer the catalog-defined default, then Manager's Opus priority ordering,
  // among the models that are currently available.
  const preferredPrimaryKey = getPreferredManagerPrimaryKey(primaryCandidateKeys, catalogDefaults);
  const defaultPrimaryModel =
    preferredPrimaryKey ??
    normalizeAllowedKeys([MANAGER_BASE_MODEL_KEY], primaryCandidateKeys)[0] ??
    normalizeAllowedKeys(
      DEFAULT_MANAGER_MODELS_CONFIG.managerAllowedModels,
      primaryCandidateKeys,
    )[0] ??
    orderedKeys[0] ??
    '';
  const requestedPrimaryModel =
    workerMode === 'auto'
      ? defaultPrimaryModel
      : (normalizeAllowedKeys([config?.primaryModel ?? ''], primaryCandidateKeys)[0] ??
        defaultPrimaryModel);

  // Preserve the full ordered candidate pool instead of collapsing to a single value.
  const requestedWorkerModels = isDefaultWorkerPool(config?.workerAllowedModels)
    ? []
    : normalizeAllowedKeys(config?.workerAllowedModels, availableKeys);
  // Prepend the catalog `default_worker` keys to the hardcoded pool (deduped) so
  // the catalog default wins while the offline fallback chain stays intact.
  const defaultWorkerModels = dedupeKeys([
    ...normalizeAllowedKeys(catalogDefaults?.workerAllowedModels, availableKeys),
    ...normalizeAllowedKeys(DEFAULT_MANAGER_MODELS_CONFIG.workerAllowedModels, availableKeys),
  ]);
  const workerAllowedModels =
    requestedWorkerModels.length > 0
      ? requestedWorkerModels
      : defaultWorkerModels.length > 0
        ? defaultWorkerModels
        : requestedPrimaryModel
          ? [requestedPrimaryModel]
          : orderedKeys.length > 0
            ? [orderedKeys[0]]
            : [];

  return {
    primaryModel: requestedPrimaryModel,
    managerAllowedModels: requestedPrimaryModel ? [requestedPrimaryModel] : [],
    workerAllowedModels,
    workerMode,
  };
};
