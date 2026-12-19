import type { ComposioIntegrationItem } from '@verdent/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  catalog: [] as ComposioIntegrationItem[],
  catalogScopes: [] as string[],
  popular: [] as ComposioIntegrationItem[],
  installedLoaded: false,
  loadCatalog: vi.fn<() => Promise<void>>(),
  refreshCatalog: vi.fn<() => Promise<void>>(),
  refreshInstalledCatalog: vi.fn<() => Promise<void>>(),
  activateAndRefresh: vi.fn<
    (toolkitSlug: string, scope?: { type: 'project'; projectId: number }) => Promise<unknown>
  >(),
  readWhitelist: vi.fn<(sessionId: string) => Promise<string[]>>(),
  writeWhitelist: vi.fn<(sessionId: string, allowed: string[]) => Promise<void>>(),
  readProjectWhitelist: vi.fn(),
  writeProjectWhitelist: vi.fn(),
  createIntegrationApi: vi.fn(),
}));

vi.mock('../components/SettingsPage/pluginConstants', () => ({
  createIntegrationApi: (transport: {
    authorize?: (input: unknown) => Promise<unknown>;
    activateAndRefresh: (toolkitSlug: string, scope?: unknown) => Promise<unknown>;
  }, options?: { projectSource?: 'local' | 'cloud' }) => {
    mocks.createIntegrationApi(transport, options);
    return {
      connect: (input: unknown) => transport.authorize?.(input),
      activateAndRefresh: (toolkitSlug: string, scope?: unknown) =>
        transport.activateAndRefresh(toolkitSlug, scope),
    };
  },
  integrationApi: {
    activateAndRefresh: mocks.activateAndRefresh,
  },
}));

vi.mock('./IntegrationCatalogModel', () => ({
  getIntegrationCatalogModel: (scope: string) => {
    mocks.catalogScopes.push(scope);
    return {
      get catalog() {
        return mocks.catalog;
      },
      get popular() {
        return mocks.popular;
      },
      get hasLoadedInstalled() {
        return mocks.installedLoaded;
      },
      load: mocks.loadCatalog,
      refresh: mocks.refreshCatalog,
      refreshInstalled: mocks.refreshInstalledCatalog,
    };
  },
}));

vi.mock('./AppController', () => ({
  appController: {
    user: { userId: 'user-1' },
  },
}));

vi.mock('../services/IPCService', () => ({
  ipcService: {
    file: {
      readManagerPluginWhitelistForSession: mocks.readWhitelist,
      writeManagerPluginWhitelistForSession: mocks.writeWhitelist,
      readProjectPluginWhitelist: mocks.readProjectWhitelist,
      writeProjectPluginWhitelist: mocks.writeProjectWhitelist,
    },
    integration: {
      activateAndRefresh: mocks.activateAndRefresh,
    },
  },
}));

import { ipcService } from '../services/IPCService';
import {
  createPendingProjectPluginsModel,
  getManagerPluginsModel,
  getProjectPluginsModel,
  ManagerPluginsModel,
  refreshLocalPluginModelsFromCatalog,
} from './ManagerPluginsModel';

function integration(
  toolkitSlug: string,
  overrides: Partial<ComposioIntegrationItem> = {},
): ComposioIntegrationItem {
  return {
    id: toolkitSlug,
    provider: 'composio',
    toolkitSlug,
    displayName: toolkitSlug,
    description: `${toolkitSlug} tools`,
    defaultPrompt: `Use ${toolkitSlug}.`,
    authRequired: true,
    authStatus: 'connected',
    enabled: true,
    available: true,
    toolCount: 1,
    ...overrides,
  };
}

