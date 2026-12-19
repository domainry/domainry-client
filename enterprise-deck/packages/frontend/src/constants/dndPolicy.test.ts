import { describe, expect, it } from 'vitest';

import { DND_LIMITS, DND_VALIDATORS } from './dndPolicy';

describe('DND attachment size policy', () => {
  it('accepts files up to 300MB and rejects larger files', () => {
    const atLimit = new File([], 'at-limit.zip');
    const overLimit = new File([], 'over-limit.zip');
    Object.defineProperty(atLimit, 'size', { value: 300 * 1024 * 1024 });
    Object.defineProperty(overLimit, 'size', { value: 300 * 1024 * 1024 + 1 });

    expect(DND_LIMITS.MAX_FILE_SIZE_MB).toBe(300);
    expect(DND_VALIDATORS.isFileSizeValid(atLimit)).toBe(true);
    expect(DND_VALIDATORS.isFileSizeValid(overLimit)).toBe(false);
  });
});
