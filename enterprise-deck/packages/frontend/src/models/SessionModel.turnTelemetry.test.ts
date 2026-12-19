import type { SessionData } from '@verdent/main/types';
import type {
  AgentStreamEvent,
  AgentUpstreamMessage,
  UserMessageBody,
} from '@verdent/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { appViewModel } from '@/components/AppViewModel';
import type { InputSendSource, PromptSource } from '@/components/Chatbox/logChatbox';
import { LogEntry } from '@/services/LogEntry';
import { SessionModel } from './SessionModel';
import type { TurnTelemetrySnapshot } from './TurnTelemetrySnapshot';

const mocks = vi.hoisted(() => ({
  getHistoryWindow: vi.fn(),
  subscribeStream: vi.fn(),
  unsubscribeStream: vi.fn(),
  send: vi.fn(() => Promise.resolve()),
  checkSpace: vi.fn(() => Promise.resolve({ warnings: [] })),
  rendererLogWrite: vi.fn(() => Promise.resolve()),
  getFullScreen: vi.fn(() => Promise.resolve(false)),
  getProject: vi.fn(),
  appControllerEventsOn: vi.fn(),
  appControllerEventsOff: vi.fn(),
  ipcHandlers: new Map<string, (...args: unknown[]) => void>(),
  isWebMode: vi.fn(() => true),
  isContainerReady: vi.fn(() => true),
  whenContainerReady: vi.fn(() => Promise.resolve()),
  onContainerSwap: vi.fn(() => () => undefined),
  onSocketReconnect: vi.fn(() => () => undefined),
  telemetryLog: vi.fn(),
  containerStatus: undefined as
    | {
        status: 'starting' | 'ready' | 'error';
        isReady: boolean;
        waitForReady: () => Promise<void>;
        onContainerSwap: (listener: (newId: string | undefined) => void) => () => void;
      }
    | undefined,
}));

