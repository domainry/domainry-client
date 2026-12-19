import { describe, it, expect } from 'vitest';
import { isPresetThinkLevel, isSingleThinkLevel, isLegacyThinkLevel } from '../thinkLevelGuards.js';

describe('isPresetThinkLevel', () => {
  it('returns true when presetId is present', () => {
    expect(isPresetThinkLevel({ thinkLevel: 3, presetId: 'fast' })).toBe(true);
  });

  it('returns false when presetId is absent', () => {
    expect(isPresetThinkLevel({ thinkLevel: 3 })).toBe(false);
  });

  it('returns false for empty object', () => {
    expect(isPresetThinkLevel({})).toBe(false);
  });
});

describe('isSingleThinkLevel', () => {
  it('returns true when thinkLevel is number and no presetId', () => {
    expect(isSingleThinkLevel({ thinkLevel: 5 })).toBe(true);
  });

  it('returns false when presetId is present', () => {
    expect(isSingleThinkLevel({ thinkLevel: 5, presetId: 'fast' })).toBe(false);
  });

  it('returns false for empty object', () => {
    expect(isSingleThinkLevel({})).toBe(false);
  });
});

describe('isLegacyThinkLevel', () => {
  it('returns true for empty object', () => {
    expect(isLegacyThinkLevel({})).toBe(true);
  });

  it('returns false when thinkLevel is present', () => {
    expect(isLegacyThinkLevel({ thinkLevel: 3 })).toBe(false);
  });

  it('returns false when presetId is present', () => {
    expect(isLegacyThinkLevel({ presetId: 'fast' })).toBe(false);
  });

  it('returns true for object with unrelated fields', () => {
    expect(isLegacyThinkLevel({ model: 'gpt-4' })).toBe(true);
  });
});
