import { beforeEach, describe, expect, it, vi } from 'vitest';

const MODULE_COLD_START_TIMEOUT_MS = 15_000;

const { mockAppController } = vi.hoisted(() => {
  const appController = {
    agentModels: [],
    unpaidRestrictedModelKeys: [],
    isModelRestrictedForCurrentUser: (modelKey: string) =>
      (appController.unpaidRestrictedModelKeys ?? []).includes(modelKey),
    presetModel: {
      allPresets: [],
      isPresetAvailable: (
        preset: { agentModel: string; planModel: string },
        availableModels: Array<{ key: string }>,
      ) => {
        const availableModelKeys = new Set(availableModels.map(model => model.key));
        return [preset.agentModel, ...preset.planModel.split(',').filter(Boolean)].every(modelKey =>
          availableModelKeys.has(modelKey),
        );
      },
      getDisplayName: () => 'Balanced',
      getEffectiveModels: (selection: { type: 'preset' | 'single'; id: string }) =>
        selection.type === 'single'
          ? { agentModel: selection.id, planModel: selection.id }
          : (appController.presetModel.allPresets.find(
              (preset: { id: string }) => preset.id === selection.id,
            ) ?? { agentModel: 'test-agent-model', planModel: 'test-plan-model' }),
    },
    user: {
      isEcoMode: false,
      currentContext: { type: 'personal' },
      canUseByok: true,
      ecoFallbackModelKey: '',
      ecoAllowedModelKeys: [],
      isEcoModelKey: () => false,
    },
    shouldDeferByokSelectionValidation: false,
    teamApiKeyProviders: [
      {
        teamId: 'team-1',
        teamName: 'codeck-team',
        configId: 'config-prod',
        configName: 'prod',
        providerId: 'openai',
        providerLabel: 'prod',
        apiKey: 'sk-team',
        baseUrl: 'https://api.openai.com/v1',
        enabled: true,
        isCustom: true,
        models: [{ modelId: 'gpt-4o', displayName: 'GPT-4o', enabled: true }],
        status: 'ok',
        role: 'owner',
      },
    ],
  };
  return { mockAppController: appController };
});
vi.mock('../../models/AppController', () => ({ appController: mockAppController }));

class MockBroadcastChannel {
  static channels = new Map<string, MockBroadcastChannel[]>();

  onmessage: ((event: MessageEvent) => void) | null = null;

  constructor(private readonly name: string) {
    const channels = MockBroadcastChannel.channels.get(name) ?? [];
    channels.push(this);
    MockBroadcastChannel.channels.set(name, channels);
  }

  postMessage(data: unknown) {
    for (const channel of MockBroadcastChannel.channels.get(this.name) ?? []) {
      if (channel !== this) {
        channel.onmessage?.({ data } as MessageEvent);
      }
    }
  }

  close() {
    const channels = MockBroadcastChannel.channels.get(this.name) ?? [];
    MockBroadcastChannel.channels.set(
      this.name,
      channels.filter(channel => channel !== this),
    );
  }
}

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

beforeEach(() => {
  installMemoryStorage();
  MockBroadcastChannel.channels.clear();
  mockAppController.user.isEcoMode = false;
  mockAppController.user.currentContext = { type: 'personal' };
});

