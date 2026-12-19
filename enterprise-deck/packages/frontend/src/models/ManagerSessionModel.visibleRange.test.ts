import type { ProjectWithWorkspacesData } from '@verdent/main/types';
import type { ChatTurnData, UserMessageBody } from '@verdent/shared';
import { ChatTurnStateMachine } from '@verdent/shared/functions';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const managerSession = {
    id: 'manager-session',
    gatewayChannelId: null,
    orchestratorSessionId: null,
    preloadSidebarSummary: vi.fn<() => Promise<void>>(),
    reloadHistoryIfNeeded: vi.fn<() => Promise<void>>(),
    invalidatePersistentHistory: vi.fn<() => void>(),
    loadHistory: vi.fn<() => Promise<void>>(),
    markAsRead: vi.fn<(_: { manual?: boolean }) => Promise<void>>(),
    messageQueue: {
      load: vi.fn<() => Promise<void>>(),
    },
    chatTurns: [] as ChatTurnData[],
  };
  const otherManagerSession = {
    id: 'other-manager-session',
    gatewayChannelId: null,
    orchestratorSessionId: null,
    preloadSidebarSummary: vi.fn<() => Promise<void>>(),
    reloadHistoryIfNeeded: vi.fn<() => Promise<void>>(),
    invalidatePersistentHistory: vi.fn<() => void>(),
    loadHistory: vi.fn<() => Promise<void>>(),
    markAsRead: vi.fn<(_: { manual?: boolean }) => Promise<void>>(),
    messageQueue: {
      load: vi.fn<() => Promise<void>>(),
    },
    chatTurns: [] as ChatTurnData[],
  };
  const workspace = {
    id: 'workspace-1',
    sessions: [managerSession, otherManagerSession],
    activeSessionId: 'manager-session',
    get activeSession() {
      return workspace.sessions.find(session => session.id === workspace.activeSessionId);
    },
    get managerSessions() {
      return workspace.sessions.filter(session => !session.gatewayChannelId);
    },
    get orderedSessions() {
      return workspace.sessions;
    },
    findSessionById: vi.fn((sessionId?: string) =>
      workspace.sessions.find(session => session.id === sessionId),
    ),
    selectSession: vi.fn((sessionId: string) => {
      workspace.activeSessionId = sessionId;
    }),
  };
  const getOrCreateManager = vi.fn<() => Promise<ProjectWithWorkspacesData>>();
  const getManagerActiveSessionId = vi.fn<() => Promise<string | null>>();
  const onProjectOpened = vi.fn<() => Promise<void>>();
  const setManagerActiveSession = vi.fn<() => void>();
  const getChannelSummaries = vi.fn<() => Promise<[]>>();
  const getChannelSummaryBatch = vi.fn<() => Promise<[]>>();
  const getGatewayChannelReadState = vi.fn<
    () => Promise<{ version: 1; channels: { channelId: string; readMessageId: number }[] }>
  >();
  const markGatewayChannelRead = vi.fn<() => Promise<unknown>>();
  const appViewModel = {
    activeRightPanel: null as 'project' | 'task' | 'embedded' | null,
    setActiveRightPanel: vi.fn<(key: string | null) => void>(),
  };
  type HistoryWindowSnapshot = {
    turns: ChatTurnData[];
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    totalTurnCount: number;
    loadedStartIndex: number;
    anchorIndex?: number;
  };
  const getHistoryWindow = vi.fn<() => Promise<HistoryWindowSnapshot>>();
  const createHistorySnapshot = (turns: ChatTurnData[]): HistoryWindowSnapshot => ({
    turns,
    hasMoreBefore: false,
    hasMoreAfter: false,
    totalTurnCount: turns.length,
    loadedStartIndex: 0,
  });

  return {
    workspace,
    managerSession,
    otherManagerSession,
    getOrCreateManager,
    getManagerActiveSessionId,
    onProjectOpened,
    setManagerActiveSession,
    getChannelSummaries,
    getChannelSummaryBatch,
    getGatewayChannelReadState,
    markGatewayChannelRead,
    getHistoryWindow,
    createHistorySnapshot,
    appViewModel,
  };
});

vi.mock('@/components/Workbench/WorkbenchModel', () => ({
  getGlobalWorkbenchModel: vi.fn(() => null),
}));

vi.mock('../services/ServiceBridge', () => ({
  isWebMode: () => true,
}));

vi.mock('@/components/AppViewModel', () => ({
  appViewModel: mocks.appViewModel,
}));

vi.mock('@/components/Chatbox/ChatboxData', () => ({
  ChatboxData: class ChatboxData {
    selection = { type: 'single', id: 'claude-opus-4-6', thinkLevel: 1 };

    setMode() {}

    enableSync() {}

    loadSelection() {}

    setSelection(selection: unknown) {
      this.selection = selection as typeof this.selection;
    }
  },
}));

vi.mock('../services/IPCService', () => ({
  ipcEvent: {
    on: vi.fn(),
    removeAllListeners: vi.fn(),
    eventNames: vi.fn(() => []),
    postMessage: vi.fn(),
  },
  ipcService: {
    projects: {
      getOrCreateManager: mocks.getOrCreateManager,
      getManagerActiveSessionId: mocks.getManagerActiveSessionId,
      onProjectOpened: mocks.onProjectOpened,
      setManagerActiveSession: mocks.setManagerActiveSession,
    },
    sessions: {
      getChannelSummaries: mocks.getChannelSummaries,
      getChannelSummaryBatch: mocks.getChannelSummaryBatch,
      getGatewayChannelReadState: mocks.getGatewayChannelReadState,
      markGatewayChannelRead: mocks.markGatewayChannelRead,
      getHistoryWindow: mocks.getHistoryWindow,
    },
    taskflowRender: {
      getEnvelope: vi.fn(() => Promise.resolve(null)),
      listTemplates: vi.fn(() => Promise.resolve([])),
      hasPendingPatch: vi.fn(() => Promise.resolve(false)),
    },
  },
}));

vi.mock('./ProjectModel', () => ({
  ProjectModel: class ProjectModel {
    id = 57;
    path = '/tmp/manager';
    baseWorkspace = mocks.workspace;

    constructor() {}
  },
}));

const turnStateMachine = new ChatTurnStateMachine();

function createUserBody(text: string): UserMessageBody {
  return {
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
    thinkLevel: 0,
  };
}

