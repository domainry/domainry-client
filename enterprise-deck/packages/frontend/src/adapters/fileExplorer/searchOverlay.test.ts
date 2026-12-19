import { describe, expect, it } from 'vitest';

import { createSearchTreeOverlay } from './searchOverlay';

describe('createSearchTreeOverlay', () => {
  it('marks backend result paths and ancestors as visible', () => {
    const overlay = createSearchTreeOverlay(['/repo/src/components/Button.tsx']);

    expect(overlay.visiblePaths.has('/repo/src/components/Button.tsx')).toBe(true);
    expect(overlay.visiblePaths.has('/repo/src/components')).toBe(true);
    expect(overlay.visiblePaths.has('/repo/src')).toBe(true);
    expect(overlay.visiblePaths.has('/repo')).toBe(true);
    expect(overlay.visiblePaths.has('/repo/package.json')).toBe(false);
    expect(overlay.ancestorPaths.has('/repo/src/components')).toBe(true);
    expect(overlay.openPaths).toEqual(['/repo/src/components', '/repo/src', '/repo']);
  });
});
