import type { UserMessageBody } from '@verdent/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getCurrentBranchName: vi.fn(() => Promise.resolve('main')),
  getHeadCommit: vi.fn(() => Promise.resolve('abc123')),
}));

vi.mock('../services/IPCService', () => ({
  ipcService: {
    git: {
      getCurrentBranchName: mocks.getCurrentBranchName,
      getHeadCommit: mocks.getHeadCommit,
    },
  },
}));

vi.mock('../models/AppController', () => ({
  appController: {
    agentModels: [{ key: 'model-a', label: 'Model A' }],
  },
}));

vi.mock('../components/AppViewModel', () => ({
  appViewModel: {
    showErrorToast: vi.fn(),
  },
}));

function createMessage(mode: 'normal' | 'longrun'): UserMessageBody {
  return {
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'hello' }] }],
    mode,
    thinkLevel: 0,
  } as UserMessageBody;
}

describe('sendMultiModelMessages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentBranchName.mockResolvedValue('main');
    mocks.getHeadCommit.mockResolvedValue('abc123');
  });

  it('normalizes stale LongRun mode when creating anchor and child sessions', async () => {
    const { sendMultiModelMessages } = await import('./multiModelSend');
    const anchorSession = { id: 'anchor-session' };
    const childSession = {
      id: 'child-session',
      updateChatboxAgentConfigData: vi.fn(),
      chatboxData: {
        setSelection: vi.fn(),
        setMode: vi.fn(),
        setUserConfiged: vi.fn(),
      },
      sendMessage: vi.fn(() => Promise.resolve()),
    };
    const createSession = vi.fn(() => Promise.resolve(anchorSession));
    const createChildSession = vi.fn(() => Promise.resolve(childSession));
    const virtualWorkspace = {
      id: 'virtual-workspace',
      createSession: createChildSession,
    };
    const project = {
      registerMultiModelGroup: vi.fn(),
      createWorkspace: vi.fn(() => Promise.resolve(virtualWorkspace)),
      deleteWorkspace: vi.fn(() => Promise.resolve()),
      deleteSession: vi.fn(() => Promise.resolve()),
      setMultiModelDisplaySession: vi.fn(),
      multiModelGroups: new Map([
        [
          'anchor-session',
          {
            parentSessionId: 'anchor-session',
            sourceWorkspaceId: 'workspace-1',
            items: [],
          },
        ],
      ]),
    };
    project.registerMultiModelGroup.mockImplementation(group => {
      project.multiModelGroups.set(group.parentSessionId, group);
    });
    const workspace = {
      id: 'workspace-1',
      projectId: 1,
      path: '/tmp/project',
      createSession,
      currentBranch: { name: 'main' },
    };

    await sendMultiModelMessages({
      project: project as never,
      workspace: workspace as never,
      models: ['model-a'],
      message: createMessage('longrun'),
      attachedImages: [],
      source: 'click',
      page: 'home',
      getMultiModelThinkLevel: () => undefined,
    });
    await Promise.resolve();

    expect(createSession).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: undefined,
        initialStatus: 'completed',
        baseCommitHash: 'abc123',
      }),
    );
    expect(createChildSession).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: undefined,
        parentSessionId: 'anchor-session',
        multiModelKey: 'model-a',
      }),
    );
    expect(childSession.updateChatboxAgentConfigData).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'normal',
      }),
    );
    expect(childSession.chatboxData.setMode).toHaveBeenCalledWith('normal');
    expect(childSession.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'normal',
      }),
      [],
      expect.objectContaining({
        source: 'click',
        page: 'home',
      }),
    );
  });
});
