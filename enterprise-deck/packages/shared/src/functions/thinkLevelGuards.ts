import type { LegacyThinkLevel, PresetThinkLevel, SingleThinkLevel } from '../types/thinkLevel.js';

export function isPresetThinkLevel<T extends object>(data: T): data is T & PresetThinkLevel {
  const d = data as Partial<PresetThinkLevel>;
  return typeof d.presetId === 'string';
}

export function isSingleThinkLevel<T extends object>(data: T): data is T & SingleThinkLevel {
  const d = data as Partial<SingleThinkLevel & PresetThinkLevel>;
  return typeof d.thinkLevel === 'number' && d.presetId === undefined;
}

export function isLegacyThinkLevel<T extends object>(data: T): data is T & LegacyThinkLevel {
  const d = data as Partial<SingleThinkLevel & PresetThinkLevel>;
  return d.thinkLevel === undefined && d.presetId === undefined;
}
