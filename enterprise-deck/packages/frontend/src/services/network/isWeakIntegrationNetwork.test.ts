import { describe, expect, it } from 'vitest';

import { isWeakIntegrationNetwork } from './isWeakIntegrationNetwork';

describe('isWeakIntegrationNetwork', () => {
  it.each([
    [{ onLine: false }, true],
    [{ onLine: true, connection: { effectiveType: 'slow-2g' } }, true],
    [{ onLine: true, connection: { effectiveType: '2g' } }, true],
    [{ onLine: true, connection: { effectiveType: '4g', saveData: true } }, true],
    [{ onLine: true }, false],
    [
      {
        onLine: true,
        connection: { effectiveType: '3g', saveData: false },
      },
      false,
    ],
  ] as const)('classifies %j as %s', (navigatorLike, expected) => {
    expect(isWeakIntegrationNetwork(navigatorLike)).toBe(expected);
  });
});
