import { describe, expect, it } from 'vitest';

import { getSystemPresets } from './modelPreset';

describe('getSystemPresets', () => {
  it('keeps Balance and Performance within the offline fallback model set', () => {
    const fallbackModelKeys = new Set([
      'claude-sonnet-5',
      'gpt-5.6-terra',
      'gpt-5.6-luna',
      'deepseek-v4-flash',
    ]);

    for (const preset of getSystemPresets()) {
      expect(fallbackModelKeys.has(preset.agentModel)).toBe(true);
      expect(preset.planModel.split(',').every(model => fallbackModelKeys.has(model))).toBe(true);
    }
  });
});
