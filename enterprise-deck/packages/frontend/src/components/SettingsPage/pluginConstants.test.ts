import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createIntegrationApi,
  integrationApi,
  type IntegrationTransport,
} from './pluginConstants';

const authorizeMock = vi.hoisted(() => vi.fn());
const getCachedCatalogMock = vi.hoisted(() => vi.fn());
const listInstalledMock = vi.hoisted(() => vi.fn());
const listPopularMock = vi.hoisted(() => vi.fn());
const listPopularToolkitSlugsMock = vi.hoisted(() => vi.fn());
const listMock = vi.hoisted(() => vi.fn());
const categoriesMock = vi.hoisted(() => vi.fn());
const activateAndRefreshMock = vi.hoisted(() => vi.fn());
const disconnectMock = vi.hoisted(() => vi.fn());
const resolveApiOriginMock = vi.hoisted(() => vi.fn());
const resolveContainerProxyOriginMock = vi.hoisted(() => vi.fn());
const containerState = vi.hoisted(() => ({ containerId: 'container-1' as string | undefined }));
const waitForReadyMock = vi.hoisted(() => vi.fn());
const openExternalMock = vi.hoisted(() => vi.fn());

vi.mock('../../services/IPCService', () => ({
  ipcService: {
    integration: {
      getCachedCatalog: getCachedCatalogMock,
      listInstalled: listInstalledMock,
      listPopular: listPopularMock,
      listPopularToolkitSlugs: listPopularToolkitSlugsMock,
      list: listMock,
      categories: categoriesMock,
      authorize: authorizeMock,
      disconnect: disconnectMock,
      activateAndRefresh: activateAndRefreshMock,
    },
    file: { openExternal: openExternalMock },
  },
}));

vi.mock('../../services/ContainerStatus', () => ({
  getContainerStatusStore: () => ({
    get containerId() {
      return containerState.containerId;
    },
    waitForReady: waitForReadyMock,
  }),
}));

vi.mock('../../services/orchestratorApiConfig', () => ({
  resolveApiOrigin: resolveApiOriginMock,
  resolveContainerProxyOrigin: resolveContainerProxyOriginMock,
}));

describe('integrationApi authorization transport', () => {
  beforeEach(() => {
    getCachedCatalogMock.mockReset();
    listInstalledMock.mockReset();
    listPopularMock.mockReset();
    listPopularToolkitSlugsMock.mockReset();
    authorizeMock.mockReset();
    listMock.mockReset();
    categoriesMock.mockReset();
    activateAndRefreshMock.mockReset();
    disconnectMock.mockReset();
    resolveApiOriginMock.mockReset();
    resolveContainerProxyOriginMock.mockReset();
    waitForReadyMock.mockReset();
    openExternalMock.mockReset();
    containerState.containerId = 'container-1';
    authorizeMock.mockResolvedValue({
      requiresAuthorization: true,
      attemptId: 'attempt-1',
      redirectUrl: 'https://auth.example.test',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    openExternalMock.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('forwards catalog page requests and preserves the page envelope', async () => {
    const input = { search: 'mail', category: 'productivity', cursor: 'opaque+/=' };
    const page = { items: [], nextCursor: 'next-opaque+/=', totalItems: 42 };
    listMock.mockResolvedValue(page);

    await expect(integrationApi.list(input)).resolves.toBe(page);
    expect(listMock).toHaveBeenCalledWith(input);
  });

  it('can bind project integration calls to a source-specific transport', async () => {
    const getCachedCatalog = vi.fn().mockResolvedValue([{ id: 'cloud-drive' }]);
    const activateAndRefresh = vi.fn().mockResolvedValue(undefined);
    const transport = {
      getCachedCatalog,
      activateAndRefresh,
    } as unknown as IntegrationTransport;
    const api = createIntegrationApi(transport);

    await expect(api.getCachedCatalog()).resolves.toEqual([{ id: 'cloud-drive' }]);
    await api.activateAndRefresh('google-drive', {
      type: 'project',
      projectId: 7,
    });

    expect(getCachedCatalog).toHaveBeenCalledOnce();
    expect(activateAndRefresh).toHaveBeenCalledWith('google-drive', {
      type: 'project',
      projectId: 7,
    });
    expect(getCachedCatalogMock).not.toHaveBeenCalled();
    expect(activateAndRefreshMock).not.toHaveBeenCalled();
  });

  it('returns the complete cached catalog through one transport call', async () => {
    const items = [{ id: 'github' }, { id: 'notion' }];
    getCachedCatalogMock.mockResolvedValue(items);

    await expect(integrationApi.getCachedCatalog()).resolves.toBe(items);
    expect(getCachedCatalogMock).toHaveBeenCalledOnce();
  });

  it('returns installed integrations through the connected-accounts transport', async () => {
    const items = [{ id: 'deepwiki_mcp' }];
    listInstalledMock.mockResolvedValue(items);

    await expect(integrationApi.listInstalled()).resolves.toBe(items);
    expect(listInstalledMock).toHaveBeenCalledOnce();
  });

  it('returns popular toolkit slugs in backend order', async () => {
    listPopularToolkitSlugsMock.mockResolvedValue(['github', 'slack']);
    const api = integrationApi as typeof integrationApi & {
      listPopularToolkitSlugs: () => Promise<string[]>;
    };

    await expect(api.listPopularToolkitSlugs()).resolves.toEqual([
      'github',
      'slack',
    ]);
    expect(listPopularToolkitSlugsMock).toHaveBeenCalledOnce();
  });

  it('returns complete popular integrations through one transport call', async () => {
    const items = [{ id: 'github', toolkitSlug: 'github' }];
    listPopularMock.mockResolvedValue(items);

    await expect(integrationApi.listPopular()).resolves.toBe(items);
    expect(listPopularMock).toHaveBeenCalledOnce();
  });

  it('exposes integration categories', async () => {
    const categories = [{ id: 'productivity', name: 'Productivity' }];
    categoriesMock.mockResolvedValue(categories);

    await expect(integrationApi.categories()).resolves.toBe(categories);
    expect(categoriesMock).toHaveBeenCalledWith();
  });

  it('forwards disconnect requests unchanged', async () => {
    const input = { toolkitSlug: 'notion', connectedAccountId: 'ca_notion' };
    const result = { ...input, disconnected: true };
    disconnectMock.mockResolvedValue(result);

    await expect(integrationApi.disconnect(input)).resolves.toBe(result);
    expect(disconnectMock).toHaveBeenCalledWith(input);
  });

  it('leaves Desktop callback selection to the backend loopback server', async () => {
    resolveApiOriginMock.mockReturnValue(undefined);

    await integrationApi.authorize({ toolkitSlug: 'notion' });

    expect(authorizeMock).toHaveBeenCalledWith({ toolkitSlug: 'notion' });
    expect(resolveContainerProxyOriginMock).not.toHaveBeenCalled();
  });

  it('uses the Desktop shell instead of a renderer popup', async () => {
    resolveApiOriginMock.mockReturnValue(undefined);
    const openSpy = vi.spyOn(window, 'open');

    await integrationApi.connect({ toolkitSlug: 'notion' });

    expect(openSpy).not.toHaveBeenCalled();
    expect(openExternalMock).toHaveBeenCalledWith('https://auth.example.test');
  });

});
