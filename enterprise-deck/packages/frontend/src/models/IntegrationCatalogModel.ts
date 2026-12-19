import type {
  ComposioIntegrationCategory,
  ComposioIntegrationItem,
} from '@verdent/shared';
import { makeAutoObservable, observable, runInAction } from 'mobx';

import {
  createIntegrationCategoryCache,
  type IntegrationCategoryCache,
} from '../services/cache/IntegrationCategoryCache';
import { isWeakIntegrationNetwork } from '../services/network/isWeakIntegrationNetwork';

import {
  logIntegrationLoadingStage,
  measureIntegrationLoadingStage,
} from '../components/SettingsPage/logIntegration';
import {
  integrationApi,
  type IntegrationApi,
} from '../components/SettingsPage/pluginConstants';

type IntegrationCatalogLoadTrigger = 'initial' | 'refresh' | 'refresh_replay';

const INTEGRATION_PAGE_SIZE = 50;
const FEATURED_CACHE_KEY = '$featured';

export interface IntegrationBrowseSnapshot {
  items: ComposioIntegrationItem[];
  nextCursor?: string;
  loadedCursors: Set<string>;
  loading: boolean;
  error: unknown | null;
  successfulPageCount: number;
}

export interface IntegrationSearchSnapshot extends IntegrationBrowseSnapshot {
  query: string;
  generation: number;
}

export interface IntegrationCatalogModelOptions {
  categoryCache?: IntegrationCategoryCache;
  isWeakNetwork?: () => boolean;
}

function createBrowseSnapshot(): IntegrationBrowseSnapshot {
  return {
    items: [],
    loadedCursors: new Set(),
    loading: false,
    error: null,
    successfulPageCount: 0,
  };
}

function normalizeCategoryId(categoryId: string): string {
  const normalized = categoryId.trim().toLowerCase();
  return normalized === 'others' ? 'other' : normalized;
}

function mergeIntegrationItems(
  existing: readonly ComposioIntegrationItem[],
  incoming: readonly ComposioIntegrationItem[],
): ComposioIntegrationItem[] {
  const result = new Map<string, ComposioIntegrationItem>();
  for (const item of [...existing, ...incoming]) {
    const toolkitSlug = item.toolkitSlug.trim().toLowerCase();
    if (!toolkitSlug || result.has(toolkitSlug)) continue;
    result.set(toolkitSlug, item);
  }
  return [...result.values()];
}

export class IntegrationCatalogModel {
  catalog: ComposioIntegrationItem[] = [];
  categories: ComposioIntegrationCategory[] = [];
  featured: ComposioIntegrationItem[] = [];
  installedSnapshot: ComposioIntegrationItem[] = [];
  featuredLoading = false;
  installedLoading = false;
  featuredError: unknown | null = null;
  installedError: unknown | null = null;
  categorySnapshots = new Map<string, IntegrationBrowseSnapshot>();
  activeSearch: IntegrationSearchSnapshot | null = null;
  loading = false;
  private popularToolkitSlugs: string[] = [];
  private loaded = false;
  private categoriesLoaded = false;
  private loadPromise: Promise<void> | null = null;
  private refreshRequested = false;
  private categoriesLoadPromise: Promise<void> | null = null;
  private featuredLoaded = false;
  private installedLoaded = false;
  private featuredLoadPromise: Promise<void> | null = null;
  private installedLoadPromise: Promise<void> | null = null;
  private readonly categoryLoadPromises = new Map<string, Promise<void>>();
  private readonly categoryFirstLoadPromises = new Map<string, Promise<void>>();
  private readonly searchLoadPromises = new Map<number, Promise<void>>();
  private searchGeneration = 0;
  private loadSequence = 0;

  private readonly categoryCache?: IntegrationCategoryCache;
  private readonly isWeakNetwork: () => boolean;

