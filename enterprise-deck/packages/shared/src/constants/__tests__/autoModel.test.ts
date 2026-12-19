import { describe, expect, it } from 'vitest';
import {
  AUTO_MODEL_KEY_PREFIX,
  buildAutoModelKey,
  isAutoModelKey,
  parseAutoModelKey,
} from '../autoModel';

describe('autoModel key helpers', () => {
  it('builds and detects auto model keys', () => {
    expect(buildAutoModelKey('balance')).toBe('auto:balance');
    expect(isAutoModelKey('auto:lite')).toBe(true);
    expect(isAutoModelKey('kimi-k3')).toBe(false);
    expect(isAutoModelKey(undefined)).toBe(false);
  });

  it('parses valid modes and rejects unknown ones', () => {
    expect(parseAutoModelKey('auto:lite')).toBe('lite');
    expect(parseAutoModelKey('auto:balance')).toBe('balance');
    expect(parseAutoModelKey('auto:performance')).toBe('performance');
    expect(parseAutoModelKey('auto:turbo')).toBeUndefined();
    expect(parseAutoModelKey('auto:')).toBeUndefined();
    expect(parseAutoModelKey('kimi-k3')).toBeUndefined();
    expect(parseAutoModelKey(undefined)).toBeUndefined();
  });

  it('keeps the prefix contract stable', () => {
    expect(AUTO_MODEL_KEY_PREFIX).toBe('auto:');
  });
});
