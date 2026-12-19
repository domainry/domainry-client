import { beforeEach, describe, expect, it, vi } from 'vitest';

const getAgentModelsMock = vi.fn();
const getAvailableCliAgentsMock = vi.fn();
const getCachedAgentModelsMock = vi.fn();
const getLatestModelCatalogPayloadMock = vi.fn();
const getLatestQuickActionsMock = vi.fn();
const refreshModelCatalogMock = vi.fn();
const getSettingsMock = vi.fn();
const updateSettingsMock = vi.fn();
const initAppChannelMock = vi.fn();
const userClearMock = vi.fn();
const userInitMock = vi.fn();
const safeGetStorageMock = vi.fn((_key: string, defaultValue: unknown) => defaultValue);
const safeSetStorageMock = vi.fn();

const presetUpdateMock = vi.fn();

vi.mock('../services/IPCService', () => ({
  ipcEvent: {
    on: vi.fn(() => () => {}),
    off: vi.fn(),
    emit: vi.fn(),
  },
  ipcService: {
    appConfig: {
      get: (...args: unknown[]) => getSettingsMock(...args),
      update: (...args: unknown[]) => updateSettingsMock(...args),
      getAgentModels: (...args: unknown[]) => getAgentModelsMock(...args),
      getAvailableCliAgents: (...args: unknown[]) => getAvailableCliAgentsMock(...args),
      getCachedAgentModels: (...args: unknown[]) => getCachedAgentModelsMock(...args),
      getLegacyModelMigration: vi.fn().mockResolvedValue(null),
      getLatestModelCatalogPayload: (...args: unknown[]) => getLatestModelCatalogPayloadMock(...args),
      getLatestQuickActions: (...args: unknown[]) => getLatestQuickActionsMock(...args),
      refreshModelCatalog: (...args: unknown[]) => refreshModelCatalogMock(...args),
      getReviewerConfig: vi.fn().mockResolvedValue(null),
      getReviewRules: vi.fn().mockResolvedValue([]),
    },
    byok: {
      getCatalog: vi.fn().mockResolvedValue({ hasByok: false, providers: [] }),
      listProviders: vi.fn().mockResolvedValue([]),
      refreshCatalog: vi.fn().mockResolvedValue({ hasByok: false, providers: [] }),
    },
    projects: {
      onProjectDeactivated: vi.fn(),
      onProjectOpened: vi.fn().mockResolvedValue(undefined),
    },
    subagents: {
      getBuiltinStatus: vi.fn().mockResolvedValue({}),
    },
    teamApiKey: {
      list: vi.fn().mockResolvedValue([]),
    },
  },
}));

vi.mock('@/components/Toast', () => ({
  toastController: { show: vi.fn(), error: vi.fn(), success: vi.fn() },
}));

vi.mock('../components/AppViewModel', () => ({
  appViewModel: {
    activeRightPanel: null,
    showErrorToast: vi.fn(),
  },
}));

vi.mock('../components/Chatbox/logChatbox', () => ({
  getPromptSourceForMessage: vi.fn(),
  logFirstTokenFeSend: vi.fn(),
  logInputSend: vi.fn(),
}));

vi.mock('../components/SettingsPage/InternalSection', () => ({
  initAppChannel: (...args: unknown[]) => initAppChannelMock(...args),
}));

vi.mock('../services/ContainerStatus', () => ({
  ensureContainerStatusStream: vi.fn(),
  getContainerStatusStore: vi.fn(() => ({
    status: 'ready',
    waitForReady: vi.fn(async () => {}),
    onContainerSwap: vi.fn(() => () => {}),
  })),
}));

vi.mock('../services/i18n/locales', () => ({
  getActiveLocale: vi.fn(() => 'en'),
}));

vi.mock('../services/MCPCacheService', () => ({
  mcpCacheService: { initializeOnStartup: vi.fn().mockResolvedValue(undefined) },
}));

vi.mock('../services/managerChannelSetupNavigation', () => ({
  requestManagerChannelSetup: vi.fn(),
}));

vi.mock('../services/ServiceBridge', () => ({
  isWebMode: vi.fn(() => false),
}));

vi.mock('../services/orchestratorApiConfig', () => ({
  resolveApiOrigin: vi.fn(() => ''),
}));

vi.mock('../themes', () => ({
  themeRegistry: { setPreference: vi.fn() },
}));

