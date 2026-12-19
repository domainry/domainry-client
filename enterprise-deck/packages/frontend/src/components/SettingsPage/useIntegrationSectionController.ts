import type { MessageDescriptor } from '@lingui/core';
import { msg, t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import type { ComposioIntegrationCategory, ComposioIntegrationItem } from '@verdent/shared';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { appController } from '../../models/AppController';
import { getIntegrationCatalogModel } from '../../models/IntegrationCatalogModel';
import { localModelEventSource, type ModelEventSource } from '../../models/modelTransport';
import { appViewModel } from '../AppViewModel';
import {
  type IntegrationCatalogTab,
  type IntegrationLoadingAction,
  type IntegrationOverviewGroup,
  resolveIntegrationCatalogContentState,
  shouldVirtualizeIntegrationGrid,
} from './IntegrationCatalogContent';
import { logIntegrationClick, logIntegrationDisplay, logIntegrationLoadingStage } from './logIntegration';
import { getPluginDisplayName, type IntegrationApi, integrationApi } from './pluginConstants';
import { getPluginDescription } from './pluginDescriptionI18n';

const SEARCH_DEBOUNCE_MS = 250;
const MIN_SEARCH_LENGTH = 3;
export const ALL_INTEGRATIONS_CATEGORY_ID = '__all__';

export interface IntegrationSectionControllerOptions {
  dataSource?: { api: IntegrationApi; cacheScope: string; eventSource: ModelEventSource };
  showStatusTabs: boolean;
  showCategory: boolean;
  excludedToolkitSlugs: readonly string[];
  pinnedIntegration?: React.ReactNode;
  pinnedIntegrationTab?: IntegrationCatalogTab;
  onPluginInstall?: (item: ComposioIntegrationItem) => void;
  onPluginAuthorize?: (item: ComposioIntegrationItem) => void | Promise<void>;
  onPluginDelete?: (item: ComposioIntegrationItem) => void;
  installedItemFilter?: (item: ComposioIntegrationItem) => boolean;
  initialCatalogTab: IntegrationCatalogTab;
}

function normalizeIntegrationCategoryId(categoryId: string): string {
  const normalized = categoryId.trim().toLowerCase();
  return normalized === 'others' ? 'other' : normalized;
}

const INTEGRATION_CATEGORY_MESSAGES: Readonly<Record<string, MessageDescriptor>> = {
  'developer-tools': msg`Dev Tools`,
  'project-management': msg`Productivity`,
  'team-collaboration': msg`Collaboration`,
  'marketing-automation': msg`Marketing`,
  analytics: msg`Analytics`,
  crm: msg`CRM`,
  'ai-agents': msg`AI Agents`,
  'ai-tools': msg`AI Tools`,
  'ai-web-scraping': msg`AI Search`,
  other: msg`Others`,
};

interface IntegrationCategoryDisplayNameFormatter {
  _(descriptor: MessageDescriptor): string;
}

export function getIntegrationCategoryDisplayName(
  category: ComposioIntegrationCategory,
  i18n: IntegrationCategoryDisplayNameFormatter,
): string {
  const descriptor = INTEGRATION_CATEGORY_MESSAGES[
    normalizeIntegrationCategoryId(category.id)
  ];
  return descriptor ? i18n._(descriptor) : category.name;
}

export function useIntegrationSectionController(options: IntegrationSectionControllerOptions) {
  const {
    dataSource, showStatusTabs, showCategory, excludedToolkitSlugs,
    pinnedIntegration, pinnedIntegrationTab, onPluginInstall,
    onPluginAuthorize, onPluginDelete, initialCatalogTab,
    installedItemFilter,
  } = options;
  const { i18n } = useLingui();
  const selectedIntegrationApi = dataSource?.api ?? integrationApi;
  const integrationEventSource = dataSource?.eventSource ?? localModelEventSource;
  const cacheScope = dataSource?.cacheScope ?? appController.user.userId ?? 'anonymous';
  const catalogModel = useMemo(
    () => getIntegrationCatalogModel(cacheScope, selectedIntegrationApi),
    [cacheScope, selectedIntegrationApi],
  );
  const mountStartMsRef = useRef(performance.now());
  const catalogCachedOnMountRef = useRef(catalogModel.hasLoadedFeatured);
  const categoriesCachedOnMountRef = useRef(catalogModel.hasLoadedCategories);
  const firstContentReportedRef = useRef(false);
  const [, setCatalogVersion] = useState(0);
  const [rawSearch, setRawSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [activeCatalogTab, setActiveCatalogTab] = useState<IntegrationCatalogTab>(initialCatalogTab);
  const [selectedCategory, setSelectedCategory] = useState(() => showCategory ? ALL_INTEGRATIONS_CATEGORY_ID : '');
  const [allCatalogError, setAllCatalogError] = useState<unknown | null>(null);
  const [loadingToolkitSlug, setLoadingToolkitSlug] = useState<string | null>(null);
  const [loadingAction, setLoadingAction] = useState<IntegrationLoadingAction>(null);
  const [deleteTarget, setDeleteTarget] = useState<ComposioIntegrationItem | null>(null);
  const [showCatalogTopMask, setShowCatalogTopMask] = useState(false);
  const catalogScrollRef = useRef<HTMLDivElement>(null);
  const categoryTabRefs = useRef(new Map<string, HTMLButtonElement>());
  const categoryFilteringEnabled = showCategory && (!showStatusTabs || activeCatalogTab === 'recommended');
  const allCategoryActive = categoryFilteringEnabled && selectedCategory === ALL_INTEGRATIONS_CATEGORY_ID;
  const showingCompleteCatalog = allCategoryActive && !debouncedSearch;
  const showPinnedIntegration = Boolean(pinnedIntegration) && (
    !showStatusTabs || pinnedIntegrationTab === undefined || pinnedIntegrationTab === activeCatalogTab
  );
  const scrollResetKey = `${activeCatalogTab}\u0000${debouncedSearch}\u0000${selectedCategory}`;
  const refreshCatalogView = useCallback(() => setCatalogVersion(version => version + 1), []);
  const installedTabActive = showStatusTabs && activeCatalogTab === 'installed';
  const searchTooShort = !installedTabActive && debouncedSearch.length > 0 &&
    debouncedSearch.length < MIN_SEARCH_LENGTH;
  const categorySnapshot = selectedCategory && !allCategoryActive
    ? catalogModel.getCategorySnapshot(selectedCategory)
    : undefined;
  const activeSearchSnapshot = catalogModel.activeSearch?.query === debouncedSearch
    ? catalogModel.activeSearch
    : undefined;
  const directorySnapshot = debouncedSearch ? activeSearchSnapshot : categorySnapshot;
  const items = installedTabActive
    ? catalogModel.installedSnapshot
    : showingCompleteCatalog
      ? catalogModel.catalog
      : directorySnapshot?.items ?? catalogModel.featured;
  const firstPageLoading = installedTabActive
    ? catalogModel.installedLoading && items.length === 0
    : showingCompleteCatalog
      ? catalogModel.loading || (!catalogModel.hasLoaded && !allCatalogError)
      : directorySnapshot
        ? directorySnapshot.loading && directorySnapshot.items.length === 0
        : debouncedSearch || selectedCategory
          ? true
          : catalogModel.featuredLoading || (!catalogModel.hasLoadedFeatured && !catalogModel.featuredError);
  const firstPageError = items.length > 0
    ? null
    : installedTabActive
      ? catalogModel.installedError
      : showingCompleteCatalog
        ? allCatalogError
        : directorySnapshot?.error ?? (!debouncedSearch && !selectedCategory ? catalogModel.featuredError : null);
  const hasMore = !installedTabActive && !showingCompleteCatalog && Boolean(directorySnapshot?.nextCursor);
  const isLoadingMore = Boolean(!installedTabActive && directorySnapshot?.loading && directorySnapshot.items.length > 0);
  const loadMoreError = !installedTabActive && directorySnapshot?.items.length ? directorySnapshot.error : null;
  const categories = catalogModel.categories;

  useEffect(() => {
    setActiveCatalogTab(initialCatalogTab);
    setSelectedCategory(initialCatalogTab === 'recommended' && showCategory ? ALL_INTEGRATIONS_CATEGORY_ID : '');
  }, [initialCatalogTab, showCategory]);

  const reloadLoadedPages = useCallback(async (): Promise<void> => {
    try {
      await catalogModel.refreshInstalled();
    } catch (error) {
      console.error('Failed to refresh integrations:', error);
    } finally {
      refreshCatalogView();
    }
  }, [catalogModel, refreshCatalogView]);

  const retryFirstPage = useCallback(() => {
    const request = installedTabActive
      ? catalogModel.refreshInstalled()
      : debouncedSearch
        ? catalogModel.search(debouncedSearch)
        : allCategoryActive
          ? catalogModel.load()
          : selectedCategory
            ? catalogModel.loadCategory(selectedCategory)
            : catalogModel.loadBrowseInitial();
    if (allCategoryActive) setAllCatalogError(null);
    void request.catch(error => {
      console.error('Failed to retry integrations:', error);
      if (allCategoryActive) setAllCatalogError(error);
    }).finally(refreshCatalogView);
  }, [allCategoryActive, catalogModel, debouncedSearch, installedTabActive, refreshCatalogView, selectedCategory]);

  const handleLoadMore = useCallback(() => {
    if (!hasMore || isLoadingMore || installedTabActive) return;
    const request = debouncedSearch ? catalogModel.loadMoreSearch() : catalogModel.loadMoreCategory(selectedCategory);
    void request.catch(error => console.error('Failed to load more integrations:', error)).finally(refreshCatalogView);
  }, [catalogModel, debouncedSearch, hasMore, installedTabActive, isLoadingMore, refreshCatalogView, selectedCategory]);

  useEffect(() => {
    logIntegrationLoadingStage('page_mount', 'mark', {
      catalog_cached: catalogCachedOnMountRef.current,
      categories_cached: categoriesCachedOnMountRef.current,
      show_category: showCategory,
      show_status_tabs: showStatusTabs,
    });
  }, [showCategory, showStatusTabs]);

  useEffect(() => {
    if (catalogScrollRef.current) catalogScrollRef.current.scrollTop = 0;
    setShowCatalogTopMask(false);
  }, [scrollResetKey]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(rawSearch.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [rawSearch]);

  useEffect(() => {
    void catalogModel.loadBrowseInitial()
      .catch(error => console.error('Failed to load integrations:', error))
      .finally(refreshCatalogView);
  }, [catalogModel, refreshCatalogView]);

  useEffect(() => {
    if (!showCategory) return;
    setAllCatalogError(null);
    void catalogModel.load().catch(error => {
      console.error('Failed to load the complete integration catalog:', error);
      setAllCatalogError(error);
    }).finally(refreshCatalogView);
    void catalogModel.loadCategories()
      .catch(error => console.error('Failed to load integration categories:', error))
      .finally(refreshCatalogView);
  }, [catalogModel, refreshCatalogView, showCategory]);

  useEffect(() => {
    if (installedTabActive) return;
    if (searchTooShort) {
      catalogModel.clearSearch();
      return;
    }
    if (debouncedSearch) {
      void catalogModel.search(debouncedSearch)
        .catch(error => console.error('Failed to search integrations:', error))
        .finally(refreshCatalogView);
      return;
    }
    catalogModel.clearSearch();
    if (selectedCategory && selectedCategory !== ALL_INTEGRATIONS_CATEGORY_ID) {
      void catalogModel.loadCategory(selectedCategory)
        .catch(error => console.error('Failed to load integration category:', error))
        .finally(refreshCatalogView);
    }
  }, [catalogModel, debouncedSearch, installedTabActive, refreshCatalogView, searchTooShort, selectedCategory]);

  useEffect(() => {
    const dispose = integrationEventSource.on('integration:changed', () => void reloadLoadedPages());
    return () => dispose();
  }, [integrationEventSource, reloadLoadedPages]);

  useEffect(() => {
    if (!firstPageLoading && items.length > 0) logIntegrationDisplay(showStatusTabs ? activeCatalogTab : 'all');
  }, [activeCatalogTab, firstPageLoading, items.length, showStatusTabs]);

  const handleAdd = useCallback(async (item: ComposioIntegrationItem) => {
    logIntegrationClick('connect', item.toolkitSlug);
    onPluginInstall?.(item);
    await onPluginAuthorize?.(item);
    setLoadingToolkitSlug(item.toolkitSlug);
    setLoadingAction('add');
    try {
      const result = await selectedIntegrationApi.connect({
        toolkitSlug: item.toolkitSlug,
        activationScope: { type: 'global' },
      });
      if (!result.requiresAuthorization) {
        await selectedIntegrationApi.activateAndRefresh(item.toolkitSlug, { type: 'global' });
        await reloadLoadedPages();
        if (showStatusTabs) setActiveCatalogTab('installed');
      }
    } catch (error) {
      appViewModel.showErrorToast(t`Failed to connect connector`, error);
    } finally {
      setLoadingToolkitSlug(null);
      setLoadingAction(null);
    }
  }, [onPluginAuthorize, onPluginInstall, reloadLoadedPages, selectedIntegrationApi, showStatusTabs]);

  const handleDelete = useCallback(async (item: ComposioIntegrationItem) => {
    if (!item.connectedAccountId) return false;
    logIntegrationClick('delete', item.toolkitSlug);
    onPluginDelete?.(item);
    setLoadingToolkitSlug(item.toolkitSlug);
    setLoadingAction('delete');
    try {
      await selectedIntegrationApi.disconnect({
        toolkitSlug: item.toolkitSlug,
        connectedAccountId: item.connectedAccountId,
      });
      await reloadLoadedPages();
      return true;
    } catch (error) {
      appViewModel.showErrorToast(t`Failed to delete connector`, error);
      return false;
    } finally {
      setLoadingToolkitSlug(null);
      setLoadingAction(null);
    }
  }, [onPluginDelete, reloadLoadedPages, selectedIntegrationApi]);

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    if (await handleDelete(deleteTarget)) setDeleteTarget(null);
  }, [deleteTarget, handleDelete]);

  const excludedSet = useMemo(
    () => new Set(excludedToolkitSlugs.map(slug => slug.toLowerCase())),
    [excludedToolkitSlugs],
  );
  const localizedItems = useMemo(
    () => items.map(item => ({ item, description: getPluginDescription(item, i18n) })),
    [i18n, i18n.locale, items],
  );
  const visibleItems = useMemo(() => {
    const normalizedSearch = debouncedSearch.toLocaleLowerCase();
    return localizedItems.filter(({ item }) => {
      if (excludedSet.has(item.toolkitSlug.toLowerCase())) return false;
      if (installedTabActive && installedItemFilter && !installedItemFilter(item)) return false;
      return !(installedTabActive && normalizedSearch &&
        ![item.toolkitSlug, item.displayName, item.description].some(value =>
          value.toLocaleLowerCase().includes(normalizedSearch),
        ));
    });
  }, [debouncedSearch, excludedSet, installedItemFilter, installedTabActive, localizedItems]);
  const overviewGroups = useMemo<IntegrationOverviewGroup[]>(() => {
    if (!allCategoryActive || debouncedSearch) return [];
    const localize = (sourceItems: readonly ComposioIntegrationItem[]) => sourceItems
      .filter(item => !excludedSet.has(item.toolkitSlug.toLowerCase()))
      .map(item => ({ item, description: getPluginDescription(item, i18n) }));
    const catalogItems = localize(catalogModel.catalog);
    const groups: IntegrationOverviewGroup[] = [
      { id: '', label: i18n._(msg`Featured`), items: localize(catalogModel.featured) },
      ...categories.map(category => ({
        id: category.id,
        label: getIntegrationCategoryDisplayName(category, i18n),
        items: catalogItems.filter(({ item }) => item.category
          ? normalizeIntegrationCategoryId(item.category.id) === normalizeIntegrationCategoryId(category.id)
          : false),
      })),
    ];
    return groups.filter(group => group.items.length > 0);
  }, [allCategoryActive, catalogModel.catalog, catalogModel.featured, categories, debouncedSearch, excludedSet, i18n, i18n.locale]);
  const catalogContentState = resolveIntegrationCatalogContentState({
    searchTooShort,
    firstPageLoading,
    firstPageError,
    showOverview: showingCompleteCatalog && overviewGroups.length > 0,
    overviewGroups,
    visibleItems,
    showStatusTabs,
    activeCatalogTab,
    scrollResetKey,
    isLoadingMore,
    loadMoreError,
  });
  const deleteTargetName = deleteTarget ? getPluginDisplayName(deleteTarget) : '';
  const usesVirtualGrid = shouldVirtualizeIntegrationGrid(visibleItems.length);

  useEffect(() => {
    if (firstPageLoading || firstContentReportedRef.current) return;
    firstContentReportedRef.current = true;
    logIntegrationLoadingStage('page_first_content', firstPageError ? 'error' : 'end', {
      active_tab: showStatusTabs ? activeCatalogTab : 'all',
      catalog_cached_on_mount: catalogCachedOnMountRef.current,
      duration_ms: Math.round(performance.now() - mountStartMsRef.current),
      total_count: items.length,
      uses_virtual_grid: usesVirtualGrid,
      visible_count: visibleItems.length,
    });
  }, [activeCatalogTab, firstPageError, firstPageLoading, items.length, showStatusTabs, usesVirtualGrid, visibleItems.length]);

  const handleCatalogTabChange = (tab: IntegrationCatalogTab) => {
    setActiveCatalogTab(tab);
    setSelectedCategory(tab === 'recommended' && showCategory ? ALL_INTEGRATIONS_CATEGORY_ID : '');
  };
  const handleCategorySelect = (categoryId: string, scrollToTab = false) => {
    setSelectedCategory(categoryId);
    if (!scrollToTab) return;
    window.requestAnimationFrame(() => categoryTabRefs.current.get(categoryId)?.scrollIntoView?.({
      behavior: 'smooth', block: 'nearest', inline: 'center',
    }));
  };

  return {
    activeCatalogTab, catalogContentState, catalogScrollRef, categories,
    categoryFilteringEnabled, categoryTabRefs, deleteTarget, deleteTargetName,
    handleAdd, handleCatalogTabChange, handleCategorySelect, handleConfirmDelete,
    handleLoadMore, hasMore, isLoadingMore, loadingAction, loadingToolkitSlug,
    rawSearch, retryFirstPage, selectedCategory, setDeleteTarget, setRawSearch,
    setShowCatalogTopMask, showCatalogTopMask, showPinnedIntegration,
  };
}