describe('ChatboxData team byok selection', () => {
  it(
    'keeps team byok selections instead of falling back to the default model',
    async () => {
      vi.resetModules();
      vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

      const { ChatboxData } = await import('./ChatboxData');
      const { appController } = await import('../../models/AppController');
      appController.user.currentContext = {
        type: 'team',
        teamId: 'team-1',
        teamName: 'codeck-team',
      };
      const chatboxData = new ChatboxData();
      void chatboxData.rawSelection;

      chatboxData.setSelection({
        type: 'single',
        id: 'team:team-1:config-prod:gpt-4o',
        thinkLevel: 0,
      });

      expect(chatboxData.selection).toEqual({
        type: 'single',
        id: 'team:team-1:config-prod:gpt-4o',
        thinkLevel: 0,
      });
      expect(chatboxData.agentModel).toBe('team:team-1:config-prod:gpt-4o');
    },
    MODULE_COLD_START_TIMEOUT_MS,
  );

  it(
    'uses resolved team BYOK context and effort selections for requests',
    async () => {
      vi.resetModules();
      vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

      const { ChatboxData } = await import('./ChatboxData');
      const { appController } = await import('../../models/AppController');
      appController.user.currentContext = {
        type: 'team',
        teamId: 'team-1',
        teamName: 'codeck-team',
      };
      const { saveModelCapabilitySelection } = await import(
        '../../utils/modelCapabilitySelectionStorage'
      );
      const teamModelKey = 'team:team-1:config-prod:gpt-4o';
      appController.teamApiKeyProviders[0].models = [
        {
          modelId: 'gpt-4o',
          displayName: 'GPT-4o',
          enabled: true,
          isCustom: true,
          contextWindow: '128K',
          contextWindows: [
            { display: '128K', tokens: 128_000 },
            { display: '256K', tokens: 256_000 },
          ],
          effortLevels: [
            { level: 1, label: 'low' },
            { level: 2, label: 'medium' },
          ],
          defaultEffortLevel: 2,
        },
      ];
      saveModelCapabilitySelection(teamModelKey, {
        contextWindowTokens: 256_000,
        effortLevel: 1,
      });

      const chatboxData = new ChatboxData();
      chatboxData.setSelection({
        type: 'single',
        id: teamModelKey,
        thinkLevel: 1,
      });

      expect(chatboxData.modelRequestFields).toEqual({
        effort: 'low',
        context_window_tokens: 256_000,
      });
    },
    MODULE_COLD_START_TIMEOUT_MS,
  );
});