  constructor(
    private readonly api: IntegrationApi = integrationApi,
    options: IntegrationCatalogModelOptions = {},
  ) {
    this.categoryCache = options.categoryCache;
    this.isWeakNetwork = options.isWeakNetwork ?? isWeakIntegrationNetwork;
    makeAutoObservable<
      this,
      'api' | 'categoryCache' | 'categoryFirstLoadPromises' | 'isWeakNetwork'
    >(this, {
      api: false,
      activeSearch: observable.ref,
      catalog: observable.ref,
      categories: observable.ref,
      categoryCache: false,
      categoryFirstLoadPromises: false,
      categorySnapshots: observable.ref,
      featured: observable.ref,
      installedSnapshot: observable.ref,
      isWeakNetwork: false,
    });
  }

  get installed(): ComposioIntegrationItem[] {
    return this.catalog.filter(item => item.enabled);
  }

  get hasLoaded(): boolean {
    return this.loaded;
  }

  get hasLoadedCategories(): boolean {
    return this.categoriesLoaded;
  }

  get hasLoadedFeatured(): boolean {
    return this.featuredLoaded;
  }

  get hasLoadedInstalled(): boolean {
    return this.installedLoaded;
  }

  get popular(): ComposioIntegrationItem[] {
    const itemBySlug = new Map(
      this.catalog.map(item => [item.toolkitSlug, item] as const),
    );
    const result: ComposioIntegrationItem[] = [];
    const seen = new Set<string>();
    for (const toolkitSlug of this.popularToolkitSlugs) {
      if (seen.has(toolkitSlug)) continue;
      seen.add(toolkitSlug);
      const item = itemBySlug.get(toolkitSlug);
      if (item) result.push(item);
    }
    return result;
  }

  async load(): Promise<void> {
    if (this.loaded) {
      logIntegrationLoadingStage('catalog_snapshot_cache_hit', 'mark', {
        catalog_count: this.catalog.length,
        installed_count: this.installed.length,
      });
      return;
    }
    await this.loadSnapshot(true, 'initial');
  }

  async refresh(): Promise<void> {
    this.refreshRequested = true;
    await this.loadSnapshot(!this.loaded, 'refresh');
  }

  async loadBrowseInitial(): Promise<void> {
    const results = await Promise.allSettled([
      this.loadFeatured(),
      this.installedLoaded ? Promise.resolve() : this.refreshInstalled(),
    ]);
    const featuredResult = results[0];
    if (featuredResult.status === 'rejected' && this.featured.length === 0) {
      throw featuredResult.reason;
    }
  }

  async refreshInstalled(): Promise<void> {
    if (this.installedLoadPromise) return this.installedLoadPromise;
    this.installedLoading = true;
    this.installedError = null;
    const request = measureIntegrationLoadingStage(
      'installed_plugins_request',
      () => this.api.listInstalled(),
    )
      .then(items => {
        runInAction(() => {
          this.installedSnapshot = [...items];
          this.installedLoaded = true;
          this.applyInstalledOverlay();
        });
        logIntegrationLoadingStage('installed_plugins_commit', 'mark', {
          item_count: items.length,
        });
      })
      .catch(error => {
        runInAction(() => {
          this.installedError = error;
        });
        throw error;
      })
      .finally(() => {
        runInAction(() => {
          this.installedLoading = false;
        });
        if (this.installedLoadPromise === request) {
          this.installedLoadPromise = null;
        }
      });
    this.installedLoadPromise = request;
    return request;
  }

  getCategorySnapshot(categoryId: string): IntegrationBrowseSnapshot | undefined {
    return this.categorySnapshots.get(normalizeCategoryId(categoryId));
  }

  async loadCategory(categoryId: string): Promise<void> {
    const key = normalizeCategoryId(categoryId);
    if (!key) return;
    const snapshot = this.categorySnapshots.get(key);
    if (snapshot?.successfulPageCount) {
      logIntegrationLoadingStage('browse_snapshot_cache_hit', 'mark', {
        item_count: snapshot.items.length,
        page_count: snapshot.successfulPageCount,
        query: key,
        query_kind: 'category',
      });
      return;
    }
    const pending = this.categoryFirstLoadPromises.get(key);
    if (pending) return pending;
    const request = this.loadCategoryInitial(key).finally(() => {
      if (this.categoryFirstLoadPromises.get(key) === request) {
        this.categoryFirstLoadPromises.delete(key);
      }
    });
    this.categoryFirstLoadPromises.set(key, request);
    return request;
  }

