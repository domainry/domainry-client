import { describe, expect, it } from 'vitest';

import { normalizeClonePercent } from './cloneProgressStore';

describe('normalizeClonePercent', () => {
  it('maps git clone phase-local percentages to overall progress', () => {
    expect(normalizeClonePercent('Counting objects', 100)).toBe(10);
    expect(normalizeClonePercent('Compressing objects', 100, 10)).toBe(20);
    expect(normalizeClonePercent('Receiving objects', 70, 20)).toBe(69);
    expect(normalizeClonePercent('Resolving deltas', 90, 90)).toBe(98.1);
  });

  it('keeps displayed clone progress monotonic', () => {
    expect(normalizeClonePercent('Receiving objects', 70, 99)).toBe(99);
    expect(normalizeClonePercent('Receiving objects', 10, 70)).toBe(70);
  });

  it('reserves 100 for the done event', () => {
    expect(normalizeClonePercent('Resolving deltas', 100, 0)).toBe(99);
    expect(normalizeClonePercent(undefined, 100, 0)).toBe(99);
  });
});