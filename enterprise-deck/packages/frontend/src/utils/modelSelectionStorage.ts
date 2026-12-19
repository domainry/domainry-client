import type { AgentModel } from '@verdent/main/types';
import { buildAutoModelKey, isAutoModelKey } from '@verdent/shared';
import {
  BALANCE_PRESET_ID,
  DEFAULT_PRESET_ID,
  type ModelPreset,
  type SystemPreset,
} from '../constants/modelPreset';
import { safeGetStorage, safeRemoveStorage, safeSetStorage } from './storage';
import {
  clampThinkLevelToLevels,
  ensureCompatibleThinkLevel,
  getDefaultThinkLevel,
} from './thinkLevel';

export type PresetSelectionData = {
  type: 'preset';
  id: string;
  thinkLevel: number;
  planThinkLevel: number;
};

export type SingleSelectionData = {
  type: 'single';
  id: string;
  thinkLevel: number;
};

export type ModelSelectionData = PresetSelectionData | SingleSelectionData;

const STORAGE_KEY = 'verdent:last-selected-model';
const CATALOG_DEFAULT_SIGNATURE_KEY = 'verdent:model-catalog-default-signature';
const USER_CONFIGURED_SELECTION_KEY = 'verdent:model-selection-user-configured';
const LEGACY_PERFORMANCE_PRESET_ID = 'performance';

const DEFAULT_SELECTION: SingleSelectionData = {
  type: 'single',
  id: buildAutoModelKey('balance'),
  thinkLevel: 0,
};

interface LegacyModelSelectionV1 {
  modelKey: string;
  thinkLevel: number;
}

function isLegacyV1(value: unknown): value is LegacyModelSelectionV1 {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const record = value as Record<string, unknown>;
  return typeof record.modelKey === 'string' && !('type' in record);
}

function isPresetFormat(value: unknown): value is PresetSelectionData {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    record.type === 'preset' &&
    typeof record.id === 'string' &&
    typeof record.thinkLevel === 'number' &&
    typeof record.planThinkLevel === 'number'
  );
}

function isSingleFormat(value: unknown): value is SingleSelectionData {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    record.type === 'single' &&
    typeof record.id === 'string' &&
    typeof record.thinkLevel === 'number'
  );
}

function loadRawSelection(defaultPresetId = DEFAULT_PRESET_ID): ModelSelectionData {
  const stored = safeGetStorage<unknown>(STORAGE_KEY, null);

  if (!stored) {
    return getDefaultSelection(defaultPresetId);
  }

  if (isLegacyV1(stored)) {
    return {
      type: 'single',
      id: stored.modelKey,
      thinkLevel: stored.thinkLevel ?? 0,
    };
  }

  if (isPresetFormat(stored)) {
    return stored;
  }

  if (isSingleFormat(stored)) {
    return stored;
  }

  return getDefaultSelection(defaultPresetId);
}

export interface LoadModelSelectionOptions {
  allModels: AgentModel[];
  allPresets: ModelPreset[];
  additionalValidSingleModelKeys?: string[];
  defaultPresetId?: string;
  forceDefaultForUnconfiguredSelection?: boolean;
  ignorePersistedManualSelection?: boolean;
  restrictedModelKeys?: readonly string[];
  isFallbackModelAvailable?: (model: AgentModel) => boolean;
}

function getUnrestrictedFallbackSelection(
  allModels: AgentModel[],
  allPresets: ModelPreset[],
  defaultPresetId: string,
  restrictedModelKeys: ReadonlySet<string>,
  isFallbackModelAvailable: (model: AgentModel) => boolean,
): ModelSelectionData {
  const isModelAvailable = (modelKey: string): boolean => {
    const model = allModels.find(item => item.key === modelKey);
    return (
      !!model &&
      model.enabled !== false &&
      !restrictedModelKeys.has(modelKey) &&
      isFallbackModelAvailable(model)
    );
  };
  const isPresetAvailable = (preset: ModelPreset): boolean =>
    [preset.agentModel, ...preset.planModel.split(',').filter(Boolean)].every(isModelAvailable);
  const preset =
    allPresets.find(item => item.id === defaultPresetId && isPresetAvailable(item)) ??
    allPresets.find(isPresetAvailable);

  if (preset) {
    return { type: 'preset', id: preset.id, thinkLevel: 0, planThinkLevel: 0 };
  }

  const model = allModels.find(
    item =>
      item.enabled !== false && !restrictedModelKeys.has(item.key) && isFallbackModelAvailable(item),
  );
  return model
    ? { type: 'single', id: model.key, thinkLevel: getDefaultThinkLevel(model) }
    : getDefaultSelection(defaultPresetId);
}

