import type { ProjectWithWorkspacesData } from '@verdent/main/types';
import type { AgentUpstreamMessage, ChatTurnData, UserMessageBody } from '@verdent/shared';
import { ChatTurnStateMachine } from '@verdent/shared/functions';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const managerSession = {
    id: 'manager-session',
    gatewayChannelId: null,
    orchestratorSessionId: null,
    preloadSidebarSummary: vi.fn<() => Promise<void>>(),
    loadHistory: vi.fn<() => Promise<void>>(),
    messageQueue: {
      load: vi.fn<() => Promise<void>>(),
    },
    status: 'completed',
    runStartedAt: null as Date | null,
    chatTurns: [] as ChatTurnData[],
    get activeTurn() {
      return this.chatTurns[this.chatTurns.length - 1];
    },
  };
  const normalSession = {
    id: 'normal-session',
    gatewayChannelId: null,
    orchestratorSessionId: null,
    preloadSidebarSummary: vi.fn<() => Promise<void>>(),
    loadHistory: vi.fn<() => Promise<void>>(),
    messageQueue: {
      load: vi.fn<() => Promise<void>>(),
    },
    chatTurns: [] as ChatTurnData[],
  };
  const childSession = {
    id: 'child-session',
    gatewayChannelId: null,
    orchestratorSessionId: 'manager-session',
    preloadSidebarSummary: vi.fn<() => Promise<void>>(),
    loadHistory: vi.fn<() => Promise<void>>(),
    messageQueue: {
      load: vi.fn<() => Promise<void>>(),
    },
    chatTurns: [] as ChatTurnData[],
  };
  const channelSession = {
    id: 'channel-session',
    gatewayChannelId: 'slack:channel',
    orchestratorSessionId: null,
    preloadSidebarSummary: vi.fn<() => Promise<void>>(),
    loadHistory: vi.fn<() => Promise<void>>(),
    messageQueue: {
      load: vi.fn<() => Promise<void>>(),
    },
    chatTurns: [] as ChatTurnData[],
  };
  const workspace = {
    id: 'workspace-1',
    sessions: [normalSession, managerSession, childSession, channelSession],
    activeSessionId: 'normal-session',
    get activeSession() {
      return this.sessions.find(session => session.id === this.activeSessionId);
    },
    get managerSessions() {
      return this.sessions.filter(session => !session.gatewayChannelId && !session.orchestratorSessionId);
    },
    get orderedSessions() {
      return this.sessions;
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
  const getChannelSummaries = vi.fn<() => Promise<[]>>();
  const getChannelSummaryBatch = vi.fn<() => Promise<[]>>();
  type HistoryWindowSnapshot = {
    turns: ChatTurnData[];
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    totalTurnCount: number;
    loadedStartIndex: number;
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
    normalSession,
    childSession,
    channelSession,
    getOrCreateManager,
    getManagerActiveSessionId,
    onProjectOpened,
    getChannelSummaries,
    getChannelSummaryBatch,
    getHistoryWindow,
    createHistorySnapshot,
  };
});

const turnStateMachine = new ChatTurnStateMachine();

function createUserBody(text: string): UserMessageBody {
  return {
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
    thinkLevel: 0,
  };
}

function createTurn(id: number, text: string, channelId?: string): ChatTurnData {
  return turnStateMachine.reduce(turnStateMachine.getInitialState(String(id)), {
    type: 'user-message',
    msgId: id,
    message: createUserBody(text),
    metadata: channelId ? { channel_chat_id: channelId } : undefined,
  });
}

function createGatewayTurn(
  id: number,
  text: string,
  metadata: ChatTurnData['metadata'],
): ChatTurnData {
  return turnStateMachine.reduce(turnStateMachine.getInitialState(String(id)), {
    type: 'user-message',
    msgId: id,
    message: createUserBody(text),
    metadata,
  });
}

function createTurnWithBoundaryId(id: number | string, text: string): ChatTurnData {
  return turnStateMachine.reduce(turnStateMachine.getInitialState(String(id)), {
    type: 'user-message',
    msgId: id,
    message: createUserBody(text),
  });
}

