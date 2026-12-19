import { describe, expect, it } from 'vitest';

import { resolveCatalogMainRouteFallback } from './catalogMainRouteFallback';

describe('catalog main route fallback', () => {
  it('keeps the Projects catalog on its Project new-task surface', () => {
    expect(
      resolveCatalogMainRouteFallback('projects', {
        kind: 'manager-session',
        id: 'manager-1',
      }),
    ).toEqual({ kind: 'new-task' });
  });

  it('restores the Manager route in Managers', () => {
    expect(
      resolveCatalogMainRouteFallback('managers', {
        kind: 'manager-session',
        id: 'manager-1',
      }),
    ).toEqual({ kind: 'manager-session', id: 'manager-1' });
  });

  it('uses new-task when Managers has no session yet', () => {
    expect(resolveCatalogMainRouteFallback('managers', null)).toEqual({
      kind: 'new-task',
    });
  });
});