describe('ChatboxData mode toggles', () => {
  it('keeps plan mode and deep mode mutually exclusive', async () => {
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    const { ChatboxData } = await import('./ChatboxData');
    const data = new ChatboxData();

    data.setPlanMode(true);
    expect(data.mode).toBe('plan');
    expect(data.planMode).toBe(true);
    expect(data.deepMode).toBe(false);

    data.setDeepMode(true);
    expect(data.mode).toBe('longrun');
    expect(data.planMode).toBe(false);
    expect(data.deepMode).toBe(true);

    data.setDeepMode(false);
    expect(data.mode).toBe('normal');
    expect(data.planMode).toBe(false);
    expect(data.deepMode).toBe(false);

    data.setDeepMode(true);
    data.setPlanMode(true);
    expect(data.mode).toBe('plan');
    expect(data.planMode).toBe(true);
    expect(data.deepMode).toBe(false);

    data.setPlanMode(false);
    expect(data.mode).toBe('normal');
    expect(data.planMode).toBe(false);
    expect(data.deepMode).toBe(false);

    const inherited = new ChatboxData();
    inherited.setPlanMode(true, 'auto');
    inherited.setMode('plan');
    expect(inherited.planModeSource).toBe('auto');

    inherited.setPlanMode(false);
    expect(inherited.planModeSource).toBeUndefined();

    inherited.setPlanMode(true);
    expect(inherited.planModeSource).toBe('manual');
  });

  it('keeps design mode mutually exclusive with plan mode', async () => {
    vi.resetModules();
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    const { ChatboxData } = await import('./ChatboxData');
    const data = new ChatboxData();

    data.setPlanMode(true);

    expect(data.planMode).toBe(true);
    expect(data.designMode).toBe(false);

    data.setDesignMode(true);

    expect(data.planMode).toBe(false);
    expect(data.designMode).toBe(true);
  });

  it('uses the configured default design mode when storage is empty', async () => {
    vi.resetModules();
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    const { ChatboxData } = await import('./ChatboxData');

    expect(new ChatboxData().designMode).toBe(true);
    expect(
      new ChatboxData({
        designModeStorageKey: 'verdent:chatbox-design-mode:task:test-session',
        defaultDesignMode: false,
      }).designMode,
    ).toBe(false);
  });

  it('keeps task design mode independent from manager storage', async () => {
    vi.resetModules();
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);
    localStorage.setItem('verdent:chatbox-design-mode:worker', 'true');

    const { ChatboxData } = await import('./ChatboxData');

    expect(
      new ChatboxData({
        designModeStorageKey: 'verdent:chatbox-design-mode:task:test-session',
        defaultDesignMode: false,
      }).designMode,
    ).toBe(false);
  });

  it('prefers stored task design mode over configured default', async () => {
    vi.resetModules();
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);
    localStorage.setItem('verdent:chatbox-design-mode:task:test-session', 'true');

    const { ChatboxData } = await import('./ChatboxData');

    expect(
      new ChatboxData({
        designModeStorageKey: 'verdent:chatbox-design-mode:task:test-session',
        defaultDesignMode: false,
      }).designMode,
    ).toBe(true);
  });

  it('syncs design mode only across instances with the same storage key', async () => {
    vi.resetModules();
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    const { ChatboxData } = await import('./ChatboxData');
    const managerData = new ChatboxData();
    const secondManagerData = new ChatboxData();
    const workerData = new ChatboxData();

    managerData.enableSync('manager');
    secondManagerData.enableSync('manager-2');
    workerData.enableSync('worker');

    managerData.setDesignMode(false);

    expect(secondManagerData.designMode).toBe(false);
    expect(workerData.designMode).toBe(false);
    expect(localStorage.getItem('verdent:chatbox-design-mode:worker')).toBe('false');

    managerData.setDesignMode(true);

    expect(secondManagerData.designMode).toBe(true);
    expect(workerData.designMode).toBe(true);
  });

  it('syncs task design mode through the shared worker preference', async () => {
    vi.resetModules();
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    const { ChatboxData } = await import('./ChatboxData');
    const taskData = new ChatboxData({
      designModeStorageKey: 'verdent:chatbox-design-mode:task:test-session',
      designModeSyncStorageKey: 'verdent:chatbox-design-mode:worker',
      defaultDesignMode: false,
    });

    taskData.setDesignMode(true);

    const newTaskData = new ChatboxData({
      designModeStorageKey: 'verdent:chatbox-design-mode:worker',
      defaultDesignMode: false,
    });

    expect(newTaskData.designMode).toBe(true);
    expect(localStorage.getItem('verdent:chatbox-design-mode:worker')).toBe('true');
  });
});