vi.mock('../utils/logger', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

vi.mock('../utils/modelSelectionStorage', () => ({
  hasStoredSelection: vi.fn(() => false),
  saveModelSelection: vi.fn(),
}));

vi.mock('../utils/storage', () => ({
  safeGetStorage: (...args: [string, unknown]) => safeGetStorageMock(...args),
  safeRemoveStorage: vi.fn(),
  safeSetStorage: (...args: unknown[]) => safeSetStorageMock(...args),
}));

vi.mock('../utils/windowRuntime', () => ({
  getStartupLifecycleId: vi.fn(() => undefined),
  isManagerWindow: vi.fn(() => false),
}));

vi.mock('./ActivityModel', () => ({
  ActivityModel: class {
    fetchActivityInfo = vi.fn().mockResolvedValue(undefined);
  },
}));

vi.mock('./DraftProjectModel', () => ({
  DraftProjectModel: class {},
}));

vi.mock('./GatewayModel', () => ({
  GatewayModel: class {
    clearChannelError = vi.fn();
    resetAllChannels = vi.fn();
    refresh = vi.fn(async () => {});
  },
}));

vi.mock('./ManagerSessionModel', () => ({
  ManagerSessionModel: class {
    project = null;
    projectId = 0;
    session = null;
    chatboxData = { loadSelection: vi.fn() };
    destroy = vi.fn();
    init = vi.fn(async () => {});
    refreshAfterHistoryReset = vi.fn(async () => false);
  },
}));

vi.mock('./ManagerTaskProjectionModel', () => ({
  ManagerTaskProjectionModel: class {
    batches = [];
    constructor() {}
  },
}));

vi.mock('./PersonalizationStore', () => ({
  personalizationStore: {
    init: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('./PresetModel', () => ({
  PresetModel: class {
    updateSystemPresetsFromCatalog = presetUpdateMock;
    loadCustomPresets = vi.fn(async () => {});
    initSystemPresets = vi.fn();
  },
}));

vi.mock('./ProjectModel', () => ({
  ProjectModel: class {
    id = 0;
    path = '';
    name = '';
    sourceKind = 'local';
    runtime: { streamLifecycle?: unknown } = {};
    sessions: never[] = [];
    sessionByIdMap = new Map();
    destroy = vi.fn();
    updateData = vi.fn();
    findSessionById = vi.fn();
    initializeActiveWorkspace = vi.fn().mockResolvedValue(undefined);

    get ref() {
      return { source: this.sourceKind, projectId: this.id };
    }

    constructor(
      data: { id?: number; path?: string; name?: string },
      options: { source: 'local' | 'cloud'; streamLifecycle?: unknown },
    ) {
      this.id = data.id ?? 0;
      this.path = data.path ?? '';
      this.name = data.name ?? '';
      this.sourceKind = options.source;
      this.runtime = { streamLifecycle: options.streamLifecycle };
    }
  },
}));

vi.mock('./shortcuts/ShortcutController', () => ({
  ShortcutController: class {},
}));

vi.mock('./LocalProfileModel', () => ({
  LocalProfileModel: class {
    isLoggedIn = false;
    userId = null;
    userInfo = null;
    canUseByok = false;
    canUseEcoMode = true;
    hasEcoModeAccess = false;
    isEcoMode = false;
    ecoManagerDefaultModelKey = undefined;
    ecoFallbackModelKey = undefined;
    totalTokenRemaining = 0;
    userInfoLoading = false;
    showEcoModeToggle = false;
    clear = userClearMock;
    init = userInitMock;
    fetchTeamList = vi.fn().mockResolvedValue(undefined);
    tryShowPopupModals = vi.fn();
  },
}));

describe('AppController.refreshAgentModels', () => {
  beforeEach(() => {
    vi.resetModules();
    getAgentModelsMock.mockReset();
    getAvailableCliAgentsMock.mockReset();
    getCachedAgentModelsMock.mockReset();
    getLatestModelCatalogPayloadMock.mockReset();
    getLatestQuickActionsMock.mockReset();
    getLatestQuickActionsMock.mockResolvedValue([]);
    refreshModelCatalogMock.mockReset();
    getSettingsMock.mockReset();
    updateSettingsMock.mockReset();
    initAppChannelMock.mockReset();
    userClearMock.mockReset();
    userInitMock.mockReset();
    userInitMock.mockResolvedValue(undefined);
    presetUpdateMock.mockReset();
    safeGetStorageMock.mockReset();
    safeGetStorageMock.mockImplementation((_key: string, defaultValue: unknown) => defaultValue);
    safeSetStorageMock.mockReset();
  });

  it('grants internal access only to @codeck.ai email accounts', async () => {
    const { appController } = await import('./AppController');

    appController.user.userInfo = {
      email: ' employee@CODECK.AI ',
    } as typeof appController.user.userInfo;
    expect(appController.hasInternalAccess).toBe(true);

    appController.user.userInfo = {
      email: 'employee@example.com',
    } as typeof appController.user.userInfo;
    expect(appController.hasInternalAccess).toBe(false);

    appController.user.userInfo = null;
    expect(appController.hasInternalAccess).toBe(false);
  }, 15_000);

  it('persists internal control updates for a @codeck.ai email account', async () => {
    const { appController } = await import('./AppController');
    appController.user.userInfo = {
      email: 'employee@codeck.ai',
    } as typeof appController.user.userInfo;
    appController.settings = {} as typeof appController.settings;
    updateSettingsMock.mockResolvedValue({
      internal: {
        debugMode: true,
      },
    });

    expect(appController.hasInternalAccess).toBe(true);

    await appController.updateInternalSettings({ debugMode: true });

    expect(updateSettingsMock).toHaveBeenCalledWith({
      internal: {
        debugMode: true,
      },
    });
    expect(appController.settings.internal?.debugMode).toBe(true);
  });

  it('opens skill settings through the global settings host', async () => {
    const { appController } = await import('./AppController');
    const openSettings = vi.fn();
    appController.settings = {} as typeof appController.settings;
    appController.events.once('settings:open', openSettings);

    appController.openSettings({ target: 'skill', skillsTab: 'installed' });

    expect(openSettings).toHaveBeenCalledWith({ target: 'skill', skillsTab: 'installed' });
  });

  it('syncs manager catalog defaults and preset catalog during ordinary agent refresh', async () => {
    getAgentModelsMock.mockResolvedValue([
      { key: 'claude-opus-4-6', label: 'Opus 4.6', enabled: true },
    ]);
    getAvailableCliAgentsMock.mockResolvedValue([]);
    getLatestModelCatalogPayloadMock.mockResolvedValue({
      managerModels: [{ key: 'claude-opus-4-6', label: 'Opus 4.6', enabled: true }],
      managerDefaults: { primaryModel: 'claude-opus-4-6' },
      unpaidRestrictedModelKeys: ['claude-opus-4-8'],
      solution: {
        presets: [{ id: 'performance', name: 'Performance', agentModel: 'claude-opus-4-6' }],
      },
    });

    const { appController } = await import('./AppController');

    await appController.refreshAgentModels();

    expect(appController.agentModels).toEqual([
      { key: 'claude-opus-4-6', label: 'Opus 4.6', enabled: true },
    ]);
    expect(appController.managerModelsCatalog).toEqual([
      { key: 'claude-opus-4-6', label: 'Opus 4.6', enabled: true },
    ]);
    expect(appController.managerCatalogDefaults).toEqual({
      primaryModel: 'claude-opus-4-6',
    });
    expect(appController.isModelRestrictedForCurrentUser('claude-opus-4-8')).toBe(true);
    expect(appController.isModelRestrictedForCurrentUser('claude-opus-4-6')).toBe(false);
    expect(presetUpdateMock).toHaveBeenCalledWith(
      {
        solution: {
          presets: [{ id: 'performance', name: 'Performance', agentModel: 'claude-opus-4-6' }],
        },
      },
      [{ key: 'claude-opus-4-6', label: 'Opus 4.6', enabled: true }],
    );
  });

  it('keeps the restriction predicate usable when passed as a callback', async () => {
    getAgentModelsMock.mockResolvedValue([]);
    getAvailableCliAgentsMock.mockResolvedValue([]);
    getLatestModelCatalogPayloadMock.mockResolvedValue({
      unpaidRestrictedModelKeys: ['claude-opus-4-8'],
    });

    const { appController } = await import('./AppController');

    await appController.refreshAgentModels();

    const isModelRestricted = appController.isModelRestrictedForCurrentUser;
    expect(isModelRestricted('claude-opus-4-8')).toBe(true);
  });

  it('forces a catalog refresh when the account context changes', async () => {
    getAgentModelsMock.mockResolvedValue([{ key: 'gpt-5.4', label: 'GPT 5.4', enabled: true }]);
    refreshModelCatalogMock.mockResolvedValue({
      unpaidRestrictedModelKeys: ['claude-opus-4-8'],
    });

    const { appController } = await import('./AppController');
    (appController as unknown as { lastAgentModelsRefreshAt: number }).lastAgentModelsRefreshAt =
      Date.now();

    await (
      appController as unknown as { refreshAgentModelsForContextChange: () => Promise<void> }
    ).refreshAgentModelsForContextChange();

    expect(refreshModelCatalogMock).toHaveBeenCalledTimes(1);
    expect(getLatestModelCatalogPayloadMock).not.toHaveBeenCalled();
    expect(appController.isModelRestrictedForCurrentUser('claude-opus-4-8')).toBe(true);
  });

  it('clears old restrictions before the new account catalog resolves', async () => {
    let resolveCatalog: (value: unknown) => void = () => {};
    refreshModelCatalogMock.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveCatalog = resolve;
        }),
    );

    const { appController } = await import('./AppController');
    appController.unpaidRestrictedModelKeys = ['old-context-model'];

    const refresh = (
      appController as unknown as { refreshAgentModelsForContextChange: () => Promise<void> }
    ).refreshAgentModelsForContextChange();

    expect(appController.unpaidRestrictedModelKeys).toEqual([]);
    resolveCatalog({ unpaidRestrictedModelKeys: ['new-context-model'] });
    getAgentModelsMock.mockResolvedValue([]);
    await refresh;

    expect(appController.unpaidRestrictedModelKeys).toEqual(['new-context-model']);
  });

  it('uses the refreshed catalog snapshot for selector restrictions', async () => {
    getAgentModelsMock.mockResolvedValue([{ key: 'gpt-5.4', label: 'GPT 5.4', enabled: true }]);
    refreshModelCatalogMock.mockResolvedValue({
      unpaidRestrictedModelKeys: ['claude-opus-4-8'],
    });

    const { appController } = await import('./AppController');

    await appController.refreshAgentModelsForSelector();

    expect(getLatestModelCatalogPayloadMock).not.toHaveBeenCalled();
    expect(appController.isModelRestrictedForCurrentUser('claude-opus-4-8')).toBe(true);
  });

  it('ignores a selector refresh that resolves after an account context change', async () => {
    let resolveStaleCatalog: (value: unknown) => void = () => {};
    let resolveStaleModels: (value: unknown) => void = () => {};
    refreshModelCatalogMock
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveStaleCatalog = resolve;
          }),
      )
      .mockResolvedValueOnce({ unpaidRestrictedModelKeys: ['new-context-model'] });
    getAgentModelsMock
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveStaleModels = resolve;
          }),
      )
      .mockResolvedValueOnce([{ key: 'new-context-model', label: 'New context', enabled: true }]);

    const { appController } = await import('./AppController');
    const staleRefresh = appController.refreshAgentModelsForSelector();
    resolveStaleCatalog({ unpaidRestrictedModelKeys: ['stale-context-model'] });
    await Promise.resolve();
    const contextRefresh = appController.refreshAgentModelsForContextChange();
    resolveStaleModels([{ key: 'stale-context-model', label: 'Stale context', enabled: true }]);
    await contextRefresh;
    await staleRefresh;

    expect(appController.isModelRestrictedForCurrentUser('new-context-model')).toBe(true);
    expect(appController.isModelRestrictedForCurrentUser('stale-context-model')).toBe(false);
  });

  it('loads settings with blocking agent models and app channel', async () => {
    getSettingsMock.mockResolvedValue({ editor: { theme: 'dark' }, internal: {} });
    getCachedAgentModelsMock.mockResolvedValue([{ key: 'claude', label: 'Claude' }]);
    initAppChannelMock.mockResolvedValue(undefined);

    const { appController } = await import('./AppController');

    await appController.loadSettings();

    expect(appController.settings).toEqual({ editor: { theme: 'dark' }, internal: {} });
    expect(appController.agentModels).toEqual([{ key: 'claude', label: 'Claude' }]);
    expect(initAppChannelMock).toHaveBeenCalledTimes(1);
  });

  it('loads settings without waiting for deferred agent models and app channel', async () => {
    let resolveAgentModels: (value: unknown[]) => void = () => {};
    getSettingsMock.mockResolvedValue({ editor: {}, internal: {} });
    getCachedAgentModelsMock.mockReturnValue(
      new Promise(resolve => {
        resolveAgentModels = resolve;
      }),
    );
    initAppChannelMock.mockReturnValue(new Promise(() => {}));

    const { appController } = await import('./AppController');

    await appController.loadSettings({ deferred: true });

    expect(appController.settings).toEqual({ editor: {}, internal: {} });
    expect(appController.agentModels).toEqual([]);

    resolveAgentModels([{ key: 'gpt', label: 'GPT' }]);
    await Promise.resolve();

    expect(appController.agentModels).toEqual([{ key: 'gpt', label: 'GPT' }]);
  });

  it('handles deferred agent model and app channel failures without rejecting settings load', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const agentModelError = new Error('agent models unavailable');
    const appChannelError = new Error('app channel unavailable');
    getSettingsMock.mockResolvedValue({ editor: {}, internal: {} });
    getCachedAgentModelsMock.mockRejectedValue(agentModelError);
    initAppChannelMock.mockRejectedValue(appChannelError);

    const { appController } = await import('./AppController');

    await expect(appController.loadSettings({ deferred: true })).resolves.toBeUndefined();
    await Promise.resolve();

    expect(warn).toHaveBeenCalledWith(
      '[AppController] failed to load deferred agent models:',
      agentModelError,
    );
    expect(warn).toHaveBeenCalledWith(
      '[AppController] failed to initialize deferred app channel:',
      appChannelError,
    );

    warn.mockRestore();
  });

  it('starts process services once and user-scoped services once per account without loading retired custom presets', async () => {
    const { appController } = await import('./AppController');
    appController.user.isLoggedIn = true;
    appController.user.userId = 'user-a';

    appController.startDeferredStartupServices();
    appController.startDeferredStartupServices();

    expect(appController.presetModel.loadCustomPresets).not.toHaveBeenCalled();
    expect(appController.user.fetchTeamList).toHaveBeenCalledTimes(1);
    expect(appController.managerSession.init).toHaveBeenCalledWith('user-a');
    expect(getLatestQuickActionsMock).toHaveBeenCalledTimes(1);

    appController.user.userId = 'user-b';
    await appController.refreshUserScopedStateAfterLogin(vi.fn().mockResolvedValue(undefined));
    appController.startDeferredStartupServices();

    expect(appController.presetModel.loadCustomPresets).not.toHaveBeenCalled();
    expect(appController.user.fetchTeamList).toHaveBeenCalledTimes(2);
    expect(appController.managerSession.init).toHaveBeenCalledWith('user-b');
    expect(appController.managerSession.init).toHaveBeenCalledTimes(2);
    expect(getLatestQuickActionsMock).toHaveBeenCalledTimes(1);
  });

  it('initializes user state before running the product loader after login', async () => {
    const { appController } = await import('./AppController');
    const loadAuthenticatedData = vi.fn().mockResolvedValue(undefined);

    await appController.refreshUserScopedStateAfterLogin(loadAuthenticatedData);

    expect(userInitMock).toHaveBeenCalledTimes(1);
    expect(loadAuthenticatedData).toHaveBeenCalledTimes(1);
    expect(userInitMock.mock.invocationCallOrder[0]).toBeLessThan(
      loadAuthenticatedData.mock.invocationCallOrder[0],
    );
  });

  it('ignores deferred settings that resolve after the account generation changes', async () => {
    let resolveSettings: (value: { editor: { theme: string }; internal: {} }) => void = () => {};
    getSettingsMock.mockReturnValue(
      new Promise(resolve => {
        resolveSettings = resolve;
      }),
    );
    getCachedAgentModelsMock.mockResolvedValue([]);
    const { appController } = await import('./AppController');
    appController.user.isLoggedIn = true;
    appController.user.userId = 'user-a';

    const staleLoad = appController.loadSettings({ deferred: true });
    appController.user.userId = 'user-b';
    await appController.refreshUserScopedStateAfterLogin(vi.fn().mockResolvedValue(undefined));
    resolveSettings({ editor: { theme: 'stale-theme' }, internal: {} });
    await staleLoad;

    expect(appController.settings?.editor?.theme).not.toBe('stale-theme');
  });

  it('restores legacy local activeProjectId as a source-qualified active project', async () => {
    safeGetStorageMock.mockImplementation(
      (_key: string, defaultValue: Record<string, unknown>) => ({
        ...defaultValue,
        activeProjectId: 7,
      }),
    );

    const { appController } = await import('./AppController');
    const localProject = {
      id: 7,
      ref: { source: 'local', projectId: 7 },
      sourceKind: 'local',
      name: 'Local',
      path: '/local',
      sessions: [],
      sessionByIdMap: new Map(),
    };

    appController.projects = [localProject as never];

    expect(appController.activeProject).toBe(localProject);
  });

});