function addAssistantText(turn: ChatTurnData, text: string): ChatTurnData {
  const message: AgentUpstreamMessage<'complete_text'> = {
    type: 'complete_text',
    group_id: 'group-1',
    timestamp: '2026-05-02T00:00:00.000Z',
    body: {
      id: `assistant-${turn.userMessageId}`,
      parent_tool_use_id: null,
      text,
    },
  };
  return turnStateMachine.reduce(turn, {
    type: 'agent-stream',
    message,
  });
}

function completeTurn(turn: ChatTurnData): ChatTurnData {
  return turnStateMachine.reduce(turn, {
    type: 'agent-status',
    code: 'success',
    msgId: Number(turn.userMessageId) + 1,
  });
}

vi.mock('@/components/Workbench/WorkbenchModel', () => ({
  getGlobalWorkbenchModel: vi.fn(() => null),
}));

vi.mock('@/components/AppViewModel', () => ({
  appViewModel: {
    activeRightPanel: null,
    setActiveRightPanel: vi.fn(),
  },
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
    },
    sessions: {
      getChannelSummaries: mocks.getChannelSummaries,
      getChannelSummaryBatch: mocks.getChannelSummaryBatch,
      getHistoryWindow: mocks.getHistoryWindow,
    },
    rendererLog: {
      write: vi.fn(() => Promise.resolve()),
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

import { ManagerSessionModel } from './ManagerSessionModel';
import { GatewayModel } from './GatewayModel';

function createGatewayWithBinding(options?: {
  channelType?: 'feishu' | 'slack';
  accountId?: string;
  conversationId?: string;
  allowListId?: string;
  sessionType?: 'bot_dm' | 'channel';
  managerSessionId?: string;
  title?: string;
  botDisplayName?: string;
  updatedAt?: number;
  lastMessageAt?: number;
  unreadCount?: number;
}): GatewayModel {
  const channelType = options?.channelType ?? 'feishu';
  const accountId = options?.accountId ?? 'default';
  const managerSessionId = options?.managerSessionId ?? 'manager-session';
  const conversationId =
    options?.conversationId ??
    (channelType === 'slack' ? 'slack:default:C0BEF3PASF3' : 'feishu:default:ou_user_1');
  const allowListId =
    options?.allowListId ??
    conversationId.split(':')[conversationId.split(':').length - 1] ??
    conversationId;
  const botBindingId = `bot_${channelType}_${accountId}_${managerSessionId}`;
  const gateway = new GatewayModel();
  const conversationBinding = {
    id: `conv_${channelType}_${accountId}_${allowListId}`,
    botBindingId,
    channelType,
    accountId,
    conversationId,
    allowListId,
    sessionType: options?.sessionType ?? 'bot_dm',
    managerSessionId,
    status: 'active' as const,
    createdAt: 1,
    updatedAt: options?.updatedAt ?? 1,
    ...(options?.title !== undefined ? { title: options.title } : {}),
    ...(options?.lastMessageAt !== undefined ? { lastMessageAt: options.lastMessageAt } : {}),
    ...(options?.unreadCount !== undefined ? { unreadCount: options.unreadCount } : {}),
  };
  gateway.bindingsConfig = {
    version: 1,
    managerBots: [
      {
        id: botBindingId,
        channelType,
        accountId,
        managerSessionId,
        displayName: options?.botDisplayName ?? channelType,
        status: 'active',
        createdAt: 1,
        updatedAt: 1,
      },
    ],
    conversationBindings: [conversationBinding],
  };
  return gateway;
}

describe('ManagerSessionModel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.workspace.activeSessionId = 'normal-session';
    mocks.workspace.sessions = [
      mocks.normalSession,
      mocks.managerSession,
      mocks.childSession,
      mocks.channelSession,
    ];
    mocks.managerSession.chatTurns = [];
    mocks.managerSession.status = 'completed';
    mocks.managerSession.runStartedAt = null;
    mocks.normalSession.chatTurns = [];
    mocks.childSession.chatTurns = [];
    mocks.channelSession.chatTurns = [];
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
    mocks.getHistoryWindow.mockResolvedValue(mocks.createHistorySnapshot([]));
  });

  it('selects the backend active manager session during init instead of keeping restored workspace state', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });

    await model.init('user-1');

    expect(mocks.workspace.selectSession).toHaveBeenCalledWith('manager-session', {
      loadHistory: false,
    });
    expect(mocks.workspace.activeSessionId).toBe('manager-session');
    expect(model.initialActiveSessionId).toBe('manager-session');
    expect(model.session?.id).toBe('manager-session');
  });

  it('falls back to manager session candidates when the backend active id is missing', async () => {
    mocks.getManagerActiveSessionId.mockResolvedValue(null);

    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });

    await model.init('user-1');

    expect(mocks.workspace.selectSession).toHaveBeenCalledWith('normal-session', {
      loadHistory: false,
    });
    expect(model.managerSessions.map(session => session.id)).toEqual([
      'normal-session',
      'manager-session',
    ]);
  });

  it('uses live turn updates when channel history already contains the same user message', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    const staleTurn = createTurn(1, '111', 'chat-1');
    const liveTurn = completeTurn(addAssistantText(staleTurn, '你好！有什么需要帮忙的吗？'));

    (mocks.managerSession as Record<string, unknown>).chatTurns = [liveTurn];
    model.channelHistoryMap.set('chat-1', {
      turns: [staleTurn],
      hasMore: false,
      hasMoreAfter: false,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 1,
      loadedStartIndex: 0,
    });
    model.selectedGatewayChannelId = 'chat-1';

    expect(model.currentViewChatTurns).toEqual([liveTurn]);
    expect(model.shouldShowGeneratingForTurn(model.currentViewChatTurns[0]!)).toBe(false);
  });

  it('keeps the manager main entry unread state scoped to non-channel turns', async () => {
    const gateway = createGatewayWithBinding({
      conversationId: 'feishu:default:chat-1',
      allowListId: 'chat-1',
      title: 'Chat 1',
    });
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
      gateway,
    });
    await model.init('user-1');

    mocks.managerSession.chatTurns = [createTurn(1, 'from channel', 'chat-1')];

    expect(model.mainSessionUnread).toBe(false);
    expect(model.gatewayChannels.find(channel => channel.channelId === 'chat-1')?.unread).toBe(
      true,
    );
  });

  it('shows Feishu bot/app display name as the DM channel title', async () => {
    const gateway = createGatewayWithBinding({
      conversationId: 'feishu:default:ou_user_1',
      allowListId: 'ou_user_1',
      title: 'ou_user_1',
    });
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
      gateway,
    });
    await model.init('user-1');

    mocks.managerSession.chatTurns = [
      createGatewayTurn(1, '来自飞书私聊', {
        channel_chat_id: 'ou_user_1',
        gateway: {
          conversationId: 'feishu:default:ou_user_1',
          handle: {
            channelType: 'feishu',
            accountId: 'default',
            sessionType: 'bot_dm',
            messageId: 'om_1',
            sender: { id: 'ou_user_1', displayName: '张三' },
            target: { id: 'oc_p2p_1', displayName: 'Verdent Bot', threadId: null },
            routing: {
              originatingChannel: 'feishu',
              originatingTarget: 'user:ou_user_1',
              threadId: null,
            },
          },
        },
      }),
    ];

    const channel = model.gatewayChannels.find(
      item => item.conversationId === 'feishu:default:ou_user_1',
    );

    expect(channel?.target).toBe('Verdent Bot');
  });

  it('renders only bound IM conversations and hides unbound runtime pairings', async () => {
    const gateway = new GatewayModel();
    gateway.channels = [
      {
        type: 'feishu',
        displayName: 'Feishu',
        status: 'connected',
        running: true,
        updatedAt: '',
        pairedConversations: [
          {
            channelId: 'oc_keep',
            conversationId: 'feishu:default:oc_keep',
            title: 'Design Group',
          },
        ],
      },
    ];
    gateway.bindingsConfig = {
      version: 1,
      managerBots: [
        {
          id: 'bot_feishu_default_manager-session',
          channelType: 'feishu',
          accountId: 'default',
          managerSessionId: 'manager-session',
          displayName: 'Feishu',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      conversationBindings: [
        {
          id: 'conv_feishu_default_oc_keep',
          botBindingId: 'bot_feishu_default_manager-session',
          channelType: 'feishu',
          accountId: 'default',
          conversationId: 'feishu:default:oc_keep',
          allowListId: 'oc_keep',
          sessionType: 'group',
          managerSessionId: 'manager-session',
          title: 'Design Group',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    };
    const pairedSession = {
      id: 'paired-channel-session',
      name: 'feishu:oc_keep',
      gatewayChannelId: 'feishu:default:oc_keep',
      orchestratorSessionId: null,
      chatTurns: [] as ChatTurnData[],
    };
    const ghostSession = {
      id: 'ghost-channel-session',
      name: 'feishu:oc_ghost',
      gatewayChannelId: 'feishu:default:oc_ghost',
      orchestratorSessionId: null,
      chatTurns: [] as ChatTurnData[],
    };
    mocks.workspace.sessions = [
      mocks.normalSession,
      mocks.managerSession,
      pairedSession,
      ghostSession,
    ] as unknown as typeof mocks.workspace.sessions;

    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
      gateway,
    });
    await model.init('user-1');

    const channels = model.gatewayChannels;
    expect(channels.some(item => item.conversationId === 'feishu:default:oc_keep')).toBe(true);
    expect(channels.some(item => item.conversationId === 'feishu:default:oc_ghost')).toBe(false);
  });

  it('shows active gateway bindings in the manager sidebar even before messages arrive', async () => {
    const gateway = new GatewayModel();
    gateway.bindingsConfig = {
      version: 1,
      managerBots: [
        {
          id: 'bot_feishu_default_manager-session',
          channelType: 'feishu',
          accountId: 'default',
          managerSessionId: 'manager-session',
          displayName: 'Feishu',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      conversationBindings: [
        {
          id: 'conv_feishu_default_ou_user_1',
          botBindingId: 'bot_feishu_default_manager-session',
          channelType: 'feishu',
          accountId: 'default',
          conversationId: 'feishu:default:ou_user_1',
          allowListId: 'ou_user_1',
          sessionType: 'bot_dm',
          managerSessionId: 'manager-session',
          title: '吴霞',
          status: 'active',
          createdAt: 1,
          updatedAt: 2,
        },
        {
          id: 'conv_slack_default_D123',
          botBindingId: 'bot_feishu_default_manager-session',
          channelType: 'slack',
          accountId: 'default',
          conversationId: 'slack:default:D123',
          allowListId: 'D123',
          sessionType: 'bot_dm',
          managerSessionId: 'manager-session',
          title: '吴霞',
          status: 'active',
          createdAt: 1,
          updatedAt: 3,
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

    expect(model.gatewayChannels.map(channel => channel.conversationId)).toEqual([
      'slack:default:D123',
      'feishu:default:ou_user_1',
    ]);
    expect(model.gatewayChannels.map(channel => channel.target)).toEqual(['吴霞', '吴霞']);
  });

  it('preserves binding account id when rendering gateway channels from bindings', async () => {
    const gateway = createGatewayWithBinding({
      accountId: 'manager-account',
      conversationId: 'feishu:ou_user_1',
      allowListId: 'ou_user_1',
      title: '吴霞',
      botDisplayName: 'manager的飞书bot',
      updatedAt: 2,
    });
    gateway.channels = [
      {
        type: 'feishu',
        accountId: 'default',
        displayName: 'Feishu',
        status: 'disconnected',
        running: false,
        updatedAt: '2026-07-03T00:00:00.000Z',
      },
      {
        type: 'feishu',
        accountId: 'manager-account',
        displayName: 'Feishu',
        status: 'initial',
        running: true,
        updatedAt: '2026-07-03T00:00:01.000Z',
      },
    ];

    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
      gateway,
    });
    await model.init('user-1');

    const channel = model.gatewayChannels.find(item => item.channelId === 'ou_user_1');
    expect(channel?.accountId).toBe('manager-account');
    expect(gateway.getChannelStatus('feishu', channel?.accountId)).toBe('initial');
    expect(channel?.messageCount).toBe(0);
  });

  it('does not project manager main running state onto the selected IM channel', async () => {
    const gateway = new GatewayModel();
    gateway.bindingsConfig = {
      version: 1,
      managerBots: [
        {
          id: 'bot_feishu_default_manager-session',
          channelType: 'feishu',
          accountId: 'default',
          managerSessionId: 'manager-session',
          displayName: 'Feishu',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      conversationBindings: [
        {
          id: 'conv_feishu_default_ou_user_1',
          botBindingId: 'bot_feishu_default_manager-session',
          channelType: 'feishu',
          accountId: 'default',
          conversationId: 'feishu:default:ou_user_1',
          allowListId: 'ou_user_1',
          sessionType: 'bot_dm',
          managerSessionId: 'manager-session',
          title: '吴霞',
          status: 'active',
          createdAt: 1,
          updatedAt: 2,
        },
      ],
    };
    mocks.workspace.activeSessionId = 'manager-session';
    mocks.managerSession.status = 'running';
    mocks.managerSession.runStartedAt = new Date();
    mocks.managerSession.chatTurns = [createTurnWithBoundaryId('optimistic-1', 'manager main')];

    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
      gateway,
    });
    await model.init('user-1');
    model.selectedGatewayChannelId = 'ou_user_1';

    const channel = model.gatewayChannels.find(channel => channel.channelId === 'ou_user_1');
    expect(channel?.isLoading).toBe(false);
    expect(model.isRunningChannelTurn('manager-session')).toBe(false);
    expect(model.shouldSuppressManagerSessionRunning('manager-session')).toBe(false);
  });

  it('shows IM loading from recent binding without switching the selected manager session', async () => {
    const receivedAt = Date.now();
    const gateway = new GatewayModel();
    gateway.bindingsConfig = {
      version: 1,
      managerBots: [
        {
          id: 'bot_slack_default_manager-session',
          channelType: 'slack',
          accountId: 'default',
          managerSessionId: 'manager-session',
          displayName: 'Slack',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      conversationBindings: [
        {
          id: 'conv_slack_default_C0BEF3PASF3',
          botBindingId: 'bot_slack_default_manager-session',
          channelType: 'slack',
          accountId: 'default',
          conversationId: 'slack:default:C0BEF3PASF3',
          allowListId: 'C0BEF3PASF3',
          sessionType: 'channel',
          managerSessionId: 'manager-session',
          title: 'manager bot',
          status: 'active',
          createdAt: 1,
          updatedAt: receivedAt,
          lastMessageAt: receivedAt,
        },
      ],
    };
    mocks.workspace.activeSessionId = 'normal-session';
    mocks.managerSession.status = 'running';
    mocks.managerSession.runStartedAt = new Date(receivedAt);
    mocks.managerSession.chatTurns = [];

    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
      gateway,
    });
    await model.init('user-1');
    mocks.workspace.activeSessionId = 'normal-session';
    mocks.workspace.selectSession.mockClear();

    expect(mocks.workspace.selectSession).not.toHaveBeenCalled();
    expect(mocks.workspace.activeSessionId).toBe('normal-session');
    expect(model.selectedGatewayChannelId).toBeNull();
    expect(model.gatewayChannels.find(channel => channel.channelId === 'C0BEF3PASF3')?.isLoading).toBe(
      true,
    );
    expect(model.isRunningChannelTurn('manager-session')).toBe(true);
  });

  it('shows IM loading from transient gateway attribution before turn metadata arrives', async () => {
    const receivedAt = Date.now();
    const gateway = createGatewayWithBinding({
      channelType: 'feishu',
      accountId: 'manager-account',
      conversationId: 'feishu:manager-account:ou_user_1',
      allowListId: 'ou_user_1',
      title: 'Feishu Manager',
      updatedAt: receivedAt,
    });
    mocks.workspace.activeSessionId = 'normal-session';
    mocks.managerSession.status = 'running';
    mocks.managerSession.runStartedAt = new Date(receivedAt);
    mocks.managerSession.chatTurns = [];

    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
      gateway,
    });
    await model.init('user-1');
    mocks.workspace.activeSessionId = 'normal-session';
    mocks.workspace.selectSession.mockClear();

    model.recordRunningGatewayChannelAttribution(
      'manager-session',
      'feishu:manager-account:ou_user_1',
      { source: 'session:before-send', now: receivedAt },
    );

    expect(mocks.workspace.selectSession).not.toHaveBeenCalled();
    expect(mocks.workspace.activeSessionId).toBe('normal-session');
    expect(model.selectedGatewayChannelId).toBeNull();
    expect(model.gatewayChannels.find(channel => channel.channelId === 'ou_user_1')?.isLoading).toBe(
      true,
    );
    expect(model.isRunningChannelTurn('manager-session')).toBe(true);

    mocks.managerSession.status = 'completed';

    expect(model.gatewayChannels.find(channel => channel.channelId === 'ou_user_1')?.isLoading).toBe(
      false,
    );
    expect(model.isRunningChannelTurn('manager-session')).toBe(false);
  });

  it('keeps channel attribution on the IM item when an IM channel is actually running', async () => {
    const receivedAt = Date.now();
    const gateway = createGatewayWithBinding({
      channelType: 'feishu',
      accountId: 'manager-account',
      conversationId: 'feishu:manager-account:ou_user_1',
      allowListId: 'ou_user_1',
      title: 'Feishu Manager',
      updatedAt: receivedAt,
    });
    mocks.workspace.activeSessionId = 'manager-session';
    mocks.managerSession.status = 'running';
    mocks.managerSession.runStartedAt = new Date(receivedAt);
    mocks.managerSession.chatTurns = [];

    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
      gateway,
    });
    await model.init('user-1');

    model.recordRunningGatewayChannelAttribution(
      'manager-session',
      'feishu:manager-account:ou_user_1',
      { source: 'session:before-send', now: receivedAt },
    );

    model.selectedGatewayChannelId = 'ou_user_1';

    expect(model.isRunningChannelTurn('manager-session')).toBe(true);
    expect(model.shouldSuppressManagerSessionRunning('manager-session')).toBe(true);
  });

  it('prefers paired Feishu bot title over stale sender-like target metadata', async () => {
    const gateway = createGatewayWithBinding({
      conversationId: 'feishu:default:ou_user_1',
      allowListId: 'ou_user_1',
      title: 'ou_user_1',
    });
    gateway.channels = [
      {
        type: 'feishu',
        displayName: 'Feishu',
        status: 'connected',
        running: true,
        updatedAt: '',
        pairedConversations: [
          {
            channelId: 'ou_user_1',
            conversationId: 'feishu:default:ou_user_1',
            title: 'wuxia-test-manager',
          },
        ],
      },
    ];
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
      gateway,
    });
    await model.init('user-1');

    mocks.managerSession.chatTurns = [
      createGatewayTurn(1, '来自飞书私聊', {
        channel_chat_id: 'ou_user_1',
        gateway: {
          conversationId: 'feishu:default:ou_user_1',
          handle: {
            channelType: 'feishu',
            accountId: 'default',
            sessionType: 'bot_dm',
            messageId: 'om_1',
            sender: { id: 'ou_user_1', displayName: '吴霞' },
            target: { id: 'oc_p2p_1', displayName: '吴霞', threadId: null },
            routing: {
              originatingChannel: 'feishu',
              originatingTarget: 'user:ou_user_1',
              threadId: null,
            },
          },
        },
      }),
    ];

    const channel = model.gatewayChannels.find(
      item => item.conversationId === 'feishu:default:ou_user_1',
    );

    expect(channel?.target).toBe('wuxia-test-manager');
  });

  it('prefers explicit Feishu target metadata over sender-like paired title', async () => {
    const gateway = createGatewayWithBinding({
      conversationId: 'feishu:default:ou_user_1',
      allowListId: 'oc_p2p_1',
      title: '吴霞',
    });
    gateway.channels = [
      {
        type: 'feishu',
        displayName: 'Feishu',
        status: 'connected',
        running: true,
        updatedAt: '',
        pairedConversations: [
          {
            channelId: 'oc_p2p_1',
            conversationId: 'feishu:default:ou_user_1',
            title: '吴霞',
          },
        ],
      },
    ];
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
      gateway,
    });
    await model.init('user-1');

    mocks.managerSession.chatTurns = [
      createGatewayTurn(1, '来自飞书私聊', {
        channel_chat_id: 'oc_p2p_1',
        gateway: {
          conversationId: 'feishu:default:ou_user_1',
          handle: {
            channelType: 'feishu',
            accountId: 'default',
            sessionType: 'bot_dm',
            messageId: 'om_1',
            sender: { id: 'ou_user_1', displayName: '吴霞' },
            target: { id: 'oc_p2p_1', displayName: 'wuxia-test-manager', threadId: null },
            routing: {
              originatingChannel: 'feishu',
              originatingTarget: 'user:ou_user_1',
              threadId: null,
            },
          },
        },
      }),
    ];

    const channel = model.gatewayChannels.find(item => item.channelId === 'oc_p2p_1');

    expect(channel?.target).toBe('wuxia-test-manager');
  });

  it('uses Feishu runtime bot name when placeholder paired title is an internal id', async () => {
    const gateway = createGatewayWithBinding({
      conversationId: 'feishu:default:ou_user_1',
      allowListId: 'ou_user_1',
      title: 'ou_user_1',
    });
    gateway.channels = [
      {
        type: 'feishu',
        displayName: 'Feishu',
        botName: 'wuxia-test-manager',
        status: 'connected',
        running: true,
        updatedAt: '',
        pairedConversations: [
          {
            channelId: 'ou_user_1',
            conversationId: 'feishu:default:ou_user_1',
            title: 'ou_user_1',
          },
        ],
      },
    ];
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
      gateway,
    });
    await model.init('user-1');

    const channel = model.gatewayChannels.find(
      item => item.conversationId === 'feishu:default:ou_user_1',
    );

    expect(channel?.target).toBe('wuxia-test-manager');
  });

  it('falls back to sender name before Feishu internal ids', async () => {
    const gateway = createGatewayWithBinding({
      conversationId: 'feishu:default:ou_user_1',
      allowListId: 'ou_user_1',
      title: 'ou_user_1',
    });
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
      gateway,
    });
    await model.init('user-1');

    mocks.managerSession.chatTurns = [
      createGatewayTurn(1, '来自飞书私聊', {
        channel_chat_id: 'ou_user_1',
        gateway: {
          conversationId: 'feishu:default:ou_user_1',
          handle: {
            channelType: 'feishu',
            accountId: 'default',
            sessionType: 'bot_dm',
            messageId: 'om_1',
            sender: { id: 'ou_user_1', displayName: '张三' },
            target: { id: 'oc_p2p_1', displayName: 'oc_p2p_1', threadId: null },
            routing: {
              originatingChannel: 'feishu',
              originatingTarget: 'user:ou_user_1',
              threadId: null,
            },
          },
        },
      }),
    ];

    const channel = model.gatewayChannels.find(
      item => item.conversationId === 'feishu:default:ou_user_1',
    );

    expect(channel?.target).toBe('张三');
    expect(channel?.target).not.toMatch(/^ou_/);
    expect(channel?.target).not.toMatch(/^oc_/);
  });

  it('marks the manager main partition as read separately from channel reads', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    model.selectGatewayChannel('chat-1');
    mocks.managerSession.chatTurns = [createTurn(2, 'from manager main')];

    expect(model.mainSessionUnread).toBe(true);

    model.selectGatewayChannel(null);

    expect(model.mainSessionUnread).toBe(false);
    expect(model.mainReadMessageId).toBe(2);
  });

  it('keeps main partition unread independent from the selected channel state', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    model.mainReadMessageId = 1;
    mocks.managerSession.chatTurns = [createTurn(3, 'from manager main')];
    model.selectedGatewayChannelId = null;

    expect(model.mainSessionUnread).toBe(true);
  });

  it('supports string turn boundary ids for manager main unread state', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    model.mainReadMessageId = 'turn-1';
    mocks.managerSession.chatTurns = [createTurnWithBoundaryId('turn-2', 'from manager main')];

    expect(model.mainSessionUnread).toBe(true);

    model.selectGatewayChannel(null);

    expect(model.mainReadMessageId).toBe('turn-2');
    expect(model.mainSessionUnread).toBe(false);
  });

  it('uses agent status boundary ids for manager main unread state', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    model.mainReadMessageId = 1;
    mocks.managerSession.chatTurns = [completeTurn(createTurn(1, 'from manager main'))];

    expect(model.mainSessionUnread).toBe(true);

    model.selectGatewayChannel(null);

    expect(model.mainReadMessageId).toBe(2);
    expect(model.mainSessionUnread).toBe(false);
  });

  it('forces manager main history refresh after rollback even when an initial load is in flight', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    let resolveInitialLoad:
      | ((value: ReturnType<typeof mocks.createHistorySnapshot>) => void)
      | undefined;
    mocks.getHistoryWindow.mockReturnValueOnce(
      new Promise(resolve => {
        resolveInitialLoad = resolve;
      }),
    );

    const initialLoad = model.loadMainHistory();
    expect(model.mainHistoryState.isLoading).toBe(true);

    mocks.getHistoryWindow.mockResolvedValueOnce(
      mocks.createHistorySnapshot([createTurn(1, 'kept')]),
    );
    await model.refreshAfterHistoryReset('manager-session');

    expect(model.mainChatTurns.map(turn => turn.userMessageId)).toEqual([1]);

    resolveInitialLoad?.(
      mocks.createHistorySnapshot([createTurn(1, 'kept'), createTurn(2, 'stale')]),
    );
    await initialLoad;

    expect(model.mainChatTurns.map(turn => turn.userMessageId)).toEqual([1]);
  });

  it('ignores a stale manager view slice response after the live window changes', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    model.mainHistoryState = {
      turns: [createTurn(100, 'old first'), createTurn(101, 'old second')],
      hasMore: true,
      hasMoreAfter: true,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 600,
      loadedStartIndex: 100,
    };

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

    model.mainHistoryState = {
      turns: [createTurn(500, 'jump first'), createTurn(501, 'jump second')],
      hasMore: true,
      hasMoreAfter: true,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 600,
      loadedStartIndex: 500,
    };

    resolveSlice?.({
      turns: [createTurn(98, 'stale first'), createTurn(99, 'stale second')],
      hasMoreBefore: true,
      hasMoreAfter: true,
      totalTurnCount: 600,
      loadedStartIndex: 98,
    });
    await fetch;

    expect(model.mainHistoryState.turns.map(turn => turn.userMessageId)).toEqual([500, 501]);
    expect(model.mainHistoryState.loadedStartIndex).toBe(500);
    expect(model.mainHistoryState.isLoading).toBe(false);
    expect(mocks.getHistoryWindow).toHaveBeenCalledTimes(1);
  });

  it('does not roll back manager view total count when merging a live slice', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    model.mainHistoryState = {
      turns: [createTurn(100, 'current first'), createTurn(101, 'current second')],
      hasMore: true,
      hasMoreAfter: true,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 601,
      loadedStartIndex: 100,
    };
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn(98, 'older first'), createTurn(99, 'older second')],
      hasMoreBefore: true,
      hasMoreAfter: false,
      totalTurnCount: 600,
      loadedStartIndex: 98,
    });

    await model.fetchCurrentViewSlice(98, 100);

    expect(model.mainHistoryState.turns.map(turn => turn.userMessageId)).toEqual([
      98,
      99,
      100,
      101,
    ]);
    expect(model.mainHistoryState.loadedStartIndex).toBe(98);
    expect(model.mainHistoryState.totalTurnCount).toBe(601);
    expect(model.mainHistoryState.hasMoreAfter).toBe(true);
  });

  it('ignores a stale channel load-more response after the channel window changes', async () => {
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    await model.init('user-1');

    model.channelHistoryMap.set('chat-1', {
      turns: [createTurn(100, 'old channel first', 'chat-1'), createTurn(101, 'old channel second', 'chat-1')],
      hasMore: true,
      hasMoreAfter: true,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 600,
      loadedStartIndex: 100,
    });

    let resolveLoadMore:
      | ((value: ReturnType<typeof mocks.createHistorySnapshot>) => void)
      | undefined;
    mocks.getHistoryWindow.mockReturnValueOnce(
      new Promise(resolve => {
        resolveLoadMore = resolve;
      }),
    );

    const loadMore = model.loadMoreChannelHistory('chat-1');
    expect(model.channelHistoryMap.get('chat-1')?.isLoading).toBe(true);

    model.channelHistoryMap.set('chat-1', {
      turns: [
        createTurn(500, 'jump channel first', 'chat-1'),
        createTurn(501, 'jump channel second', 'chat-1'),
      ],
      hasMore: true,
      hasMoreAfter: true,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: 600,
      loadedStartIndex: 500,
    });

    resolveLoadMore?.({
      turns: [
        createTurn(98, 'stale channel first', 'chat-1'),
        createTurn(99, 'stale channel second', 'chat-1'),
      ],
      hasMoreBefore: true,
      hasMoreAfter: true,
      totalTurnCount: 600,
      loadedStartIndex: 98,
    });
    await loadMore;

    const state = model.channelHistoryMap.get('chat-1');
    expect(state?.turns.map(turn => turn.userMessageId)).toEqual([500, 501]);
    expect(state?.loadedStartIndex).toBe(500);
    expect(state?.isLoading).toBe(false);
  });

});
