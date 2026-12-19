import { describe, expect, it } from 'vitest';

import type { AgentModel } from '@verdent/main/types';

import { getDefaultThinkLevel } from './thinkLevel';

function makeModel(overrides: Partial<AgentModel> = {}): AgentModel {
  return {
    key: 'test-model',
    label: 'Test Model',
    icon: 'default',
    costMultiplier: 1,
    tagline: 'test',
    creditsDescription: 'test',
    ...overrides,
  };
}

describe('getDefaultThinkLevel', () => {
  it('returns 0 when model has no reasoningLevels', () => {
    const model = makeModel();
    expect(getDefaultThinkLevel(model)).toBe(0);
  });

  it('returns first level when no defaultReasoningLevel is set', () => {
    const model = makeModel({
      reasoningLevels: [
        { level: 0, label: 'Off' },
        { level: 1, label: 'Low' },
        { level: 2, label: 'Medium' },
      ],
    });
    expect(getDefaultThinkLevel(model)).toBe(0);
  });

  it('returns defaultReasoningLevel when set', () => {
    const model = makeModel({
      reasoningLevels: [
        { level: 0, label: 'Off' },
        { level: 1, label: 'Low' },
        { level: 2, label: 'Medium' },
        { level: 3, label: 'High' },
      ],
      defaultReasoningLevel: 2,
    });
    expect(getDefaultThinkLevel(model)).toBe(2);
  });

  it('falls back to first level when defaultReasoningLevel is not in reasoningLevels', () => {
    const model = makeModel({
      reasoningLevels: [
        { level: 0, label: 'Off' },
        { level: 1, label: 'Low' },
      ],
      defaultReasoningLevel: 5,
    });
    expect(getDefaultThinkLevel(model)).toBe(0);
  });
});