describe('ChatboxData preset thinkLevel isolation', () => {
  it('resolves a bounded normal think level while the chatbox is in plan mode', async () => {
    vi.resetModules();
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    const { ChatboxData } = await import('./ChatboxData');
    const { appController } = await import('../../models/AppController');

    appController.agentModels = [
      {
        key: 'test-agent-model',
        label: 'Agent Model',
        enabled: true,
        isCustom: true,
        reasoningLevels: [
          { level: 2, label: 'Low' },
          { level: 4, label: 'High' },
        ],
      },
      {
        key: 'test-plan-model',
        label: 'Plan Model',
        enabled: true,
        isCustom: true,
        reasoningLevels: [
          { level: 2, label: 'Low' },
          { level: 4, label: 'High' },
        ],
      },
    ];
    appController.presetModel.allPresets = [
      {
        id: 'performance',
        name: 'Performance',
        agentModel: 'test-agent-model',
        planModel: 'test-plan-model',
        type: 'system',
        reasoningLevels: [
          { level: 2, label: 'Low' },
          { level: 4, label: 'High' },
        ],
        defaultReasoningLevel: 2,
      },
    ];

    const data = new ChatboxData();
    data.setSelection({ type: 'preset', id: 'performance', thinkLevel: 3, planThinkLevel: 4 });
    data.setMode('plan');

    expect(data.thinkLevel).toBe(4);
    expect(data.getThinkLevelForMode('normal')).toBe(2);
  });

  it('preset thinkLevel is not overridden by per-model thinkingEnabled:false', async () => {
    vi.resetModules();
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    const { ChatboxData } = await import('./ChatboxData');
    const { appController } = await import('../../models/AppController');

    appController.agentModels = [
      {
        key: 'claude-opus-4-7-1m',
        label: 'Opus 4.7 1M',
        icon: 'claude',
        enabled: true,
        isCustom: true,
        supportsAdaptiveThinking: true,
        effortLevels: [
          { level: 1, label: 'low' },
          { level: 2, label: 'medium' },
          { level: 3, label: 'high' },
        ],
        defaultEffortLevel: 2,
      },
    ];
    appController.presetModel.allPresets = [
      {
        id: 'performance',
        name: 'Performance',
        agentModel: 'claude-opus-4-7-1m',
        planModel: 'claude-opus-4-7-1m',
        type: 'system',
        reasoningLevels: [
          { level: 2, label: 'Low' },
          { level: 3, label: 'Medium' },
          { level: 4, label: 'High' },
        ],
        defaultReasoningLevel: 3,
      },
    ];
    // Simulate the user previously disabling thinking for this model in
    // single-model mode.
    localStorage.setItem(
      'verdent:model-capability-selection',
      JSON.stringify({
        'claude-opus-4-7-1m': { thinkingEnabled: false },
      }),
    );

    const data = new ChatboxData();
    data.loadSelection();
    data.setDesignMode(false);
    data.setSelection({ type: 'preset', id: 'performance', thinkLevel: 3, planThinkLevel: 3 });

    // thinkLevel must honour the preset level, not the per-model toggle.
    expect(data.thinkLevel).toBe(3);
  });
});

