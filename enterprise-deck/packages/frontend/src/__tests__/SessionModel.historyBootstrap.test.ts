import type { SessionData } from '@verdent/main/types';
import type {
  ActionType,
  AgentStreamEvent,
  AgentUpstreamMessage,
  ChatTurnData,
  QueuedMessage,
  TurnBoundaryId,
  UserControlBody,
  UserMessageBody,
} from '@verdent/shared';
import { ChatTurnStateMachine } from '@verdent/shared/functions';
import { runInAction } from 'mobx';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionHistoryCache, SessionHistorySnapshot } from '../models/modelTransport';
import { SessionModel } from '../models/SessionModel';

const mocks = vi.hoisted(() => ({
  getProjectByRef: vi.fn(),
  getHistoryWindow: vi.fn(),
  subscribeStream: vi.fn(),
  unsubscribeStream: vi.fn(),
  send: vi.fn(() => Promise.resolve()),
  sendControlMessage: vi.fn(() => Promise.resolve()),
  reportFirstOutputRendered: vi.fn(() => Promise.resolve()),
  reportRenderComplete: vi.fn(() => Promise.resolve()),
  checkSpace: vi.fn(() => Promise.resolve({ warnings: [] })),
  rendererLogWrite: vi.fn(() => Promise.resolve()),
  isWebMode: vi.fn(() => true),
  isContainerReady: vi.fn(() => true),
  whenContainerReady: vi.fn(() => Promise.resolve()),
  onContainerSwap: vi.fn(() => () => undefined),
  onSocketReconnect: vi.fn(() => () => undefined),
  containerStatus: undefined as
    | {
        status: 'starting' | 'ready' | 'error';
        isReady: boolean;
        waitForReady: () => Promise<void>;
        onContainerSwap: (listener: (newId: string | undefined) => void) => () => void;
      }
    | undefined,
}));

vi.mock('@/components/AppViewModel', () => ({
  appViewModel: {
    showLowDiskSpaceDialog: vi.fn(),
  },
}));

vi.mock('@/components/Chatbox/ChatboxData', () => ({
  ChatboxData: class ChatboxData {
    mode: 'normal' | 'plan' = 'normal';
    selection = { type: 'single', id: 'test-model', thinkLevel: 0 };
    executionSelection:
      | { type: 'single'; id: string; thinkLevel: number }
      | {
          type: 'preset';
          id: string;
          thinkLevel: number;
          planThinkLevel: number;
        } = this.selection;
    configedByUser = false;
    thinkLevel = 0;
    agentModel = 'test-model';
    planModel = 'test-model';
    reviewModel = '';
    multiModelEnabled = false;
    modelRequestFields = {};
    modelTierSelection: 'free' | 'eco' | 'prime' | undefined;
    private syncKey: string | null = null;

    prepareCliMessage<T>(message: T) {
      return message;
    }

    getThinkLevelForMode() {
      return this.thinkLevel;
    }

    enableSync(key: string) {
      this.syncKey = key;
    }

    disableSync() {
      this.syncKey = null;
    }

    setSelection(selection: typeof this.selection) {
      this.selection = selection;
      this.executionSelection = selection;
    }

    setUserConfiged() {
      this.configedByUser = true;
    }

    setMode(mode: 'normal' | 'plan' | 'manager' | 'longrun') {
      this.mode = mode;
    }

    setAgentModel(model: string) {
      this.agentModel = model;
      this.planModel = model;
    }

    selectModelTier(tier: 'free' | 'eco' | 'prime') {
      this.modelTierSelection = tier;
    }

    setSelectedPlanRules() {}

    setPlanMode(enabled: boolean) {
      this.mode = enabled ? 'plan' : 'normal';
    }
  },
}));

vi.mock('../models/AppController', () => ({
  appController: {
    agentModels: [],
    allSessions: [],
    managerProject: null,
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
      ecoAllowedModelKeys: [],
      isEcoModelKey: () => false,
      userInfo: null,
      fetchUserInfo: async () => undefined,
      refreshReferralUrgent: () => undefined,
      tryShowPopupModals: () => undefined,
    },
    getProject: () => undefined,
    getProjectByRef: mocks.getProjectByRef,
  },
}));

vi.mock('../services/IPCService', () => ({
  ipcService: {
    sessions: {
      getHistoryWindow: mocks.getHistoryWindow,
      subscribeStream: mocks.subscribeStream,
      unsubscribeStream: mocks.unsubscribeStream,
      send: mocks.send,
      sendControlMessage: mocks.sendControlMessage,
      reportFirstOutputRendered: mocks.reportFirstOutputRendered,
      reportRenderComplete: mocks.reportRenderComplete,
    },
    disk: {
      checkSpace: mocks.checkSpace,
    },
    rendererLog: {
      write: mocks.rendererLogWrite,
    },
  },
}));