// Build a signature from each model's defaultReasoningLevel and reasoning
// levels so that remote catalog changes force a one-time reset of the
// persisted thinkLevel(s). If a model has no defaultReasoningLevel, it is
// represented as null.
//
// We also include preset-level defaultReasoningLevel / reasoningLevels so that
// a remote change to a preset's think-level config (e.g. Performance moving
// its default from Medium to High) triggers the same one-time reset.
function computeCatalogDefaultSignature(
  allModels: AgentModel[],
  allPresets: ModelPreset[],
): string {
  const modelEntries = allModels
    .map(m => {
      const levelKeys = (m.reasoningLevels ?? []).map(l => l.level).sort((a, b) => a - b);
      return [m.key, m.defaultReasoningLevel ?? null, levelKeys] as const;
    })
    .sort(([a], [b]) => a.localeCompare(b));
  const presetEntries = allPresets
    .filter((p): p is SystemPreset => p.type === 'system')
    .map(p => {
      const levelKeys = (p.reasoningLevels ?? []).map(l => l.level).sort((a, b) => a - b);
      return [p.id, p.defaultReasoningLevel ?? null, levelKeys] as const;
    })
    .sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify({ models: modelEntries, presets: presetEntries });
}

function readPersistedCatalogSignature(): string | null {
  return safeGetStorage<string | null>(CATALOG_DEFAULT_SIGNATURE_KEY, null);
}

function writePersistedCatalogSignature(signature: string): void {
  safeSetStorage<string>(CATALOG_DEFAULT_SIGNATURE_KEY, signature);
}