describe('ChatboxData model request fields', () => {
  it('restores manager worker thinking without overriding stored effort', async () => {
    vi.resetModules();
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    const { ChatboxData } = await import('./ChatboxData');
    const { appController } = await import('../../models/AppController');

    appController.agentModels = [
      {
        key: 'claude-opus-4-8',
        label: 'Opus 4.8',
        icon: 'claude',
        enabled: true,
        isCustom: true,
        supportsAdaptiveThinking: true,
        effortLevels: [
          { level: 1, label: 'low' },
          { level: 2, label: 'medium' },
          { level: 3, label: 'high' },
        ],
        defaultEffortLevel: 2,
      },
    ];
    localStorage.setItem(
      'verdent:model-capability-selection',
      JSON.stringify({
        'claude-opus-4-8': {
          thinkingEnabled: true,
          effortLevel: 3,
        },
      }),
    );

    const data = new ChatboxData();
    data.setSelection({ type: 'single', id: 'claude-opus-4-8', thinkLevel: 1 });
    data.restoreManagerWorkerCapabilitySelection('claude-opus-4-8', 1);

    expect(data.modelRequestFields).toEqual({
      effort: 'high',
    });
  });

  it('builds model request fields for a raw single-model selection', async () => {
    vi.resetModules();
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    const { ChatboxData } = await import('./ChatboxData');
    const { appController } = await import('../../models/AppController');

    appController.agentModels = [
      {
        key: 'claude-opus-4-8',
        label: 'Opus 4.8',
        icon: 'claude',
        enabled: true,
        isCustom: true,
        contextWindows: [
          { display: '200K', tokens: 200000 },
          { display: '1M', tokens: 1000000 },
        ],
        supportsFastMode: true,
        effortLevels: [
          { level: 1, label: 'low' },
          { level: 2, label: 'medium' },
        ],
        defaultEffortLevel: 2,
      },
    ];
    localStorage.setItem(
      'verdent:model-capability-selection',
      JSON.stringify({
        'claude-opus-4-8': {
          thinkingEnabled: true,
          effortLevel: 1,
          fastModeEnabled: true,
          contextWindowTokens: 1000000,
        },
      }),
    );

    const data = new ChatboxData();
    data.setSelection({ type: 'single', id: 'claude-opus-4-8', thinkLevel: 1 });

    expect(data.modelRequestFields).toEqual({
      effort: 'low',
      speed: 'fast',
      context_window_tokens: 1000000,
    });
  });

  it('refreshes model request fields when capability selection changes after initial read', async () => {
    vi.resetModules();
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    const { ChatboxData } = await import('./ChatboxData');
    const { appController } = await import('../../models/AppController');
    const { saveModelCapabilitySelection } = await import(
      '../../utils/modelCapabilitySelectionStorage'
    );

    appController.agentModels = [
      {
        key: 'claude-opus-4-8',
        label: 'Opus 4.8',
        icon: 'claude',
        enabled: true,
        isCustom: true,
        contextWindows: [
          { display: '200K', tokens: 200000 },
          { display: '1M', tokens: 1000000 },
        ],
        effortLevels: [
          { level: 1, label: 'low' },
          { level: 2, label: 'medium' },
        ],
        defaultEffortLevel: 2,
        supportsAdaptiveThinking: true,
        reasoningLevels: [{ level: 0, label: 'Off' }, { level: 1, label: 'low' }, { level: 2, label: 'medium' }],
      },
    ];
    localStorage.setItem(
      'verdent:model-capability-selection',
      JSON.stringify({
        'claude-opus-4-8': {
          contextWindowTokens: 200000,
        },
      }),
    );

    const data = new ChatboxData();
    data.setSelection({ type: 'single', id: 'claude-opus-4-8', thinkLevel: 1 });

    expect(data.modelRequestFields).toEqual({
      effort: 'medium',
      context_window_tokens: 200000,
    });
    expect(data.thinkLevel).toBe(2);

    saveModelCapabilitySelection('claude-opus-4-8', {
      contextWindowTokens: 1000000,
    });

    expect(data.modelRequestFields).toEqual({
      effort: 'medium',
      context_window_tokens: 1000000,
    });
    saveModelCapabilitySelection('claude-opus-4-8', { thinkingEnabled: false, effortLevel: 2 });
    expect(data.thinkLevel).toBe(0);
    saveModelCapabilitySelection('claude-opus-4-8', { thinkingEnabled: true, effortLevel: 1 });
    expect(data.thinkLevel).toBe(1);
  });

  it('does not emit context window request field when no context selection is stored', async () => {
    vi.resetModules();
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    const { ChatboxData } = await import('./ChatboxData');
    const { appController } = await import('../../models/AppController');

    appController.agentModels = [
      {
        key: 'claude-opus-4-8',
        label: 'Opus 4.8',
        icon: 'claude',
        enabled: true,
        isCustom: true,
        contextWindow: '1M',
        contextWindows: [
          { display: '200K', tokens: 200000 },
          { display: '1M', tokens: 1000000 },
        ],
        effortLevels: [
          { level: 1, label: 'low' },
          { level: 2, label: 'medium' },
        ],
        defaultEffortLevel: 2,
      },
    ];

    const data = new ChatboxData();
    data.setSelection({ type: 'single', id: 'claude-opus-4-8', thinkLevel: 1 });

    expect(data.modelRequestFields).toEqual({
      effort: 'medium',
    });
  });

  it('does not emit model request fields for preset selections', async () => {
    vi.resetModules();
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    const { ChatboxData } = await import('./ChatboxData');

    const data = new ChatboxData();
    data.setSelection({ type: 'preset', id: 'balanced', thinkLevel: 1, planThinkLevel: 1 });

    expect(data.modelRequestFields).toEqual({});
  });

  it('emits default effort for supported models when thinking defaults to on', async () => {
    vi.resetModules();
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    const { ChatboxData } = await import('./ChatboxData');
    const { appController } = await import('../../models/AppController');

    appController.agentModels = [
      {
        key: 'claude-opus-4-8',
        label: 'Opus 4.8',
        icon: 'claude',
        enabled: true,
        isCustom: true,
        supportsFastMode: true,
        effortLevels: [
          { level: 1, label: 'low' },
          { level: 2, label: 'medium' },
        ],
        defaultEffortLevel: 2,
      },
    ];

    const data = new ChatboxData();
    data.setSelection({ type: 'single', id: 'claude-opus-4-8', thinkLevel: 1 });

    expect(data.modelRequestFields).toEqual({
      effort: 'medium',
    });
  });

  it('does not emit capability request fields for legacy models without documented capability fields', async () => {
    vi.resetModules();
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    const { ChatboxData } = await import('./ChatboxData');
    const { appController } = await import('../../models/AppController');

    appController.agentModels = [
      {
        key: 'legacy-model',
        label: 'Legacy Model',
        icon: 'openai',
        enabled: true,
        isCustom: true,
        reasoningLevels: [
          { level: 1, label: 'Low' },
          { level: 2, label: 'Medium' },
        ],
      },
    ];
    localStorage.setItem(
      'verdent:model-capability-selection',
      JSON.stringify({
        'legacy-model': {
          thinkingEnabled: true,
          effortLevel: 2,
        },
      }),
    );

    const data = new ChatboxData();
    data.setSelection({ type: 'single', id: 'legacy-model', thinkLevel: 1 });

    expect(data.modelRequestFields).toEqual({});
  });

  it('supports arbitrary field-driven capability models', async () => {
    vi.resetModules();
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    const { ChatboxData } = await import('./ChatboxData');
    const { appController } = await import('../../models/AppController');

    appController.agentModels = [
      {
        key: 'future-capability-model',
        label: 'Future Capability Model',
        icon: 'openai',
        enabled: true,
        isCustom: true,
        contextWindows: [
          { display: '200K', tokens: 200000 },
          { display: '1M', tokens: 1000000 },
        ],
        effortLevels: [
          { level: 1, label: 'low' },
          { level: 2, label: 'medium' },
          { level: 3, label: 'high' },
        ],
        defaultEffortLevel: 2,
      },
    ];
    localStorage.setItem(
      'verdent:model-capability-selection',
      JSON.stringify({
        'future-capability-model': {
          effortLevel: 3,
          contextWindowTokens: 1000000,
        },
      }),
    );

    const data = new ChatboxData();
    data.setSelection({ type: 'single', id: 'future-capability-model', thinkLevel: 1 });

    expect(data.modelRequestFields).toEqual({
      effort: 'high',
      context_window_tokens: 1000000,
    });
  });
});

