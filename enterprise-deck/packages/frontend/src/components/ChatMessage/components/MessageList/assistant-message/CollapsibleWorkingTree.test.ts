import { describe, expect, it } from 'vitest';
import { shouldKeepToolVisibleWhenCollapsed } from './CollapsibleWorkingTree';

describe('shouldKeepToolVisibleWhenCollapsed', () => {
  it('keeps retired tools in the normal process timeline', () => {
    expect(shouldKeepToolVisibleWhenCollapsed('supabase_execute_sql')).toBe(false);
    expect(shouldKeepToolVisibleWhenCollapsed('supabase_migration')).toBe(false);
    expect(shouldKeepToolVisibleWhenCollapsed('read_file')).toBe(false);
  });
});
