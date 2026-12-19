import type { StoredModelCapabilitySelection } from './modelCapabilitySelectionStorage';

export interface ModelCapabilityModel {
  contextWindow?: string;
  contextWindows?: Array<{ display: string; tokens: number }>;
  supportsFastMode?: boolean;
  fastModeCostMultiplier?: number;
  supportsAdaptiveThinking?: boolean;
  defaultThinkingEnabled?: boolean;
  effortLevels?: Array<{ level: number; label: string }>;
  defaultEffortLevel?: number;
}

export interface EffectiveModelCapabilitySelection {
  thinkingEnabled?: boolean;
  effortLevel?: number;
  fastModeEnabled?: boolean;
  contextWindowTokens?: number;
}

export interface EffectiveModelRequestOptions {
  selectedEffortLabel?: string;
  fastModeEnabled?: true;
  selectedContextWindowTokens?: number;
  thinkingEnabled?: boolean;
}

export function hasEffortCapability(model: ModelCapabilityModel | undefined): boolean {
  return (model?.effortLevels?.length ?? 0) > 0;
}

export function hasFastModeCapability(model: ModelCapabilityModel | undefined): boolean {
  return model?.supportsFastMode === true;
}

export function hasContextWindowCapability(model: ModelCapabilityModel | undefined): boolean {
  return (model?.contextWindows?.length ?? 0) > 0;
}

export function shouldShowThinkingToggle(model: ModelCapabilityModel | undefined): boolean {
  return model?.supportsAdaptiveThinking === true && hasEffortCapability(model);
}

function resolveThinkingEnabled(
  model: ModelCapabilityModel,
  storedSelection: StoredModelCapabilitySelection,
): boolean | undefined {
  if (!hasEffortCapability(model)) {
    return undefined;
  }

  if (!shouldShowThinkingToggle(model)) {
    return true;
  }

  if (typeof storedSelection.thinkingEnabled === 'boolean') {
    return storedSelection.thinkingEnabled;
  }

  return model.defaultThinkingEnabled ?? true;
}

function resolveEffortLevel(
  model: ModelCapabilityModel,
  storedSelection: StoredModelCapabilitySelection,
): number | undefined {
  const options = model.effortLevels;
  if (!options || options.length === 0) {
    return undefined;
  }

  if (typeof storedSelection.effortLevel === 'number') {
    const storedOption = options.find(option => option.level === storedSelection.effortLevel);
    if (storedOption) {
      return storedOption.level;
    }
  }

  if (typeof model.defaultEffortLevel === 'number') {
    const defaultOption = options.find(option => option.level === model.defaultEffortLevel);
    if (defaultOption) {
      return defaultOption.level;
    }
  }

  const mediumOption = options.find(option => option.label.toLowerCase() === 'medium');
  if (mediumOption) {
    return mediumOption.level;
  }

  return options[0]?.level;
}

function resolveContextWindowTokens(
  model: ModelCapabilityModel,
  storedSelection: StoredModelCapabilitySelection,
): number | undefined {
  const options = model.contextWindows;
  if (!options || options.length === 0) {
    return undefined;
  }

  if (typeof storedSelection.contextWindowTokens === 'number') {
    const storedOption = options.find(option => option.tokens === storedSelection.contextWindowTokens);
    if (storedOption) {
      return storedOption.tokens;
    }
  }

  if (typeof model.contextWindow === 'string') {
    const currentOption = options.find(option => option.display === model.contextWindow);
    if (currentOption) {
      return currentOption.tokens;
    }
  }

  return options[0]?.tokens;
}

export function resolveStoredContextWindowTokens(
  model: ModelCapabilityModel | undefined,
  storedSelection: StoredModelCapabilitySelection,
): number | undefined {
  const options = model?.contextWindows;
  if (!options || options.length === 0 || typeof storedSelection.contextWindowTokens !== 'number') {
    return undefined;
  }

  return options.find(option => option.tokens === storedSelection.contextWindowTokens)?.tokens;
}

export function withDefaultContextWindowSelection(
  model: ModelCapabilityModel | undefined,
  storedSelection: StoredModelCapabilitySelection,
): StoredModelCapabilitySelection {
  if (resolveStoredContextWindowTokens(model, storedSelection) !== undefined) {
    return storedSelection;
  }

  const defaultContextWindowTokens = model
    ? resolveContextWindowTokens(model, storedSelection)
    : undefined;
  if (typeof defaultContextWindowTokens !== 'number') {
    return storedSelection;
  }

  return {
    ...storedSelection,
    contextWindowTokens: defaultContextWindowTokens,
  };
}

export function isModelCapabilityEditable(model: ModelCapabilityModel | undefined): boolean {
  return (
    hasEffortCapability(model) || hasFastModeCapability(model) || hasContextWindowCapability(model)
  );
}