describe('ManagerPluginsModel', () => {
  beforeEach(() => {
    mocks.catalog = [];
    mocks.catalogScopes = [];
    mocks.popular = [];
    mocks.installedLoaded = false;
    mocks.loadCatalog.mockReset();
    mocks.refreshCatalog.mockReset();
    mocks.refreshInstalledCatalog.mockReset();
    mocks.activateAndRefresh.mockReset();
    mocks.readWhitelist.mockReset();
    mocks.writeWhitelist.mockReset();
    mocks.readProjectWhitelist.mockReset();
    mocks.writeProjectWhitelist.mockReset();
    mocks.createIntegrationApi.mockReset();
    mocks.activateAndRefresh.mockResolvedValue(undefined);
    mocks.loadCatalog.mockResolvedValue(undefined);
    mocks.refreshCatalog.mockResolvedValue(undefined);
    mocks.refreshInstalledCatalog.mockImplementation(async () => {
      mocks.installedLoaded = true;
    });
  });

  it('shares one observable model for the same Manager session', () => {
    const firstSurface = getManagerPluginsModel('shared-manager');
    const secondSurface = getManagerPluginsModel('shared-manager');

    expect(secondSurface).toBe(firstSurface);

    firstSurface.plugins = [{ ...integration('github'), enabled: false }];
    secondSurface.setEnabled('github', true);

    expect(firstSurface.plugins[0]?.enabled).toBe(true);
  });

  it('keeps different Manager sessions isolated', () => {
    expect(getManagerPluginsModel('manager-a')).not.toBe(getManagerPluginsModel('manager-b'));
  });

  it('applies an explicit pending selection to the Project created for the first task', async () => {
    mocks.catalog = [integration('github'), integration('slack')];
    const activateAndRefresh = vi.fn().mockResolvedValue(undefined);
    const writeProjectPluginWhitelist = vi.fn().mockResolvedValue(undefined);
    const projectTransport = {
      file: { writeProjectPluginWhitelist },
      integration: { activateAndRefresh },
    } as unknown as Pick<typeof ipcService, 'file' | 'integration'>;
    const model = createPendingProjectPluginsModel('local', ipcService);

    await model.load();
    expect(model.enabledPlugins).toEqual([]);
    await model.toggle('slack', true);
    const applied = await model.applyPendingSelectionToProject(
      { source: 'local', projectId: 9010 },
      projectTransport,
    );

    expect(applied).toBe(true);
    expect(writeProjectPluginWhitelist).toHaveBeenCalledWith(9010, ['slack']);
    expect(activateAndRefresh).toHaveBeenCalledWith('slack', {
      type: 'project',
      projectId: 9010,
    });
    expect(mocks.writeWhitelist).not.toHaveBeenCalled();
    await expect(
      model.applyPendingSelectionToProject(
        { source: 'local', projectId: 9010 },
        projectTransport,
      ),
    ).resolves.toBe(false);
    expect(writeProjectPluginWhitelist).toHaveBeenCalledTimes(1);
  });

  it('writes an empty whitelist when no pending plugin is selected', async () => {
    mocks.catalog = [integration('figma')];
    const writeProjectPluginWhitelist = vi.fn().mockResolvedValue(undefined);
    const model = createPendingProjectPluginsModel('local', ipcService);

    await model.load();
    const applied = await model.applyPendingSelectionToProject(
      { source: 'local', projectId: 9011 },
      {
        file: { writeProjectPluginWhitelist },
        integration: { activateAndRefresh: vi.fn() },
      } as unknown as Pick<typeof ipcService, 'file' | 'integration'>,
    );

    expect(applied).toBe(true);
    expect(model.enabledPlugins).toEqual([]);
    expect(writeProjectPluginWhitelist).toHaveBeenCalledWith(9011, []);
  });

  it('keeps Local and Cloud Project plugin models isolated when their numeric ids match', () => {
    const local = getProjectPluginsModel(
      { source: 'local', projectId: 9001 },
      ipcService,
    );
    const cloud = getProjectPluginsModel(
      { source: 'cloud', projectId: 9001 },
      ipcService,
    );

    expect(local).not.toBe(cloud);
  });

  it('refreshes the authoritative installed snapshot when a Cloud Project picker reloads', async () => {
    mocks.catalog = [integration('github')];
    mocks.readProjectWhitelist.mockResolvedValue(['github', 'notion']);
    const model = getProjectPluginsModel(
      { source: 'cloud', projectId: 9092 },
      ipcService,
    );
    await model.load();

    mocks.refreshInstalledCatalog.mockImplementationOnce(async () => {
      mocks.catalog = [integration('github'), integration('notion')];
      mocks.installedLoaded = true;
    });
    await model.refresh();

    expect(model.installedPlugins.map(plugin => plugin.toolkitSlug)).toEqual([
      'github',
      'notion',
    ]);
    expect(model.enabledPlugins.map(plugin => plugin.toolkitSlug)).toEqual([
      'github',
      'notion',
    ]);
  });

  it('recomputes loaded Local plugin models from the shared account catalog only', async () => {
    mocks.catalog = [integration('github')];
    mocks.readProjectWhitelist.mockResolvedValue(null);
    const local = getProjectPluginsModel(
      { source: 'local', projectId: 9020 },
      ipcService,
    );
    const cloud = getProjectPluginsModel(
      { source: 'cloud', projectId: 9020 },
      ipcService,
    );
    await Promise.all([local.load(), cloud.load()]);

    mocks.catalog = [integration('github'), integration('notion')];
    await refreshLocalPluginModelsFromCatalog();

    expect(local.installedPlugins.map(plugin => plugin.toolkitSlug)).toEqual([
      'github',
      'notion',
    ]);
    expect(cloud.installedPlugins.map(plugin => plugin.toolkitSlug)).toEqual([
      'github',
    ]);
  });

  it('enables installed no-auth integrations in both Local and Cloud Project models', async () => {
    mocks.catalog = [
      integration('composio_search', {
        authRequired: false,
        authStatus: 'not_required',
      }),
    ];
    mocks.readProjectWhitelist.mockResolvedValue(['composio_search']);
    const local = getProjectPluginsModel(
      { source: 'local', projectId: 9010 },
      ipcService,
    );
    const cloud = getProjectPluginsModel(
      { source: 'cloud', projectId: 9010 },
      ipcService,
    );

    await Promise.all([local.load(), cloud.load()]);

    expect(local.enabledPlugins.map(plugin => plugin.toolkitSlug)).toEqual([
      'composio_search',
    ]);
    expect(cloud.enabledPlugins.map(plugin => plugin.toolkitSlug)).toEqual([
      'composio_search',
    ]);
  });

  it('routes Cloud Project activation and whitelist writes through its Project transport', async () => {
    const authorize = vi.fn().mockResolvedValue({
      requiresAuthorization: true,
      attemptId: 'attempt-drive',
      redirectUrl: 'https://auth.example.test',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    const activateAndRefresh = vi.fn().mockResolvedValue(undefined);
    const writeProjectPluginWhitelist = vi.fn().mockResolvedValue(undefined);
    const cloudTransport = {
      file: {
        readProjectPluginWhitelist: vi.fn().mockResolvedValue([]),
        writeProjectPluginWhitelist,
      },
      integration: {
        authorize,
        activateAndRefresh,
      },
    } as unknown as Pick<typeof ipcService, 'file' | 'integration'>;
    const model = getProjectPluginsModel(
      { source: 'cloud', projectId: 9002 },
      cloudTransport,
    );
    model.plugins = [{ ...integration('google-drive'), enabled: false }];

    await model.connect('google-drive');
    await model.toggle('google-drive', true);

    expect(authorize).toHaveBeenCalledWith({
      toolkitSlug: 'google-drive',
      activationScope: { type: 'project', projectId: 9002 },
    });
    expect(mocks.createIntegrationApi).toHaveBeenCalledWith(cloudTransport.integration, {
      projectSource: 'cloud',
    });
    expect(activateAndRefresh).toHaveBeenCalledWith('google-drive', {
      type: 'project',
      projectId: 9002,
    });
    expect(writeProjectPluginWhitelist).toHaveBeenCalledWith(9002, ['google-drive']);
    expect(mocks.writeProjectWhitelist).not.toHaveBeenCalled();
  });

  it('preserves dynamic Project transport proxies while loading the plugin whitelist', async () => {
    mocks.catalog = [integration('github')];
    const readProjectPluginWhitelist = vi.fn().mockResolvedValue(['github']);
    const dynamicTransport = new Proxy(() => undefined, {
      get: (_target, namespace: string | symbol) => {
        if (namespace === 'file') {
          return new Proxy(
            {},
            {
              get: (_fileTarget, method: string | symbol) => {
                if (method === 'readProjectPluginWhitelist') {
                  return readProjectPluginWhitelist;
                }
                if (method === 'writeProjectPluginWhitelist') {
                  return mocks.writeProjectWhitelist;
                }
                return undefined;
              },
            },
          );
        }
        if (namespace === 'integration') {
          return new Proxy(
            {},
            {
              get: (_integrationTarget, method: string | symbol) => {
                if (method === 'activateAndRefresh') {
                  return mocks.activateAndRefresh;
                }
                return undefined;
              },
            },
          );
        }
        return undefined;
      },
    }) as unknown as Pick<typeof ipcService, 'file' | 'integration'>;
    const model = getProjectPluginsModel(
      { source: 'local', projectId: 9003 },
      dynamicTransport,
    );

    await model.load();

    expect(readProjectPluginWhitelist).toHaveBeenCalledWith(9003);
    expect(model.plugins.map(item => [item.toolkitSlug, item.enabled])).toEqual([
      ['github', true],
    ]);
  });

  it('deduplicates concurrent loads from multiple mounted surfaces', async () => {
    let resolvePlugins!: (plugins: ComposioIntegrationItem[]) => void;
    const pluginsPromise = new Promise<ComposioIntegrationItem[]>(resolve => {
      resolvePlugins = resolve;
    });
    mocks.loadCatalog.mockImplementation(async () => {
      mocks.catalog = await pluginsPromise;
    });
    mocks.readWhitelist.mockResolvedValue(['github']);
    const model = new ManagerPluginsModel('manager-load');

    const firstLoad = model.load();
    const secondLoad = model.load();
    resolvePlugins([integration('github')]);
    await Promise.all([firstLoad, secondLoad]);

    expect(mocks.loadCatalog).toHaveBeenCalledTimes(1);
    expect(mocks.readWhitelist).toHaveBeenCalledTimes(1);
    expect(model.plugins[0]?.enabled).toBe(true);
  });

  it('replays a refresh requested while the scoped plugin snapshot is loading', async () => {
    let resolveInitialLoad!: () => void;
    mocks.loadCatalog.mockReturnValueOnce(
      new Promise<void>(resolve => {
        resolveInitialLoad = resolve;
      }),
    );
    mocks.readWhitelist.mockResolvedValue(['linear']);
    mocks.catalog = [integration('linear', { enabled: false })];
    const model = new ManagerPluginsModel('manager-refresh-during-load');

    const initialLoad = model.load();
    const refresh = model.refresh();
    mocks.catalog = [integration('linear')];
    resolveInitialLoad();
    await Promise.all([initialLoad, refresh]);

    expect(mocks.loadCatalog).toHaveBeenCalledTimes(1);
    expect(mocks.refreshCatalog).toHaveBeenCalledTimes(1);
    expect(model.enabledPlugins.map(item => item.toolkitSlug)).toEqual(['linear']);
  });

  it('keeps the catalog for scoped setup and enables connected or no-auth installed integrations', async () => {
    const installedNoAuth = integration('no-auth', {
      authRequired: false,
      authStatus: 'not_required',
    });
    const installedConnected = integration('connected');
    const uninstalled = integration('uninstalled', {
      authStatus: 'not_connected',
      enabled: false,
      available: false,
    });
    mocks.catalog = [
      installedNoAuth,
      installedConnected,
      uninstalled,
    ];
    mocks.readWhitelist.mockResolvedValue(['no-auth', 'connected', 'uninstalled']);
    const model = new ManagerPluginsModel('manager-installed');

    await model.load();

    expect(model.plugins.map(plugin => plugin.toolkitSlug)).toEqual([
      'no-auth',
      'connected',
      'uninstalled',
    ]);
    expect(model.installedPlugins.map(plugin => plugin.toolkitSlug)).toEqual([
      'no-auth',
      'connected',
    ]);
    expect(model.installedPlugins.map(plugin => plugin.enabled)).toEqual([true, true]);
  });

  it('shows installed plugins first and fills the remaining 10 slots from popular plugins', async () => {
    const installed = [
      integration('installed-a'),
      integration('installed-b', {
        authRequired: false,
        authStatus: 'not_required',
      }),
    ];
    const popular = Array.from({ length: 12 }, (_, index) =>
      integration(`popular-${index}`, {
        authStatus: 'not_connected',
        enabled: false,
        available: false,
      }),
    );
    mocks.catalog = [...installed, ...popular];
    mocks.popular = [popular[2]!, installed[0]!, ...popular];
    mocks.readWhitelist.mockResolvedValue(['installed-a', 'installed-b']);
    const model = new ManagerPluginsModel('manager-suggested');

    await model.load();

    expect(model.suggestedPlugins.map(plugin => plugin.toolkitSlug)).toEqual([
      'installed-a',
      'installed-b',
      'popular-2',
      'popular-0',
      'popular-1',
      'popular-3',
      'popular-4',
      'popular-5',
      'popular-6',
      'popular-7',
    ]);
  });

  it('does not append popular plugins when 10 installed plugins are available', async () => {
    const installed = Array.from({ length: 11 }, (_, index) =>
      integration(`installed-${index}`),
    );
    const popular = integration('popular', {
      authStatus: 'not_connected',
      enabled: false,
      available: false,
    });
    mocks.catalog = [...installed, popular];
    mocks.popular = [popular];
    mocks.readWhitelist.mockResolvedValue(installed.map(item => item.toolkitSlug));
    const model = new ManagerPluginsModel('manager-installed-cap');

    await model.load();

    expect(model.suggestedPlugins.map(plugin => plugin.toolkitSlug)).toEqual(
      installed.slice(0, 10).map(plugin => plugin.toolkitSlug),
    );
  });

  it('searches the complete catalog with installed matches first and caps results at 10', async () => {
    const catalog = Array.from({ length: 12 }, (_, index) =>
      integration(`search-${index}`, {
        displayName: `Search Plugin ${index}`,
        authStatus: 'not_connected',
        enabled: false,
        available: false,
      }),
    );
    catalog[11] = integration('search-installed', {
      displayName: 'Search Installed',
    });
    mocks.catalog = catalog;
    mocks.readWhitelist.mockResolvedValue(['search-installed']);
    const model = new ManagerPluginsModel('manager-search');

    await model.load();

    expect(model.searchPlugins('SEARCH').map(plugin => plugin.toolkitSlug)).toEqual([
      'search-installed',
      'search-0',
      'search-1',
      'search-2',
      'search-3',
      'search-4',
      'search-5',
      'search-6',
      'search-7',
      'search-8',
    ]);
  });

  it('persists the latest shared selection for the Manager session', async () => {
    mocks.writeWhitelist.mockResolvedValue();
    const model = new ManagerPluginsModel('manager-save');
    model.plugins = [
      { ...integration('github'), enabled: false },
      { ...integration('slack'), enabled: true },
    ];

    model.setEnabled('github', true);
    await model.persist();

    expect(mocks.writeWhitelist).toHaveBeenCalledWith('manager-save', ['github', 'slack']);
  });

  it('does not wait for runtime refresh before persisting the whitelist', async () => {
    let resolveWrite!: () => void;
    mocks.activateAndRefresh.mockReturnValue(new Promise<void>(() => undefined));
    mocks.writeWhitelist.mockReturnValue(new Promise<void>(resolve => {
      resolveWrite = resolve;
    }));
    const model = new ManagerPluginsModel('manager-toggle');
    model.plugins = [{ ...integration('github'), enabled: false }];

    const toggle = model.toggle('github', true);

    expect(mocks.activateAndRefresh).toHaveBeenCalledWith('github');
    await vi.waitFor(() => {
      expect(mocks.writeWhitelist).toHaveBeenCalledWith('manager-toggle', ['github']);
    });
    expect(model.plugins[0]?.enabled).toBe(false);

    resolveWrite();
    await toggle;

    expect(model.plugins[0]?.enabled).toBe(true);
  });

  it('keeps the previous switch state when the whitelist write fails', async () => {
    mocks.writeWhitelist.mockRejectedValue(new Error('write failed'));
    const model = new ManagerPluginsModel('manager-toggle-failure');
    model.plugins = [{ ...integration('github'), enabled: false }];

    await expect(model.toggle('github', true)).rejects.toThrow('write failed');

    expect(model.plugins[0]?.enabled).toBe(false);
  });

  it('refreshes a Project integration without enabling it globally', async () => {
    mocks.writeProjectWhitelist.mockResolvedValue(undefined);
    const model = getProjectPluginsModel(
      { source: 'local', projectId: 84 },
      ipcService,
    );
    model.plugins = [{ ...integration('github'), enabled: false }];

    await model.toggle('github', true);

    expect(mocks.activateAndRefresh).toHaveBeenCalledWith('github', {
      type: 'project',
      projectId: 84,
    });
    expect(mocks.writeProjectWhitelist).toHaveBeenCalledWith(84, ['github']);
  });

  it('persists and updates the switch when runtime refresh fails', async () => {
    mocks.activateAndRefresh.mockRejectedValue(new Error('activation failed'));
    mocks.writeWhitelist.mockResolvedValue();
    const model = new ManagerPluginsModel('manager-activation-failure');
    model.plugins = [{ ...integration('github'), enabled: false }];

    await model.toggle('github', true);

    expect(mocks.writeWhitelist).toHaveBeenCalledWith('manager-activation-failure', ['github']);
    expect(model.plugins[0]?.enabled).toBe(true);
  });

  it('enables usable Project integrations when a whitelist file does not exist', async () => {
    mocks.catalog = [integration('github'), integration('slack')];
    mocks.readProjectWhitelist.mockResolvedValue(null);

    const model = getProjectPluginsModel(
      { source: 'local', projectId: 42 },
      ipcService,
    );
    await model.load();

    expect(model.plugins.map(item => [item.toolkitSlug, item.enabled])).toEqual([
      ['github', true],
      ['slack', true],
    ]);
  });

  it('persists a Project selection through the Project-scoped whitelist API', async () => {
    mocks.writeProjectWhitelist.mockResolvedValue();
    const model = getProjectPluginsModel(
      { source: 'local', projectId: 43 },
      ipcService,
    );
    model.plugins = [
      { ...integration('github'), enabled: true },
      { ...integration('slack'), enabled: false },
    ];

    await model.persist();

    expect(mocks.writeProjectWhitelist).toHaveBeenCalledWith(43, ['github']);
  });
});