describe('ChatboxData direct model restore', () => {
  it.each(['auto:lite', 'auto:balance', 'auto:performance', 'retired-hosted-model'])(
    'resolves %s to a configured model for both display and execution',
    async legacy => {
      vi.resetModules();
      vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);
      const { ChatboxData } =
        await vi.importActual<typeof import('./ChatboxData')>('./ChatboxData');
      const appController = mockAppController;
      appController.agentModels = [
        {
          key: 'byok:local:qwen3.5:9b',
          label: 'Qwen',
          icon: 'default',
          isCustom: true,
          enabled: true,
        },
      ];
      appController.user.isEcoMode = true;
      appController.user.ecoFallbackModelKey = 'retired-eco-model';
      appController.user.ecoAllowedModelKeys = ['retired-eco-model'];
      localStorage.setItem(
        'verdent:last-selected-model',
        JSON.stringify({ type: 'single', id: legacy, thinkLevel: 0 }),
      );
      localStorage.setItem('verdent:model-tier-selection', JSON.stringify('free'));
      const data = new ChatboxData();
      expect(data.selection.id).toBe('byok:local:qwen3.5:9b');
      expect(data.executionSelection.id).toBe(data.selection.id);
      expect(data.agentModel).toBe('byok:local:qwen3.5:9b');
      expect(data.planModel).toBe(data.agentModel);
      expect(data.modelTierSelection).toBeUndefined();
      expect(localStorage.getItem('verdent:model-tier-selection')).toBeNull();
      data.dispose();
    },
  );
  it('keeps an empty selection when no direct model is configured', async () => {
    vi.resetModules();
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);
    const { ChatboxData } = await vi.importActual<typeof import('./ChatboxData')>('./ChatboxData');
    const appController = mockAppController;
    appController.agentModels = [];
    appController.teamApiKeyProviders = [];
    const data = new ChatboxData();
    expect(data.executionSelection).toEqual({ type: 'single', id: '', thinkLevel: 0 });
    data.dispose();
  });
});

