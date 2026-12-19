import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/models/AppController', () => ({
  appController: {
    agentModels: [
      {
        key: 'example-adaptive-model',
        label: 'Example Adaptive Model',
        icon: 'openai',
        enabled: true,
        supportsAdaptiveThinking: true,
        effortLevels: [
          { level: 1, label: 'low' },
          { level: 2, label: 'medium' },
          { level: 3, label: 'high' },
        ],
        contextWindows: [
          { display: '200K', tokens: 200000 },
          { display: '1M', tokens: 1000000 },
        ],
      },
    ],
    getProject: vi.fn(() => undefined),
    managerSession: {
      session: undefined as { id: string } | undefined,
      selectedGatewayChannel: undefined as { channelType?: string } | undefined,
    },
    settings: {},
    user: { currentContext: { type: 'personal' }, isEcoMode: false },
  },
}));

vi.mock('@/utils/telemetryUtils', () => ({
  buildModelSet: vi.fn(),
  buildPlanRules: vi.fn(),
  buildSkills: vi.fn(async () => []),
  buildSubagents: vi.fn(async () => []),
  getAgentMode: vi.fn(() => 3),
  getAgentSessionId: vi.fn((session: { lastTurn?: { agentSessionId?: string } }) =>
    session?.lastTurn?.agentSessionId,
  ),
  getAutoRoutingCandidatesForTurn: vi.fn(() => undefined),
  getLastUserMessage: vi.fn(),
  getSimpleTelemetryExt: vi.fn(() => ({})),
  getTeamContextTelemetryExt: vi.fn(() => ({})),
  getThinkMode: vi.fn(() => 0),
}));

vi.mock('@/utils/parseGatewayHeader', () => ({
  isGatewayMessage: vi.fn(() => false),
  parseGatewayHeader: vi.fn((text?: string) => {
    const match = text?.match(/^\[Gateway\s+(\w+)\]/);
    return match ? { channelType: match[1] } : undefined;
  }),
}));

vi.mock('../../services/IPCService', () => ({
  ipcService: { telemetry: { log: vi.fn() } },
}));

import { appController } from '@/models/AppController';
import { ipcService } from '../../services/IPCService';
import { LogEntry } from '../../services/LogEntry';
import {
  buildChatTelemetryExt,
  buildInputboxActionExt,
  buildInputboxModelSet,
  getInputboxMenuClickTarget,
  logChatDuration,
  logInputSend,
  getPromptSourceForMessage,
  logInputboxModelSwitch,
} from './logChatbox';
import { buildModelSet } from '@/utils/telemetryUtils';

const modelSet = {
  solution_name: 'gpt-5',
  Plan: ['gpt-5'],
  Chat: ['gpt-5'],
  Agent: ['gpt-5'],
  isCombination: false,
  multi_model: 0,
  current_model_name: 'gpt-5',
  byok_model_supplier: '',
  byoa_supplier: '',
  enable_auto: 0,
  enable_ecomode: 0,
};

function installMemoryStorage() {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => (store.has(key) ? (store.get(key) as string) : null),
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  });
}