  async loadMoreCategory(categoryId: string): Promise<void> {
    const key = normalizeCategoryId(categoryId);
    const snapshot = this.categorySnapshots.get(key);
    if (!snapshot?.nextCursor || snapshot.loading) return;
    await this.requestCategoryPage(key, snapshot.nextCursor);
  }

  async search(query: string): Promise<void> {
    const normalizedQuery = query.trim();
    if (!normalizedQuery) {
      this.clearSearch();
      return;
    }
    if (
      this.activeSearch?.query === normalizedQuery &&
      this.activeSearch.successfulPageCount > 0
    ) {
      return;
    }
    const generation = ++this.searchGeneration;
    this.activeSearch = {
      ...createBrowseSnapshot(),
      query: normalizedQuery,
      generation,
    };
    await this.requestSearchPage(generation);
  }

  async loadMoreSearch(): Promise<void> {
    const snapshot = this.activeSearch;
    if (!snapshot?.nextCursor || snapshot.loading) return;
    await this.requestSearchPage(snapshot.generation, snapshot.nextCursor);
  }

  clearSearch(): void {
    this.searchGeneration += 1;
    this.activeSearch = null;
  }

  async loadCategories(): Promise<void> {
    if (this.categoriesLoaded) return;
    if (this.categoriesLoadPromise) return this.categoriesLoadPromise;
    this.categoriesLoadPromise = measureIntegrationLoadingStage(
      'categories_request',
      () => this.api.categories(),
    ).then(categories => {
      runInAction(() => {
        this.categories = categories;
        this.categoriesLoaded = true;
      });
      logIntegrationLoadingStage('categories_commit', 'mark', {
        category_count: categories.length,
      });
    });
    try {
      await this.categoriesLoadPromise;
    } finally {
      this.categoriesLoadPromise = null;
    }
  }

  private async loadCategoryInitial(categoryId: string): Promise<void> {
    let cacheChecked = false;
    if (this.categoryCache && this.isWeakNetwork()) {
      cacheChecked = true;
      if (await this.restoreCategoryCache(categoryId, 'weak_network')) return;
    }
    try {
      await this.requestCategoryPage(categoryId);
    } catch (error) {
      if (
        !cacheChecked &&
        (await this.restoreCategoryCache(categoryId, 'remote_error'))
      ) {
        return;
      }
      throw error;
    }
  }

  private async restoreCategoryCache(
    categoryId: string,
    reason: 'remote_error' | 'weak_network',
  ): Promise<boolean> {
    if (!this.categoryCache) return false;
    const result = await this.categoryCache.read(categoryId);
    logIntegrationLoadingStage('persistent_category_cache_read', 'mark', {
      cache_status: result.status,
      category_id: categoryId,
      reason,
    });
    if (result.status !== 'hit') return false;
    runInAction(() => {
      this.categorySnapshots = new Map(this.categorySnapshots).set(categoryId, {
        items: this.overlayInstalledState(result.items),
        loadedCursors: new Set(),
        loading: false,
        error: null,
        successfulPageCount: 1,
      });
    });
    return true;
  }

  private async persistCategoryPage(
    categoryId: string,
    items: readonly ComposioIntegrationItem[],
  ): Promise<void> {
    if (!this.categoryCache) return;
    let written = false;
    try {
      written = await this.categoryCache.write(categoryId, items);
    } catch {
      written = false;
    }
    logIntegrationLoadingStage('persistent_category_cache_write', 'mark', {
      cache_status: written ? 'written' : 'error',
      category_id: categoryId,
      item_count: items.length,
    });
  }

  private async restoreFeaturedCache(
    reason: 'remote_error' | 'weak_network',
  ): Promise<boolean> {
    if (!this.categoryCache) return false;
    const result = await this.categoryCache.read(FEATURED_CACHE_KEY);
    logIntegrationLoadingStage('persistent_featured_cache_read', 'mark', {
      cache_status: result.status,
      reason,
    });
    if (result.status !== 'hit') return false;
    runInAction(() => {
      this.featured = this.overlayInstalledState(result.items);
      this.featuredLoaded = true;
      this.featuredError = null;
    });
    return true;
  }