describe('CLI task controls', () => {
  it('uses current controls on retry and inherits task options on shortcuts', async () => {
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);
    const { ChatboxData } = await import('./ChatboxData');
    const data = new ChatboxData();
    const oldMessage = {
      content: [],
      thinkLevel: 0,
      agentModel: 'previous-client',
      cliOptions: { readOnly: false, model: 'old' },
    };
    data.setCliReadOnly(true);
    data.setCliModel(data.agentModel, 'current');
    const retry = data.prepareCliMessage(oldMessage, 'retry');
    expect(retry.agentModel).toBe(data.agentModel);
    expect(retry.cliOptions).toEqual({ readOnly: true, model: 'current' });
    expect(oldMessage.cliOptions.readOnly).toBe(false);
    const compact = data.prepareCliMessage({ ...oldMessage, agentModel: data.agentModel, cliOptions: undefined }, 'compact');
    expect(compact.cliOptions).toEqual(retry.cliOptions);
    expect(data.prepareCliMessage(oldMessage, 'queue_auto').cliOptions).toEqual({ readOnly: true, model: 'old' });
    expect(data.cliOptions).toEqual(retry.cliOptions);
  });

  it('keeps the local CLI preference while using only executable cloud agents', async () => {
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);
    const { ChatboxData } = await import('./ChatboxData');
    const { appController } = await import('@/models/AppController');
    const previous = appController.agentModels;
    appController.agentModels = ['codex/default', 'claudecode/default'].map(key => ({
      key, label: key, source: 'cli' as const, icon: 'codex', costMultiplier: 0,
    }));
    const data = new ChatboxData();
    data.setSelection({ type: 'single', id: 'claudecode/default', thinkLevel: 0 });
    try {
      expect(data.agentModel).toBe('claudecode/default');
      window.praxisCliUnavailableReason = key => key === 'codex/default' ? undefined : 'unavailable';
      expect(data.agentModel).toBe('codex/default');
      expect(data.executionSelection.id).toBe('codex/default');
      delete window.praxisCliUnavailableReason;
      expect(data.agentModel).toBe('claudecode/default');
    } finally {
      delete window.praxisCliUnavailableReason;
      appController.agentModels = previous;
    }
  });

  it('restores the server model and clears stale effort for cloud Codex tasks', async () => {
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);
    const { ChatboxData } = await import('./ChatboxData');
    const data = new ChatboxData();
    const send = () => data.prepareCliMessage({ content: [], thinkLevel: 0, agentModel: 'codex/default' }, 'button').cliOptions;
    data.setCliModel('codex/default', 'old');
    data.restoreCloudCodex('bound', 'high');
    expect(send()).toMatchObject({ model: 'bound', effort: 'high' });
    data.restoreCloudCodex('bound', null);
    expect(send()?.effort).toBeUndefined();
    data.restoreCloudCodex(null, null);
    expect(send()?.model).toBeUndefined();
  });

  it('keeps effort scoped to the selected Codex model', async () => {
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);
    const { ChatboxData } = await import('./ChatboxData');
    const data = new ChatboxData();
    const send = (agentModel: string) =>
      data.prepareCliMessage({ content: [], thinkLevel: 0, agentModel }, 'button').cliOptions;
    data.setCliModel('codex/default', 'a');
    data.setCliEffort('a', 'high');
    expect(send('codex/default')?.effort).toBe('high');
    data.setCliModel('codex/default', 'b');
    expect(send('codex/default')?.effort).toBeUndefined();
    data.setCliModel('claudecode/default', 'a');
    expect(send('claudecode/default')?.effort).toBeUndefined();
  });

  it('adopts first-send controls and preserves read-only queued requests', async () => {
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);
    const { ChatboxData } = await import('./ChatboxData');
    const data = new ChatboxData();
    const message = {
      content: [],
      thinkLevel: 0,
      agentModel: data.agentModel,
      cliOptions: { readOnly: true, model: 'selected' },
    };
    data.prepareCliMessage(message, 'keyboard');
    expect(data.cliOptions).toEqual(message.cliOptions);
    data.setCliReadOnly(false);
    expect(data.prepareCliMessage(message, 'steer').cliOptions).toEqual(message.cliOptions);
    expect(data.cliReadOnly).toBe(false);
  });
});

