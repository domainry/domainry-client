import { describe, expect, it, vi } from 'vitest';

import {
  isChildModelToggleDisabled,
  toggleChildModelWithParent,
} from './parentChildModelToggle';

describe('parent-child model toggle', () => {
  it('only disables selected children while their parent is off', () => {
    expect(isChildModelToggleDisabled(false, true)).toBe(true);
    expect(isChildModelToggleDisabled(false, false)).toBe(false);
    expect(isChildModelToggleDisabled(true, true)).toBe(false);
    expect(isChildModelToggleDisabled(true, false, true)).toBe(true);
  });

  it('enables the parent before enabling a child', async () => {
    const calls: string[] = [];
    const enableParent = vi.fn(async () => {
      calls.push('parent');
    });
    const toggleChild = vi.fn(async () => {
      calls.push('child');
    });

    await toggleChildModelWithParent({
      parentEnabled: false,
      nextEnabled: true,
      enableParent,
      toggleChild,
    });

    expect(calls).toEqual(['parent', 'child']);
  });

  it('does not touch the parent for an already available child toggle', async () => {
    const enableParent = vi.fn();
    const toggleChild = vi.fn();

    await toggleChildModelWithParent({
      parentEnabled: true,
      nextEnabled: false,
      enableParent,
      toggleChild,
    });

    expect(enableParent).not.toHaveBeenCalled();
    expect(toggleChild).toHaveBeenCalledWith(false);
  });
});