  private async persistFeatured(
    items: readonly ComposioIntegrationItem[],
  ): Promise<void> {
    if (!this.categoryCache) return;
    let written = false;
    try {
      written = await this.categoryCache.write(FEATURED_CACHE_KEY, items);
    } catch {
      written = false;
    }
    logIntegrationLoadingStage('persistent_featured_cache_write', 'mark', {
      cache_status: written ? 'written' : 'error',
      item_count: items.length,
    });
  }

  private async loadFeatured(): Promise<void> {
    if (this.featuredLoaded) {
      logIntegrationLoadingStage('browse_snapshot_cache_hit', 'mark', {
        item_count: this.featured.length,
        query_kind: 'featured',
      });
      return;
    }
    if (this.featuredLoadPromise) return this.featuredLoadPromise;
    this.featuredLoading = true;
    this.featuredError = null;
    const request = (async () => {
      let cacheChecked = false;
      if (this.categoryCache && this.isWeakNetwork()) {
        cacheChecked = true;
        if (await this.restoreFeaturedCache('weak_network')) return;
      }
      try {
        const items = await measureIntegrationLoadingStage(
          'featured_plugins_request',
          () => this.api.listPopular(),
        );
        runInAction(() => {
          this.featured = this.overlayInstalledState(items);
          this.featuredLoaded = true;
          this.featuredError = null;
        });
        logIntegrationLoadingStage('featured_plugins_commit', 'mark', {
          item_count: items.length,
          query_kind: 'featured',
        });
        void this.persistFeatured(items);
      } catch (error) {
        if (!cacheChecked && (await this.restoreFeaturedCache('remote_error'))) {
          return;
        }
        runInAction(() => {
          this.featuredError = error;
        });
        throw error;
      }
    })().finally(() => {
      runInAction(() => {
        this.featuredLoading = false;
      });
      if (this.featuredLoadPromise === request) {
        this.featuredLoadPromise = null;
      }
    });
    this.featuredLoadPromise = request;
    return request;
  }

  private async requestCategoryPage(
    categoryId: string,
    cursor?: string,
  ): Promise<void> {
    const pending = this.categoryLoadPromises.get(categoryId);
    if (pending) return pending;
    const previous = this.categorySnapshots.get(categoryId) ?? createBrowseSnapshot();
    this.categorySnapshots = new Map(this.categorySnapshots).set(categoryId, {
      ...previous,
      loading: true,
      error: null,
    });
    const request = measureIntegrationLoadingStage(
      'category_plugins_request',
      () =>
        this.api.list({
          category: categoryId,
          ...(cursor ? { cursor } : {}),
          limit: INTEGRATION_PAGE_SIZE,
        }),
      { category_id: categoryId, cursor: cursor ?? null },
    )
      .then(page => {
        const itemsToPersist = runInAction(() => {
          const current =
            this.categorySnapshots.get(categoryId) ?? createBrowseSnapshot();
          const loadedCursors = new Set(current.loadedCursors);
          if (cursor) loadedCursors.add(cursor);
          const repeatedCursor = Boolean(
            page.nextCursor &&
              (page.nextCursor === cursor || loadedCursors.has(page.nextCursor)),
          );
          const next: IntegrationBrowseSnapshot = {
            ...current,
            items: this.overlayInstalledState(
              cursor
                ? mergeIntegrationItems(current.items, page.items)
                : mergeIntegrationItems([], page.items),
            ),
            loadedCursors,
            loading: false,
            error: repeatedCursor
              ? new Error('Integration catalog returned a repeated pagination cursor')
              : null,
            successfulPageCount: current.successfulPageCount + 1,
          };
          if (!repeatedCursor && page.nextCursor) {
            next.nextCursor = page.nextCursor;
          } else {
            delete next.nextCursor;
          }
          this.categorySnapshots = new Map(this.categorySnapshots).set(
            categoryId,
            next,
          );
          logIntegrationLoadingStage('browse_page_commit', 'mark', {
            has_more: Boolean(next.nextCursor),
            item_count: next.items.length,
            page_count: next.successfulPageCount,
            query: categoryId,
            query_kind: 'category',
          });
          return repeatedCursor ? undefined : next.items;
        });
        if (itemsToPersist) {
          void this.persistCategoryPage(categoryId, itemsToPersist);
        }
      })
      .catch(error => {
        runInAction(() => {
          const current =
            this.categorySnapshots.get(categoryId) ?? createBrowseSnapshot();
          this.categorySnapshots = new Map(this.categorySnapshots).set(
            categoryId,
            { ...current, loading: false, error },
          );
        });
        throw error;
      })
      .finally(() => {
        if (this.categoryLoadPromises.get(categoryId) === request) {
          this.categoryLoadPromises.delete(categoryId);
        }
      });
    this.categoryLoadPromises.set(categoryId, request);
    return request;
  }

