import type {
  ComposioIntegrationCategory,
  ComposioIntegrationItem,
  ComposioIntegrationListPage,
  ComposioIntegrationListRequest,
} from '@verdent/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { IntegrationCategoryCache } from '../services/cache/IntegrationCategoryCache';

const mocks = vi.hoisted(() => ({
  getCachedCatalog: vi.fn<() => Promise<ComposioIntegrationItem[]>>(),
  listInstalled: vi.fn<() => Promise<ComposioIntegrationItem[]>>(),
  listPopular: vi.fn<() => Promise<ComposioIntegrationItem[]>>(),
  listPopularToolkitSlugs: vi.fn<() => Promise<string[]>>(),
  list: vi.fn<
    (input?: ComposioIntegrationListRequest) => Promise<ComposioIntegrationListPage>
  >(),
  categories: vi.fn<() => Promise<ComposioIntegrationCategory[]>>(),
}));

vi.mock('../components/SettingsPage/pluginConstants', () => ({
  integrationApi: {
    getCachedCatalog: mocks.getCachedCatalog,
    listInstalled: mocks.listInstalled,
    listPopular: mocks.listPopular,
    listPopularToolkitSlugs: mocks.listPopularToolkitSlugs,
    list: mocks.list,
    categories: mocks.categories,
  },
}));

vi.mock('../components/SettingsPage/logIntegration', () => ({
  logIntegrationLoadingStage: vi.fn(),
  measureIntegrationLoadingStage: async <T>(
    _stage: string,
    operation: () => Promise<T>,
  ) => operation(),
}));

import { IntegrationCatalogModel } from './IntegrationCatalogModel';

function integration(
  toolkitSlug: string,
  enabled = false,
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
    authStatus: enabled ? 'connected' : 'not_connected',
    enabled,
    available: enabled,
    toolCount: 1,
    ...overrides,
  };
}

function deferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
} {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(nextResolve => {
    resolve = nextResolve;
  });
  return { promise, resolve };
}

const categoryCache = {
  read: vi.fn<IntegrationCategoryCache['read']>(),
  write: vi.fn<IntegrationCategoryCache['write']>(),
};

function createModel(weakNetwork = false): IntegrationCatalogModel {
  return new IntegrationCatalogModel(undefined, {
    categoryCache,
    isWeakNetwork: () => weakNetwork,
  });
}