export function loadModelSelection(options: LoadModelSelectionOptions): ModelSelectionData {
  const {
    allModels,
    allPresets,
    additionalValidSingleModelKeys = [],
    defaultPresetId = DEFAULT_PRESET_ID,
    forceDefaultForUnconfiguredSelection = false,
    ignorePersistedManualSelection = false,
    restrictedModelKeys = [],
    isFallbackModelAvailable = () => true,
  } = options;
  const restrictedModelKeySet = new Set(restrictedModelKeys);
  const userConfigured = hasUserConfiguredModelSelection();
  let raw = loadRawSelection(defaultPresetId);
  if (
    ignorePersistedManualSelection &&
    raw.type === 'single' &&
    !isAutoModelKey(raw.id)
  ) {
    safeRemoveStorage(STORAGE_KEY);
    safeRemoveStorage(USER_CONFIGURED_SELECTION_KEY);
    raw = getDefaultSelection(defaultPresetId);
  }
  if (
    forceDefaultForUnconfiguredSelection &&
    !userConfigured &&
    raw.type === 'preset' &&
    (raw.id === DEFAULT_PRESET_ID || raw.id === BALANCE_PRESET_ID)
  ) {
    raw = getDefaultSelection(defaultPresetId);
  }

  const currentSignature = computeCatalogDefaultSignature(allModels, allPresets);
  const previousSignature = readPersistedCatalogSignature();
  const catalogDefaultsChanged = previousSignature !== currentSignature;

  if (raw.type === 'single') {
    const model = allModels.find(m => m.key === raw.id);
    if (!model && additionalValidSingleModelKeys.includes(raw.id)) {
      if (catalogDefaultsChanged) {
        writePersistedCatalogSignature(currentSignature);
      }
      return raw;
    }
    if (!model || model.enabled === false || restrictedModelKeySet.has(raw.id)) {
      if (catalogDefaultsChanged) writePersistedCatalogSignature(currentSignature);
      return getUnrestrictedFallbackSelection(
        allModels,
        allPresets,
        defaultPresetId,
        restrictedModelKeySet,
        isFallbackModelAvailable,
      );
    }
    const nextThinkLevel = catalogDefaultsChanged
      ? getDefaultThinkLevel(model)
      : ensureCompatibleThinkLevel(model, raw.thinkLevel);
    const next: SingleSelectionData = { ...raw, thinkLevel: nextThinkLevel };
    if (catalogDefaultsChanged) {
      saveModelSelection(next, { userConfigured });
      writePersistedCatalogSignature(currentSignature);
    }
    return next;
  }

  const preset = allPresets.find(p => p.id === raw.id);
  if (!preset) {
    const mode = raw.id === LEGACY_PERFORMANCE_PRESET_ID ? 'performance' : 'balance';
    const migrated: SingleSelectionData = {
      type: 'single',
      id: buildAutoModelKey(mode),
      thinkLevel: 0,
    };
    saveModelSelection(migrated, { userConfigured });
    if (catalogDefaultsChanged) writePersistedCatalogSignature(currentSignature);
    return migrated;
  }

  if (
    [preset.agentModel, ...preset.planModel.split(',').filter(Boolean)].some(modelKey =>
      restrictedModelKeySet.has(modelKey),
    )
  ) {
    return getUnrestrictedFallbackSelection(
      allModels,
        allPresets,
        defaultPresetId,
        restrictedModelKeySet,
        isFallbackModelAvailable,
    );
  }

  const agentModel = allModels.find(m => m.key === preset.agentModel);
  const primaryPlanModelKey = preset.planModel?.split(',')[0];
  const planModel = allModels.find(m => m.key === primaryPlanModelKey);

  // If the preset declares its own reasoningLevels (remote or fallback), those
  // drive the think-level choices. Agent and plan share the same value under a
  // preset so the user sees a consistent level when switching modes.
  const presetLevels =
    preset.type === 'system' && preset.reasoningLevels && preset.reasoningLevels.length > 0
      ? preset.reasoningLevels
      : null;
  const presetDefault =
    preset.type === 'system' && preset.defaultReasoningLevel !== undefined
      ? preset.defaultReasoningLevel
      : undefined;

  const computeThinkLevel = (fallbackModel: AgentModel | undefined, rawLevel: number): number => {
    if (presetLevels) {
      if (catalogDefaultsChanged && presetDefault !== undefined) {
        return clampThinkLevelToLevels(presetLevels, presetDefault);
      }
      return clampThinkLevelToLevels(presetLevels, rawLevel);
    }
    return catalogDefaultsChanged
      ? getDefaultThinkLevel(fallbackModel)
      : ensureCompatibleThinkLevel(fallbackModel, rawLevel);
  };

  const nextThinkLevel = computeThinkLevel(agentModel, raw.thinkLevel);
  const nextPlanThinkLevel = computeThinkLevel(planModel, raw.planThinkLevel);

  const next: PresetSelectionData = {
    ...raw,
    thinkLevel: nextThinkLevel,
    planThinkLevel: nextPlanThinkLevel,
  };
  if (catalogDefaultsChanged) {
    saveModelSelection(next, { userConfigured });
    writePersistedCatalogSignature(currentSignature);
  }
  return next;
}

export function saveModelSelection(
  selection: ModelSelectionData,
  options: { userConfigured?: boolean } = {},
): void {
  safeSetStorage<ModelSelectionData>(STORAGE_KEY, selection);
  if (options.userConfigured !== false) {
    safeSetStorage<boolean>(USER_CONFIGURED_SELECTION_KEY, true);
  }
}

export function hasStoredSelection(): boolean {
  const stored = safeGetStorage<unknown>(STORAGE_KEY, null);
  return stored !== null;
}

/**
 * Drops a persisted manual model choice when that exact model is disabled.
 * Mode selections use a separate key and deliberately remain intact.
 */
export function clearStoredManualModelSelection(modelKey: string): boolean {
  const stored = safeGetStorage<unknown>(STORAGE_KEY, null);
  const selection = isLegacyV1(stored)
    ? { type: 'single' as const, id: stored.modelKey, thinkLevel: stored.thinkLevel ?? 0 }
    : isSingleFormat(stored)
      ? stored
      : null;

  if (!selection || isAutoModelKey(selection.id) || selection.id !== modelKey) {
    return false;
  }

  safeRemoveStorage(STORAGE_KEY);
  safeRemoveStorage(USER_CONFIGURED_SELECTION_KEY);
  return true;
}

export function hasUserConfiguredModelSelection(): boolean {
  return safeGetStorage<boolean>(USER_CONFIGURED_SELECTION_KEY, false) === true;
}

export function getDefaultSelection(_defaultPresetId = DEFAULT_PRESET_ID): SingleSelectionData {
  return { ...DEFAULT_SELECTION };
}
