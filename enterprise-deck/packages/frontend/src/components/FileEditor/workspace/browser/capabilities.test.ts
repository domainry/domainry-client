import { describe, expect, it } from 'vitest';

import { browserCapabilities } from './desktop';

describe('browserCapabilities', () => {
  it('exposes desktop browser capabilities from the desktop entry', () => {
    expect(browserCapabilities).toEqual({
      history: true,
      devTools: true,
      elementSelector: true,
      navEvents: true,
      compactToolbar: true,
    });
  });
});