  private async requestSearchPage(
    generation: number,
    cursor?: string,
  ): Promise<void> {
    const currentSearch = this.activeSearch;
    if (!currentSearch || currentSearch.generation !== generation) return;
    const pending = this.searchLoadPromises.get(generation);
    if (pending) return pending;
    this.activeSearch = { ...currentSearch, loading: true, error: null };
    const query = currentSearch.query;
    const request = measureIntegrationLoadingStage(
      'search_plugins_request',
      () =>
        this.api.list({
          limit: INTEGRATION_PAGE_SIZE,
          search: query,
          ...(cursor ? { cursor } : {}),
        }),
      { cursor: cursor ?? null, query },
    )
      .then(page => {
        runInAction(() => {
          const current = this.activeSearch;
          if (!current || current.generation !== generation) return;
          const loadedCursors = new Set(current.loadedCursors);
          if (cursor) loadedCursors.add(cursor);
          const repeatedCursor = Boolean(
            page.nextCursor &&
              (page.nextCursor === cursor || loadedCursors.has(page.nextCursor)),
          );
          const next: IntegrationSearchSnapshot = {
            ...current,
            items: this.overlayInstalledState(
              cursor
                ? mergeIntegrationItems(current.items, page.items)
                : mergeIntegrationItems([], page.items),
            ),
            loadedCursors,
            loading: false,
            error: repeatedCursor
              ? new Error('Integration search returned a repeated pagination cursor')
              : null,
            successfulPageCount: current.successfulPageCount + 1,
          };
          if (!repeatedCursor && page.nextCursor) {
            next.nextCursor = page.nextCursor;
          } else {
            delete next.nextCursor;
          }
          this.activeSearch = next;
          logIntegrationLoadingStage('browse_page_commit', 'mark', {
            has_more: Boolean(next.nextCursor),
            item_count: next.items.length,
            page_count: next.successfulPageCount,
            query,
            query_kind: 'search',
          });
        });
      })
      .catch(error => {
        runInAction(() => {
          const current = this.activeSearch;
          if (!current || current.generation !== generation) return;
          this.activeSearch = { ...current, loading: false, error };
        });
        throw error;
      })
      .finally(() => {
        if (this.searchLoadPromises.get(generation) === request) {
          this.searchLoadPromises.delete(generation);
        }
      });
    this.searchLoadPromises.set(generation, request);
    return request;
  }

  private applyInstalledOverlay(): void {
    this.catalog = this.overlayInstalledState(this.catalog);
    this.featured = this.overlayInstalledState(this.featured);
    const nextCategories = new Map<string, IntegrationBrowseSnapshot>();
    for (const [key, snapshot] of this.categorySnapshots) {
      nextCategories.set(key, {
        ...snapshot,
        items: this.overlayInstalledState(snapshot.items),
      });
    }
    this.categorySnapshots = nextCategories;
    if (this.activeSearch) {
      this.activeSearch = {
        ...this.activeSearch,
        items: this.overlayInstalledState(this.activeSearch.items),
      };
    }
  }