describe('Codex approval selection', () => {
  it('checks queued permissions against the originating task even after switching tasks', async () => {
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);
    const { ChatboxData } = await import('./ChatboxData');
    const task = new ChatboxData();
    task.sessionId = 'origin';
    task.enableSync('origin');
    const other = new ChatboxData();
    other.sessionId = 'other';
    other.enableSync('other');
    other.setCodexApproval('full');
    const drain = window.praxisPrepareQueuedCli!;
    const message = { content: [], thinkLevel: 0, agentModel: 'codex/default' };
    const full = { ...message, cliOptions: { model: 'saved', readOnly: false, approvalMode: 'full' as const } };
    const cc = { ...message, agentModel: 'claudecode/default', cliOptions: { readOnly: false } };
    expect(() => drain('origin', message)).toThrow();
    expect(drain('origin', full).cliOptions).toMatchObject({ approvalMode: 'ask', model: 'saved' });
    expect(drain('other', full).cliOptions?.approvalMode).toBe('full');
    task.setCliReadOnly(true);
    expect(drain('origin', cc).cliOptions?.readOnly).toBe(true);
    expect(drain('other', cc).cliOptions?.readOnly).toBe(false);
    other.dispose();
    expect(drain('other', full).cliOptions?.approvalMode).toBe('ask');
    expect(drain('other', cc).cliOptions?.readOnly).toBe(true);
    expect(full.cliOptions.approvalMode).toBe('full');
    task.dispose();
  });

  it('keeps permissions separate across agents and never escalates queued messages', async () => {
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);
    const { ChatboxData } = await import('./ChatboxData');
    const data = new ChatboxData();
    const msg = { content: [], thinkLevel: 0, agentModel: 'codex/default' };
    const send = () => data.prepareCliMessage(msg, 'button');
    const ask = send();
    expect(ask.cliOptions?.approvalMode).toBe('ask');
    data.setCodexApproval('auto');
    expect(send().cliOptions?.approvalMode).toBe('auto');
    data.setCodexApproval('full');
    const full = send();
    expect(full.cliOptions?.approvalMode).toBe('full');
    expect(data.prepareCliMessage(ask, 'queue_auto').cliOptions?.approvalMode).toBe('ask');
    data.setCliReadOnly(true);
    const cc = data.prepareCliMessage({ ...msg, agentModel: 'claudecode/default' }, 'button');
    expect(cc.cliOptions?.approvalMode).toBeUndefined();
    expect(cc.cliOptions?.readOnly).toBe(true);
    expect(send().cliOptions?.readOnly).toBe(false);
    data.setCodexApproval('ask');
    expect(data.prepareCliMessage(full, 'steer').cliOptions?.approvalMode).toBe('ask');
  });
});
