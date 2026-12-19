import type { UserMessageBody } from '@verdent/shared';
import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  generateProjectName: vi.fn(() => Promise.resolve('local-project')),
  getDefaultProjectDir: vi.fn(() => Promise.resolve('/projects')),
}));

vi.mock('../services/IPCService', () => ({
  ipcService: {
    projects: {
      generateProjectName: mocks.generateProjectName,
      getDefaultProjectDir: mocks.getDefaultProjectDir,
    },
  },
}));

import { DraftProjectModel } from './DraftProjectModel';

describe('DraftProjectModel configured-model project naming', () => {
  it('uses the pending message model when resolving configured model options', async () => {
    const getModelOptions = vi.fn(() => ({ model: 'local-selected' }));
    const model = new DraftProjectModel(getModelOptions);
    const message: UserMessageBody = {
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Create a dashboard' }] }],
      agentModel: 'local-selected',
      thinkLevel: 0,
    };

    await model.show({ message, attachedImages: [] }, 'button');

    expect(getModelOptions).toHaveBeenCalledWith('local-selected');
    expect(mocks.generateProjectName).toHaveBeenCalledWith(
      'Create a dashboard',
      expect.any(String),
      undefined,
      { model: 'local-selected' },
    );
  });
});