describe('inputbox action telemetry', () => {
  beforeEach(() => {
    appController.user.isEcoMode = false;
    appController.managerSession.session = undefined;
    appController.managerSession.selectedGatewayChannel = undefined;
  });

  it('builds at/plus click targets', () => {
    expect(getInputboxMenuClickTarget('at', 'filefolder')).toBe('inputbox_at_filefolder');
    expect(getInputboxMenuClickTarget('plus', 'filefolder', true)).toBe(
      'inputbox_plus_filefolder_xx',
    );
    expect(getInputboxMenuClickTarget('plus', 'planmode_set')).toBe(
      'inputbox_plus_planmode_set',
    );
    expect(getInputboxMenuClickTarget('at', 'pastchat', true)).toBe('inputbox_at_pastchat_xx');
    expect(getInputboxMenuClickTarget('plus', 'project')).toBe('inputbox_plus_project');
    expect(getInputboxMenuClickTarget('plus', 'project', true)).toBe('inputbox_plus_project_xx');
    expect(getInputboxMenuClickTarget('plus', 'fs')).toBe('inputbox_plus_filefolder');
    expect(getInputboxMenuClickTarget('plus', 'task', true)).toBe('inputbox_plus_pastchat_xx');
    expect(getInputboxMenuClickTarget('plus', 'pick-files')).toBe('inputbox_plus_images');
  });

  it('omits empty ext fields', () => {
    expect(buildInputboxActionExt({})).toEqual({});
  });

  it('builds ext from session and workspace', () => {
    const session = {
      id: 'session-1',
      lastTurn: { agentSessionId: 'conversation-1' },
      getCurrentTelemetryContext: () => undefined,
    };
    const workspace = { path: '/repo/workspace' };

    expect(
      buildInputboxActionExt({
        session: session as never,
        workspace: workspace as never,
      }),
    ).toEqual({
      session_id: 'session-1',
      conversation_id: 'conversation-1',
      workspace: '/repo/workspace',
    });
  });

  it('logs model switches through inputbox action telemetry with before and after sets', () => {
    const session = {
      id: 'session-1',
      lastTurn: { agentSessionId: 'conversation-1' },
      getCurrentTelemetryContext: () => undefined,
    };
    const workspace = { path: '/repo/workspace' };

    logInputboxModelSwitch({
      target: 'inputbox_switch_eco_model',
      context: {
        from: 'home',
        page: 'task',
        session: session as never,
        workspace: workspace as never,
      },
      beforeModelSet: modelSet,
      modelSet: { ...modelSet, enable_ecomode: 1 },
    });

    expect(ipcService.telemetry.log).toHaveBeenLastCalledWith(LogEntry.inputboxAction, {
      from: 'home',
      page: 'task',
      type: 'click',
      target: 'inputbox_switch_eco_model',
      ext: {
        session_id: 'session-1',
        conversation_id: 'conversation-1',
        workspace: '/repo/workspace',
        before_model_set: modelSet,
        model_set: { ...modelSet, enable_ecomode: 1 },
      },
    });
  });

  it('uses legacy Eco state for an ET3 model-set snapshot and opts into usage tier', () => {
    appController.user.isEcoMode = true;

    buildInputboxModelSet({
      mode: 'normal',
      agentModel: 'auto:balance',
      planModel: 'auto:balance',
      multiModel: false,
      selectedMultiModels: [],
    });

    expect(buildModelSet).toHaveBeenLastCalledWith(
      expect.objectContaining({
        isAutoMode: false,
        isEcoMode: true,
        isFreeMode: false,
      }),
      false,
      [],
      undefined,
      undefined,
      undefined,
      { includeUsageTier: true },
    );
  });

  it('forwards usage tier through the shared ET11 and ET21 model set', async () => {
    const tieredModelSet = { ...modelSet, usage_tier: 'eco_mode' as const };
    vi.mocked(buildModelSet).mockReturnValue(tieredModelSet);
    const session = {
      id: 'session-1',
      projectId: 'project-1',
      parentSessionId: undefined,
      lastUsage: undefined,
      hasCurrentTurnSteer: vi.fn(() => false),
      getCurrentTelemetryContext: vi.fn(() => ({ from: 'home', page: 'task' })),
    };
    const message = {
      content: [],
      mode: 'normal',
      agentModel: 'auto:balance',
      thinkLevel: 0,
      isEcoMode: true,
    };

    await logInputSend(session as never, message as never, 'input');
    expect(buildModelSet).toHaveBeenLastCalledWith(
      message,
      false,
      undefined,
      undefined,
      undefined,
      undefined,
      { includeUsageTier: true },
    );
    expect(ipcService.telemetry.log).toHaveBeenLastCalledWith(
      LogEntry.chatbox,
      expect.objectContaining({ ext: expect.objectContaining({ model_set: tieredModelSet }) }),
    );

    await logChatDuration({
      session: session as never,
      workspace: undefined,
      project: { id: 'project-1', type: 'local' } as never,
      userMessageType: 'input',
      userMessageTimestamp: Date.now() - 1,
      status: 'completed',
      message: message as never,
    });
    expect(ipcService.telemetry.log).toHaveBeenLastCalledWith(
      LogEntry.chatDuration,
      expect.objectContaining({ ext: expect.objectContaining({ model_set: tieredModelSet }) }),
    );
  });

  it('truncates large prompt text in chat telemetry ext', async () => {
    const largeText = 'x'.repeat(5000);

    const ext = await buildChatTelemetryExt({
      message: {
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: largeText }],
          },
        ],
        mode: 'normal',
        thinkLevel: 0,
      } as never,
      project: undefined,
      workspace: undefined,
    });

    expect(ext.input.length).toBeLessThan(largeText.length);
    expect(ext.input).toContain('[truncated ');
    expect(ext.input).toContain(' chars]');
  });

  it('adds Plan Mode source only when the turn snapshot provides one', async () => {
    const message = {
      content: [],
      mode: 'plan',
      thinkLevel: 0,
    } as never;

    const manualExt = await buildChatTelemetryExt({
      message,
      project: undefined,
      workspace: undefined,
      planModeSourceOverride: 'manual',
    });
    const unclassifiedExt = await buildChatTelemetryExt({
      message,
      project: undefined,
      workspace: undefined,
    });

    expect(manualExt.plan_mode_source).toBe('manual');
    expect(unclassifiedExt).not.toHaveProperty('plan_mode_source');
  });

  it('honors explicit thinking off when building chat telemetry ext', async () => {
    installMemoryStorage();
    localStorage.setItem(
      'verdent:model-capability-selection',
      JSON.stringify({
        'example-adaptive-model': {
          thinkingEnabled: false,
          effortLevel: 3,
          contextWindowTokens: 200000,
        },
      }),
    );

    const ext = await buildChatTelemetryExt({
      message: {
        content: [],
        mode: 'normal',
        agentModel: 'example-adaptive-model',
        planModel: 'example-adaptive-model',
        thinkLevel: 0,
        effort: 'high',
        context_window_tokens: 200000,
      } as never,
      project: undefined,
      workspace: undefined,
    });

    expect(ext).toMatchObject({
      thinking: 0,
      fast: 0,
      context: '200K',
      effort_level: 'High',
    });
  });

  it('reports discord gateway channel in chat telemetry ext and prompt source', async () => {
    const managerSession = {
      id: 'manager-session',
      getCurrentTelemetryContext: vi.fn(() => undefined),
      hasCurrentTurnSteer: vi.fn(() => false),
    };
    appController.managerSession.session = managerSession;

    const message = {
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: '[Gateway discord]\nSender: u\nTarget: c\n\nhello' }],
        },
      ],
      mode: 'normal',
      thinkLevel: 0,
    };

    const ext = await buildChatTelemetryExt({
      session: managerSession as never,
      message: message as never,
      project: undefined,
      workspace: undefined,
    });

    expect(ext.channels).toBe('discord');
    expect(getPromptSourceForMessage(managerSession as never, message as never)).toBe(
      'channel_discord',
    );
  });

  it('reports selected discord channel when manager message has no gateway header', async () => {
    const managerSession = {
      id: 'manager-session',
      getCurrentTelemetryContext: vi.fn(() => undefined),
      hasCurrentTurnSteer: vi.fn(() => false),
    };
    appController.managerSession.session = managerSession;
    appController.managerSession.selectedGatewayChannel = { channelType: 'discord' };

    const ext = await buildChatTelemetryExt({
      session: managerSession as never,
      message: {
        content: [],
        mode: 'normal',
        thinkLevel: 0,
      } as never,
      project: undefined,
      workspace: undefined,
    });

    expect(ext.channels).toBe('discord');
    expect(getPromptSourceForMessage(managerSession as never)).toBe('channel_discord');
  });
});
