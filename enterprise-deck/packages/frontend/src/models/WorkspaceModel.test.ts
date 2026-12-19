import type { WorkspaceWithSessionsData } from '@verdent/main/types';
import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  saveActiveSessionId: vi.fn(),
  gitModelConstructors: [] as unknown[][],
  multiRepoModelConstructors: [] as unknown[][],
}));

vi.mock('@/models/theme', () => ({
  ThemeStore: class {},
  ensureMonacoThemeModelsRegistered: vi.fn(),
}));

vi.mock('@/monaco-worker', () => ({}));

vi.mock('@/components/Workbench/WorkbenchModel', () => ({
  getGlobalWorkbenchModel: vi.fn(() => null),
}));

vi.mock('../components/Chatbox/ChatboxData', () => ({
  ChatboxData: class {},
}));

vi.mock('./AppController', () => ({
  appController: {
    panelVisibility: { terminal: false },
    projects: [],
  },
}));

vi.mock('../services/IPCService', () => ({
  ipcEvent: { on: vi.fn() },
  ipcService: {
    git: {
      checkoutBranch: vi.fn(),
      createBranch: vi.fn(),
      listBranches: vi.fn(),
      stopWatchBranch: vi.fn(),
      watchBranch: vi.fn(),
    },
    sessions: {
      create: vi.fn(),
      fork: vi.fn(),
    },
    workspaces: {
      checkPathExists: vi.fn(() => Promise.resolve({ exists: true })),
      rename: vi.fn(),
      updatePath: vi.fn(),
    },
  },
}));

vi.mock('../utils/WorkspaceStateStorage', () => ({
  loadActiveSessionId: vi.fn(() => undefined),
  saveActiveSessionId: mocks.saveActiveSessionId,
}));

vi.mock('./GitModel', () => ({
  GitModel: class {
    constructor(...args: unknown[]) {
      mocks.gitModelConstructors.push(args);
    }
  },
}));

vi.mock('./MultiRepoModel', () => ({
  MultiRepoModel: class {
    constructor(...args: unknown[]) {
      mocks.multiRepoModelConstructors.push(args);
    }
  },
}));

vi.mock('./TerminalGroupModel', () => ({
  TerminalGroupModel: class {
    empty = true;
    async initTerminals() {}
  },
}));

vi.mock('./SessionModel', () => ({
  SessionModel: class {
    id: string;
    chatTurns: unknown[] = [];
    messageQueue = { load: vi.fn(() => Promise.resolve()) };
    pauseStream = vi.fn();
    releaseHistory = vi.fn();
    loadHistory = vi.fn(() => Promise.resolve());
    reloadHistoryIfNeeded = vi.fn(() => Promise.resolve());
    resumeStream = vi.fn();
    destroy = vi.fn(() => {
      this.releaseHistory();
    });
    hasLoadedHistoryOnce = false;
    historyLoadNeedsRetry = false;
    loading = false;
    status = 'completed';

    get hasUsableHistoryCache() {
      return (
        this.hasLoadedHistoryOnce &&
        (!this.historyLoadNeedsRetry || this.chatTurns.length > 0)
      );
    }

    constructor(data: { id: string; status?: string }) {
      this.id = data.id;
      this.status = data.status ?? 'completed';
    }

    updateSessionData() {}
  },
}));

import { loadActiveSessionId } from '../utils/WorkspaceStateStorage';
import { WorkspaceModel } from './WorkspaceModel';

type TestSession = {
  id: string;
  chatTurns: unknown[];
  messageQueue: { load: ReturnType<typeof vi.fn> };
  pauseStream: ReturnType<typeof vi.fn>;
  releaseHistory: ReturnType<typeof vi.fn>;
  loadHistory: ReturnType<typeof vi.fn>;
  reloadHistoryIfNeeded: ReturnType<typeof vi.fn>;
  resumeStream: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
  hasLoadedHistoryOnce: boolean;
  historyLoadNeedsRetry: boolean;
  readonly hasUsableHistoryCache: boolean;
  loading: boolean;
  status: string;
};

function createWorkspaceData(
  sessionIds: string[],
  statusBySessionId: Record<string, 'running' | 'completed'> = {},
): WorkspaceWithSessionsData {
  const now = new Date('2026-05-27T00:00:00.000Z');
  return {
    id: 'workspace-1',
    projectId: 1,
    name: 'Base',
    path: '/demo',
    type: 'base',
    archived: false,
    isVirtual: false,
    createdAt: now,
    updatedAt: now,
    sessions: sessionIds.map(id => ({
      id,
      name: id,
      nameManuallyEdited: false,
      status: statusBySessionId[id] ?? 'completed',
      agentType: 'verdent',
      workingDir: '/demo',
      settings: undefined,
      workingDirMode: 'base',
      archived: false,
      unread: false,
      pinned: false,
      pinnedAt: null,
      lastViewedAt: null,
      runStartedAt: now,
      createdAt: now,
      updatedAt: now,
      projectId: 1,
      workspaceId: 'workspace-1',
      agentSessionId: null,
      resourceBucketId: null,
      parentSessionId: null,
      forkedBeforeMessageId: null,
      orchestratorSessionId: null,
      gatewayChannelId: null,
      gatewayThreadId: null,
      isLongRun: false,
    })),
  };
}

