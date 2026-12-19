import { describe, expect, it, vi } from 'vitest';

import { createProjectForLocation } from './projectCreation';

describe('createProjectForLocation', () => {
  it('rejects Cloud creation before calling a local creator', async () => {
    const createLocalProject = vi.fn(async () => 'local-project');
    const createCloudProject = vi.fn(async () => 'cloud-project');

    expect(() => createProjectForLocation('cloud', { createLocalProject })).toThrow('no longer supported');

    expect(createCloudProject).not.toHaveBeenCalled();
    expect(createLocalProject).not.toHaveBeenCalled();
  });

  it('uses the Local creator only for Local projects', async () => {
    const createLocalProject = vi.fn(async () => 'local-project');
    const createCloudProject = vi.fn(async () => 'cloud-project');

    await expect(
      createProjectForLocation('local', { createLocalProject }),
    ).resolves.toBe('local-project');

    expect(createLocalProject).toHaveBeenCalledOnce();
    expect(createCloudProject).not.toHaveBeenCalled();
  });
});
