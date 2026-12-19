import { describe, expect, it } from 'vitest';

import { normalizeModelSettingsTab } from './modelSettingsTab';

describe('normalizeModelSettingsTab', () => {
  it.each([
    ['built-in', 'api-keys'],
    ['api-keys', 'api-keys'],
    ['cli-agents', 'cli-agents'],
    ['presets', 'api-keys'],
    ['configure', 'api-keys'],
    [undefined, 'api-keys'],
  ] as const)('maps %s to %s', (input, expected) => {
    expect(normalizeModelSettingsTab(input)).toBe(expected);
  });
});