function createTurn(id: number, text: string): ChatTurnData {
  return turnStateMachine.reduce(turnStateMachine.getInitialState(String(id)), {
    type: 'user-message',
    msgId: id,
    message: createUserBody(text),
  });
}

function createTurnWithBoundaryId(id: number | string, text: string): ChatTurnData {
  return turnStateMachine.reduce(turnStateMachine.getInitialState(String(id)), {
    type: 'user-message',
    msgId: id,
    message: createUserBody(text),
  });
}

function createHiddenReplyTurn(id: number, text: string): ChatTurnData {
  const turn = createTurn(id, text);
  return {
    ...turn,
    metadata: {
      ...turn.metadata,
      parentMsgId: 'parent-message',
    },
  };
}

function createGatewayTurn(id: number, text: string, conversationId: string): ChatTurnData {
  return turnStateMachine.reduce(turnStateMachine.getInitialState(String(id)), {
    type: 'user-message',
    msgId: id,
    message: createUserBody(text),
    metadata: {
      gateway: {
        conversationId,
        handle: {
          channelType: 'feishu',
          accountId: 'default',
          messageId: `om_${id}`,
          sessionType: 'group',
          sender: { id: 'ou_user_1', displayName: '吴霞' },
          target: { id: 'oc_group_1', displayName: 'wuxia-test-manager', threadId: null },
          routing: {
            originatingChannel: 'feishu',
            originatingTarget: 'chat:oc_group_1',
            threadId: null,
          },
        },
      },
    },
    userMessageTimestamp: 1_700_000_000_000 + id,
  });
}

import { ManagerSessionModel, planCurrentViewSliceFetch } from './ManagerSessionModel';
import { GatewayModel } from './GatewayModel';

