import type { AgentModel } from '@verdent/main/types';

import type { ModelPreset } from '@/constants/modelPreset';
import type { ModelSelectionData } from './modelSelectionStorage';

export interface ReasoningLevel {
  level: number;
  label: string;
  hideLabel?: boolean;
}

export function getReasoningLevels(model: AgentModel | undefined): ReasoningLevel[] {
  return model?.reasoningLevels ?? [];
}

export function getDefaultThinkLevel(model: AgentModel | undefined): number {
  const levels = getReasoningLevels(model);
  if (
    model?.defaultReasoningLevel !== undefined &&
    levels.some(l => l.level === model.defaultReasoningLevel)
  ) {
    return model.defaultReasoningLevel;
  }
  return levels[0]?.level ?? 0;
}

export function isThinkLevelSupported(model: AgentModel | undefined, thinkLevel: number): boolean {
  const levels = getReasoningLevels(model);
  return levels.some(l => l.level === thinkLevel);
}

export function ensureCompatibleThinkLevel(
  model: AgentModel | undefined,
  thinkLevel: number,
): number {
  if (isThinkLevelSupported(model, thinkLevel)) {
    return thinkLevel;
  }
  return findClosestThinkLevel(model, thinkLevel);
}

export function findClosestThinkLevel(
  targetModel: AgentModel | undefined,
  currentLevel: number,
): number {
  if (targetModel?.autoReasoningEffort) {
    return targetModel.reasoningLevels?.[0]?.level ?? 1;
  }

  const levels = getReasoningLevels(targetModel);
  if (levels.length === 0) return 0;

  const exactMatch = levels.find(l => l.level === currentLevel);
  if (exactMatch) return currentLevel;

  let closest = levels[0].level;
  let minDiff = Math.abs(levels[0].level - currentLevel);

  for (const l of levels) {
    const diff = Math.abs(l.level - currentLevel);
    if (diff < minDiff || (diff === minDiff && l.level < closest)) {
      closest = l.level;
      minDiff = diff;
    }
  }

  return closest;
}

/**
 * Resolve the reasoning levels that should drive the think-level switcher.
 *
 * When the active selection is a preset that declares its own
 * `reasoningLevels`, those take priority (agent + plan stay consistent under
 * the preset). Otherwise we fall back to the current model's own levels.
 */
export function getEffectiveReasoningLevels(
  selection: ModelSelectionData | undefined,
  allPresets: ModelPreset[],
  fallbackModel: AgentModel | undefined,
): ReasoningLevel[] {
  if (selection?.type === 'preset') {
    const preset = allPresets.find(p => p.id === selection.id);
    if (preset && preset.type === 'system' && preset.reasoningLevels && preset.reasoningLevels.length > 0) {
      return preset.reasoningLevels;
    }
  }
  return getReasoningLevels(fallbackModel);
}

/**
 * Clamp the given think level to the closest supported entry in `levels`.
 * Mirrors `findClosestThinkLevel` but operates on an arbitrary level list so
 * we can reuse it for preset-provided reasoning levels.
 */
export function clampThinkLevelToLevels(
  levels: ReasoningLevel[],
  currentLevel: number,
): number {
  if (levels.length === 0) return 0;

  const exactMatch = levels.find(l => l.level === currentLevel);
  if (exactMatch) return currentLevel;

  let closest = levels[0].level;
  let minDiff = Math.abs(levels[0].level - currentLevel);
  for (const l of levels) {
    const diff = Math.abs(l.level - currentLevel);
    if (diff < minDiff || (diff === minDiff && l.level < closest)) {
      closest = l.level;
      minDiff = diff;
    }
  }
  return closest;
}