  private overlayInstalledState(
    items: readonly ComposioIntegrationItem[],
  ): ComposioIntegrationItem[] {
    if (!this.installedLoaded) return [...items];
    const installedBySlug = new Map(
      this.installedSnapshot.map(item => [
        item.toolkitSlug.trim().toLowerCase(),
        item,
      ]),
    );
    return items.map(item => {
      const installed = installedBySlug.get(
        item.toolkitSlug.trim().toLowerCase(),
      );
      if (installed) {
        const merged: ComposioIntegrationItem = {
          ...item,
          enabled: installed.enabled,
          authStatus: installed.authStatus,
          available: installed.available,
          toolCount: installed.toolCount,
        };
        if (installed.connectedAccountId) {
          merged.connectedAccountId = installed.connectedAccountId;
        } else {
          delete merged.connectedAccountId;
        }
        return merged;
      }
      const disconnected: ComposioIntegrationItem = {
        ...item,
        enabled: false,
        authStatus: item.authRequired ? 'not_connected' : 'not_required',
        available: false,
      };
      delete disconnected.connectedAccountId;
      return disconnected;
    });
  }

  private async loadSnapshot(
    loadPopular: boolean,
    trigger: IntegrationCatalogLoadTrigger,
  ): Promise<void> {
    if (this.loadPromise) {
      logIntegrationLoadingStage('catalog_snapshot_join', 'mark', {
        load_popular: loadPopular,
        trigger,
      });
      return this.loadPromise;
    }
    this.loadPromise = (async () => {
      let nextLoadPopular = loadPopular;
      let nextTrigger = trigger;
      do {
        this.refreshRequested = false;
        await this.loadSnapshotInternal(nextLoadPopular, nextTrigger);
        nextLoadPopular = false;
        nextTrigger = 'refresh_replay';
      } while (this.refreshRequested);
    })();
    try {
      await this.loadPromise;
    } finally {
      this.loadPromise = null;
    }
  }

  private async loadSnapshotInternal(
    loadPopular: boolean,
    trigger: IntegrationCatalogLoadTrigger,
  ): Promise<void> {
    const loadId = ++this.loadSequence;
    const startMs = performance.now();
    logIntegrationLoadingStage('catalog_snapshot', 'start', {
      load_id: loadId,
      load_popular: loadPopular,
      trigger,
    });
    runInAction(() => {
      this.loading = true;
    });
    try {
      const [catalog, popularToolkitSlugs] = await Promise.all([
        measureIntegrationLoadingStage(
          'cached_catalog_request',
          () => this.api.getCachedCatalog(),
          { load_id: loadId, trigger },
        ),
        loadPopular
          ? measureIntegrationLoadingStage(
              'popular_plugins_request',
              () => this.api.listPopularToolkitSlugs(),
              { load_id: loadId, trigger },
            ).catch(() => [])
          : Promise.resolve(this.popularToolkitSlugs),
      ]);
      runInAction(() => {
        this.catalog = this.overlayInstalledState(catalog);
        this.popularToolkitSlugs = popularToolkitSlugs;
        this.loaded = true;
      });
      logIntegrationLoadingStage('catalog_snapshot', 'end', {
        catalog_count: catalog.length,
        duration_ms: Math.round(performance.now() - startMs),
        installed_count: catalog.filter(item => item.enabled).length,
        load_id: loadId,
        load_popular: loadPopular,
        popular_count: popularToolkitSlugs.length,
        trigger,
      });
    } catch (error) {
      logIntegrationLoadingStage('catalog_snapshot', 'error', {
        duration_ms: Math.round(performance.now() - startMs),
        load_id: loadId,
        load_popular: loadPopular,
        trigger,
      });
      throw error;
    } finally {
      runInAction(() => {
        this.loading = false;
      });
    }
  }
}

const integrationCatalogModels = new Map<string, IntegrationCatalogModel>();

export function getIntegrationCatalogModel(
  cacheScope: string,
  api: IntegrationApi = integrationApi,
): IntegrationCatalogModel {
  let model = integrationCatalogModels.get(cacheScope);
  if (!model) {
    model = new IntegrationCatalogModel(api, {
      categoryCache: createIntegrationCategoryCache(cacheScope),
      isWeakNetwork: isWeakIntegrationNetwork,
    });
    integrationCatalogModels.set(cacheScope, model);
  }
  return model;
}
