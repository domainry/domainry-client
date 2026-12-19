import type { UserMessageBody } from '@verdent/shared';
import { appController } from '@/models/AppController';

import {
  type EffectiveModelRequestOptions,
  type ModelCapabilityModel,
  resolveModelRequestOptions,
} from './modelCapabilityOptions';
import {
  loadModelCapabilitySelection,
  type StoredModelCapabilitySelection,
} from './modelCapabilitySelectionStorage';
import { findPreferredModelByKey } from './modelLookup';

export interface ThinkModeTelemetryFields {
  thinking: number;
  fast: number;
  context: string;
  effort_level: string;
  [key: string]: string | number | undefined;
}

const EMPTY_FIELDS: ThinkModeTelemetryFields = {
  thinking: 0,
  fast: 0,
  context: '',
  effort_level: '',
};

const formatContextWindow = (tokens: number | undefined): string => {
  if (typeof tokens !== 'number' || tokens <= 0) return '';
  if (tokens >= 1_000_000) {
    const m = tokens / 1_000_000;
    return Number.isInteger(m) ? `${m}M` : `${m.toFixed(1)}M`;
  }
  const k = Math.round(tokens / 1000);
  return `${k}K`;
};

export const formatEffortLevel = (label: string | undefined): string => {
  if (!label) return '';
  const normalized = label.trim().toLowerCase();
  if (!normalized) return '';
  if (normalized === 'max') return 'Max';
  if (
    normalized === 'extra high' ||
    normalized === 'extrahigh' ||
    normalized === 'xhigh' ||
    normalized === 'extra'
  ) {
    return 'Xhigh';
  }
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
};

export const getThinkModeFieldsFromCapability = (
  options: EffectiveModelRequestOptions | undefined,
): ThinkModeTelemetryFields => {
  if (!options) return { ...EMPTY_FIELDS };
  const thinkingOn =
    options.thinkingEnabled === false
      ? 0
      : options.thinkingEnabled === true || options.selectedEffortLabel
        ? 1
        : 0;
  return {
    thinking: thinkingOn,
    fast: options.fastModeEnabled ? 1 : 0,
    context: formatContextWindow(options.selectedContextWindowTokens),
    effort_level: formatEffortLevel(options.selectedEffortLabel),
  };
};

export const getThinkModeFieldsFromSelection = (
  model: ModelCapabilityModel | undefined,
  selection: StoredModelCapabilitySelection,
): ThinkModeTelemetryFields => {
  if (!model) return { ...EMPTY_FIELDS };
  return getThinkModeFieldsFromCapability(resolveModelRequestOptions(model, selection));
};

const getPrimaryMessageModelKey = (message: UserMessageBody | undefined): string | undefined => {
  if (!message) return undefined;
  const modelKey = (message.mode === 'plan' ? message.planModel : message.agentModel)?.split(',')[0];
  return modelKey || undefined;
};

const resolveMessageCapabilityOptions = (
  message: UserMessageBody | undefined,
): EffectiveModelRequestOptions | undefined => {
  const modelKey = getPrimaryMessageModelKey(message);
  if (!modelKey) return undefined;

  const model = findPreferredModelByKey(
    appController.agentModels ?? [],
    modelKey,
    false,
  );
  if (!model) return undefined;

  return resolveModelRequestOptions(model, loadModelCapabilitySelection(modelKey));
};

export const getThinkModeFieldsFromMessage = (
  message: UserMessageBody | undefined,
): ThinkModeTelemetryFields => {
  if (!message) return { ...EMPTY_FIELDS };
  const capabilityFields = getThinkModeFieldsFromCapability(resolveMessageCapabilityOptions(message));
  if (capabilityFields.thinking === 0 && capabilityFields.effort_level) {
    return {
      thinking: 0,
      fast: message.speed === 'fast' ? 1 : capabilityFields.fast,
      context: formatContextWindow(message.context_window_tokens) || capabilityFields.context,
      effort_level: formatEffortLevel(message.effort) || capabilityFields.effort_level,
    };
  }
  const effort = message.effort;
  const thinkLevel = message.thinkLevel ?? 0;
  return {
    thinking: effort || thinkLevel > 0 ? 1 : 0,
    fast: message.speed === 'fast' ? 1 : 0,
    context: formatContextWindow(message.context_window_tokens),
    effort_level: formatEffortLevel(effort),
  };
};

export type ThinkSetClickField = 'thinking' | 'fast' | 'context' | 'effort_level';

export const detectCapabilitySelectionChange = (
  prev: StoredModelCapabilitySelection,
  next: StoredModelCapabilitySelection,
): ThinkSetClickField | null => {
  if (prev.thinkingEnabled !== next.thinkingEnabled) return 'thinking';
  if (prev.fastModeEnabled !== next.fastModeEnabled) return 'fast';
  if (prev.contextWindowTokens !== next.contextWindowTokens) return 'context';
  if (prev.effortLevel !== next.effortLevel) return 'effort_level';
  return null;
};