vi.mock('../services/ContainerStatus', () => ({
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

vi.mock('../services/ServiceBridge', () => ({
  isWebMode: mocks.isWebMode,
}));

// SessionModel derives its default container lifecycle from a truthy transport
// origin (the container-stack signal). These tests model a container-backed
// (web) session, so the origin must be truthy for the lifecycle to engage.
vi.mock('../services/orchestratorApiConfig', () => ({
  resolveApiOrigin: () => 'https://cloudapi.verdent.ai',
  resolveConfigEnv: () => 'dev',
}));

vi.mock('../services/clients/ContainerTrpcClient', () => ({
  containerTrpcClient: {
    onSocketReconnect: mocks.onSocketReconnect,
  },
}));

vi.mock('../utils/logger', () => ({
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('../utils/telemetry', () => ({
  telemetry: {
    info: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('../components/Chatbox/findChatData', () => ({
  findFirstCommandInUserMessage: () => undefined,
  findSkillsInUserMessage: () => [],
  findSubagentsInUserMessage: () => [],
}));

vi.mock('../components/Chatbox/logChatbox', () => ({
  logFirstTokenFeProcess: vi.fn(),
  logFirstTokenFeReceive: vi.fn(),
  logInputSend: vi.fn(),
  tryLogFirstTokenPerformance: vi.fn(),
}));

vi.mock('../components/ChatMessage/utils/logToolCall', () => ({
  logToolCallDisplay: vi.fn(),
  logToolCallDuration: vi.fn(),
}));

vi.mock('../utils/FileTypeUtils', () => ({
  hasImageContent: () => false,
}));

vi.mock('../utils/thinkLevel', () => ({
  getDefaultThinkLevel: () => 0,
}));

const turnStateMachine = new ChatTurnStateMachine();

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

function createUserMessageEvent(msgId: TurnBoundaryId, text: string): AgentStreamEvent {
  return {
    type: 'user-message',
    message: createUserMessage(text),
    msgId,
  };
}

function createAssistantTextEvent(id: string, text: string): AgentStreamEvent {
  const message: AgentUpstreamMessage<'complete_text'> = {
    type: 'complete_text',
    group_id: 'group-1',
    timestamp: '2026-03-31T00:00:01.000Z',
    body: {
      id,
      parent_tool_use_id: null,
      text,
    },
  };
  return {
    type: 'agent-stream',
    message,
  };
}

function createWorkingInfoEvent(type: 'compressing' | 'retrying'): AgentStreamEvent {
  const message: AgentUpstreamMessage<'working_info'> = {
    type: 'working_info',
    group_id: 'group-1',
    timestamp: '2026-03-31T00:00:00.500Z',
    body: { type },
  };
  return { type: 'agent-stream', message };
}

function createEmptyToolViewEvent(): AgentStreamEvent {
  const message: AgentUpstreamMessage<'tool_view'> = {
    type: 'tool_view',
    group_id: 'group-1',
    timestamp: '2026-03-31T00:00:00.750Z',
    body: {
      id: 'thinking-1',
      name: 'thinking',
      started: true,
      finished: false,
      parent_tool_use_id: null,
      streaming_field: 'content',
      tool_body: { content: '' },
    },
  };
  return { type: 'agent-stream', message };
}

function createWebPreviewToolUseEvent(
  id: string,
  name: 'open_in_browser' | 'web_open_in_browser' = 'web_open_in_browser',
): AgentStreamEvent {
  const message: AgentUpstreamMessage<'tool_use'> = {
    type: 'tool_use',
    group_id: 'group-1',
    timestamp: '2026-03-31T00:00:01.000Z',
    body: {
      id,
      name,
      started: true,
      finished: true,
      parent_tool_use_id: null,
      streaming_field: '',
      tool_body: {
        url: 'http://127.0.0.1:8766',
        title: 'Preview',
        routes: [{ path: '/', label: 'Home' }],
      } as never,
    },
  };
  return { type: 'agent-stream', message };
}

function createObservedToolUseEvent(
  id: string,
  name: string,
  displayName?: string,
  bodyOverrides: Partial<AgentUpstreamMessage<'tool_use'>['body']> = {},
): AgentStreamEvent {
  const message: AgentUpstreamMessage<'tool_use'> = {
    type: 'tool_use',
    group_id: 'group-1',
    timestamp: '2026-03-31T00:00:01.000Z',
    body: {
      id,
      name,
      display_name: displayName,
      started: true,
      finished: true,
      parent_tool_use_id: null,
      streaming_field: '',
      tool_body: {},
      ...bodyOverrides,
    },
  };
  return { type: 'agent-stream', message };
}

function createWebPreviewToolResultEvent(
  id: string,
  isError = false,
  name: 'open_in_browser' | 'web_open_in_browser' = 'web_open_in_browser',
): AgentStreamEvent {
  const message: AgentUpstreamMessage<'tool_result'> = {
    type: 'tool_result',
    group_id: 'group-1',
    timestamp: '2026-03-31T00:00:02.000Z',
    body: {
      id,
      name,
      is_error: isError,
      parent_tool_use_id: null,
      tool_body: {
        content: isError
          ? 'preview failed'
          : JSON.stringify({
              opened: true,
              url: 'https://resolved.fenji-preview.verdent.ai/',
            }),
      },
    },
  };
  return { type: 'agent-stream', message };
}

function createSuccessStatusEvent(msgId: TurnBoundaryId): AgentStreamEvent {
  return {
    type: 'agent-status',
    code: 'success',
    msgId,
  };
}

function createUserControlBody<T extends ActionType>(
  action: T,
  input: UserControlBody<T>['input'],
): UserControlBody<T> {
  return {
    action,
    input,
    toolUseId: 'tool-1',
    thinkLevel: 0,
    mode: 'normal',
    agentModel: 'test-model',
  };
}

function createUserControlEvent<T extends ActionType>(
  messageId: number,
  action: T,
  input: UserControlBody<T>['input'],
  options?: {
    checkpointId?: string | null;
    userMessageTimestamp?: number;
  },
): AgentStreamEvent {
  return {
    type: 'user-control',
    message: createUserControlBody(action, input),
    messageId,
    checkpointId: options?.checkpointId,
    userMessageTimestamp: options?.userMessageTimestamp,
  };
}

function createTurn(userMessageId: TurnBoundaryId, text: string) {
  const baseState = turnStateMachine.getInitialState(String(userMessageId));
  return turnStateMachine.reduce(baseState, createUserMessageEvent(userMessageId, text));
}

function createTurnWithMode(
  userMessageId: TurnBoundaryId,
  text: string,
  mode: 'normal' | 'plan' | 'manager' | 'longrun',
) {
  const baseState = turnStateMachine.getInitialState(String(userMessageId));
  return turnStateMachine.reduce(baseState, {
    ...createUserMessageEvent(userMessageId, text),
    message: {
      ...createUserMessage(text),
      mode,
    },
  });
}

function createControlTurn(messageId: number, checkpointId?: string | null) {
  const baseState = turnStateMachine.getInitialState(String(messageId));
  return turnStateMachine.reduce(
    baseState,
    createUserControlEvent(messageId, 'skip_clarify', undefined, { checkpointId }),
  );
}

async function flushTimers() {
  await Promise.resolve();
  vi.runAllTimers();
  await Promise.resolve();
}

describe('SessionModel history bootstrap', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    mocks.getHistoryWindow.mockReset();
    mocks.getProjectByRef.mockReset();
    mocks.subscribeStream.mockReset();
    mocks.unsubscribeStream.mockReset();
    mocks.send.mockClear();
    mocks.sendControlMessage.mockClear();
    mocks.reportFirstOutputRendered.mockClear();
    mocks.reportRenderComplete.mockClear();
    mocks.checkSpace.mockClear();
    mocks.rendererLogWrite.mockClear();
    mocks.isWebMode.mockReset();
    mocks.isWebMode.mockReturnValue(true);
    mocks.isContainerReady.mockReset();
    mocks.isContainerReady.mockReturnValue(true);
    mocks.whenContainerReady.mockReset();
    mocks.whenContainerReady.mockResolvedValue(undefined);
    mocks.onContainerSwap.mockClear();
    mocks.onSocketReconnect.mockClear();
    mocks.containerStatus = undefined;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('reports terminal rendering after the next paint boundary', async () => {
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn(101, 'hello')],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });
    const session = new SessionModel(
      createSession({
        id: 'session-render-complete',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );
    await session.initialize();
    await flushTimers();

    const rafCallbacks: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      rafCallbacks.push(callback);
      return rafCallbacks.length;
    });

    session.receiveOutput(createSuccessStatusEvent(201), 1, 1_000);
    expect(rafCallbacks).toHaveLength(1);
    expect(mocks.reportRenderComplete).not.toHaveBeenCalled();

    rafCallbacks.shift()?.(0);
    expect(rafCallbacks).toHaveLength(1);
    expect(mocks.reportRenderComplete).not.toHaveBeenCalled();

    rafCallbacks.shift()?.(16);
    await Promise.resolve();
    expect(mocks.reportRenderComplete).toHaveBeenCalledWith({
      sessionId: 'session-render-complete',
      userMessageId: 101,
      renderAt: expect.any(Number),
    });
  });

  it('ACKs only the first visible output and ignores working placeholders', async () => {
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [{ ...createTurn(101, 'hello'), userMessageTimestamp: 500 }],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });
    const session = new SessionModel(
      createSession({
        id: 'session-first-visible-output',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );
    await session.initialize();
    await flushTimers();

    session.receiveOutput(createWorkingInfoEvent('compressing'), 1, 700, 600);
    await flushTimers();
    expect(mocks.reportFirstOutputRendered).not.toHaveBeenCalled();

    session.receiveOutput(createEmptyToolViewEvent(), 2, 705, 600);
    await flushTimers();
    expect(mocks.reportFirstOutputRendered).not.toHaveBeenCalled();

    session.receiveOutput(createAssistantTextEvent('text-1', 'hello'), 3, 710, 600);
    await flushTimers();
    expect(mocks.reportFirstOutputRendered).toHaveBeenCalledTimes(1);
    expect(mocks.reportFirstOutputRendered).toHaveBeenCalledWith({
      sessionId: 'session-first-visible-output',
      userMessageId: 101,
      startTimestamp: 500,
      mainSendTimestamp: 600,
      mainReceivedAt: 710,
      renderAt: expect.any(Number),
    });

    session.receiveOutput(createAssistantTextEvent('text-2', 'again'), 4, 720, 600);
    await flushTimers();
    expect(mocks.reportFirstOutputRendered).toHaveBeenCalledTimes(1);
  });

  it('preserves an Auto model configuration on a new session', async () => {
    const session = new SessionModel(
      createSession({
        id: 'session-auto-model-config',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    session.updateChatboxAgentConfigData({
      agentModel: 'auto:balance',
      thinkLevel: 0,
    });

    expect(session.chatboxData.configedByUser).toBe(true);
  });

  it('preserves the Eco Mode identity when applying a New Task configuration', () => {
    const session = new SessionModel(
      createSession({
        id: 'session-eco-tier-config',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    session.updateChatboxAgentConfigData({
      agentModel: 'auto:lite',
      thinkLevel: 0,
      modelTierSelection: 'eco',
    });

    expect(session.chatboxData.modelTierSelection).toBe('eco');
  });

  it('initializes review-fix data from the safe execution selection', () => {
    const session = new SessionModel(
      createSession({
        id: 'session-review-fix-execution-selection',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );
    session.chatboxData.selection = {
      type: 'single',
      id: 'kimi-k2-eco',
      thinkLevel: 1,
    };
    session.chatboxData.executionSelection = {
      type: 'preset',
      id: 'performance',
      thinkLevel: 1,
      planThinkLevel: 1,
    };

    const reviewFixData = session.getReviewFixChatboxData();

    expect(reviewFixData.executionSelection).toEqual({
      type: 'preset',
      id: 'performance',
      thinkLevel: 1,
      planThinkLevel: 1,
    });
  });

  it('preserves an Eco multi-model preset through plan sync and approval', async () => {
    const session = new SessionModel(
      createSession({
        id: 'session-eco-plan-sync',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );
    session.chatboxData.selection = {
      type: 'single',
      id: 'kimi-k2-eco',
      thinkLevel: 1,
    };
    session.chatboxData.executionSelection = {
      type: 'preset',
      id: 'performance',
      thinkLevel: 1,
      planThinkLevel: 1,
    };
    const planData = session.getPlanChatboxData();
    planData.selection = {
      type: 'single',
      id: 'kimi-k2-eco',
      thinkLevel: 1,
    };
    planData.executionSelection = {
      type: 'preset',
      id: 'performance',
      thinkLevel: 1,
      planThinkLevel: 1,
    };
    session.syncPlanToChatbox();

    await session.approvePlan('tool-plan', 'approved plan');

    expect(session.chatboxData.executionSelection).toEqual({
      type: 'preset',
      id: 'performance',
      thinkLevel: 1,
      planThinkLevel: 1,
    });
  });

  it('uses the Eco execution model for review fix without persisting over the preset', async () => {
    const { appController } = await import('../models/AppController');
    const session = new SessionModel(
      createSession({
        id: 'session-eco-review-fix-send',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );
    appController.user.isEcoMode = true;
    appController.user.ecoFallbackModelKey = 'kimi-k2-eco';
    appController.user.ecoAllowedModelKeys = ['kimi-k2-eco', 'glm-eco'];
    appController.user.isEcoModelKey = (modelKey: string) => modelKey === 'kimi-k2-eco';
    appController.presetModel.getEffectiveModelsWithSubagentCheck = async () => ({
      agentModel: 'claude-opus-4-7-1m',
      planModel: 'claude-opus-4-7-1m,gpt-5.5,gemini-3.1-pro-preview',
    });
    session.chatboxData.agentModel = 'kimi-k2-eco';
    session.chatboxData.executionSelection = {
      type: 'preset',
      id: 'performance',
      thinkLevel: 1,
      planThinkLevel: 1,
    };
    const reviewFixData = session.getReviewFixChatboxData();
    reviewFixData.agentModel = 'kimi-k2-eco';
    reviewFixData.planModel = 'kimi-k2-eco,glm-eco';
    const setAgentModel = vi.spyOn(session.chatboxData, 'setAgentModel');

    await session.requestReviewFix('apply fixes');

    expect(setAgentModel).not.toHaveBeenCalled();
    expect(mocks.send.mock.calls[0]?.[0]).toBe(session.id);
    expect(mocks.send.mock.calls[0]?.[1]).toMatchObject({
      agentModel: 'kimi-k2-eco',
      planModel: 'kimi-k2-eco,glm-eco',
      presetId: 'performance',
      multiModelEnabled: true,
    });
    expect(mocks.send.mock.calls[0]?.[5]).toMatchObject({ source: 'button' });
    appController.user.isEcoMode = false;
    appController.user.ecoFallbackModelKey = null;
    appController.user.ecoAllowedModelKeys = [];
    appController.user.isEcoModelKey = () => false;
  });

  it('keeps multi-model disabled after the checked planner falls back to one Eco model', async () => {
    const { appController } = await import('../models/AppController');
    const session = new SessionModel(
      createSession({
        id: 'session-eco-disabled-multi-model-control',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
        status: 'running',
      }),
    );
    session.receiveOutput(createUserMessageEvent('missing-originating-turn', 'review plan'), 1);
    appController.user.isEcoMode = true;
    appController.user.ecoFallbackModelKey = 'kimi-eco';
    appController.user.ecoAllowedModelKeys = ['kimi-eco', 'glm-eco'];
    appController.presetModel.getEffectiveModelsWithSubagentCheck = async () => ({
      agentModel: 'claude-opus-4-8',
      planModel: 'claude-opus-4-8',
    });
    session.chatboxData.executionSelection = {
      type: 'preset',
      id: 'performance',
      thinkLevel: 1,
      planThinkLevel: 1,
    };
    session.chatboxData.agentModel = 'kimi-eco';
    session.chatboxData.planModel = 'kimi-eco,glm-eco';
    session.chatboxData.multiModelEnabled = true;

    await session.sendControlMessage('submit_plan', 'tool-plan', { content: 'approved' });

    expect(mocks.sendControlMessage.mock.calls[0]?.[1]).toMatchObject({
      agentModel: 'kimi-eco',
      planModel: 'kimi-eco',
      presetId: 'performance',
      multiModelEnabled: false,
    });
    appController.user.isEcoMode = false;
    appController.user.ecoFallbackModelKey = null;
    appController.user.ecoAllowedModelKeys = [];
  });

  it('emits a turn-scoped event only for live successful web preview results', async () => {
    const session = new SessionModel(
      createSession({
        id: 'session-live-web-preview-success',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );
    const listener = vi.fn();
    session.events.on('webPreviewToolSucceeded', listener);

    session.receiveOutput(createUserMessageEvent('live-preview-turn', 'build an app'), 1);
    session.receiveOutput(createWebPreviewToolUseEvent('web-preview-success'), 2);
    session.receiveOutput(createWebPreviewToolResultEvent('web-preview-success'), 3);
    session.receiveOutput(createWebPreviewToolUseEvent('web-preview-error'), 4);
    session.receiveOutput(createWebPreviewToolResultEvent('web-preview-error', true), 5);

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({
      treeId: 'live-preview-turn',
      toolCallId: 'web-preview-success',
    });
  });

  it('recognizes legacy LongRun sessions from the first user message mode', async () => {
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurnWithMode(1, 'legacy longrun', 'longrun')],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });

    const session = new SessionModel(
      createSession({
        id: 'session-legacy-longrun-context',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
        isLongRun: false,
      }),
    );

    await session.initialize();

    expect(session.isLongRun).toBe(false);
    expect(session.isLongRunContext).toBe(true);
  });

  it('keeps LongRun context when a legacy LongRun session has follow-up turns in a different mode', async () => {
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [
        createTurnWithMode(1, 'legacy longrun', 'longrun'),
        createTurnWithMode(2, 'follow-up normal', 'normal'),
      ],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });

    const session = new SessionModel(
      createSession({
        id: 'session-legacy-longrun-followup',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
        isLongRun: false,
      }),
    );

    await session.initialize();

    expect(session.isLongRun).toBe(false);
    // A normal follow-up must not flip the session back out of LongRun
    // context — the backend keys this off the first user message.
    expect(session.isLongRunContext).toBe(true);
  });

  it('replays buffered live turns after the initial snapshot restores history', async () => {
    let resolveSnapshot:
      | ((value: {
          turns: ReturnType<typeof createTurn>[];
          seq: number;
          historyVersion?: number;
          hasMoreBefore: boolean;
          hasMoreAfter: boolean;
          anchorIndex: number;
        }) => void)
      | undefined;

    mocks.getHistoryWindow.mockReturnValueOnce(
      new Promise(resolve => {
        resolveSnapshot = resolve;
      }),
    );

    const session = new SessionModel(
      createSession({
        id: 'session-bootstrap-live-replay',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    const initializePromise = session.initialize();
    session.receiveOutput(createUserMessageEvent('live-turn-2', 'second turn'), 3);

    expect(session.chatTurns).toHaveLength(0);

    resolveSnapshot?.({
      turns: [createTurn('history-turn-1', 'first turn')],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });

    await initializePromise;
    await flushTimers();

    expect(session.chatTurns.map(turn => turn.userMessageId)).toEqual([
      'history-turn-1',
      'live-turn-2',
    ]);
    expect(mocks.subscribeStream).toHaveBeenCalledWith('session-bootstrap-live-replay');
  });

  it('retries stream subscription after an initial ready rpc failure', async () => {
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn('history-turn-1', 'first turn')],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });
    mocks.subscribeStream
      .mockRejectedValueOnce(new Error('subscribe failed'))
      .mockResolvedValueOnce(undefined);

    const session = new SessionModel(
      createSession({
        id: 'session-subscribe-retry',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    await expect(session.initialize()).resolves.toBe(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(mocks.subscribeStream).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1000);
    await Promise.resolve();
    await Promise.resolve();

    expect(mocks.subscribeStream).toHaveBeenCalledTimes(2);
    expect(mocks.subscribeStream).toHaveBeenLastCalledWith('session-subscribe-retry');
  });

  it('coalesces concurrent initialize calls into one bootstrap', async () => {
    let resolveHistory:
      | ((value: {
          turns: ChatTurnData[];
          seq: number;
          historyVersion: number;
          hasMoreBefore: boolean;
          hasMoreAfter: boolean;
          anchorIndex: number;
        }) => void)
      | undefined;

    mocks.getHistoryWindow.mockReturnValueOnce(
      new Promise(resolve => {
        resolveHistory = resolve;
      }),
    );

    const session = new SessionModel(
      createSession({
        id: 'session-single-flight-init',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    const first = session.initialize();
    const second = session.initialize();
    await Promise.resolve();

    expect(mocks.subscribeStream).toHaveBeenCalledTimes(1);
    expect(mocks.getHistoryWindow).toHaveBeenCalledTimes(1);

    resolveHistory?.({
      turns: [createTurn('single-flight-turn', 'loaded once')],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });

    await expect(Promise.all([first, second])).resolves.toEqual([true, true]);
    expect(session.chatTurns).toHaveLength(1);
  });

  it('does not let a stale pending history snapshot overwrite a fresh initialize', async () => {
    let resolveFirstHistory:
      | ((value: {
          turns: ChatTurnData[];
          seq: number;
          historyVersion: number;
          hasMoreBefore: boolean;
          hasMoreAfter: boolean;
          anchorIndex: number;
        }) => void)
      | undefined;
    mocks.getHistoryWindow.mockReturnValueOnce(
      new Promise(resolve => {
        resolveFirstHistory = resolve;
      }),
    );

    const session = new SessionModel(
      createSession({
        id: 'session-stale-history-after-destroy',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    const firstInitialize = session.initialize();
    await Promise.resolve();
    expect(mocks.getHistoryWindow).toHaveBeenCalledTimes(1);

    session.destroy();
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn('fresh-history-turn', 'fresh history')],
      seq: 0,
      historyVersion: 2,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });

    await expect(session.initialize()).resolves.toBe(true);
    expect(session.chatTurns.map(turn => turn.userMessageId)).toEqual([
      'fresh-history-turn',
    ]);

    resolveFirstHistory?.({
      turns: [createTurn('stale-history-turn', 'stale history')],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });

    await expect(firstInitialize).resolves.toBe(false);
    expect(session.loading).toBe(false);
    expect(session.chatTurns.map(turn => turn.userMessageId)).toEqual([
      'fresh-history-turn',
    ]);
  });

  it('does not let a released pending history snapshot repopulate the cache', async () => {
    let resolveHistory:
      | ((value: {
          turns: ChatTurnData[];
          seq: number;
          historyVersion: number;
          hasMoreBefore: boolean;
          hasMoreAfter: boolean;
          anchorIndex: number;
        }) => void)
      | undefined;
    mocks.getHistoryWindow.mockReturnValueOnce(
      new Promise(resolve => {
        resolveHistory = resolve;
      }),
    );

    const session = new SessionModel(
      createSession({
        id: 'session-released-history',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    const loadPromise = session.loadHistory();
    await Promise.resolve();
    expect(session.loading).toBe(true);

    session.releaseHistory();
    resolveHistory?.({
      turns: [createTurn('released-history-turn', 'released history')],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });

    await expect(loadPromise).resolves.toBe(false);
    expect(session.loading).toBe(false);
    expect(session.hasLoadedHistoryOnce).toBe(false);
    expect(session.chatTurns).toEqual([]);
  });

  it('coalesces concurrent initial history loads into one window request', async () => {
    let resolveHistory:
      | ((value: {
          turns: ChatTurnData[];
          seq: number;
          historyVersion: number;
          hasMoreBefore: boolean;
          hasMoreAfter: boolean;
          anchorIndex: number;
        }) => void)
      | undefined;
    mocks.getHistoryWindow.mockReturnValueOnce(
      new Promise(resolve => {
        resolveHistory = resolve;
      }),
    );

    const session = new SessionModel(
      createSession({
        id: 'session-coalesced-history',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    const first = session.loadHistory();
    const second = session.loadHistory();

    expect(mocks.getHistoryWindow).toHaveBeenCalledTimes(1);
    expect(first).toBe(second);

    resolveHistory?.({
      turns: [createTurn('coalesced-turn', 'coalesced history')],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });

    await expect(first).resolves.toBe(true);
    await expect(second).resolves.toBe(true);
    expect(session.chatTurns.map(turn => turn.userMessageId)).toEqual(['coalesced-turn']);
  });

  it('reuses a persisted cloud history window across SessionModel instances', async () => {
    let storedSnapshot: SessionHistorySnapshot | null = null;
    const historyCache = {
      read: vi.fn(async () => storedSnapshot),
      write: vi.fn(async (_scope, _revision, snapshot) => {
        storedSnapshot = snapshot;
      }),
      delete: vi.fn(async () => {
        storedSnapshot = null;
      }),
    } satisfies SessionHistoryCache;
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn('persisted-turn', 'persisted history')],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });
    const sessionData = createSession({
      id: 'session-persisted-history',
      projectId: 42,
      workspaceId: 'workspace-1',
      workingDir: '/tmp/project',
    });
    const options = {
      sourceKind: 'cloud' as const,
      historyCache,
      historyCacheScope: { projectId: 42, workspaceId: 'workspace-1' },
    };

    const firstSession = new SessionModel(sessionData, options);
    await expect(firstSession.loadHistory()).resolves.toBe(true);
    expect(mocks.getHistoryWindow).toHaveBeenCalledTimes(1);
    expect(historyCache.write).toHaveBeenCalledWith(
      {
        projectId: 42,
        workspaceId: 'workspace-1',
        sessionId: 'session-persisted-history',
      },
      '2026-03-31T00:00:00.000Z',
      expect.objectContaining({ historyVersion: 1 }),
    );

    mocks.getHistoryWindow.mockClear();
    const restoredSession = new SessionModel(sessionData, options);
    await expect(restoredSession.loadHistory()).resolves.toBe(true);

    expect(mocks.getHistoryWindow).not.toHaveBeenCalled();
    expect(restoredSession.chatTurns.map(turn => turn.userMessageId)).toEqual([
      'persisted-turn',
    ]);
  });

  it('falls back to transport instead of accepting an empty persisted history window', async () => {
    const historyCache = {
      read: vi.fn(async () => ({
        turns: [],
        seq: 0,
        hasMoreBefore: false,
        hasMoreAfter: false,
        anchorIndex: -1,
        totalTurnCount: 0,
        loadedStartIndex: 0,
      })),
      write: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined),
    } satisfies SessionHistoryCache;
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn('authoritative-turn', 'authoritative history')],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });
    const session = new SessionModel(
      createSession({
        id: 'session-empty-persisted-history',
        projectId: 42,
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
      {
        sourceKind: 'cloud',
        historyCache,
        historyCacheScope: { projectId: 42, workspaceId: 'workspace-1' },
      },
    );

    await expect(session.loadHistory()).resolves.toBe(true);

    expect(historyCache.delete).toHaveBeenCalledWith({
      projectId: 42,
      workspaceId: 'workspace-1',
      sessionId: 'session-empty-persisted-history',
    });
    expect(mocks.getHistoryWindow).toHaveBeenCalledTimes(1);
    expect(session.chatTurns.map(turn => turn.userMessageId)).toEqual([
      'authoritative-turn',
    ]);
  });

  it('does not persist an empty authoritative history window', async () => {
    const historyCache = {
      read: vi.fn(async () => null),
      write: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined),
    } satisfies SessionHistoryCache;
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [],
      seq: 0,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
      totalTurnCount: 0,
      loadedStartIndex: 0,
    });
    const session = new SessionModel(
      createSession({
        id: 'session-empty-authoritative-history',
        projectId: 42,
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
      {
        sourceKind: 'cloud',
        historyCache,
        historyCacheScope: { projectId: 42, workspaceId: 'workspace-1' },
      },
    );

    await expect(session.loadHistory()).resolves.toBe(true);

    expect(historyCache.write).not.toHaveBeenCalled();
  });

  it('bypasses persisted history for a forced authoritative reload', async () => {
    const historyCache = {
      read: vi.fn(async () => ({
        turns: [createTurn('cached-turn', 'cached history')],
        seq: 0,
        historyVersion: 1,
        hasMoreBefore: false,
        hasMoreAfter: false,
        anchorIndex: -1,
      })),
      write: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined),
    } satisfies SessionHistoryCache;
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn('authoritative-turn', 'authoritative history')],
      seq: 0,
      historyVersion: 2,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });
    const session = new SessionModel(
      createSession({
        id: 'session-force-persisted-history',
        projectId: 42,
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
      {
        sourceKind: 'cloud',
        historyCache,
        historyCacheScope: { projectId: 42, workspaceId: 'workspace-1' },
      },
    );

    await expect(session.loadHistory({ forceApply: true })).resolves.toBe(true);

    expect(historyCache.read).not.toHaveBeenCalled();
    expect(mocks.getHistoryWindow).toHaveBeenCalledTimes(1);
    expect(session.chatTurns.map(turn => turn.userMessageId)).toEqual([
      'authoritative-turn',
    ]);
  });

  it('invalidates and refreshes restored history when the session revision changes', async () => {
    const historyCache = {
      read: vi.fn(async () => ({
        turns: [createTurn('cached-turn', 'cached history')],
        seq: 0,
        historyVersion: 1,
        hasMoreBefore: false,
        hasMoreAfter: false,
        anchorIndex: -1,
      })),
      write: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined),
    } satisfies SessionHistoryCache;
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn('refreshed-turn', 'refreshed history')],
      seq: 0,
      historyVersion: 2,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });
    const sessionData = createSession({
      id: 'session-revision-changed',
      projectId: 42,
      workspaceId: 'workspace-1',
      workingDir: '/tmp/project',
    });
    const session = new SessionModel(sessionData, {
      sourceKind: 'cloud',
      historyCache,
      historyCacheScope: { projectId: 42, workspaceId: 'workspace-1' },
    });
    await session.loadHistory();

    session.updateSessionData({
      ...sessionData,
      updatedAt: new Date('2026-03-31T00:01:00.000Z'),
    });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(historyCache.delete).toHaveBeenCalledTimes(1);
    expect(mocks.getHistoryWindow).toHaveBeenCalledTimes(1);
    expect(session.chatTurns.map(turn => turn.userMessageId)).toEqual([
      'refreshed-turn',
    ]);
  });

  it('does not let an older reconnect snapshot roll completed back to running', () => {
    const session = new SessionModel(
      createSession({
        id: 'session-reconnect-snapshot-order',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
        status: 'running',
        updatedAt: new Date('2026-03-31T00:00:00.000Z'),
      }),
    );

    session.updateSessionData(
      createSession({
        id: 'session-reconnect-snapshot-order',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
        status: 'completed',
        updatedAt: new Date('2026-03-31T00:00:02.000Z'),
      }),
    );
    session.updateSessionData(
      createSession({
        id: 'session-reconnect-snapshot-order',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
        status: 'running',
        updatedAt: new Date('2026-03-31T00:00:01.000Z'),
      }),
    );

    expect(session.status).toBe('completed');
    expect(session.sessionData.updatedAt).toEqual(new Date('2026-03-31T00:00:02.000Z'));
  });

  it('applies a returned snapshot when the local history cache is empty', async () => {
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn('recovered-history-turn', 'recovered history')],
      seq: 0,
      historyVersion: 4,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });

    const session = new SessionModel(
      createSession({
        id: 'session-empty-cache-with-retained-version',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );
    runInAction(() => {
      session.streamSeq = 5;
      session.historyVersion = 5;
    });

    await expect(session.loadHistory()).resolves.toBe(true);

    expect(session.chatTurns.map(turn => turn.userMessageId)).toEqual([
      'recovered-history-turn',
    ]);
    expect(session.hasUsableHistoryCache).toBe(true);
  });

  it('retries a failed prefetched history instead of keeping an empty cache', async () => {
    mocks.getHistoryWindow
      .mockRejectedValueOnce(new Error('prefetch failed'))
      .mockResolvedValueOnce({
        turns: [createTurn('retried-history-turn', 'retried history')],
        seq: 0,
        historyVersion: 1,
        hasMoreBefore: false,
        hasMoreAfter: false,
        anchorIndex: -1,
      });

    const session = new SessionModel(
      createSession({
        id: 'session-retry-failed-prefetch',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    await expect(session.loadHistory()).resolves.toBe(false);
    expect(session.hasLoadedHistoryOnce).toBe(true);
    expect(session.hasUsableHistoryCache).toBe(false);
    expect(session.chatTurns).toEqual([]);

    await session.reloadHistoryIfNeeded();

    expect(mocks.getHistoryWindow).toHaveBeenCalledTimes(2);
    expect(session.chatTurns.map(turn => turn.userMessageId)).toEqual([
      'retried-history-turn',
    ]);
    expect(session.hasUsableHistoryCache).toBe(true);
  });

  it('keeps existing history renderable when a refresh fails', async () => {
    mocks.getHistoryWindow
      .mockResolvedValueOnce({
        turns: [createTurn('existing-history-turn', 'existing history')],
        seq: 0,
        historyVersion: 1,
        hasMoreBefore: false,
        hasMoreAfter: false,
        anchorIndex: -1,
      })
      .mockRejectedValueOnce(new Error('refresh failed'));

    const session = new SessionModel(
      createSession({
        id: 'session-failed-refresh-with-cache',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    await session.loadHistory();
    await expect(session.loadHistory()).resolves.toBe(false);

    expect(session.chatTurns.map(turn => turn.userMessageId)).toEqual([
      'existing-history-turn',
    ]);
    expect(session.historyLoadNeedsRetry).toBe(true);
    expect(session.hasUsableHistoryCache).toBe(true);
  });

  it('normalizes stale LongRun queued messages before sending outside web mode', async () => {
    const session = new SessionModel(
      createSession({
        id: 'session-normalize-longrun-send',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );
    const longRunMessage = {
      ...createUserMessage('queued longrun'),
      mode: 'longrun',
    } as UserMessageBody;

    await session.sendMessage(longRunMessage, [], { source: 'queue_auto' });

    expect(mocks.send).toHaveBeenCalledTimes(1);
    expect(mocks.send.mock.calls[0][1]).toMatchObject({ mode: 'normal' });
  });

  it('drops buffered stream events already covered by the loaded snapshot', async () => {
    let resolveSnapshot:
      | ((value: {
          turns: ReturnType<typeof createTurn>[];
          seq: number;
          historyVersion?: number;
          hasMoreBefore: boolean;
          hasMoreAfter: boolean;
          anchorIndex: number;
        }) => void)
      | undefined;

    mocks.getHistoryWindow.mockReturnValueOnce(
      new Promise(resolve => {
        resolveSnapshot = resolve;
      }),
    );

    const session = new SessionModel(
      createSession({
        id: 'session-bootstrap-dedup',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    const initializePromise = session.initialize();
    session.receiveOutput(createUserMessageEvent('live-turn-2', 'second turn'), 3);

    resolveSnapshot?.({
      turns: [createTurn('history-turn-1', 'first turn'), createTurn('live-turn-2', 'second turn')],
      seq: 3,
      historyVersion: 2,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });

    await initializePromise;
    await flushTimers();

    expect(session.chatTurns.map(turn => turn.userMessageId)).toEqual([
      'history-turn-1',
      'live-turn-2',
    ]);
  });

  it('deduplicates a buffered py-agent user turn already present in the snapshot', async () => {
    let resolveSnapshot:
      | ((value: {
          turns: ReturnType<typeof createTurn>[];
          seq: number;
          historyVersion?: number;
          hasMoreBefore: boolean;
          hasMoreAfter: boolean;
          anchorIndex: number;
        }) => void)
      | undefined;

    mocks.getHistoryWindow.mockReturnValueOnce(
      new Promise(resolve => {
        resolveSnapshot = resolve;
      }),
    );

    const session = new SessionModel(
      createSession({
        id: 'session-bootstrap-py-agent-dedup',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    const initializePromise = session.initialize();
    session.receiveOutput(
      {
        type: 'user-message',
        message: createUserMessage('first turn'),
        msgId: 172706,
        userCheckpointId: 'checkpoint-1',
        userMessageTimestamp: 123,
      },
      8,
    );

    resolveSnapshot?.({
      turns: [createTurn(172706, 'first turn')],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });

    await initializePromise;
    await flushTimers();

    expect(session.chatTurns).toHaveLength(1);
    expect(session.chatTurns[0]?.userMessageId).toBe(172706);
    expect(session.chatTurns[0]?.userCheckpointId).toBe('checkpoint-1');
    expect(session.chatTurns[0]?.userMessageTimestamp).toBe(123);
  });

  it('preserves an existing thinkLevel when the buffered duplicate omits it', async () => {
    let resolveSnapshot:
      | ((value: {
          turns: ReturnType<typeof createTurn>[];
          seq: number;
          historyVersion?: number;
          hasMoreBefore: boolean;
          hasMoreAfter: boolean;
          anchorIndex: number;
        }) => void)
      | undefined;

    mocks.getHistoryWindow.mockReturnValueOnce(
      new Promise(resolve => {
        resolveSnapshot = resolve;
      }),
    );

    const session = new SessionModel(
      createSession({
        id: 'session-bootstrap-think-level-dedup',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    const initializePromise = session.initialize();
    const baseMessage = createUserMessage('first turn');
    const { thinkLevel: _omitted, ...messageWithoutThinkLevel } = baseMessage as UserMessageBody & { thinkLevel?: number };
    const duplicateEvent: AgentStreamEvent = {
      type: 'user-message',
      message: messageWithoutThinkLevel as UserMessageBody,
      msgId: 172707,
    };
    session.receiveOutput(duplicateEvent, 9);

    resolveSnapshot?.({
      turns: [
        {
          ...createTurn(172707, 'first turn'),
          thinkLevel: 2,
        },
      ],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });

    await initializePromise;
    await flushTimers();

    expect(session.chatTurns).toHaveLength(1);
    expect((session.chatTurns[0] as ChatTurnData & { thinkLevel?: number })?.thinkLevel).toBe(2);
  });

  it('deduplicates a buffered ts-agent user turn already present in the snapshot', async () => {
    let resolveSnapshot:
      | ((value: {
          turns: ReturnType<typeof createTurn>[];
          seq: number;
          historyVersion?: number;
          hasMoreBefore: boolean;
          hasMoreAfter: boolean;
          anchorIndex: number;
        }) => void)
      | undefined;

    mocks.getHistoryWindow.mockReturnValueOnce(
      new Promise(resolve => {
        resolveSnapshot = resolve;
      }),
    );

    const session = new SessionModel(
      createSession({
        id: 'session-bootstrap-ts-agent-dedup',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    const initializePromise = session.initialize();
    session.receiveOutput(createUserMessageEvent('turn_user_1', 'first turn'), 9);

    resolveSnapshot?.({
      turns: [createTurn('turn_user_1', 'first turn')],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });

    await initializePromise;
    await flushTimers();

    expect(session.chatTurns).toHaveLength(1);
    expect(session.chatTurns[0]?.userMessageId).toBe('turn_user_1');
  });

  it('deduplicates a buffered control turn already present in the snapshot', async () => {
    let resolveSnapshot:
      | ((value: {
          turns: Array<ReturnType<typeof createTurn> | ReturnType<typeof createControlTurn>>;
          seq: number;
          historyVersion?: number;
          hasMoreBefore: boolean;
          hasMoreAfter: boolean;
          anchorIndex: number;
        }) => void)
      | undefined;

    mocks.getHistoryWindow.mockReturnValueOnce(
      new Promise(resolve => {
        resolveSnapshot = resolve;
      }),
    );

    const session = new SessionModel(
      createSession({
        id: 'session-bootstrap-control-dedup',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    const initializePromise = session.initialize();
    session.receiveOutput(
      createUserControlEvent(2001, 'skip_clarify', undefined, {
        checkpointId: 'checkpoint-2',
        userMessageTimestamp: 456,
      }),
      10,
    );

    resolveSnapshot?.({
      turns: [createTurn('history-turn-1', 'first turn'), createControlTurn(2001)],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });

    await initializePromise;
    await flushTimers();

    expect(session.chatTurns).toHaveLength(2);
    expect(session.chatTurns[1]?.userMessageType).toBe('control');
    expect(session.chatTurns[1]?.userMessageId).toBe(2001);
    expect(session.chatTurns[1]?.userCheckpointId).toBe('checkpoint-2');
    expect(session.chatTurns[1]?.userMessageTimestamp).toBe(456);
  });

  it('replays checkpoint updates after the snapshot has restored the target turn', async () => {
    let resolveSnapshot:
      | ((value: {
          turns: ReturnType<typeof createTurn>[];
          seq: number;
          historyVersion?: number;
          hasMoreBefore: boolean;
          hasMoreAfter: boolean;
          anchorIndex: number;
        }) => void)
      | undefined;

    mocks.getHistoryWindow.mockReturnValueOnce(
      new Promise(resolve => {
        resolveSnapshot = resolve;
      }),
    );

    const session = new SessionModel(
      createSession({
        id: 'session-bootstrap-checkpoint',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    const initializePromise = session.initialize();
    session.updateCheckpoint({
      turnUserMessageId: 'history-turn-1',
      messageId: 'history-turn-1',
      checkpointId: 'checkpoint-1',
      checkpointType: 'user',
    });

    resolveSnapshot?.({
      turns: [createTurn('history-turn-1', 'first turn')],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });

    await initializePromise;
    await flushTimers();

    expect(session.chatTurns[0]?.userCheckpointId).toBe('checkpoint-1');
  });

  it('inherits an early control checkpoint when the control turn appears later', async () => {
    const rafCallbacks = new Map<number, FrameRequestCallback>();
    let nextRafId = 1;
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      const id = nextRafId++;
      rafCallbacks.set(id, callback);
      return id;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      rafCallbacks.delete(id);
    });
    const flushRaf = () => {
      for (const [id, callback] of rafCallbacks) {
        rafCallbacks.delete(id);
        callback(0);
      }
    };
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn('history-turn-1', 'first turn')],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });

    const session = new SessionModel(
      createSession({
        id: 'session-early-control-checkpoint',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    await session.initialize();
    session.updateCheckpoint({
      turnUserMessageId: 'history-turn-1',
      messageId: 2001,
      checkpointId: 'checkpoint-control-1',
      checkpointType: 'control',
      toolUseId: 'tool-1',
    });
    flushRaf();
    vi.advanceTimersByTime(201);
    session.receiveOutput(
      createUserControlEvent(2001, 'submit_code_review', { content: 'Fix selected issues' }),
      1,
    );
    flushRaf();

    expect(session.chatTurns).toHaveLength(2);
    expect(session.chatTurns[1]?.userMessageType).toBe('control');
    expect(session.chatTurns[1]?.userCheckpointId).toBe('checkpoint-control-1');
  });

  it('replays db message updates after the snapshot has restored the target turn', async () => {
    let resolveSnapshot:
      | ((value: {
          turns: ReturnType<typeof createTurn>[];
          seq: number;
          historyVersion?: number;
          hasMoreBefore: boolean;
          hasMoreAfter: boolean;
          anchorIndex: number;
        }) => void)
      | undefined;

    mocks.getHistoryWindow.mockReturnValueOnce(
      new Promise(resolve => {
        resolveSnapshot = resolve;
      }),
    );

    const session = new SessionModel(
      createSession({
        id: 'session-bootstrap-db-update',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    const initializePromise = session.initialize();
    session.updateTurnFromDBMessage({
      msgId: 1001,
      sessionId: session.id,
      source: 'user',
      body: createUserMessage('ignored'),
      checkpointId: null,
      metadata: { channel_chat_id: 'test-channel' },
      timestamp: new Date('2026-03-31T00:00:00.000Z'),
    });

    resolveSnapshot?.({
      turns: [createTurn(1001, 'first turn')],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });

    await initializePromise;
    await flushTimers();

    expect(session.chatTurns[0]?.metadata).toEqual({ channel_chat_id: 'test-channel' });
  });

  it('replays turn metadata updates after the snapshot has restored the target turn', async () => {
    let resolveSnapshot:
      | ((value: {
          turns: ReturnType<typeof createTurn>[];
          seq: number;
          historyVersion?: number;
          hasMoreBefore: boolean;
          hasMoreAfter: boolean;
          anchorIndex: number;
        }) => void)
      | undefined;

    mocks.getHistoryWindow.mockReturnValueOnce(
      new Promise(resolve => {
        resolveSnapshot = resolve;
      }),
    );

    const session = new SessionModel(
      createSession({
        id: 'session-bootstrap-turn-metadata',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    const initializePromise = session.initialize();
    session.updateTurnMetadataByStatusMessageId('msg_status_1', {
      checkpoint: {
        fileChangesCount: 1,
        files: [{ path: 'README.md', status: 'D', additions: 0, deletions: 1 }],
      },
    });

    resolveSnapshot?.({
      turns: [
        {
          ...createTurn('history-turn-1', 'first turn'),
          statusMessageId: 'msg_status_1',
          metadata: null,
          turnResult: { statusCode: 'success' as const },
        },
      ],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });

    await initializePromise;
    await flushTimers();

    expect(session.chatTurns[0]?.metadata).toEqual({
      checkpoint: {
        fileChangesCount: 1,
        files: [{ path: 'README.md', status: 'D', additions: 0, deletions: 1 }],
      },
    });
  });

  it('updates a turn by durable statusMessageId metadata without relying on numeric db msgId matching', async () => {

    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [
        {
          ...createTurn('history-turn-1', 'first turn'),
          statusMessageId: 'msg_status_1',
          metadata: null,
          turnResult: { statusCode: 'success' as const },
        },
      ],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
    });

    const session = new SessionModel(
      createSession({
        id: 'session-turn-metadata-update',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    await session.initialize();
    await flushTimers();

    session.updateTurnMetadataByStatusMessageId('msg_status_1', {
      checkpoint: {
        fileChangesCount: 1,
        files: [{ path: 'README.md', status: 'D', additions: 0, deletions: 1 }],
      },
    });

    await flushTimers();

    expect(session.chatTurns[0]?.metadata).toEqual({
      checkpoint: {
        fileChangesCount: 1,
        files: [{ path: 'README.md', status: 'D', additions: 0, deletions: 1 }],
      },
    });
  });

  it('drops stale pending turns when a rollback rebuild forces an older durable snapshot', async () => {
    const rafCallbacks = new Map<number, FrameRequestCallback>();
    let nextRafId = 1;
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      const id = nextRafId++;
      rafCallbacks.set(id, callback);
      return id;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      rafCallbacks.delete(id);
    });

    mocks.getHistoryWindow
      .mockResolvedValueOnce({
        turns: [createTurn('history-turn-1', 'first turn')],
        seq: 10,
        historyVersion: 5,
        hasMoreBefore: false,
        hasMoreAfter: false,
        anchorIndex: -1,
      })
      .mockResolvedValueOnce({
        turns: [createTurn('history-turn-1', 'first turn')],
        seq: 0,
        historyVersion: 1,
        hasMoreBefore: false,
        hasMoreAfter: false,
        anchorIndex: -1,
      });

    const session = new SessionModel(
      createSession({
        id: 'session-bootstrap-rollback-reset',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    await session.initialize();
    session.receiveOutput(createUserMessageEvent('live-turn-2', 'second turn'), 11);

    expect(session.chatTurns.map(turn => turn.userMessageId)).toEqual(['history-turn-1']);

    await session.reloadHistoryFromBaseline();
    await flushTimers();

    expect(session.chatTurns.map(turn => turn.userMessageId)).toEqual(['history-turn-1']);

    for (const callback of rafCallbacks.values()) {
      callback(0);
    }
    await flushTimers();

    expect(session.chatTurns.map(turn => turn.userMessageId)).toEqual(['history-turn-1']);
  });

  it('replays updates buffered during a rollback rebuild after the forced snapshot is applied', async () => {

    mocks.getHistoryWindow
      .mockResolvedValueOnce({
        turns: [createTurn('history-turn-1', 'first turn')],
        seq: 10,
        historyVersion: 5,
        hasMoreBefore: false,
        hasMoreAfter: false,
        anchorIndex: -1,
      })
      .mockResolvedValueOnce({
        turns: [createTurn('history-turn-1', 'first turn')],
        seq: 0,
        historyVersion: 1,
        hasMoreBefore: false,
        hasMoreAfter: false,
        anchorIndex: -1,
      });

    const session = new SessionModel(
      createSession({
        id: 'session-bootstrap-rollback-buffer',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    await session.initialize();

    await session.reloadHistoryFromBaseline(async () => {
      session.updateCheckpoint({
        turnUserMessageId: 'history-turn-1',
        messageId: 'history-turn-1',
        checkpointId: 'checkpoint-after-rollback',
        checkpointType: 'user',
      });
    });
    await flushTimers();

    expect(session.chatTurns[0]?.userCheckpointId).toBe('checkpoint-after-rollback');
  });

  it('does not restore a discarded turn from pending or terminal updates during rollback', async () => {
    const rafCallbacks = new Map<number, FrameRequestCallback>();
    let nextRafId = 1;
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      const id = nextRafId++;
      rafCallbacks.set(id, callback);
      return id;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      rafCallbacks.delete(id);
    });

    mocks.getHistoryWindow
      .mockResolvedValueOnce({
        turns: [createControlTurn(1001, 'clarification-checkpoint')],
        seq: 10,
        historyVersion: 5,
        hasMoreBefore: false,
        hasMoreAfter: false,
        anchorIndex: -1,
      })
      .mockResolvedValueOnce({
        turns: [],
        seq: 12,
        historyVersion: 6,
        hasMoreBefore: false,
        hasMoreAfter: false,
        anchorIndex: -1,
      });

    const session = new SessionModel(
      createSession({
        id: 'session-bootstrap-rollback-terminal',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    await session.initialize();

    await session.reloadHistoryFromBaseline(async () => {
      session.insertOptimisticUserMessage(createUserMessage('stale pending turn'), Date.now());
      session.receiveOutput({ type: 'agent-status', code: 'stop', msgId: 1002 }, 11);
    });
    await flushTimers();

    for (const callback of rafCallbacks.values()) {
      callback(0);
    }
    await flushTimers();

    expect(session.chatTurns).toEqual([]);
  });

  it('reloads durable history when completion arrives without terminal stream status', async () => {

    mocks.getHistoryWindow
      .mockResolvedValueOnce({
        turns: [createTurn('live-turn-1', 'hello')],
        seq: 0,
        historyVersion: 1,
        hasMoreBefore: false,
        hasMoreAfter: false,
        anchorIndex: -1,
      })
      .mockResolvedValueOnce({
        turns: [
          [createAssistantTextEvent('assistant-1', '有什么可以帮你的？'), createSuccessStatusEvent(2)]
            .reduce(
              (turn, event) => turnStateMachine.reduce(turn, event),
              createTurn('live-turn-1', 'hello'),
            ),
        ],
        seq: 0,
        historyVersion: 2,
        hasMoreBefore: false,
        hasMoreAfter: false,
        anchorIndex: -1,
      });

    const session = new SessionModel(
      createSession({
        id: 'session-completion-history-repair',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
        status: 'running',
      }),
    );

    await session.initialize();

    expect(session.chatTurns[0]?.wip).toBe(true);

    session.updateSessionData(
      createSession({
        id: 'session-completion-history-repair',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
        status: 'completed',
      }),
    );
    await flushTimers();

    expect(mocks.getHistoryWindow).toHaveBeenCalledTimes(2);
    expect(session.chatTurns[0]?.wip).toBe(false);
    expect(session.latestVisibleMessageText).toBe('有什么可以帮你的？');
  });

  it('locates already loaded project messages without IPC', async () => {
    const statusTurn = { ...createTurn(20, 'status target'), statusMessageId: 21 };
    const viewTurn = createTurn(30, 'view target');
    viewTurn.agentWorkingTree = {
      ...viewTurn.agentWorkingTree,
      messages: [
        {
          id: 'view-302',
          type: 'view',
          textType: 'text',
          status: 'finished',
          text: 'assistant result',
          dbMsgId: 302,
        },
      ],
    };
    const session = new SessionModel(
      createSession({
        id: 'session-locate-current-window',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );
    session.chatTurns = [createTurn(10, 'target turn'), statusTurn, viewTurn];
    session.loadedStartIndex = 5;
    session.loadedEndIndex = 8;
    session.totalTurnCount = 20;

    expect(mocks.getHistoryWindow).not.toHaveBeenCalled();
    await expect(session.locateMessageWindow(10)).resolves.toMatchObject({
      status: 'found',
      messageId: 10,
      localTurnIndex: 0,
      globalTurnIndex: 5,
      loadedStartIndex: 5,
      loadedEndIndex: 8,
      totalTurnCount: 20,
    });
    await expect(session.locateMessageWindow(21)).resolves.toMatchObject({
      status: 'found',
      messageId: 21,
      localTurnIndex: 1,
      globalTurnIndex: 6,
    });
    await expect(session.locateMessageWindow(302)).resolves.toMatchObject({
      status: 'found',
      messageId: 302,
      localTurnIndex: 2,
      globalTurnIndex: 7,
    });
    expect(mocks.getHistoryWindow).not.toHaveBeenCalled();
  });

  it('loads an around window from DB before returning a project locate result', async () => {
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn(100, 'before target'), createTurn(120, 'target')],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: true,
      hasMoreAfter: true,
      anchorIndex: 1,
      totalTurnCount: 200,
      loadedStartIndex: 80,
    });
    const session = new SessionModel(
      createSession({
        id: 'session-locate-around-window',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    const result = await session.locateMessageWindow(120);

    expect(mocks.getHistoryWindow).toHaveBeenCalledWith('session-locate-around-window', {
      cursor: { type: 'around', messageId: 120 },
      limit: 60,
    });
    expect(result).toMatchObject({
      status: 'found',
      localTurnIndex: 1,
      globalTurnIndex: 81,
      loadedStartIndex: 80,
      loadedEndIndex: 82,
      totalTurnCount: 200,
    });
    expect(session.chatTurns.map(turn => turn.userMessageId)).toEqual([100, 120]);
    expect(session.hasMoreHistory).toBe(true);
    expect(session.hasMoreAfterHistory).toBe(true);
  });

  it('returns not-found when the DB around window cannot anchor the target message', async () => {
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn(100, 'not target')],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: false,
      anchorIndex: -1,
      totalTurnCount: 1,
      loadedStartIndex: 0,
    });
    const session = new SessionModel(
      createSession({
        id: 'session-locate-missing-window',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
      }),
    );

    await expect(session.locateMessageWindow(999)).resolves.toEqual({
      status: 'not-found',
      messageId: 999,
    });
  });

  it('preserves a running active turn while locating a DB history window', async () => {
    mocks.getHistoryWindow.mockResolvedValueOnce({
      turns: [createTurn(200, 'history target')],
      seq: 0,
      historyVersion: 1,
      hasMoreBefore: false,
      hasMoreAfter: true,
      anchorIndex: 0,
      totalTurnCount: 50,
      loadedStartIndex: 20,
    });
    const session = new SessionModel(
      createSession({
        id: 'session-locate-preserve-active-turn',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
        status: 'running',
      }),
    );
    session.receiveOutput(createUserMessageEvent(300, 'running turn'), 1);

    const result = await session.locateMessageWindow(200);

    expect(result).toMatchObject({
      status: 'found',
      localTurnIndex: 0,
      globalTurnIndex: 20,
      loadedStartIndex: 20,
      loadedEndIndex: 21,
      totalTurnCount: 50,
    });
    expect(session.chatTurns.map(turn => turn.userMessageId)).toEqual([200, 300]);
    expect(session.chatTurns[1]?.wip).toBe(true);
  });

  it('keeps queue steer per-message in flight and coalesces duplicate clicks', async () => {
    let resolveSend: (() => void) | undefined;
    mocks.send.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          resolveSend = resolve;
        }),
    );

    const session = new SessionModel(
      createSession({
        id: 'session-queue-steer-in-flight',
        workspaceId: 'workspace-1',
        workingDir: '/tmp/project',
        status: 'running',
      }),
    );
    session.receiveOutput(createUserMessageEvent(300, 'running turn'), 1);
    const queuedMessage: QueuedMessage = {
      id: 'queue-1',
      message: createUserMessage('steer once'),
      images: [],
      createdAt: Date.now(),
      status: 'pending',
    };
    session.messageQueue.setMessages([queuedMessage]);

    const first = session.steerQueuedMessage('queue-1', { projectType: 'cloud' });
    await vi.waitFor(() => expect(mocks.send).toHaveBeenCalledTimes(1));

    expect(session.isQueueMessageSteering('queue-1')).toBe(true);
    const second = session.steerQueuedMessage('queue-1', { projectType: 'cloud' });

    resolveSend?.();
    await expect(first).resolves.toBe('sent');
    await expect(second).resolves.toBe('sent');
    expect(session.isQueueMessageSteering('queue-1')).toBe(false);
    expect(mocks.send).toHaveBeenCalledWith(
      'session-queue-steer-in-flight',
      expect.anything(),
      [],
      expect.any(Number),
      undefined,
      expect.objectContaining({ source: 'steer', expectedTurnId: 300 }),
    );
  });
});