export function resolveModelCapabilitySelection(
  model: ModelCapabilityModel | undefined,
  storedSelection: StoredModelCapabilitySelection,
): EffectiveModelCapabilitySelection {
  if (!model) {
    return {};
  }

  return {
    ...(hasEffortCapability(model)
      ? { thinkingEnabled: resolveThinkingEnabled(model, storedSelection) }
      : {}),
    ...(hasEffortCapability(model)
      ? { effortLevel: resolveEffortLevel(model, storedSelection) }
      : {}),
    ...(hasFastModeCapability(model)
      ? { fastModeEnabled: storedSelection.fastModeEnabled === true }
      : {}),
    ...(hasContextWindowCapability(model)
      ? { contextWindowTokens: resolveContextWindowTokens(model, storedSelection) }
      : {}),
  };
}

export function resolveModelRequestOptions(
  model: ModelCapabilityModel | undefined,
  storedSelection: StoredModelCapabilitySelection,
): EffectiveModelRequestOptions {
  if (!model) {
    return {};
  }

  const selectedEffortLabel = (() => {
    if (!hasEffortCapability(model)) return undefined;
    const selection = resolveModelCapabilitySelection(model, storedSelection);
    return typeof selection.effortLevel === 'number'
      ? model.effortLevels?.find(option => option.level === selection.effortLevel)?.label
      : undefined;
  })();
  const selectedContextWindowTokens =
    hasContextWindowCapability(model) ? resolveStoredContextWindowTokens(model, storedSelection) : undefined;

  const thinkingEnabled = resolveThinkingEnabled(model, storedSelection);

  return {
    ...(selectedEffortLabel ? { selectedEffortLabel } : {}),
    ...(hasFastModeCapability(model) && storedSelection.fastModeEnabled === true
      ? { fastModeEnabled: true }
      : {}),
    ...(typeof selectedContextWindowTokens === 'number'
      ? { selectedContextWindowTokens }
      : {}),
    ...(thinkingEnabled !== undefined ? { thinkingEnabled } : {}),
  };
}

export function formatEffortLevelLabel(label: string): string {
  return label
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map(segment => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join(' ');
}

export function getModelCapabilityBadgeLabel(
  options: EffectiveModelRequestOptions | undefined,
): string | undefined {
  if (!options) {
    return undefined;
  }

  const baseLabel = resolveCapabilityBaseLabel(options);
  const contextPrefix =
    (options.selectedContextWindowTokens ?? 0) >= 1_000_000 ? '1M' : undefined;

  if (contextPrefix) {
    return baseLabel ? `${contextPrefix} ${baseLabel}` : contextPrefix;
  }
  return baseLabel;
}

function resolveCapabilityBaseLabel(
  options: EffectiveModelRequestOptions,
): string | undefined {
  const effortLabel = options.selectedEffortLabel?.trim();
  const normalizedEffortLabel = effortLabel?.toLowerCase();

  const noThinkingSuffix = options.thinkingEnabled === false ? ' No Thinking' : '';

  // Fast takes priority as suffix
  if (options.fastModeEnabled) {
    if (!normalizedEffortLabel) {
      return `Fast${noThinkingSuffix}`;
    }
    return `${formatEffortLevelLabel(normalizedEffortLabel)} Fast${noThinkingSuffix}`;
  }

  // Effort present → "{Effort}" when thinking on, "{Effort} No Thinking" when off
  if (normalizedEffortLabel) {
    if (options.thinkingEnabled === false) {
      return `${formatEffortLevelLabel(normalizedEffortLabel)} No Thinking`;
    }
    return formatEffortLevelLabel(normalizedEffortLabel);
  }

  // Thinking off (no effort, no fast) → "No Thinking"
  if (options.thinkingEnabled === false) {
    return 'No Thinking';
  }

  // Thinking on without a graded effort → generic "Thinking".
  // `undefined` means the model has no thinking concept (e.g. context-only),
  // so it must stay label-less.
  if (options.thinkingEnabled === true) {
    return 'Thinking';
  }

  return undefined;
}

/**
 * Normalize a legacy reasoning-level selection into the same badge vocabulary
 * as {@link getModelCapabilityBadgeLabel}, so the classic switcher shows
 * `No Thinking` / `Thinking` / graded names instead of raw backend labels.
 *
 * - level 0 → `No Thinking`
 * - a single graded level (pure on/off or single "on") → `Thinking`
 * - multiple graded levels → the selected level's label (title-cased)
 * - an unavailable selected level → `Thinking`
 */
export function getLegacyReasoningBadgeLabel(
  options: Array<{ level: number; label: string }>,
  currentThinkLevel: number,
): string | undefined {
  if (currentThinkLevel === 0) {
    return getModelCapabilityBadgeLabel({ thinkingEnabled: false });
  }

  const gradedLevels = options.filter(option => option.level > 0);
  if (gradedLevels.length <= 1) {
    return getModelCapabilityBadgeLabel({ thinkingEnabled: true });
  }

  const currentOption = options.find(option => option.level === currentThinkLevel);
  return currentOption
    ? getModelCapabilityBadgeLabel({ selectedEffortLabel: currentOption.label })
    : getModelCapabilityBadgeLabel({ thinkingEnabled: true });
}
