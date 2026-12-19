import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  generateSessionCommitMessage: vi.fn(() => Promise.resolve('feat: use configured model')),
  getConfiguredModelOptions: vi.fn(() => ({ model: 'local-selected' })),
  projectByIdMap: new Map<
    number,
    {
      activeSession?: {
        chatboxData?: { agentModel?: string };
        lastTurn?: { agentModel?: string };
      };
    }
  >(),
}));

vi.mock('../services/IPCService', () => ({
  ipcService: {
    git: {
      generateSessionCommitMessage: mocks.generateSessionCommitMessage,
    },
  },
}));

vi.mock('./AppController', () => ({
  appController: {
    user: {
      getConfiguredModelOptions: mocks.getConfiguredModelOptions,
    },
    projectByIdMap: mocks.projectByIdMap,
  },
}));

vi.mock('../components/AppViewModel', () => ({
  appViewModel: { showErrorToast: vi.fn() },
}));

vi.mock('../components/Toast', () => ({
  toastController: { error: vi.fn() },
}));

import { GitModel } from './GitModel';

describe('GitModel configured-model commit message generation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.projectByIdMap.clear();
    mocks.projectByIdMap.set(1, {
      activeSession: {
        chatboxData: { agentModel: 'local-newly-selected' },
        lastTurn: { agentModel: 'local-previous-turn' },
      },
    });
  });

  it.each(['codex/default', 'claudecode/default'])('uses the selected CLI for %s', async key => {
    mocks.projectByIdMap.set(1, { activeSession: { chatboxData: { agentModel: key } } });
    const model = new GitModel(1, '/repo');
    model.gitStatus = {
      branch: 'main', ahead: 0, behind: 0, upstream: null, hasRemote: false,
      staged: [{ path: 'a.ts', status: 'modified', staged: true }],
      unstaged: [], untracked: [], conflicted: [],
      isMergeInProgress: false, isRebaseInProgress: false,
    };
    await model.generateCommitMessage();
    expect(mocks.getConfiguredModelOptions).not.toHaveBeenCalled();
    expect(mocks.generateSessionCommitMessage).toHaveBeenCalledWith(1, '/repo', { model: key });
  });

  it('uses the current chatbox model instead of the previous turn model when resolving configured model options', async () => {
    const model = new GitModel(1, '/repo');
    model.gitStatus = {
      branch: 'main',
      ahead: 0,
      behind: 0,
      upstream: null,
      hasRemote: false,
      staged: [{ path: 'src/index.ts', status: 'modified', staged: true }],
      unstaged: [],
      untracked: [],
      conflicted: [],
      isMergeInProgress: false,
      isRebaseInProgress: false,
    };

    await model.generateCommitMessage();

    expect(mocks.getConfiguredModelOptions).toHaveBeenCalledWith('local-newly-selected');
    expect(mocks.generateSessionCommitMessage).toHaveBeenCalledWith(1, '/repo', {
      model: 'local-selected',
    });
  });

  it('falls back to the previous turn model when the chatbox has no model selection', async () => {
    mocks.projectByIdMap.set(1, {
      activeSession: { lastTurn: { agentModel: 'local-previous-turn' } },
    });
    const model = new GitModel(1, '/repo');
    model.gitStatus = {
      branch: 'main',
      ahead: 0,
      behind: 0,
      upstream: null,
      hasRemote: false,
      staged: [{ path: 'src/index.ts', status: 'modified', staged: true }],
      unstaged: [],
      untracked: [],
      conflicted: [],
      isMergeInProgress: false,
      isRebaseInProgress: false,
    };

    await model.generateCommitMessage();

    expect(mocks.getConfiguredModelOptions).toHaveBeenCalledWith('local-previous-turn');
  });
});