describe('IntegrationCatalogModel', () => {
  beforeEach(() => {
    mocks.getCachedCatalog.mockReset();
    mocks.listInstalled.mockReset();
    mocks.listPopular.mockReset();
    mocks.listPopularToolkitSlugs.mockReset();
    mocks.list.mockReset();
    mocks.categories.mockReset();
    mocks.listInstalled.mockResolvedValue([]);
    mocks.listPopular.mockResolvedValue([]);
    mocks.list.mockResolvedValue({ items: [] });
    categoryCache.read.mockReset();
    categoryCache.write.mockReset();
    categoryCache.read.mockResolvedValue({ status: 'miss' });
    categoryCache.write.mockResolvedValue(true);
  });

  it('coalesces concurrent loads and reuses the completed snapshot', async () => {
    let resolveCatalog!: (items: ComposioIntegrationItem[]) => void;
    const catalogPromise = new Promise<ComposioIntegrationItem[]>(resolve => {
      resolveCatalog = resolve;
    });
    mocks.getCachedCatalog.mockReturnValue(catalogPromise);
    mocks.listPopularToolkitSlugs.mockResolvedValue(['github']);
    const model = new IntegrationCatalogModel();

    expect(model.hasLoaded).toBe(false);
    const first = model.load();
    const second = model.load();
    resolveCatalog([integration('github')]);
    await Promise.all([first, second]);
    await model.load();

    expect(mocks.getCachedCatalog).toHaveBeenCalledTimes(1);
    expect(mocks.listPopularToolkitSlugs).toHaveBeenCalledTimes(1);
    expect(model.hasLoaded).toBe(true);
    expect(model.catalog.map(item => item.toolkitSlug)).toEqual(['github']);
  });

  it('maps popular slugs to the catalog in backend order', async () => {
    mocks.getCachedCatalog.mockResolvedValue([
      integration('slack'),
      integration('github'),
      integration('notion'),
    ]);
    mocks.listPopularToolkitSlugs.mockResolvedValue([
      'github',
      'missing',
      'github',
      'slack',
    ]);
    const model = new IntegrationCatalogModel();

    await model.load();

    expect(model.popular.map(item => item.toolkitSlug)).toEqual([
      'github',
      'slack',
    ]);
  });

  it('refreshes installation state without refetching the popular order', async () => {
    mocks.getCachedCatalog
      .mockResolvedValueOnce([
        integration('github'),
        integration('slack', true),
      ])
      .mockResolvedValueOnce([
        integration('github', true),
        integration('slack'),
      ]);
    mocks.listPopularToolkitSlugs.mockResolvedValue(['slack', 'github']);
    const model = new IntegrationCatalogModel();

    await model.load();
    expect(model.installed.map(item => item.toolkitSlug)).toEqual(['slack']);

    await model.refresh();

    expect(model.installed.map(item => item.toolkitSlug)).toEqual(['github']);
    expect(model.popular.map(item => item.toolkitSlug)).toEqual([
      'slack',
      'github',
    ]);
    expect(mocks.getCachedCatalog).toHaveBeenCalledTimes(2);
    expect(mocks.listPopularToolkitSlugs).toHaveBeenCalledTimes(1);
  });

  it('replays a refresh requested while the initial catalog load is in flight', async () => {
    let resolveInitialCatalog!: (items: ComposioIntegrationItem[]) => void;
    mocks.getCachedCatalog
      .mockReturnValueOnce(
        new Promise<ComposioIntegrationItem[]>(resolve => {
          resolveInitialCatalog = resolve;
        }),
      )
      .mockResolvedValueOnce([integration('linear', true)]);
    mocks.listPopularToolkitSlugs.mockResolvedValue(['linear']);
    const model = new IntegrationCatalogModel();

    const initialLoad = model.load();
    const refresh = model.refresh();
    resolveInitialCatalog([integration('linear')]);
    await Promise.all([initialLoad, refresh]);

    expect(mocks.getCachedCatalog).toHaveBeenCalledTimes(2);
    expect(model.installed.map(item => item.toolkitSlug)).toEqual(['linear']);
  });

  it('keeps the complete catalog available when popular loading fails', async () => {
    mocks.getCachedCatalog.mockResolvedValue([integration('github')]);
    mocks.listPopularToolkitSlugs.mockRejectedValue(new Error('popular unavailable'));
    const model = new IntegrationCatalogModel();

    await model.load();

    expect(model.catalog.map(item => item.toolkitSlug)).toEqual(['github']);
    expect(model.popular).toEqual([]);
  });

  it('coalesces and reuses the cached category list', async () => {
    const categories = [
      { id: 'developer-tools', name: 'Developer Tools' },
      { id: 'analytics', name: 'Analytics' },
    ];
    mocks.categories.mockResolvedValue(categories);
    const model = new IntegrationCatalogModel();

    expect(model.hasLoadedCategories).toBe(false);
    await Promise.all([model.loadCategories(), model.loadCategories()]);
    await model.loadCategories();

    expect(model.categories).toEqual(categories);
    expect(model.hasLoadedCategories).toBe(true);
    expect(mocks.categories).toHaveBeenCalledTimes(1);
  });

  it('loads featured and installed snapshots concurrently without loading the complete catalog', async () => {
    const featured = deferred<ComposioIntegrationItem[]>();
    const installed = deferred<ComposioIntegrationItem[]>();
    mocks.listPopular.mockReturnValueOnce(featured.promise);
    mocks.listInstalled.mockReturnValueOnce(installed.promise);
    const model = new IntegrationCatalogModel();

    const load = model.loadBrowseInitial();
    expect(mocks.listPopular).toHaveBeenCalledTimes(1);
    expect(mocks.listInstalled).toHaveBeenCalledTimes(1);
    expect(mocks.getCachedCatalog).not.toHaveBeenCalled();
    expect(mocks.listPopularToolkitSlugs).not.toHaveBeenCalled();

    installed.resolve([integration('installed', true)]);
    featured.resolve([integration('github')]);
    await load;

    expect(model.featured.map(item => item.toolkitSlug)).toEqual(['github']);
    expect(model.installedSnapshot.map(item => item.toolkitSlug)).toEqual([
      'installed',
    ]);
  });

  it('restores a valid featured cache directly on a weak connection', async () => {
    categoryCache.read.mockResolvedValue({
      status: 'hit',
      items: [integration('github')],
    });
    const model = createModel(true);

    await model.loadBrowseInitial();

    expect(categoryCache.read).toHaveBeenCalledWith('$featured');
    expect(mocks.listPopular).not.toHaveBeenCalled();
    expect(model.featured.map(item => item.toolkitSlug)).toEqual(['github']);
    expect(model.featuredError).toBeNull();
  });

  it('persists featured integrations after a successful remote request', async () => {
    mocks.listPopular.mockResolvedValueOnce([integration('github')]);
    const model = createModel(false);

    await model.loadBrowseInitial();

    expect(categoryCache.write).toHaveBeenCalledWith('$featured', [
      expect.objectContaining({ toolkitSlug: 'github' }),
    ]);
  });

  it('falls back to a valid featured cache when the remote request fails', async () => {
    mocks.listPopular.mockRejectedValueOnce(new Error('featured unavailable'));
    categoryCache.read.mockResolvedValue({
      status: 'hit',
      items: [integration('cached-featured')],
    });
    const model = createModel(false);

    await expect(model.loadBrowseInitial()).resolves.toBeUndefined();

    expect(categoryCache.read).toHaveBeenCalledWith('$featured');
    expect(model.featured.map(item => item.toolkitSlug)).toEqual([
      'cached-featured',
    ]);
    expect(model.featuredError).toBeNull();
  });

  it('loads and caches category pages while stopping a repeated cursor', async () => {
    mocks.list
      .mockResolvedValueOnce({
        items: [integration('linear')],
        nextCursor: 'page-2',
      })
      .mockResolvedValueOnce({
        items: [integration('asana')],
        nextCursor: 'page-2',
      });
    const model = new IntegrationCatalogModel();

    await model.loadCategory('project-management');
    await model.loadCategory('project-management');
    await model.loadMoreCategory('project-management');
    await model.loadMoreCategory('project-management');

    expect(mocks.list).toHaveBeenNthCalledWith(1, {
      category: 'project-management',
      limit: 50,
    });
    expect(mocks.list).toHaveBeenNthCalledWith(2, {
      category: 'project-management',
      cursor: 'page-2',
      limit: 50,
    });
    expect(mocks.list).toHaveBeenCalledTimes(2);
    expect(
      model
        .getCategorySnapshot('project-management')
        ?.items.map(item => item.toolkitSlug),
    ).toEqual(['linear', 'asana']);
    expect(
      model.getCategorySnapshot('project-management')?.successfulPageCount,
    ).toBe(2);
    expect(model.getCategorySnapshot('project-management')?.nextCursor).toBe(
      undefined,
    );
    expect(model.getCategorySnapshot('project-management')?.error).toBeInstanceOf(
      Error,
    );
  });

  it('restores a valid category cache directly on a weak connection', async () => {
    categoryCache.read.mockResolvedValue({
      status: 'hit',
      items: [integration('github')],
    });
    const model = createModel(true);

    await Promise.all([
      model.loadCategory('Developer-Tools'),
      model.loadCategory('Developer-Tools'),
    ]);

    expect(categoryCache.read).toHaveBeenCalledTimes(1);
    expect(categoryCache.read).toHaveBeenCalledWith('developer-tools');
    expect(mocks.list).not.toHaveBeenCalled();
    expect(model.getCategorySnapshot('developer-tools')).toEqual(
      expect.objectContaining({
        successfulPageCount: 1,
        error: null,
        items: [expect.objectContaining({ toolkitSlug: 'github' })],
      }),
    );
    expect(model.getCategorySnapshot('developer-tools')?.nextCursor).toBeUndefined();
  });

  it('requests and persists the first page when weak cache lookup misses', async () => {
    mocks.list.mockResolvedValue({
      items: [integration('linear')],
      nextCursor: 'page-2',
    });
    const model = createModel(true);

    await model.loadCategory('project-management');

    expect(mocks.list).toHaveBeenCalledWith({
      category: 'project-management',
      limit: 50,
    });
    expect(categoryCache.write).toHaveBeenCalledWith('project-management', [
      expect.objectContaining({ toolkitSlug: 'linear' }),
    ]);
  });

  it('keeps the cache at the latest successful merged category page', async () => {
    mocks.list
      .mockResolvedValueOnce({
        items: [integration('linear')],
        nextCursor: 'page-2',
      })
      .mockResolvedValueOnce({
        items: [integration('asana')],
        nextCursor: 'page-3',
      })
      .mockRejectedValueOnce(new Error('page failed'));
    const model = createModel(false);

    await model.loadCategory('project-management');
    await model.loadMoreCategory('project-management');
    await expect(model.loadMoreCategory('project-management')).rejects.toThrow(
      'page failed',
    );

    expect(categoryCache.write).toHaveBeenCalledTimes(2);
    expect(categoryCache.write).toHaveBeenNthCalledWith(
      1,
      'project-management',
      [expect.objectContaining({ toolkitSlug: 'linear' })],
    );
    expect(categoryCache.write).toHaveBeenNthCalledWith(
      2,
      'project-management',
      [
        expect.objectContaining({ toolkitSlug: 'linear' }),
        expect.objectContaining({ toolkitSlug: 'asana' }),
      ],
    );
  });

  it('falls back to a valid cache when a normal-network request fails', async () => {
    mocks.list.mockRejectedValue(new Error('network unavailable'));
    categoryCache.read.mockResolvedValue({
      status: 'hit',
      items: [integration('cached')],
    });
    const model = createModel(false);

    await expect(model.loadCategory('analytics')).resolves.toBeUndefined();

    expect(categoryCache.read).toHaveBeenCalledWith('analytics');
    expect(model.getCategorySnapshot('analytics')?.items[0]?.toolkitSlug).toBe(
      'cached',
    );
    expect(model.getCategorySnapshot('analytics')?.error).toBeNull();
  });

  it('keeps the remote error when no valid fallback exists', async () => {
    mocks.list.mockRejectedValue(new Error('network unavailable'));
    const model = createModel(false);

    await expect(model.loadCategory('analytics')).rejects.toThrow(
      'network unavailable',
    );

    expect(model.getCategorySnapshot('analytics')?.error).toBeInstanceOf(Error);
  });

  it('applies installed state to restored cache items', async () => {
    mocks.listInstalled.mockResolvedValue([
      integration('github', true, { connectedAccountId: 'ca_github' }),
    ]);
    categoryCache.read.mockResolvedValue({
      status: 'hit',
      items: [integration('github')],
    });
    const model = createModel(true);

    await model.refreshInstalled();
    await model.loadCategory('developer-tools');

    expect(model.getCategorySnapshot('developer-tools')?.items[0]).toEqual(
      expect.objectContaining({
        enabled: true,
        connectedAccountId: 'ca_github',
      }),
    );
  });

  it('reuses the memory snapshot without another cache or network read', async () => {
    categoryCache.read.mockResolvedValue({
      status: 'hit',
      items: [integration('github')],
    });
    const model = createModel(true);

    await model.loadCategory('developer-tools');
    await model.loadCategory('developer-tools');
    await model.loadMoreCategory('developer-tools');

    expect(categoryCache.read).toHaveBeenCalledTimes(1);
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it('does not let an older server search replace a newer query', async () => {
    const foo = deferred<ComposioIntegrationListPage>();
    const foobar = deferred<ComposioIntegrationListPage>();
    mocks.list
      .mockReturnValueOnce(foo.promise)
      .mockReturnValueOnce(foobar.promise);
    const model = new IntegrationCatalogModel();

    const first = model.search('foo');
    const second = model.search('foobar');
    foobar.resolve({ items: [integration('foobar')] });
    await second;
    foo.resolve({ items: [integration('foo')] });
    await first;

    expect(mocks.list).toHaveBeenNthCalledWith(1, {
      limit: 50,
      search: 'foo',
    });
    expect(mocks.list).toHaveBeenNthCalledWith(2, {
      limit: 50,
      search: 'foobar',
    });
    expect(model.activeSearch?.query).toBe('foobar');
    expect(model.activeSearch?.items.map(item => item.toolkitSlug)).toEqual([
      'foobar',
    ]);
  });

  it('paginates server search independently and clears back to browse state', async () => {
    mocks.list
      .mockResolvedValueOnce({
        items: [integration('linear')],
        nextCursor: 'search-page-2',
      })
      .mockResolvedValueOnce({ items: [integration('shortcut')] });
    const model = new IntegrationCatalogModel();

    await model.search('project management');
    await model.loadMoreSearch();

    expect(mocks.list).toHaveBeenNthCalledWith(1, {
      limit: 50,
      search: 'project management',
    });
    expect(mocks.list).toHaveBeenNthCalledWith(2, {
      cursor: 'search-page-2',
      limit: 50,
      search: 'project management',
    });
    expect(model.activeSearch?.items.map(item => item.toolkitSlug)).toEqual([
      'linear',
      'shortcut',
    ]);

    model.clearSearch();
    expect(model.activeSearch).toBeNull();
  });

  it('overlays installed state without discarding cached category pagination', async () => {
    mocks.listPopular.mockResolvedValueOnce([integration('github')]);
    mocks.listInstalled
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        integration('github', true, {
          connectedAccountId: 'ca_github',
          toolCount: 9,
        }),
      ]);
    mocks.list.mockResolvedValueOnce({
      items: [
        integration('github', false, {
          description: 'Directory description',
        }),
      ],
      nextCursor: 'page-2',
    });
    const model = new IntegrationCatalogModel();

    await model.loadBrowseInitial();
    await model.loadCategory('developer-tools');
    const pageCountBefore = model.getCategorySnapshot(
      'developer-tools',
    )?.successfulPageCount;

    await model.refreshInstalled();

    const category = model.getCategorySnapshot('developer-tools');
    expect(category?.items).toEqual([
      expect.objectContaining({
        toolkitSlug: 'github',
        description: 'Directory description',
        enabled: true,
        connectedAccountId: 'ca_github',
        toolCount: 9,
      }),
    ]);
    expect(category?.nextCursor).toBe('page-2');
    expect(category?.successfulPageCount).toBe(pageCountBefore);
  });

  it('applies refreshed installed state to the complete catalog used by plugin pickers', async () => {
    mocks.getCachedCatalog.mockResolvedValueOnce([
      integration('github'),
      integration('slack', true, { connectedAccountId: 'ca_slack' }),
    ]);
    mocks.listPopularToolkitSlugs.mockResolvedValueOnce(['github', 'slack']);
    mocks.listInstalled.mockResolvedValueOnce([
      integration('github', true, {
        connectedAccountId: 'ca_github',
        toolCount: 12,
      }),
    ]);
    const model = new IntegrationCatalogModel();

    await model.load();
    await model.refreshInstalled();

    expect(model.catalog).toEqual([
      expect.objectContaining({
        toolkitSlug: 'github',
        enabled: true,
        connectedAccountId: 'ca_github',
        toolCount: 12,
      }),
      expect.objectContaining({
        toolkitSlug: 'slack',
        enabled: false,
        authStatus: 'not_connected',
        available: false,
      }),
    ]);
  });

  it('does not let a stale catalog response overwrite a newer installed snapshot', async () => {
    const catalog = deferred<ComposioIntegrationItem[]>();
    const installed = deferred<ComposioIntegrationItem[]>();
    mocks.getCachedCatalog.mockReturnValueOnce(catalog.promise);
    mocks.listPopularToolkitSlugs.mockResolvedValueOnce(['notion']);
    mocks.listInstalled.mockReturnValueOnce(installed.promise);
    const model = new IntegrationCatalogModel();

    const load = model.load();
    const refreshInstalled = model.refreshInstalled();
    installed.resolve([
      integration('notion', true, { connectedAccountId: 'ca_notion' }),
    ]);
    await refreshInstalled;
    catalog.resolve([integration('notion')]);
    await load;

    expect(model.catalog).toEqual([
      expect.objectContaining({
        toolkitSlug: 'notion',
        enabled: true,
        authStatus: 'connected',
        connectedAccountId: 'ca_notion',
      }),
    ]);
  });
});