describe('ManagerSessionModel visible range fetching', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getHistoryWindow.mockReset();
    Object.assign(mocks.managerSession, { gatewayChannelId: null });
    Object.assign(mocks.otherManagerSession, { gatewayChannelId: null });
    mocks.managerSession.chatTurns = [];
    mocks.otherManagerSession.chatTurns = [];
    mocks.workspace.sessions = [mocks.managerSession, mocks.otherManagerSession];
    mocks.workspace.activeSessionId = 'manager-session';
    mocks.getOrCreateManager.mockResolvedValue({
      id: 57,
      name: 'Manager',
      path: '/tmp/manager',
      type: 'local',
      userId: 'user-1',
      lastOpenedAt: null,
      settings: {},
      createdAt: new Date(),
      updatedAt: new Date(),
      workspaces: [],
    } as unknown as ProjectWithWorkspacesData);
    mocks.getManagerActiveSessionId.mockResolvedValue('manager-session');
    mocks.onProjectOpened.mockResolvedValue();
    mocks.getChannelSummaries.mockResolvedValue([]);
    mocks.getChannelSummaryBatch.mockResolvedValue([]);
    mocks.getGatewayChannelReadState.mockResolvedValue({ version: 1, channels: [] });
    mocks.markGatewayChannelRead.mockResolvedValue(undefined);
    mocks.getHistoryWindow.mockResolvedValue(mocks.createHistorySnapshot([]));
  });

  it('uses the Eco manager default model during initialization when Eco Mode is active', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: {
        canUseByok: true,
        isEcoMode: true,
        ecoManagerDefaultModelKey: 'kimi-k2.5',
      },
    });

    await model.init('user-1');

    expect(model.chatboxData.selection).toEqual({
      type: 'single',
      id: 'kimi-k2.5',
      thinkLevel: 1,
    });
  });

  it('loads channel state for multiple manager sessions through one batch request', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');
    await Promise.resolve();
    mocks.getChannelSummaryBatch.mockClear();
    mocks.getChannelSummaries.mockClear();

    await model.loadChannelSummaries();

    expect(mocks.getChannelSummaryBatch).toHaveBeenCalledOnce();
    expect(mocks.getChannelSummaryBatch).toHaveBeenCalledWith([
      'manager-session',
      'other-manager-session',
    ]);
    expect(mocks.getChannelSummaries).not.toHaveBeenCalled();
  });

  it('persists the channel read cursor when opening an unread channel', async () => {
    const gateway = new GatewayModel();
    gateway.bindingsConfig = {
      version: 1,
      managerBots: [],
      conversationBindings: [
        {
          id: 'conv-feishu-default-oc-group-1',
          botBindingId: 'bot-feishu-default-manager-session',
          channelType: 'feishu',
          accountId: 'default',
          conversationId: 'feishu:default:oc_group_1',
          allowListId: 'oc_group_1',
          sessionType: 'group',
          managerSessionId: 'manager-session',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    };
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
      gateway,
    });
    await model.init('user-1');
    mocks.managerSession.chatTurns = [
      createGatewayTurn(12, 'from channel', 'feishu:default:oc_group_1'),
    ];

    model.selectGatewayChannel('oc_group_1');

    expect(mocks.markGatewayChannelRead).toHaveBeenCalledWith(
      'manager-session',
      'oc_group_1',
      12,
    );
    expect(model.gatewayChannels.find(channel => channel.channelId === 'oc_group_1')?.unread).toBe(
      false,
    );
  });

  it('continues fetching when a requested manager visible range is only covered by raw hidden turns', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');
    mocks.workspace.activeSessionId = 'manager-session';

    const initialTurns = [
      ...Array.from({ length: 10 }, (_, index) =>
        createHiddenReplyTurn(index + 1, `hidden ${index + 1}`),
      ),
      ...Array.from({ length: 70 }, (_, index) => createTurn(index + 11, `visible ${index + 11}`)),
    ];
    model.mainHistoryState = {
      turns: initialTurns,
      hasMore: false,
      hasMoreAfter: true,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 100,
      loadedStartIndex: 0,
    };
    model.mainHistorySessionId = model.session?.id ?? 'manager-session';

    expect(model.currentViewVisibleWindow.loadedEndIndex).toBe(70);
    mocks.getHistoryWindow.mockClear();
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: Array.from({ length: 10 }, (_, index) =>
        createTurn(index + 81, `visible ${index + 81}`),
      ),
      hasMoreBefore: false,
      hasMoreAfter: true,
      totalTurnCount: 100,
      loadedStartIndex: 80,
    });

    const result = await model.fetchCurrentViewSlice(70, 80);

    expect(mocks.getHistoryWindow).toHaveBeenCalledWith('manager-session', {
      cursor: { type: 'after', userMessageId: 80 },
      limit: 50,
      excludeChannels: true,
    });
    expect(result).toEqual({ status: 'covered' });
    expect(model.currentViewVisibleWindow.loadedEndIndex).toBe(80);
  });

  it('rebuilds the selected manager channel history after rollback', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    const channelId = 'oc_group_1';
    const keptTurn = createGatewayTurn(1, 'kept', `feishu:default:${channelId}`);
    const rolledBackTurn = createGatewayTurn(2, 'rolled back', `feishu:default:${channelId}`);
    mocks.managerSession.chatTurns = [keptTurn];
    model.channelHistoryMap.set(channelId, {
      turns: [keptTurn, rolledBackTurn],
      hasMore: false,
      hasMoreAfter: false,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 2,
      loadedStartIndex: 0,
    });
    model.selectGatewayChannel(channelId);
    mocks.getHistoryWindow.mockReset();
    mocks.getHistoryWindow
      .mockResolvedValueOnce(mocks.createHistorySnapshot([]))
      .mockResolvedValueOnce(mocks.createHistorySnapshot([keptTurn]));

    await model.refreshAfterHistoryReset('manager-session');

    expect(model.currentViewChatTurns.map(turn => turn.userMessageId)).toEqual([1]);
    expect(mocks.getHistoryWindow).toHaveBeenLastCalledWith('manager-session', {
      limit: 80,
      channelId,
    });
  });

  it('ignores a channel history response that started before rollback', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    const channelId = 'oc_group_1';
    const keptTurn = createGatewayTurn(1, 'kept', `feishu:default:${channelId}`);
    const rolledBackTurn = createGatewayTurn(2, 'rolled back', `feishu:default:${channelId}`);
    let resolveOldLoad:
      | ((snapshot: ReturnType<typeof mocks.createHistorySnapshot>) => void)
      | undefined;
    mocks.getHistoryWindow.mockReset();
    mocks.getHistoryWindow
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveOldLoad = resolve;
          }),
      )
      .mockResolvedValueOnce(mocks.createHistorySnapshot([]))
      .mockResolvedValueOnce(mocks.createHistorySnapshot([keptTurn]));

    const oldLoad = model.loadChannelHistory(channelId);
    mocks.managerSession.chatTurns = [keptTurn];
    model.selectGatewayChannel(channelId);

    await model.refreshAfterHistoryReset('manager-session');
    expect(model.currentViewChatTurns.map(turn => turn.userMessageId)).toEqual([1]);

    resolveOldLoad?.(mocks.createHistorySnapshot([keptTurn, rolledBackTurn]));
    await oldLoad;

    expect(model.currentViewChatTurns.map(turn => turn.userMessageId)).toEqual([1]);
  });

  it.each(['slack', 'line'])('loads %s history from the correct session owner', async channelType => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    const channelSession = {
      ...mocks.otherManagerSession,
      id: 'im-channel-session',
      gatewayChannelId: `${channelType}:bot:im-user`,
      orchestratorSessionId: mocks.managerSession.id,
      hasLoadedHistoryOnce: false,
      loadHistory: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    };
    mocks.workspace.sessions.push(channelSession);
    model.selectGatewayChannel('im-user');

    if (channelType === 'line') {
      await vi.waitFor(() => expect(mocks.getHistoryWindow).toHaveBeenCalledWith(
        'manager-session', expect.objectContaining({ channelId: 'im-user' }),
      ));
      expect(channelSession.loadHistory).not.toHaveBeenCalled();
    } else {
      await vi.waitFor(() => expect(channelSession.loadHistory).toHaveBeenCalledOnce());
      expect(mocks.getHistoryWindow).not.toHaveBeenCalled();
      expect(model.channelHistoryMap.has('im-user')).toBe(false);
    }
  });

  it('resolves embedded feed locate requested transactions inside the manager model', async () => {
    const loadAroundMessage = vi.fn().mockResolvedValue(4);
    const embeddedSession = {
      id: 'embedded-session',
      loadAroundMessage,
      loadHistory: vi.fn<() => Promise<void>>(),
      resumeStream: vi.fn(),
      markAsRead: vi.fn<(_: { manual?: boolean }) => Promise<void>>(),
      messageQueue: {
        load: vi.fn<() => Promise<void>>(),
      },
    };
    const embeddedWorkspace = {
      findSessionById: vi.fn((sessionId?: string) =>
        sessionId === embeddedSession.id ? embeddedSession : undefined,
      ),
    };
    const embeddedProject = {
      id: 7,
      sourceKind: 'local',
      workspaces: [embeddedWorkspace],
    };
    const model = new ManagerSessionModel({
      projects: [embeddedProject],
      agentModels: [],
      user: { canUseByok: true },
    } as never);

    model.embeddedSessionPane.openSessionRef({
      source: 'local',
      projectId: embeddedProject.id,
      sessionId: embeddedSession.id,
    });

    model.startFeedLocateTransaction({
      surface: 'embedded',
      sessionId: embeddedSession.id,
      channelId: null,
      targetMessageId: 101,
      historyStrategy: 'around-message',
    });

    await Promise.resolve();
    await Promise.resolve();

    expect(loadAroundMessage).toHaveBeenCalledWith(101);
    expect(model.feedLocateTransaction).toEqual(
      expect.objectContaining({
        surface: 'embedded',
        sessionId: embeddedSession.id,
        index: 4,
        targetMessageId: 101,
        phase: 'window-committed',
      }),
    );
  });

  it('keeps live tail turns out of a non-tail manager history window', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');
    mocks.workspace.activeSessionId = 'manager-session';

    model.mainHistoryState = {
      turns: [createTurn(100, 'old first'), createTurn(101, 'old second')],
      hasMore: true,
      hasMoreAfter: true,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 600,
      loadedStartIndex: 100,
    };
    model.mainHistorySessionId = model.session?.id ?? 'manager-session';
    mocks.managerSession.chatTurns = [{ ...createTurn(500, 'latest live'), wip: true }];

    expect(model.mainChatTurns.map(turn => turn.userMessageId)).toEqual([100, 101]);
    expect(model.mainLiveTailTurns).toEqual([]);
    expect(model.currentViewVisibleWindow.loadedEndIndex).toBe(102);
    expect(model.currentViewTotalTurnCount).toBe(600);
  });

  it('appends live tail turns to the data window when manager history is at the tail', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');
    mocks.workspace.activeSessionId = 'manager-session';

    model.mainHistoryState = {
      turns: [createTurn(100, 'latest persisted first'), createTurn(101, 'latest persisted second')],
      hasMore: true,
      hasMoreAfter: false,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 102,
      loadedStartIndex: 100,
    };
    model.mainHistorySessionId = model.session?.id ?? 'manager-session';
    mocks.managerSession.chatTurns = [{ ...createTurn(102, 'latest live'), wip: true }];

    expect(model.mainLiveTailTurns.map(turn => turn.userMessageId)).toEqual([102]);
    expect(model.mainChatTurns.map(turn => turn.userMessageId)).toEqual([100, 101, 102]);
    expect(model.currentViewVisibleWindow.loadedEndIndex).toBe(103);
    expect(model.currentViewTotalTurnCount).toBe(103);
  });

  it('treats the streaming tail range as covered by the current manager view window', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');
    mocks.workspace.activeSessionId = 'manager-session';

    model.mainHistoryState = {
      turns: [createTurn(100, 'latest persisted first'), createTurn(101, 'latest persisted second')],
      hasMore: true,
      hasMoreAfter: false,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 102,
      loadedStartIndex: 100,
    };
    model.mainHistorySessionId = model.session?.id ?? 'manager-session';
    mocks.managerSession.chatTurns = [{ ...createTurn(102, 'streaming live'), wip: true }];
    mocks.getHistoryWindow.mockClear();

    expect(model.currentViewVisibleWindow.loadedEndIndex).toBe(103);

    const result = await model.fetchCurrentViewSlice(102, 103);

    expect(result).toEqual({ status: 'covered' });
    expect(mocks.getHistoryWindow).not.toHaveBeenCalled();
  });

  it('keeps a just-completed live tail visible until the DB snapshot catches up', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');
    mocks.workspace.activeSessionId = 'manager-session';

    model.mainHistoryState = {
      turns: [createTurn(100, 'latest persisted first'), createTurn(101, 'latest persisted second')],
      hasMore: true,
      hasMoreAfter: false,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 102,
      loadedStartIndex: 100,
    };
    model.mainHistorySessionId = model.session?.id ?? 'manager-session';
    mocks.managerSession.chatTurns = [{ ...createTurn(102, 'just completed live'), wip: false }];

    expect(model.mainLiveTailTurns.map(turn => turn.userMessageId)).toEqual([102]);
    expect(model.mainChatTurns.map(turn => turn.userMessageId)).toEqual([100, 101, 102]);
    expect(model.currentViewVisibleWindow.loadedEndIndex).toBe(103);
    expect(model.currentViewTotalTurnCount).toBe(103);
  });

  it('does not append older completed live turns before the manager snapshot tail', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');
    mocks.workspace.activeSessionId = 'manager-session';

    model.mainHistoryState = {
      turns: [createTurn(100, 'latest persisted first'), createTurn(101, 'latest persisted second')],
      hasMore: true,
      hasMoreAfter: false,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 102,
      loadedStartIndex: 100,
    };
    model.mainHistorySessionId = model.session?.id ?? 'manager-session';
    mocks.managerSession.chatTurns = [{ ...createTurn(99, 'older completed live'), wip: false }];

    expect(model.mainLiveTailTurns).toEqual([]);
    expect(model.mainChatTurns.map(turn => turn.userMessageId)).toEqual([100, 101]);
    expect(model.currentViewVisibleWindow.loadedEndIndex).toBe(102);
    expect(model.currentViewTotalTurnCount).toBe(102);
  });

  it('lets the DB snapshot take over a completed live tail without duplicating it', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');
    mocks.workspace.activeSessionId = 'manager-session';

    model.mainHistoryState = {
      turns: [
        createTurn(100, 'latest persisted first'),
        createTurn(101, 'latest persisted second'),
        createTurn(102, 'persisted completed tail'),
      ],
      hasMore: true,
      hasMoreAfter: false,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 103,
      loadedStartIndex: 100,
    };
    model.mainHistorySessionId = model.session?.id ?? 'manager-session';
    mocks.managerSession.chatTurns = [{ ...createTurn(102, 'live completed tail'), wip: false }];

    expect(model.mainLiveTailTurns).toEqual([]);
    expect(model.mainChatTurns.map(turn => turn.userMessageId)).toEqual([100, 101, 102]);
    expect(model.currentViewVisibleWindow.loadedEndIndex).toBe(103);
    expect(model.currentViewTotalTurnCount).toBe(103);
  });

  it('keeps streaming tail attached after prepending older history from a tail window', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');
    mocks.workspace.activeSessionId = 'manager-session';

    model.mainHistoryState = {
      turns: [createTurn(100, 'latest persisted first'), createTurn(101, 'latest persisted second')],
      hasMore: true,
      hasMoreAfter: false,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 103,
      loadedStartIndex: 100,
    };
    model.mainHistorySessionId = model.session?.id ?? 'manager-session';
    mocks.managerSession.chatTurns = [{ ...createTurn(102, 'streaming live'), wip: true }];
    mocks.getHistoryWindow.mockClear();
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn(98, 'older first'), createTurn(99, 'older second')],
      hasMoreBefore: true,
      hasMoreAfter: true,
      totalTurnCount: 103,
      loadedStartIndex: 98,
    });

    const result = await model.fetchCurrentViewSlice(98, 100);

    expect(result).toEqual({ status: 'covered' });
    expect(model.mainHistoryState.hasMoreAfter).toBe(false);
    expect(model.mainChatTurns.map(turn => turn.userMessageId)).toEqual([98, 99, 100, 101, 102]);
    expect(model.currentViewVisibleWindow.loadedEndIndex).toBe(103);
  });

  it('keeps optimistic live tail identity separate from persisted DB turns', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');
    mocks.workspace.activeSessionId = 'manager-session';

    model.mainHistoryState = {
      turns: [createTurn(500, 'latest persisted')],
      hasMore: false,
      hasMoreAfter: false,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 1,
      loadedStartIndex: 0,
    };
    model.mainHistorySessionId = model.session?.id ?? 'manager-session';
    mocks.managerSession.chatTurns = [
      {
        ...createTurnWithBoundaryId('optimistic-123-abc', 'latest persisted'),
        clientTurnKey: 'optimistic-123-abc',
        wip: true,
      },
    ];

    expect(model.mainLiveTailTurns.map(turn => turn.userMessageId)).toEqual(['optimistic-123-abc']);
    expect(model.mainChatTurns.map(turn => turn.userMessageId)).toEqual([500, 'optimistic-123-abc']);
    expect(model.currentViewTotalTurnCount).toBe(2);
  });

  it('uses a bounded offset replacement for far disjoint visible range jumps', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');
    mocks.workspace.activeSessionId = 'manager-session';

    model.mainHistoryState = {
      turns: Array.from({ length: 80 }, (_, index) => createTurn(index + 1, `turn ${index + 1}`)),
      hasMore: false,
      hasMoreAfter: true,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 10_000,
      loadedStartIndex: 0,
    };
    model.mainHistorySessionId = model.session?.id ?? 'manager-session';

    mocks.getHistoryWindow.mockClear();
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: Array.from({ length: 120 }, (_, index) =>
        createTurn(index + 4_971, `turn ${index + 4_971}`),
      ),
      hasMoreBefore: true,
      hasMoreAfter: true,
      totalTurnCount: 10_000,
      loadedStartIndex: 4_970,
    });

    const result = await model.fetchCurrentViewSlice(5_000, 5_060);

    expect(mocks.getHistoryWindow).toHaveBeenCalledTimes(1);
    expect(mocks.getHistoryWindow).toHaveBeenCalledWith('manager-session', {
      cursor: { type: 'offset', globalIndex: 5_030 },
      limit: 120,
      excludeChannels: true,
    });
    expect(result).toEqual({ status: 'covered' });
    expect(model.currentViewVisibleWindow.loadedStartIndex).toBe(4_970);
    expect(model.currentViewVisibleWindow.loadedEndIndex).toBe(5_090);
  });

  it('aborts a pending visible range fetch before replacing the window for feed locate', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');
    mocks.workspace.activeSessionId = 'manager-session';

    model.mainHistoryState = {
      turns: [createTurn(100, 'old first'), createTurn(101, 'old second')],
      hasMore: true,
      hasMoreAfter: true,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 600,
      loadedStartIndex: 100,
    };
    model.mainHistorySessionId = model.session?.id ?? 'manager-session';

    let resolveSlice:
      | ((value: ReturnType<typeof mocks.createHistorySnapshot>) => void)
      | undefined;
    mocks.getHistoryWindow.mockReturnValueOnce(
      new Promise(resolve => {
        resolveSlice = resolve;
      }),
    );

    const fetch = model.fetchCurrentViewSlice(80, 100);
    expect(model.mainHistoryState.isLoading).toBe(true);

    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn(500, 'located first'), createTurn(501, 'located second')],
      hasMoreBefore: true,
      hasMoreAfter: true,
      totalTurnCount: 600,
      loadedStartIndex: 500,
      anchorIndex: 500,
    });

    await expect(model.loadHistoryAroundCurrentViewMessage(500)).resolves.toMatchObject({
      anchorIndex: 500,
      visibleWindow: {
        loadedStartIndex: 500,
        loadedEndIndex: 502,
      },
    });

    resolveSlice?.({
      turns: [createTurn(98, 'stale first'), createTurn(99, 'stale second')],
      hasMoreBefore: true,
      hasMoreAfter: true,
      totalTurnCount: 600,
      loadedStartIndex: 98,
    });
    await expect(fetch).resolves.toMatchObject({ status: 'aborted' });

    expect(model.mainHistoryState.turns.map(turn => turn.userMessageId)).toEqual([500, 501]);
    expect(model.mainHistoryState.loadedStartIndex).toBe(500);
    expect(model.mainHistoryState.isLoading).toBe(false);
  });

  it('invalidates pending main history loads when feed locate starts', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');
    mocks.workspace.activeSessionId = 'manager-session';

    let resolveMainLoad:
      | ((value: ReturnType<typeof mocks.createHistorySnapshot>) => void)
      | undefined;
    mocks.getHistoryWindow.mockReturnValueOnce(
      new Promise(resolve => {
        resolveMainLoad = resolve;
      }),
    );

    const mainLoad = model.loadMainHistory({ sessionId: 'manager-session', force: true });
    expect(model.mainHistorySessionId).toBe('manager-session');

    model.startFeedLocateTransaction({
      surface: 'main',
      sessionId: 'manager-session',
      channelId: null,
      targetMessageId: 500,
      historyStrategy: 'around-message',
      highlight: { source: 'search' },
    });

    resolveMainLoad?.({
      turns: [createTurn(10, 'stale main history')],
      hasMoreBefore: true,
      hasMoreAfter: true,
      totalTurnCount: 600,
      loadedStartIndex: 10,
    });

    await expect(mainLoad).resolves.toBe(false);
    expect(model.mainHistoryState.turns.map(turn => turn.userMessageId)).toEqual([]);
  });

  it('commits feed locate transaction with the around-message history window', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    model.mainHistorySessionId = model.session?.id ?? 'manager-session';
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn(500, 'located first'), createTurn(501, 'located second')],
      hasMoreBefore: true,
      hasMoreAfter: true,
      totalTurnCount: 600,
      loadedStartIndex: 500,
      anchorIndex: 500,
    });
    const transaction = model.startFeedLocateTransaction({
      surface: 'main',
      sessionId: 'manager-session',
      channelId: null,
      targetMessageId: 500,
      historyStrategy: 'around-message',
      highlight: { source: 'search' },
    });

    await Promise.resolve();
    await Promise.resolve();

    expect(model.mainHistoryState.turns.map(turn => turn.userMessageId)).toEqual([500, 501]);
    expect(model.feedLocateTransaction).toMatchObject({
      key: transaction.key,
      index: 500,
      targetMessageId: 500,
      highlight: { source: 'search' },
      phase: 'window-committed',
    });
  });

  it('keeps current-view locate owner after completion until explicit main reload', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    model.mainHistorySessionId = model.session?.id ?? 'manager-session';
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn(500, 'located first'), createTurn(501, 'located second')],
      hasMoreBefore: true,
      hasMoreAfter: true,
      totalTurnCount: 600,
      loadedStartIndex: 500,
      anchorIndex: 500,
    });
    const transaction = model.startFeedLocateTransaction({
      surface: 'main',
      sessionId: 'manager-session',
      channelId: null,
      targetMessageId: 500,
      historyStrategy: 'around-message',
      highlight: { source: 'search' },
    });

    await Promise.resolve();
    await Promise.resolve();
    model.completeFeedLocateTransaction(transaction.key);

    await expect(model.fetchCurrentViewSlice(480, 500)).resolves.toEqual({ status: 'aborted' });
    expect(mocks.getHistoryWindow).toHaveBeenCalledTimes(1);

    await expect(model.fetchCurrentViewSlice(500, 502, {
      allowLocateOwner: true,
    })).resolves.toEqual({ status: 'covered' });
    expect(mocks.getHistoryWindow).toHaveBeenCalledTimes(1);

    await expect(model.fetchCurrentViewSlice(500, 502, {
      owner: { kind: 'locate', key: transaction.key },
    })).resolves.toEqual({ status: 'covered' });
    expect(mocks.getHistoryWindow).toHaveBeenCalledTimes(1);

    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn(498, 'ordinary first'), createTurn(499, 'ordinary second')],
      hasMoreBefore: true,
      hasMoreAfter: true,
      totalTurnCount: 600,
      loadedStartIndex: 498,
    });

    await expect(
      model.loadMainHistory({ sessionId: 'manager-session', force: true }),
    ).resolves.toBe(true);

    await expect(model.fetchCurrentViewSlice(498, 500)).resolves.toEqual({ status: 'covered' });
    expect(model.mainHistoryState.turns.map(turn => turn.userMessageId)).toEqual([
      498,
      499,
    ]);
    expect(model.mainHistoryState.loadedStartIndex).toBe(498);
  });

  it('does not replace an already loaded same-owner main window without force', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    model.mainHistorySessionId = 'manager-session';
    model.mainHistoryState = {
      turns: [createTurn(500, 'located window')],
      hasMore: true,
      hasMoreAfter: true,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 600,
      loadedStartIndex: 500,
    };

    await expect(model.loadMainHistory({ sessionId: 'manager-session' })).resolves.toBe(false);
    expect(mocks.getHistoryWindow).not.toHaveBeenCalled();
    expect(model.mainHistoryState.turns.map(turn => turn.userMessageId)).toEqual([500]);

    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn(590, 'forced replacement')],
      hasMoreBefore: true,
      hasMoreAfter: false,
      totalTurnCount: 600,
      loadedStartIndex: 590,
    });

    await expect(
      model.loadMainHistory({ sessionId: 'manager-session', force: true }),
    ).resolves.toBe(true);
    expect(model.mainHistoryState.turns.map(turn => turn.userMessageId)).toEqual([590]);
    expect(model.mainHistoryState.loadedStartIndex).toBe(590);
  });

  it('releases current-view locate owner when switching to a channel view', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn(500, 'located first'), createTurn(501, 'located second')],
      hasMoreBefore: true,
      hasMoreAfter: true,
      totalTurnCount: 600,
      loadedStartIndex: 500,
      anchorIndex: 500,
    });
    const transaction = model.startFeedLocateTransaction({
      surface: 'main',
      sessionId: 'manager-session',
      channelId: null,
      targetMessageId: 500,
      historyStrategy: 'around-message',
      highlight: { source: 'search' },
    });

    await Promise.resolve();
    await Promise.resolve();
    model.completeFeedLocateTransaction(transaction.key);
    await expect(model.fetchCurrentViewSlice(480, 500)).resolves.toEqual({ status: 'aborted' });

    model.channelHistoryMap.set('chat-1', {
      turns: [createTurn(10, 'channel first'), createTurn(11, 'channel second')],
      hasMore: false,
      hasMoreAfter: false,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 2,
      loadedStartIndex: 0,
    });

    model.selectGatewayChannel('chat-1');

    await expect(model.fetchCurrentViewSlice(0, 2)).resolves.toEqual({ status: 'covered' });
  });

  it('does not apply a locate-owned history window after its transaction is gone', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    model.mainHistorySessionId = model.session?.id ?? 'manager-session';
    model.mainHistoryState = {
      turns: [createTurn(10, 'current first')],
      hasMore: false,
      hasMoreAfter: false,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 1,
      loadedStartIndex: 10,
    };
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn(500, 'stale locate first'), createTurn(501, 'stale locate second')],
      hasMoreBefore: true,
      hasMoreAfter: true,
      totalTurnCount: 600,
      loadedStartIndex: 500,
      anchorIndex: 500,
    });

    await expect(
      model.loadHistoryAroundCurrentViewMessage(500, {
        locateTransaction: {
          key: 7,
          surface: 'main',
          sessionId: 'manager-session',
          channelId: null,
          targetMessageId: 500,
          highlight: { source: 'search' },
        },
      }),
    ).resolves.toBeNull();

    expect(model.feedLocateTransaction).toBeNull();
    expect(model.mainHistoryState.turns.map(turn => turn.userMessageId)).toEqual([10]);
    expect(model.mainHistoryState.loadedStartIndex).toBe(10);
  });

  it('falls back to normal main history when switch-session locate history cannot commit', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');
    mocks.getHistoryWindow.mockClear();

    model.startFeedLocateTransaction({
      surface: 'main',
      sessionId: 'other-manager-session',
      channelId: null,
      targetMessageId: 500,
      historyStrategy: 'around-message',
    });
    mocks.getHistoryWindow
      .mockResolvedValueOnce({
        turns: [],
        hasMoreBefore: false,
        hasMoreAfter: false,
        totalTurnCount: 0,
        loadedStartIndex: 0,
        anchorIndex: -1,
      })
      .mockResolvedValueOnce({
        turns: [createTurn(700, 'normal history first')],
        hasMoreBefore: false,
        hasMoreAfter: false,
        totalTurnCount: 1,
        loadedStartIndex: 700,
        anchorIndex: 0,
      });

    await model.switchSession('other-manager-session');

    expect(model.feedLocateTransaction).toBeNull();
    expect(model.mainHistorySessionId).toBe('other-manager-session');
    expect(model.mainHistoryState.turns.map(turn => turn.userMessageId)).toEqual([700]);
    expect(model.mainHistoryState.loadedStartIndex).toBe(700);
    expect(mocks.getHistoryWindow).toHaveBeenCalledTimes(2);
    expect(mocks.getHistoryWindow).toHaveBeenNthCalledWith(1, 'other-manager-session', {
      cursor: { type: 'around', messageId: 500 },
      limit: 60,
      excludeChannels: true,
    });
  });

  it('does not expose loaded main history when it belongs to another manager session', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    model.mainHistorySessionId = 'manager-session';
    model.mainHistoryState = {
      turns: [createTurn(1, 'old session turn')],
      hasMore: false,
      hasMoreAfter: false,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 1,
      loadedStartIndex: 0,
    };

    mocks.workspace.activeSessionId = 'other-manager-session';

    expect(model.currentViewVisibleWindow.turns).toEqual([]);
    expect(model.currentViewTotalTurnCount).toBe(0);
  });

  it('keeps stale main history responses from replacing the active manager session history', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    let resolveOldLoad: (snapshot: ReturnType<typeof mocks.createHistorySnapshot>) => void =
      () => {};
    mocks.getHistoryWindow.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveOldLoad = resolve;
        }),
    );

    const oldLoad = model.loadMainHistory({ sessionId: 'manager-session' });
    expect(model.mainHistorySessionId).toBe('manager-session');

    mocks.workspace.activeSessionId = 'other-manager-session';
    mocks.getHistoryWindow.mockResolvedValueOnce(
      mocks.createHistorySnapshot([createTurn(2, 'new session turn')]),
    );

    await model.loadMainHistory({ sessionId: 'other-manager-session' });
    expect(model.mainHistorySessionId).toBe('other-manager-session');
    expect(model.mainHistoryState.turns.map(turn => turn.userMessageId)).toEqual([2]);

    resolveOldLoad(mocks.createHistorySnapshot([createTurn(1, 'stale old session turn')]));
    await oldLoad;

    expect(model.mainHistorySessionId).toBe('other-manager-session');
    expect(model.mainHistoryState.turns.map(turn => turn.userMessageId)).toEqual([2]);
  });

  it('clears channel history when switching manager sessions', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    model.channelHistoryMap.set('chat-1', {
      turns: [createTurn(1, 'old channel')],
      hasMore: false,
      hasMoreAfter: false,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 1,
      loadedStartIndex: 0,
    });

    mocks.getHistoryWindow.mockResolvedValueOnce(mocks.createHistorySnapshot([]));
    await model.switchSession('other-manager-session');

    expect(mocks.workspace.activeSessionId).toBe('other-manager-session');
    expect(model.channelHistoryMap.size).toBe(0);
  });

  it('remembers and restores the open Task panel without restoring a regular manager channel overlay', async () => {
    mocks.appViewModel.activeRightPanel = null;
    mocks.getHistoryWindow.mockResolvedValue(mocks.createHistorySnapshot([]));

    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    // Open a Task in the right embedded pane and select a channel overlay on session A.
    model.embeddedSessionPane.openSessionRef(
      { source: 'local', projectId: 42, sessionId: 'task-session-1' },
      { hideTopBar: true },
    );
    model.selectGatewayChannel('chat-1');
    mocks.appViewModel.activeRightPanel = 'embedded';

    // Switch to another manager session: state is cleared.
    await model.switchSession('other-manager-session');
    expect(model.embeddedSessionPane.selectedSessionId).toBeNull();
    expect(model.selectedGatewayChannelId).toBeNull();

    mocks.appViewModel.setActiveRightPanel.mockClear();

    // Switch back: previously open Task panel is restored, but the regular manager
    // channel overlay is not restored to avoid showing the wrong IM feed.
    await model.switchSession('manager-session');

    expect(model.embeddedSessionPane.selectedProjectId).toBe(42);
    expect(model.embeddedSessionPane.selectedSessionId).toBe('task-session-1');
    expect(model.embeddedSessionPane.hideTopBar).toBe(true);
    expect(model.selectedGatewayChannelId).toBeNull();
    expect(mocks.appViewModel.setActiveRightPanel).toHaveBeenCalledWith('embedded', {
      persist: false,
    });
  });

  it('ignores a stale channel snapshot when reopening a regular manager session', async () => {
    mocks.getHistoryWindow.mockResolvedValue(mocks.createHistorySnapshot([]));

    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    // Simulate a legacy in-memory snapshot that was captured while this session
    // still looked like an IM channel session.
    Object.assign(mocks.managerSession, { gatewayChannelId: 'feishu:default:chat-1' });
    model.selectGatewayChannel('chat-1');
    await model.switchSession('other-manager-session');

    // The same session is now a regular Manager. Its stale channel snapshot must
    // not replace the main history when the Manager item is opened again.
    Object.assign(mocks.managerSession, { gatewayChannelId: null });
    await model.switchSession('manager-session');

    expect(model.selectedGatewayChannelId).toBeNull();
    expect(model.currentViewChatTurns).toEqual(model.mainChatTurns);
  });

  it('treats null initial channel as an explicit main-feed selection', async () => {
    const channelSession = {
      ...mocks.otherManagerSession,
      id: 'channel-session',
      gatewayChannelId: 'slack:default:chat-1',
    };
    mocks.workspace.sessions = [
      mocks.managerSession,
      mocks.otherManagerSession,
      channelSession,
    ];
    mocks.getHistoryWindow.mockResolvedValue(mocks.createHistorySnapshot([]));

    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    await model.switchSession('channel-session', null);

    expect(mocks.workspace.activeSessionId).toBe('channel-session');
    expect(model.selectedGatewayChannelId).toBeNull();
  });

  it('records an embedded feed locate transaction when opening a task session with a target message', () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });

    model.embeddedSessionPane.openSessionRef(
      { source: 'local', projectId: 42, sessionId: 'task-session-1' },
      { locateMessageId: 101 },
    );

    expect(model.feedLocateTransaction).toMatchObject({
      key: 1,
      surface: 'embedded',
      sessionId: 'task-session-1',
      channelId: null,
      targetMessageId: 101,
      historyStrategy: 'around-message',
      index: null,
      phase: 'requested',
    });

    model.completeFeedLocateTransaction(1);
    expect(model.feedLocateTransaction).toBeNull();
  });

  it('records turn-level manager feed locate transactions', () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });

    model.startFeedLocateTransaction({
      surface: 'main',
      sessionId: 'manager-session-1',
      channelId: null,
      targetMessageId: 101,
      historyStrategy: 'around-message',
    });

    expect(model.feedLocateTransaction).toMatchObject({
      key: 1,
      surface: 'main',
      sessionId: 'manager-session-1',
      targetMessageId: 101,
      historyStrategy: 'around-message',
      index: null,
      phase: 'requested',
    });

    model.failFeedLocateTransaction(1);
    expect(model.feedLocateTransaction).toBeNull();
  });

  it('remembers and restores the open topic (active tab + reply panel) per session', async () => {
    const { topicStore } = await import('./TopicStore');
    topicStore.setActiveTab('chat');
    topicStore.closeReplyPanel();

    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    // Open the topic tab and a reply thread on session A.
    topicStore.setActiveTab('topic');
    topicStore.openReplyPanel(
      { messageId: 'm-1', author: 'user', text: 'hello' },
      { focusKey: 'focus-1' },
    );

    // Leaving session A: capture + close (mirrors the panel effect cleanup).
    model.captureTopicState('manager-session');
    expect(topicStore.replyPanelMessage).toBeNull();

    // Entering session B: nothing remembered yet -> stays closed.
    model.restoreTopicState('other-manager-session');
    expect(topicStore.replyPanelMessage).toBeNull();

    // Switching back to session A restores tab + reply panel.
    model.restoreTopicState('manager-session');
    expect(topicStore.activeTab).toBe('topic');
    expect(topicStore.replyPanelMessage?.messageId).toBe('m-1');
    expect(topicStore.replyPanelFocusKey).toBe('focus-1');

    topicStore.setActiveTab('chat');
    topicStore.closeReplyPanel();
  });

  it('ignores a stale channel initial-load response after switching manager sessions', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    let resolveLoad:
      | ((snapshot: ReturnType<typeof mocks.createHistorySnapshot>) => void)
      | undefined;
    mocks.getHistoryWindow.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveLoad = resolve;
        }),
    );

    const load = model.loadChannelHistory('chat-1');
    mocks.getHistoryWindow.mockResolvedValueOnce(mocks.createHistorySnapshot([]));
    await model.switchSession('other-manager-session');

    resolveLoad?.(mocks.createHistorySnapshot([createTurn(1, 'stale channel')]));
    await load;

    expect(model.channelHistoryMap.has('chat-1')).toBe(false);
  });

  it('sorts the main manager entry by merged manager and IM activity time', async () => {
    const olderMainManager = {
      ...mocks.managerSession,
      id: 'older-main-manager-session',
      gatewayChannelId: null,
      archived: false,
      lastActivityAt: new Date('2026-01-01T00:00:00.000Z'),
    };
    const newerInheritedManager = {
      ...mocks.otherManagerSession,
      id: 'newer-inherited-manager-session',
      gatewayChannelId: null,
      archived: false,
      lastActivityAt: new Date('2026-01-02T00:00:00.000Z'),
    };
    const newestChannel = {
      ...mocks.otherManagerSession,
      id: 'newest-channel-session',
      gatewayChannelId: 'slack:default:C123',
      archived: false,
      lastActivityAt: new Date('2026-01-03T00:00:00.000Z'),
    };
    mocks.workspace.sessions = [olderMainManager, newerInheritedManager, newestChannel];
    mocks.workspace.activeSessionId = olderMainManager.id;
    mocks.getManagerActiveSessionId.mockResolvedValue(olderMainManager.id);

    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    const managerItems = model.sidebarSessionItems.filter(item => !item.session.gatewayChannelId);
    expect(managerItems.map(item => item.session.id)).toEqual([
      olderMainManager.id,
      newerInheritedManager.id,
    ]);
  });

  it('does not expose legacy gateway channel sessions in the manager sidebar', async () => {
    const newestMainManager = {
      ...mocks.managerSession,
      id: 'newest-main-manager-session',
      gatewayChannelId: null,
      archived: false,
      lastActivityAt: new Date('2026-01-03T00:00:00.000Z'),
    };
    const newerInheritedManager = {
      ...mocks.otherManagerSession,
      id: 'newer-inherited-manager-session',
      gatewayChannelId: null,
      archived: false,
      lastActivityAt: new Date('2026-01-02T00:00:00.000Z'),
    };
    const olderChannel = {
      ...mocks.otherManagerSession,
      id: 'older-channel-session',
      gatewayChannelId: 'slack:default:C123',
      archived: false,
      lastActivityAt: new Date('2026-01-01T00:00:00.000Z'),
    };
    mocks.workspace.sessions = [newestMainManager, newerInheritedManager, olderChannel];
    mocks.workspace.activeSessionId = newestMainManager.id;
    mocks.getManagerActiveSessionId.mockResolvedValue(newestMainManager.id);

    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    const channelItem = model.sidebarSessionItems.find(item => item.session.id === olderChannel.id);
    expect(channelItem).toBeUndefined();
    expect(model.placeholderGatewayChannels).toEqual([]);
  });

  it('does not show legacy gateway turns when the conversation has no active binding or pairing', async () => {
    const gateway = new GatewayModel();
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
      gateway,
    });
    await model.init('user-1');

    mocks.managerSession.chatTurns = [
      createGatewayTurn(1, '来自飞书群聊', 'feishu:default:oc_group_1'),
    ];

    expect(model.gatewayChannels).toEqual([]);
  });

  it('shows legacy gateway turns when the conversation still has an active binding', async () => {
    const gateway = new GatewayModel();
    gateway.bindingsConfig = {
      version: 1,
      managerBots: [],
      conversationBindings: [
        {
          id: 'conv-feishu-default-oc-group-1',
          botBindingId: 'bot-feishu-default-manager-session',
          channelType: 'feishu',
          accountId: 'default',
          conversationId: 'feishu:default:oc_group_1',
          allowListId: 'oc_group_1',
          sessionType: 'group',
          managerSessionId: 'manager-session',
          title: 'wuxia-test-manager',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    };
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
      gateway,
    });
    await model.init('user-1');

    mocks.managerSession.chatTurns = [
      createGatewayTurn(1, '来自飞书群聊', 'feishu:default:oc_group_1'),
    ];

    expect(model.gatewayChannels.map(channel => channel.conversationId)).toEqual([
      'feishu:default:oc_group_1',
    ]);
  });
});

describe('planCurrentViewSliceFetch', () => {
  it('plans bounded offset replacement for far disjoint jumps', () => {
    expect(
      planCurrentViewSliceFetch({ loadedStartIndex: 0, loadedEndIndex: 80 }, 5_000, 5_060),
    ).toEqual({
      mode: 'replace',
      globalIndex: 5_030,
      limit: 120,
    });
  });

  it('keeps adjacent forward gaps as append fetches', () => {
    expect(planCurrentViewSliceFetch({ loadedStartIndex: 0, loadedEndIndex: 70 }, 70, 80)).toEqual({
      mode: 'append',
      limit: 50,
    });
  });

  it('keeps adjacent backward gaps as prepend fetches', () => {
    expect(planCurrentViewSliceFetch({ loadedStartIndex: 80, loadedEndIndex: 120 }, 60, 80)).toEqual(
      {
        mode: 'prepend',
        limit: 50,
      },
    );
  });
});
