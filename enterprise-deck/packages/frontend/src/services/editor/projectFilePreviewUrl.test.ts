import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  buildCloudFilePreviewUrl: vi.fn(),
}));

vi.mock('../../utils/imagePreviewUrl', () => ({
  buildCloudFilePreviewUrl: mocks.buildCloudFilePreviewUrl,
}));

import { resolveProjectFilePreviewUrl } from './projectFilePreviewUrl';

describe('resolveProjectFilePreviewUrl', () => {
  beforeEach(() => {
    mocks.buildCloudFilePreviewUrl.mockReset();
  });

  it('uses a file URL for local projects', async () => {
    const url = await resolveProjectFilePreviewUrl({
      filePath: '/workspace/report.pdf',
      projectId: 42,
      projectSource: 'local',
    });

    expect(url).toBe('file:///workspace/report.pdf');
    expect(mocks.buildCloudFilePreviewUrl).not.toHaveBeenCalled();
  });
});
