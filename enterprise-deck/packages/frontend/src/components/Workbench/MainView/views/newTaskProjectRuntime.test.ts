import { describe, expect, it } from 'vitest';

import {
  normalizeProjectRuntime,
  projectPickerLocationForRuntime,
  shouldClearSelectedProjectOnRuntimeChange,
} from './newTaskProjectRuntime';

describe('projectRuntimeLocation', () => {

  it('falls back to Local when the persisted runtime is no longer available', () => {
    expect(normalizeProjectRuntime('cloud', false)).toBe('local');
    expect(normalizeProjectRuntime('ssh', false)).toBe('local');
  });

  it('clears a selected project when its runtime differs from the new selection', () => {
    const localProject = { sourceKind: 'local', type: 'local' };

    expect(shouldClearSelectedProjectOnRuntimeChange(localProject, 'local')).toBe(false);
    expect(shouldClearSelectedProjectOnRuntimeChange(localProject, 'cloud')).toBe(true);
    expect(shouldClearSelectedProjectOnRuntimeChange(undefined, 'local')).toBe(false);
  });

  it('only maps creatable runtimes to a project-creation location', () => {
    expect(projectPickerLocationForRuntime('local')).toBe('local');
    expect(projectPickerLocationForRuntime('cloud')).toBe('cloud');
  });
});