function getSession(workspace: WorkspaceModel, sessionId: string): TestSession {
  const session = workspace.findSessionById(sessionId) as unknown as TestSession | undefined;
  if (!session) throw new Error(`Missing test session ${sessionId}`);
  return session;
}

describe('WorkspaceModel recent history cache', () => {
  beforeEach(() => {
    vi.mocked(loadActiveSessionId).mockReturnValue(undefined);
    mocks.saveActiveSessionId.mockClear();
    mocks.gitModelConstructors.length = 0;
    mocks.multiRepoModelConstructors.length = 0;
  });

  it('restores active session id without hydrating it during construction', () => {
    vi.mocked(loadActiveSessionId).mockReturnValue('s1');

    const workspace = new WorkspaceModel(createWorkspaceData(['s1', 's2']));
    const session = getSession(workspace, 's1');

    expect(workspace.activeSession?.id).toBe('s1');
    expect(session.resumeStream).not.toHaveBeenCalled();
    expect(session.reloadHistoryIfNeeded).not.toHaveBeenCalled();
    expect(session.messageQueue.load).not.toHaveBeenCalled();
    expect(mocks.saveActiveSessionId).not.toHaveBeenCalled();
  });

  it('hydrates a restored active session when it is selected explicitly', () => {
    vi.mocked(loadActiveSessionId).mockReturnValue('s1');

    const workspace = new WorkspaceModel(createWorkspaceData(['s1', 's2']));
    workspace.selectSession('s1');

    expect(getSession(workspace, 's1').resumeStream).toHaveBeenCalledTimes(1);
    expect(getSession(workspace, 's1').reloadHistoryIfNeeded).toHaveBeenCalledTimes(1);
    expect(getSession(workspace, 's1').messageQueue.load).toHaveBeenCalledTimes(1);
    expect(mocks.saveActiveSessionId).not.toHaveBeenCalled();
  });

  it('can select a session without loading history for owner-specific views', () => {
    const workspace = new WorkspaceModel(createWorkspaceData(['s1', 's2']));

    workspace.selectSession('s1', { loadHistory: false });

    expect(workspace.activeSession?.id).toBe('s1');
    expect(getSession(workspace, 's1').resumeStream).toHaveBeenCalledTimes(1);
    expect(getSession(workspace, 's1').reloadHistoryIfNeeded).not.toHaveBeenCalled();
    expect(getSession(workspace, 's1').messageQueue.load).toHaveBeenCalledTimes(1);
  });

  it('keeps recently selected session histories when switching', () => {
    const workspace = new WorkspaceModel(createWorkspaceData(['s1', 's2']));

    workspace.selectSession('s1');
    workspace.selectSession('s2');

    expect(getSession(workspace, 's1').pauseStream).toHaveBeenCalledTimes(1);
    expect(getSession(workspace, 's1').releaseHistory).not.toHaveBeenCalled();
    expect(getSession(workspace, 's2').reloadHistoryIfNeeded).toHaveBeenCalledTimes(1);
  });

  it('releases the least recently selected history beyond twenty sessions', () => {
    const sessionIds = Array.from({ length: 21 }, (_, index) => `s${index + 1}`);
    const workspace = new WorkspaceModel(createWorkspaceData(sessionIds));

    for (const sessionId of sessionIds) {
      workspace.selectSession(sessionId);
    }

    expect(getSession(workspace, 's1').releaseHistory).toHaveBeenCalledTimes(1);
    for (const sessionId of sessionIds.slice(1)) {
      expect(getSession(workspace, sessionId).releaseHistory).not.toHaveBeenCalled();
    }
  });

  it('prefetches completed inactive session history even when live turns already exist', async () => {
    const workspace = new WorkspaceModel(createWorkspaceData(['s1', 's2']));
    const session = getSession(workspace, 's2');
    session.chatTurns = [{ id: 'live-turn' }];

    await workspace.prefetchSessionHistory('s2');

    expect(session.loadHistory).toHaveBeenCalledTimes(1);
    expect(session.reloadHistoryIfNeeded).not.toHaveBeenCalled();
    expect(workspace.activeSession).toBeUndefined();
  });

  it('prefetches a restored session that is remembered but not hydrated', async () => {
    vi.mocked(loadActiveSessionId).mockReturnValue('s1');
    const workspace = new WorkspaceModel(createWorkspaceData(['s1', 's2']));
    const restoredSession = getSession(workspace, 's1');

    await workspace.prefetchSessionHistory('s1');

    expect(restoredSession.loadHistory).toHaveBeenCalledTimes(1);
  });

  it('skips history prefetch for active, running, cached, or loading sessions', async () => {
    const workspace = new WorkspaceModel(
      createWorkspaceData(['active', 'running', 'cached', 'loading'], { running: 'running' }),
    );
    workspace.selectSession('active');
    const activeSession = getSession(workspace, 'active');
    const runningSession = getSession(workspace, 'running');
    const cachedSession = getSession(workspace, 'cached');
    const loadingSession = getSession(workspace, 'loading');
    activeSession.reloadHistoryIfNeeded.mockClear();
    cachedSession.hasLoadedHistoryOnce = true;
    loadingSession.loading = true;

    await Promise.all([
      workspace.prefetchSessionHistory('active'),
      workspace.prefetchSessionHistory('running'),
      workspace.prefetchSessionHistory('cached'),
      workspace.prefetchSessionHistory('loading'),
    ]);

    expect(activeSession.loadHistory).not.toHaveBeenCalled();
    expect(runningSession.loadHistory).not.toHaveBeenCalled();
    expect(cachedSession.loadHistory).not.toHaveBeenCalled();
    expect(loadingSession.loadHistory).not.toHaveBeenCalled();
  });

  it('retries hover prefetch when the previous history load failed without turns', async () => {
    const workspace = new WorkspaceModel(createWorkspaceData(['s1']));
    const session = getSession(workspace, 's1');
    session.hasLoadedHistoryOnce = true;
    session.historyLoadNeedsRetry = true;

    await workspace.prefetchSessionHistory('s1');

    expect(session.loadHistory).toHaveBeenCalledTimes(1);
  });

  it('rehydrates the active session when its cached history needs recovery', () => {
    const workspace = new WorkspaceModel(createWorkspaceData(['s1']));
    workspace.selectSession('s1');
    const session = getSession(workspace, 's1');
    session.reloadHistoryIfNeeded.mockClear();
    session.hasLoadedHistoryOnce = true;
    session.historyLoadNeedsRetry = true;

    workspace.selectSession('s1');

    expect(session.reloadHistoryIfNeeded).toHaveBeenCalledTimes(1);
  });

  it('keeps active history while bounding hover-prefetched histories', async () => {
    const sessionIds = Array.from({ length: 21 }, (_, index) => `s${index + 1}`);
    const workspace = new WorkspaceModel(createWorkspaceData(sessionIds));
    workspace.selectSession('s1');

    for (const sessionId of sessionIds.slice(1)) {
      await workspace.prefetchSessionHistory(sessionId);
    }

    expect(getSession(workspace, 's1').releaseHistory).not.toHaveBeenCalled();
    expect(getSession(workspace, 's2').releaseHistory).toHaveBeenCalledTimes(1);
    for (const sessionId of sessionIds.slice(2)) {
      expect(getSession(workspace, sessionId).releaseHistory).not.toHaveBeenCalled();
    }
  });

  it('forces history refresh for cached running sessions after reselecting', () => {
    const workspace = new WorkspaceModel(createWorkspaceData(['s1', 's2'], { s1: 'running' }));

    workspace.selectSession('s1');
    workspace.selectSession('s2');
    workspace.selectSession('s1');

    expect(getSession(workspace, 's1').reloadHistoryIfNeeded).toHaveBeenLastCalledWith({
      force: true,
    });
  });

  it('destroys every owned session when the workspace is destroyed', () => {
    const workspace = new WorkspaceModel(createWorkspaceData(['s1', 's2']));
    const firstSession = getSession(workspace, 's1');
    const secondSession = getSession(workspace, 's2');

    workspace.destroy();

    expect(firstSession.destroy).toHaveBeenCalledTimes(1);
    expect(secondSession.destroy).toHaveBeenCalledTimes(1);
  });

  it('prunes omitted sessions by default when a workspace refresh provides a complete list', () => {
    const workspace = new WorkspaceModel(createWorkspaceData(['s1', 's2', 's3']));

    workspace.selectSession('s1');
    const omittedSession = getSession(workspace, 's3');
    workspace.updateData(createWorkspaceData(['s2']));

    expect(workspace.findSessionById('s3')).toBeUndefined();
    expect(omittedSession.releaseHistory).not.toHaveBeenCalled();
  });

  it('preserves existing sessions when a workspace refresh is marked as snapshot data', () => {
    const workspace = new WorkspaceModel(createWorkspaceData(['s1', 's2', 's3']));

    workspace.selectSession('s1');
    const activeSession = getSession(workspace, 's1');
    const omittedSession = getSession(workspace, 's3');
    workspace.updateData(createWorkspaceData(['s2']), { authority: 'snapshot' });

    expect(workspace.activeSession?.id).toBe('s1');
    expect(workspace.findSessionById('s1')).toBe(activeSession);
    expect(workspace.findSessionById('s3')).toBe(omittedSession);
    expect(activeSession.releaseHistory).not.toHaveBeenCalled();
    expect(omittedSession.releaseHistory).not.toHaveBeenCalled();
    expect(mocks.saveActiveSessionId).toHaveBeenCalledWith(
      'local:project:1:workspace:workspace-1',
      's1',
    );
  });

});