vi.mock('@/components/Toast', () => ({
  toastController: {
    error: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock('@/components/Chatbox/ChatboxData', () => ({
  ChatboxData: class ChatboxData {
    mode: 'normal' | 'plan' = 'normal';
    selection = { type: 'single', id: 'test-model', thinkLevel: 0 };
    planModeSource: 'manual' | 'auto' | undefined;
    thinkLevel = 0;
    agentModel = 'test-model';
    planModel = 'test-model';
    reviewModel = '';
    multiModelEnabled = false;
    private syncKey: string | null = null;

    enableSync(key: string) {
      this.syncKey = key;
    }

    disableSync() {
      this.syncKey = null;
    }

    setSelection(selection: typeof this.selection) {
      this.selection = selection;
    }

    setMode(mode: 'normal' | 'plan' | 'manager' | 'longrun', source?: 'manual' | 'auto') {
      const previousMode = this.mode;
      this.mode = mode;
      this.planModeSource =
        mode === 'plan'
          ? (source ?? (previousMode === 'plan' ? this.planModeSource : 'manual'))
          : undefined;
    }

    setAgentModel(model: string) {
      this.agentModel = model;
      this.planModel = model;
    }

    setSelectedPlanRules() {}

    setPlanMode(enabled: boolean, source: 'manual' | 'auto' = 'manual') {
      this.setMode(enabled ? 'plan' : 'normal', enabled ? source : undefined);
    }
  },
}));

vi.mock('@/models/AppController', () => ({
  appController: {
    agentModels: [],
    allSessions: [],
    managerProject: null,
    managerSession: {
      session: null,
      selectedGatewayChannel: undefined,
    },
    settings: {
      autoGenerateCodeReview: false,
      smartSuggestionsEnabled: true,
      managerModels: undefined,
      internal: undefined,
    },
    reviewerConfig: {
      defaultModels: [],
      userModels: [],
      multiModel: false,
      useDefault: true,
    },
    presetModel: {
      allPresets: [],
      findPreset: () => undefined,
      getEffectiveModels: () => ({ agentModel: 'test-model', planModel: 'test-model' }),
      getEffectiveModelsWithSubagentCheck: async () => ({
        agentModel: 'test-model',
        planModel: 'test-model',
      }),
      isPresetAvailable: () => true,
    },
    user: {
      canUseByok: false,
      hasEcoModeAccess: false,
      isEcoMode: false,
      ecoFallbackModelKey: null,
      isEcoModelKey: () => false,
      userInfo: null,
      currentContext: { type: 'user', teamId: undefined },
      fetchUserInfo: async () => undefined,
      tryShowPopupModals: () => undefined,
    },
    managerModelsCatalog: undefined,
    managerCatalogDefaults: undefined,
    events: {
      on: mocks.appControllerEventsOn,
      off: mocks.appControllerEventsOff,
    },
    getProject: mocks.getProject,
    getProjectByRef: () => undefined,
    activeProject: undefined,
  },
}));

vi.mock('@/services/TelemetryService', () => ({
  telemetryService: {
    log: mocks.telemetryLog,
  },
}));

vi.mock('@/services/IPCService', () => ({
  IPCError: Error,
  ipcEvent: {
    on: vi.fn((channel: string, handler: (...args: unknown[]) => void) => {
      mocks.ipcHandlers.set(channel, handler);
      return () => {
        mocks.ipcHandlers.delete(channel);
      };
    }),
  },
  ipcService: {
    sessions: {
      getHistoryWindow: mocks.getHistoryWindow,
      subscribeStream: mocks.subscribeStream,
      unsubscribeStream: mocks.unsubscribeStream,
      send: mocks.send,
    },
    disk: {
      checkSpace: mocks.checkSpace,
    },
    rendererLog: {
      write: mocks.rendererLogWrite,
    },
    client: {
      getFullScreen: mocks.getFullScreen,
    },
  },
}));

vi.mock('@/services/ContainerStatus', () => ({
  getContainerStatusStore: () =>
    mocks.containerStatus ?? {
      status: mocks.isContainerReady() ? 'ready' : 'starting',
      isReady: mocks.isContainerReady(),
      waitForReady: mocks.whenContainerReady,
      onContainerSwap: mocks.onContainerSwap,
    },
  isContainerReady: mocks.isContainerReady,
  whenContainerReady: mocks.whenContainerReady,
}));

vi.mock('@/services/ServiceBridge', () => ({
  isWebMode: mocks.isWebMode,
}));

vi.mock('@/services/orchestratorApiConfig', () => ({
  resolveApiOrigin: () => 'https://cloudapi.verdent.ai',
  resolveConfigEnv: () => 'dev',
}));

vi.mock('@/services/clients/ContainerTrpcClient', () => ({
  containerTrpcClient: {
    onSocketReconnect: mocks.onSocketReconnect,
  },
}));

vi.mock('@/utils/logger', () => ({
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/utils/telemetry', () => ({
  telemetry: {
    info: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/components/Chatbox/findChatData', () => ({
  findFirstCommandInUserMessage: () => undefined,
  findSkillsInUserMessage: () => [],
  findSubagentsInUserMessage: () => [],
}));

vi.mock('@/components/ChatMessage/utils/logToolCall', () => ({
  logToolCallDisplay: vi.fn(),
  logToolCallDuration: vi.fn(),
}));

vi.mock('@/utils/FileTypeUtils', () => ({
  hasImageContent: () => false,
}));

vi.mock('@/utils/thinkLevel', () => ({
  getDefaultThinkLevel: () => 0,
}));

vi.mock('@/utils/windowRuntime', () => ({
  getStartupLifecycleId: () => undefined,
  isManagerWindow: () => false,
}));

function createSession(
  overrides: Partial<SessionData> & Pick<SessionData, 'id' | 'workspaceId' | 'workingDir'>,
): SessionData {
  const now = new Date('2026-03-31T00:00:00.000Z');
  return {
    id: overrides.id,
    name: overrides.name ?? 'Task',
    nameManuallyEdited: false,
    status: overrides.status ?? 'completed',
    agentType: overrides.agentType ?? 'verdent',
    workingDir: overrides.workingDir,
    settings: undefined,
    workingDirMode: overrides.workingDirMode ?? 'base',
    archived: false,
    unread: false,
    pinned: false,
    pinnedAt: null,
    lastViewedAt: null,
    runStartedAt: overrides.runStartedAt ?? now,
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
    projectId: overrides.projectId ?? 1,
    workspaceId: overrides.workspaceId,
    agentSessionId: null,
    resourceBucketId: null,
    parentSessionId: overrides.parentSessionId ?? null,
    forkedBeforeMessageId: null,
    forkedBeforeTurnUserMessageId: null,
    forkSourceWorkspaceId: null,
    undoAnchor: null,
    tagIds: null,
    multiModelKey: null,
    baseCommitHash: null,
    mergedChildSessionId: null,
    orchestratorSessionId: null,
    gatewayChannelId: null,
    tsAgentTouched: false,
    isLongRun: overrides.isLongRun ?? false,
  };
}

function createUserMessage(text: string): UserMessageBody {
  return {
    content: [
      {
        type: 'paragraph',
        content: [{ type: 'text', text }],
      },
    ],
    thinkLevel: 0,
    mode: 'normal',
    agentModel: 'test-model',
  };
}

function createUserMessageEvent(
  msgId: string,
  text: string,
  userMessageTimestamp: number,
): AgentStreamEvent {
  return {
    type: 'user-message',
    message: createUserMessage(text),
    msgId,
    userMessageTimestamp,
  };
}

function createAgentCreatedEvent(sessionId: string): AgentStreamEvent {
  const message: AgentUpstreamMessage<'agent_created'> = {
    type: 'agent_created',
    session_id: sessionId,
    group_id: 'group-1',
    timestamp: '2026-03-31T00:00:01.000Z',
    body: null,
  };
  return { type: 'agent-stream', message };
}

function createActivatePlanModeEvent(isError = false): AgentStreamEvent {
  const message: AgentUpstreamMessage<'tool_result'> = {
    type: 'tool_result',
    group_id: 'group-1',
    timestamp: '2026-03-31T00:00:02.000Z',
    body: {
      id: 'toolu-activate-plan',
      name: 'activate_plan_mode',
      is_error: isError,
      parent_tool_use_id: null,
      tool_body: { content: 'Plan mode activated' },
    },
  };
  return { type: 'agent-stream', message };
}

function createStatusEvent(
  msgId: string,
  code: 'success' | 'stop' | 'UNKNOWN_ERROR',
): AgentStreamEvent {
  return {
    type: 'agent-status',
    code,
    msgId,
  };
}

function makeSnapshot(
  startTimestamp: number,
  conversationId: string,
  message: UserMessageBody,
  conversationIdSource: 'runtime' | 'gateway' = 'runtime',
): TurnTelemetrySnapshot {
  return {
    startTimestamp,
    sessionId: 'sess',
    message,
    source: 'keyboard' as InputSendSource,
    from: 'home',
    page: 'chat',
    promptSource: 'user' as PromptSource,
    conversationId,
    conversationIdSource,
  };
}

function configureProject(
  projectId: number,
  sessions: Array<{ id: string }>,
): void {
  const sessionsById = new Map(sessions.map(session => [session.id, session]));
  mocks.getProject.mockImplementation((requestedProjectId: number) =>
    requestedProjectId === projectId
      ? {
          id: projectId,
          name: 'Telemetry project',
          path: '/tmp/project',
          type: 'local',
          settings: undefined,
          getSession: (sessionId: string) => sessionsById.get(sessionId),
          findWorkspaceBySessionId: () => undefined,
        }
      : undefined,
  );
}

function getStatusChangedHandler() {
  const handler = mocks.ipcHandlers.get('session:status-changed');
  expect(handler).toBeDefined();
  return handler!;
}

function getChatDurationActions() {
  return mocks.telemetryLog.mock.calls
    .filter(call => call[0] === LogEntry.chatDuration)
    .map(
      call =>
        call[1] as {
          target: string;
          ext: {
            session_id: string;
            conversation_id: string;
            plan_mode_source?: 'manual' | 'auto';
          };
        },
    );
}

async function waitForChatDurationCount(expectedCount: number): Promise<void> {
  await vi.waitFor(() => {
    expect(getChatDurationActions()).toHaveLength(expectedCount);
  });
}

async function waitForRenderedTurn(
  session: { lastTurn?: { userMessageTimestamp?: number } },
  expectedTimestamp: number,
): Promise<void> {
  await vi.waitFor(() => {
    expect(session.lastTurn?.userMessageTimestamp).toBe(expectedTimestamp);
  });
}

describe('SessionModel turn telemetry conversation_id finalization', () => {
  beforeEach(() => {
    mocks.whenContainerReady.mockResolvedValue(undefined);
    mocks.onContainerSwap.mockClear();
    mocks.onSocketReconnect.mockClear();
    mocks.telemetryLog.mockClear();
    mocks.getProject.mockReset();
    mocks.getFullScreen.mockClear();
    mocks.appControllerEventsOn.mockClear();
    mocks.appControllerEventsOff.mockClear();
    mocks.ipcHandlers.clear();
    mocks.containerStatus = undefined;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('finalizes each turn snapshot to the agent_created run id (second turn must not reuse the first)', async () => {
    const session = new SessionModel(
      createSession({
        id: 'sess',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    const T1 = 1000;
    const firstMessage = createUserMessage('first turn');
    session.beginTurnTelemetrySnapshot(makeSnapshot(T1, '', firstMessage));
    session.receiveOutput(createUserMessageEvent('u1', 'first turn', T1), 1);
    session.receiveOutput(createAgentCreatedEvent('R1'), 2);
    // First turn: snapshot was frozen empty, agent_created must back-fill R1.
    expect(session.getTurnTelemetrySnapshot(T1)?.conversationId).toBe('R1');
    session.receiveOutput(createStatusEvent('u1', 'success'), 3);

    const T2 = 2000;
    const secondMessage = createUserMessage('second turn');
    // Second turn: at send time the previous run id R1 is frozen in the snapshot.
    session.beginTurnTelemetrySnapshot(makeSnapshot(T2, 'R1', secondMessage));
    session.receiveOutput(createUserMessageEvent('u2', 'second turn', T2), 4);
    session.receiveOutput(createAgentCreatedEvent('R2'), 5);
    // The new run id must overwrite the stale R1 frozen at send time.
    expect(session.getTurnTelemetrySnapshot(T2)?.conversationId).toBe('R2');
    expect(session.getTurnTelemetrySnapshot(T2)?.conversationId).not.toBe('R1');

    // First turn snapshot must remain untouched by the second turn's sync.
    expect(session.getTurnTelemetrySnapshot(T1)?.conversationId).toBe('R1');
  });

  it('emits first- and second-turn input_success through the real status listener', async () => {
    const session = new SessionModel(
      createSession({
        id: 'sess',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );
    configureProject(1, [session]);
    appViewModel.init();
    const statusChanged = getStatusChangedHandler();

    try {
      const T1 = 1000;
      const firstMessage = createUserMessage('first turn');
      session.beginTurnTelemetrySnapshot(makeSnapshot(T1, '', firstMessage));
      session.receiveOutput(createUserMessageEvent('u1', 'first turn', T1), 1);
      session.receiveOutput(createAgentCreatedEvent('R1'), 2);
      session.receiveOutput(createStatusEvent('u1', 'success'), 3);
      await waitForRenderedTurn(session, T1);
      statusChanged(undefined, 1, 'sess', 'completed', 'success', true);
      await waitForChatDurationCount(1);

      expect(getChatDurationActions()[0]).toMatchObject({
        target: 'input_success',
        ext: { session_id: 'sess', conversation_id: 'R1' },
      });
      expect(session.getTurnTelemetrySnapshot(T1)).toBeUndefined();

      mocks.telemetryLog.mockClear();

      const T2 = 2000;
      const secondMessage = createUserMessage('second turn');
      session.beginTurnTelemetrySnapshot(makeSnapshot(T2, 'R1', secondMessage));
      session.receiveOutput(createUserMessageEvent('u2', 'second turn', T2), 4);
      session.receiveOutput(createAgentCreatedEvent('R2'), 5);
      session.receiveOutput(createStatusEvent('u2', 'success'), 6);
      expect(session.getTurnTelemetrySnapshot(T2)?.conversationId).toBe('R2');

      await waitForRenderedTurn(session, T2);
      statusChanged(undefined, 1, 'sess', 'completed', 'success', true);
      await waitForChatDurationCount(1);

      expect(getChatDurationActions()[0]).toMatchObject({
        target: 'input_success',
        ext: { session_id: 'sess', conversation_id: 'R2' },
      });
      expect(getChatDurationActions()[0].ext.conversation_id).not.toBe('R1');
      expect(session.getTurnTelemetrySnapshot(T2)).toBeUndefined();
    } finally {
      appViewModel.destroy();
    }
  });

  it.each([
    {
      status: 'completed',
      statusCode: 'stop',
      agentStatusCode: 'stop' as const,
      target: 'input_stop',
    },
    {
      status: 'error',
      statusCode: 'UNKNOWN_ERROR',
      agentStatusCode: 'UNKNOWN_ERROR' as const,
      target: 'input_error',
    },
  ])(
    'uses the current turn run id for $target through the real status listener',
    async ({ status, statusCode, agentStatusCode, target }) => {
      const session = new SessionModel(
        createSession({
          id: 'sess',
          workspaceId: 'workspace-1',
          workingDir: '/tmp/project',
        }),
      );
      configureProject(1, [session]);
      appViewModel.init();
      const statusChanged = getStatusChangedHandler();

      try {
        const timestamp = 3000;
        const message = createUserMessage(target);
        session.beginTurnTelemetrySnapshot(makeSnapshot(timestamp, 'R-previous', message));
        session.receiveOutput(createUserMessageEvent('u-terminal', target, timestamp), 1);
        session.receiveOutput(createAgentCreatedEvent('R-current'), 2);
        session.receiveOutput(createStatusEvent('u-terminal', agentStatusCode), 3);

        await waitForRenderedTurn(session, timestamp);
        statusChanged(undefined, 1, 'sess', status, statusCode, true);
        await waitForChatDurationCount(1);

        expect(getChatDurationActions()[0]).toMatchObject({
          target,
          ext: { session_id: 'sess', conversation_id: 'R-current' },
        });
        expect(session.getTurnTelemetrySnapshot(timestamp)).toBeUndefined();
      } finally {
        appViewModel.destroy();
      }
    },
  );

  it('preserves the Gateway conversation id through agent_created and terminal telemetry', async () => {
    const session = new SessionModel(
      createSession({
        id: 'sess',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );
    configureProject(1, [session]);
    appViewModel.init();
    const statusChanged = getStatusChangedHandler();

    try {
      const timestamp = 3500;
      const gatewayConversationId = 'feishu:default:chat-1';
      const message = createUserMessage('gateway turn');
      session.beginTurnTelemetrySnapshot(
        makeSnapshot(timestamp, gatewayConversationId, message, 'gateway'),
      );
      session.receiveOutput(createUserMessageEvent('u-gateway', 'gateway turn', timestamp), 1);
      session.receiveOutput(createAgentCreatedEvent('R-current'), 2);
      session.receiveOutput(createStatusEvent('u-gateway', 'success'), 3);

      expect(session.getTurnTelemetrySnapshot(timestamp)?.conversationId).toBe(
        gatewayConversationId,
      );
      await waitForRenderedTurn(session, timestamp);
      statusChanged(undefined, 1, 'sess', 'completed', 'success', true);
      await waitForChatDurationCount(1);

      expect(getChatDurationActions()[0]).toMatchObject({
        target: 'input_success',
        ext: { session_id: 'sess', conversation_id: gatewayConversationId },
      });
      expect(session.getTurnTelemetrySnapshot(timestamp)).toBeUndefined();
    } finally {
      appViewModel.destroy();
    }
  });

  it('reports auto when the agent activates Plan Mode during a normal turn', async () => {
    const session = new SessionModel(
      createSession({
        id: 'sess',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );
    configureProject(1, [session]);
    appViewModel.init();
    const statusChanged = getStatusChangedHandler();

    try {
      const timestamp = 3750;
      const message = createUserMessage('plan this task');
      session.beginTurnTelemetrySnapshot(makeSnapshot(timestamp, '', message));
      session.receiveOutput(createUserMessageEvent('u-auto-plan', 'plan this task', timestamp), 1);
      session.receiveOutput(createAgentCreatedEvent('R-auto-plan'), 2);
      session.receiveOutput(createActivatePlanModeEvent(), 3);
      session.receiveOutput(createStatusEvent('u-auto-plan', 'success'), 4);

      await waitForRenderedTurn(session, timestamp);
      expect(session.getTurnTelemetrySnapshot(timestamp)?.planModeSource).toBe('auto');

      statusChanged(undefined, 1, 'sess', 'completed', 'success', true);
      await waitForChatDurationCount(1);

      expect(getChatDurationActions()[0]).toMatchObject({
        target: 'input_success',
        ext: {
          session_id: 'sess',
          conversation_id: 'R-auto-plan',
          plan_mode_source: 'auto',
        },
      });
    } finally {
      appViewModel.destroy();
    }
  });

  it('ignores a failed automatic Plan Mode activation', async () => {
    const session = new SessionModel(
      createSession({
        id: 'sess',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    const timestamp = 3775;
    const message = createUserMessage('plan this task');
    session.beginTurnTelemetrySnapshot(makeSnapshot(timestamp, '', message));
    session.receiveOutput(createUserMessageEvent('u-failed-plan', 'plan this task', timestamp), 1);
    session.receiveOutput(createAgentCreatedEvent('R-failed-plan'), 2);
    session.receiveOutput(createActivatePlanModeEvent(true), 3);

    await waitForRenderedTurn(session, timestamp);
    expect(session.lastTurn?.agentMode).toBe('normal');
    expect(session.getTurnTelemetrySnapshot(timestamp)?.planModeSource).toBeUndefined();
    expect(session.chatboxData.mode).toBe('normal');
    expect(session.activePlanModeSource).toBeUndefined();
  });

  it('carries an automatic Plan Mode source into the next turn', async () => {
    const session = new SessionModel(
      createSession({
        id: 'sess',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );
    configureProject(1, [session]);
    appViewModel.init();

    try {
      const firstTimestamp = 3800;
      const firstMessage = createUserMessage('enter Plan Mode');
      session.beginTurnTelemetrySnapshot(makeSnapshot(firstTimestamp, '', firstMessage));
      session.receiveOutput(
        createUserMessageEvent('u-auto-plan-first', 'enter Plan Mode', firstTimestamp),
        1,
      );
      session.receiveOutput(createAgentCreatedEvent('R-auto-plan-first'), 2);
      session.receiveOutput(createActivatePlanModeEvent(), 3);

      await waitForRenderedTurn(session, firstTimestamp);
      expect(session.chatboxData.planModeSource).toBe('auto');

      const secondTimestamp = 3900;
      const secondMessage = { ...createUserMessage('continue planning'), mode: 'plan' as const };
      session.beginTurnTelemetrySnapshot(
        makeSnapshot(secondTimestamp, 'R-auto-plan-first', secondMessage),
      );
      expect(session.getTurnTelemetrySnapshot(secondTimestamp)?.planModeSource).toBe('auto');

      session.chatboxData.setPlanMode(false);
      expect(session.chatboxData.planModeSource).toBeUndefined();

      session.chatboxData.setPlanMode(true);
      const thirdTimestamp = 3950;
      const thirdMessage = { ...createUserMessage('reopen Plan Mode'), mode: 'plan' as const };
      session.beginTurnTelemetrySnapshot(
        makeSnapshot(thirdTimestamp, 'R-auto-plan-first', thirdMessage),
      );
      expect(session.getTurnTelemetrySnapshot(thirdTimestamp)?.planModeSource).toBe('manual');
    } finally {
      appViewModel.destroy();
    }
  });

  it('keeps turn telemetry isolated when two sessions use the same timestamp', async () => {
    const sessionA = new SessionModel(
      createSession({
        id: 'session-a',
        workspaceId: 'workspace-a',
        workingDir: '/tmp/project-a',
      }),
    );
    const sessionB = new SessionModel(
      createSession({
        id: 'session-b',
        workspaceId: 'workspace-b',
        workingDir: '/tmp/project-b',
      }),
    );
    configureProject(1, [sessionA, sessionB]);
    appViewModel.init();
    const statusChanged = getStatusChangedHandler();

    try {
      const timestamp = 4000;
      sessionA.beginTurnTelemetrySnapshot(
        makeSnapshot(timestamp, 'R-a-previous', createUserMessage('session A')),
      );
      sessionA.receiveOutput(createUserMessageEvent('u-a', 'session A', timestamp), 1);
      sessionA.receiveOutput(createAgentCreatedEvent('R-a-current'), 2);
      sessionA.receiveOutput(createStatusEvent('u-a', 'success'), 3);

      sessionB.beginTurnTelemetrySnapshot(
        makeSnapshot(timestamp, 'R-b-previous', createUserMessage('session B')),
      );
      sessionB.receiveOutput(createUserMessageEvent('u-b', 'session B', timestamp), 1);
      sessionB.receiveOutput(createAgentCreatedEvent('R-b-current'), 2);
      sessionB.receiveOutput(createStatusEvent('u-b', 'success'), 3);

      await Promise.all([
        waitForRenderedTurn(sessionA, timestamp),
        waitForRenderedTurn(sessionB, timestamp),
      ]);
      statusChanged(undefined, 1, 'session-a', 'completed', 'success', true);
      await waitForChatDurationCount(1);
      expect(getChatDurationActions()[0]).toMatchObject({
        target: 'input_success',
        ext: { session_id: 'session-a', conversation_id: 'R-a-current' },
      });
      expect(sessionA.getTurnTelemetrySnapshot(timestamp)).toBeUndefined();
      expect(sessionB.getTurnTelemetrySnapshot(timestamp)?.conversationId).toBe('R-b-current');

      mocks.telemetryLog.mockClear();
      statusChanged(undefined, 1, 'session-b', 'completed', 'success', true);
      await waitForChatDurationCount(1);
      expect(getChatDurationActions()[0]).toMatchObject({
        target: 'input_success',
        ext: { session_id: 'session-b', conversation_id: 'R-b-current' },
      });
      expect(sessionB.getTurnTelemetrySnapshot(timestamp)).toBeUndefined();
    } finally {
      appViewModel.destroy();
    }
  });
});
