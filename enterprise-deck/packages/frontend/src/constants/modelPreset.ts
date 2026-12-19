import type { CustomPreset } from '@verdent/shared';

export interface PresetReasoningLevel {
  level: number;
  label: string;
  hideLabel?: boolean;
}

export interface SystemPreset {
  id: string;
  name: string;
  type: 'system';
  agentModel: string;
  planModel: string;
  description: string;
  costMultiplier?: number;
  defaultReasoningLevel?: number;
  reasoningLevels?: PresetReasoningLevel[];
}

export type ModelPreset = SystemPreset | CustomPreset;

export const getSystemPresets = (): SystemPreset[] => [];

export const BALANCE_PRESET_ID = 'balance';
export const DEFAULT_PRESET_ID = 'balance';
