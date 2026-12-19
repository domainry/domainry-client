import { describe, expect, it } from 'vitest';

import { getProjectTitle } from './projectTaskTitleContext';

describe('project task title context', () => {
  it('omits the default Base workspace from the project title', () => {
    expect(getProjectTitle({ name: 'Verdent' }, { name: 'Base', type: 'base' })).toBe('Verdent');
  });

  it('keeps non-default workspace names in the project title', () => {
    expect(getProjectTitle({ name: 'Verdent' }, { name: 'feature/publish', type: 'worktree' })).toBe(
      'Verdent · feature/publish',
    );
  });

});
