import type {
  ComposioIntegrationCategory,
  ComposioIntegrationItem,
} from '@verdent/shared';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  catalog: [] as ComposioIntegrationItem[],
  popular: [] as ComposioIntegrationItem[],
  featured: [] as ComposioIntegrationItem[],
  installedSnapshot: [] as ComposioIntegrationItem[],
  categories: [] as ComposioIntegrationCategory[],
  catalogLoaded: false,
  featuredLoaded: false,
  installedLoaded: false,
  categoriesLoaded: false,
  featuredLoading: false,
  installedLoading: false,
  featuredError: null as unknown | null,
  installedError: null as unknown | null,
  categorySnapshots: new Map(),
  activeSearch: null as {
    query: string;
    generation: number;
    items: ComposioIntegrationItem[];
    nextCursor?: string;
    loadedCursors: Set<string>;
    loading: boolean;
    error: unknown | null;
    successfulPageCount: number;
  } | null,
  loadCatalog: vi.fn<() => Promise<void>>(),
  loadBrowseInitial: vi.fn<() => Promise<void>>(),
  loadCategories: vi.fn<() => Promise<void>>(),
  refreshCatalog: vi.fn<() => Promise<void>>(),
  refreshInstalled: vi.fn<() => Promise<void>>(),
  loadCategory: vi.fn<(categoryId: string) => Promise<void>>(),
  loadMoreCategory: vi.fn<(categoryId: string) => Promise<void>>(),
  search: vi.fn<(query: string) => Promise<void>>(),
  loadMoreSearch: vi.fn<() => Promise<void>>(),
  clearSearch: vi.fn(),
  getIntegrationCatalogModel: vi.fn(),
  integrationApi: {
    categories: vi.fn(),
    connect: vi.fn(),
    activateAndRefresh: vi.fn(),
    disconnect: vi.fn(),
  },
  ipcEvent: {
    handlers: new Map<string, () => void>(),
    on: vi.fn((event: string, handler: () => void) => {
      mocks.ipcEvent.handlers.set(event, handler);
      return () => mocks.ipcEvent.handlers.delete(event);
    }),
  },
  showErrorToast: vi.fn(),
  appController: {
    user: { userId: 'user-1' as string | null },
  },
}));

function formatMessage(strings: TemplateStringsArray, values: unknown[]): string {
  return strings.reduce(
    (result, part, index) =>
      result + part + (index < values.length ? String(values[index]) : ''),
    '',
  );
}

vi.mock('@lingui/react', () => ({
  useLingui: () => ({
    i18n: {
      locale: 'en',
      _: (descriptor: { id?: string; message?: string }) =>
        descriptor.message ?? descriptor.id ?? '',
    },
  }),
  Trans: ({
    children,
    id,
    message,
  }: {
    children?: React.ReactNode;
    id?: string;
    message?: string;
  }) => <>{children ?? message ?? id ?? ''}</>,
}));

vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@lingui/core/macro', () => ({
  t: (
    message: TemplateStringsArray | { id?: string; message?: string },
    ...values: unknown[]
  ) =>
    Array.isArray(message)
      ? formatMessage(message as unknown as TemplateStringsArray, values)
      : ((message as { id?: string; message?: string }).message ??
        (message as { id?: string; message?: string }).id ??
        ''),
}));

vi.mock('@verdent/design', () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  cn: (...parts: Array<string | false | null | undefined>) =>
    parts.filter(Boolean).join(' '),
}));

vi.mock('@verdent/design/v2', () => ({
  Button: ({
    children,
    onPress,
    isDisabled,
  }: {
    children: React.ReactNode;
    onPress?: () => void;
    isDisabled?: boolean;
  }) => (
    <button type='button' disabled={isDisabled} onClick={onPress}>
      {children}
    </button>
  ),
  IconButton: ({
    icon,
    tooltip,
    onPress,
    isDisabled,
    as,
    className,
  }: {
    icon: React.ReactNode;
    tooltip?: string;
    onPress?: () => void;
    isDisabled?: boolean;
    as?: string;
    className?: string;
  }) =>
    as === 'span' ? (
      <span className={className}>{icon}</span>
    ) : (
      <button
        type='button'
        aria-label={tooltip}
        disabled={isDisabled}
        onClick={onPress}
        className={className}
      >
        {icon}
      </button>
    ),
  Input: ({
    value,
    onValueChange,
    placeholder,
  }: {
    value: string;
    onValueChange: (value: string) => void;
    placeholder: string;
  }) => (
    <input
      aria-label={placeholder}
      value={value}
      onChange={event => onValueChange(event.target.value)}
    />
  ),
}));

vi.mock('@verdent/design/icons', () => ({
  ArrowRightIcon: () => <span data-testid='arrow-right-icon' />,
  CheckIcon: () => <span data-testid='added-icon' />,
  DeleteIcon: () => <span data-testid='delete-icon' />,
  SearchIcon: () => <span data-testid='search-icon' />,
}));

vi.mock('lucide-react', () => ({
  Loader2: () => <span data-testid='loader' />,
}));

vi.mock('../../models/AppController', () => ({
  appController: mocks.appController,
}));

vi.mock('../../models/IntegrationCatalogModel', () => ({
  getIntegrationCatalogModel: (...args: unknown[]) => {
    mocks.getIntegrationCatalogModel(...args);
    return {
    get hasLoaded() {
      return mocks.catalogLoaded;
    },
    get hasLoadedCategories() {
      return mocks.categoriesLoaded;
    },
    get hasLoadedFeatured() {
      return mocks.featuredLoaded;
    },
    get hasLoadedInstalled() {
      return mocks.installedLoaded;
    },
    get catalog() {
      return mocks.catalog;
    },
    get popular() {
      return mocks.popular;
    },
    get categories() {
      return mocks.categories;
    },
    get featured() {
      return mocks.featured;
    },
    get installedSnapshot() {
      return mocks.installedSnapshot;
    },
    get featuredLoading() {
      return mocks.featuredLoading;
    },
    get installedLoading() {
      return mocks.installedLoading;
    },
    get featuredError() {
      return mocks.featuredError;
    },
    get installedError() {
      return mocks.installedError;
    },
    get activeSearch() {
      return mocks.activeSearch;
    },
    getCategorySnapshot: (categoryId: string) =>
      mocks.categorySnapshots.get(categoryId),
    load: mocks.loadCatalog,
    loadBrowseInitial: mocks.loadBrowseInitial,
    loadCategories: mocks.loadCategories,
    refresh: mocks.refreshCatalog,
    refreshInstalled: mocks.refreshInstalled,
    loadCategory: mocks.loadCategory,
    loadMoreCategory: mocks.loadMoreCategory,
    search: mocks.search,
    loadMoreSearch: mocks.loadMoreSearch,
      clearSearch: mocks.clearSearch,
    };
  },
}));

vi.mock('../../services/IPCService', () => ({
  ipcEvent: mocks.ipcEvent,
}));

vi.mock('../AppViewModel', () => ({
  appViewModel: {
    showErrorToast: mocks.showErrorToast,
  },
}));

vi.mock('../Sidebar/CatalogTabs', () => ({
  CatalogTabs: ({
    tabs,
    active,
    onChange,
    labels,
  }: {
    tabs: readonly string[];
    active: string;
    onChange: (tab: 'installed' | 'recommended') => void;
    labels: Record<string, React.ReactNode>;
  }) => (
    <div>
      {tabs.map(tab => (
        <button
          key={tab}
          type='button'
          aria-pressed={active === tab}
          onClick={() => onChange(tab as 'installed' | 'recommended')}
        >
          {labels[tab]}
        </button>
      ))}
    </div>
  ),
}));

vi.mock('../ThemeContext', () => ({
  useTheme: () => ({ theme: 'light' as const }),
}));

vi.mock('./ConfirmDialog', () => ({
  ConfirmDialog: ({
    isOpen,
    confirmLabel,
    onConfirm,
  }: {
    isOpen: boolean;
    confirmLabel: string;
    onConfirm: () => void | Promise<void>;
  }) =>
    isOpen ? (
      <button type='button' onClick={() => void onConfirm()}>
        {confirmLabel}
      </button>
    ) : null,
}));

vi.mock('./HorizontalFadeScroll', () => ({
  HorizontalFadeScroll: ({
    children,
    ...props
  }: React.HTMLAttributes<HTMLDivElement>) => <div {...props}>{children}</div>,
}));

vi.mock('./pluginConstants', () => ({
  integrationApi: mocks.integrationApi,
  getPluginDisplayName: (item: { displayName?: string; toolkitSlug?: string }) =>
    item.displayName ?? item.toolkitSlug ?? '',
  getPluginIcon: (item: { logo?: string }) => item.logo ?? '',
}));

vi.mock('./pluginDescriptionI18n', () => ({
  getPluginDescription: (item: { description: string }) => item.description,
}));

vi.mock('./logIntegration', () => ({
  logIntegrationClick: vi.fn(),
  logIntegrationDisplay: vi.fn(),
  logIntegrationLoadingStage: vi.fn(),
}));

import { IntegrationSection } from './IntegrationSection';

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
    authStatus: 'not_connected',
    enabled: false,
    available: false,
    toolCount: 1,
    ...overrides,
  };
}

async function flushUpdates(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function clickButton(container: HTMLElement, label: string): void {
  const button = Array.from(container.querySelectorAll('button')).find(
    candidate =>
      candidate.textContent?.trim() === label ||
      candidate.getAttribute('aria-label') === label,
  );
  if (!button) throw new Error(`Button "${label}" was not found`);
  button.click();
}

function renderedToolkitSlugs(container: HTMLElement): string[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>('[data-testid^="integration-card-"]'),
  ).map(element =>
    element.dataset.testid?.replace('integration-card-', '') ?? '',
  );
}

function setScrollMetrics(
  element: HTMLElement,
  input: { scrollHeight: number; clientHeight: number; scrollTop: number },
): void {
  Object.defineProperties(element, {
    scrollHeight: { configurable: true, value: input.scrollHeight },
    clientHeight: { configurable: true, value: input.clientHeight },
    scrollTop: { configurable: true, writable: true, value: input.scrollTop },
  });
}

async function enterSearch(input: HTMLInputElement, value: string): Promise<void> {
  const valueSetter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )?.set;
  await act(async () => {
    valueSetter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => {
    vi.advanceTimersByTime(251);
  });
  await flushUpdates();
}

describe('IntegrationSection popular catalog flow', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.appController.user.userId = 'user-1';
    mocks.catalog = [];
    mocks.popular = [];
    mocks.featured = [];
    mocks.installedSnapshot = [];
    mocks.categories = [];
    mocks.catalogLoaded = false;
    mocks.featuredLoaded = false;
    mocks.installedLoaded = false;
    mocks.categoriesLoaded = false;
    mocks.featuredLoading = false;
    mocks.installedLoading = false;
    mocks.featuredError = null;
    mocks.installedError = null;
    mocks.categorySnapshots = new Map();
    mocks.activeSearch = null;
    mocks.loadCatalog.mockImplementation(async () => {
      mocks.catalogLoaded = true;
    });
    mocks.loadBrowseInitial.mockImplementation(async () => {
      if (mocks.featured.length === 0) mocks.featured = [...mocks.popular];
      if (mocks.installedSnapshot.length === 0) {
        mocks.installedSnapshot = mocks.catalog.filter(item => item.enabled);
      }
      mocks.featuredLoaded = true;
      mocks.installedLoaded = true;
    });
    mocks.loadCategories.mockImplementation(async () => {
      mocks.categoriesLoaded = true;
    });
    mocks.refreshCatalog.mockResolvedValue(undefined);
    mocks.refreshInstalled.mockResolvedValue(undefined);
    mocks.loadCategory.mockImplementation(async categoryId => {
      const items = mocks.catalog.filter(
        item => item.category?.id === categoryId,
      );
      mocks.categorySnapshots.set(categoryId, {
        items,
        loadedCursors: new Set(),
        loading: false,
        error: null,
        successfulPageCount: 1,
      });
    });
    mocks.loadMoreCategory.mockResolvedValue(undefined);
    mocks.search.mockImplementation(async query => {
      const normalized = query.toLowerCase();
      mocks.activeSearch = {
        query,
        generation: 1,
        items: mocks.catalog.filter(item =>
          [item.toolkitSlug, item.displayName, item.description].some(value =>
            value.toLowerCase().includes(normalized),
          ),
        ),
        loadedCursors: new Set(),
        loading: false,
        error: null,
        successfulPageCount: 1,
      };
    });
    mocks.loadMoreSearch.mockResolvedValue(undefined);
    mocks.integrationApi.categories.mockResolvedValue([]);
    mocks.integrationApi.activateAndRefresh.mockResolvedValue(undefined);
    mocks.integrationApi.connect.mockResolvedValue({
      requiresAuthorization: true,
      redirectUrl: 'https://connect.example.test',
      attemptId: 'attempt-1',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    mocks.integrationApi.disconnect.mockResolvedValue({
      toolkitSlug: 'github',
      connectedAccountId: 'ca_github',
      disconnected: true,
    });
    mocks.ipcEvent.handlers.clear();
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.useRealTimers();
  });

  it('renders the complete popular list in backend order', async () => {
    const github = integration('github');
    const slack = integration('slack');
    mocks.catalog = [slack, integration('notion'), github];
    mocks.popular = [github, slack];
    mocks.featured = [github, slack];

    await act(async () => root.render(<IntegrationSection />));
    await flushUpdates();

    expect(renderedToolkitSlugs(container)).toEqual(['github', 'slack']);
    expect(mocks.loadBrowseInitial).toHaveBeenCalledTimes(1);
    expect(mocks.loadCatalog).not.toHaveBeenCalled();
  });

  it('switches tabs locally without refetching catalog data', async () => {
    const installed = integration('installed', {
      enabled: true,
      authStatus: 'connected',
      connectedAccountId: 'ca_installed',
    });
    const popular = integration('popular');
    mocks.catalog = [installed, popular];
    mocks.popular = [popular];
    mocks.featured = [popular];
    mocks.installedSnapshot = [installed];

    await act(async () =>
      root.render(<IntegrationSection showStatusTabs showSearch />),
    );
    await flushUpdates();

    const recommendedButton = Array.from(
      container.querySelectorAll('button'),
    ).find(button => button.textContent?.trim() === 'Recommended');
    expect(recommendedButton?.getAttribute('aria-pressed')).toBe('true');
    expect(renderedToolkitSlugs(container)).toEqual(['popular']);

    await act(async () => clickButton(container, 'Connected'));
    await flushUpdates();

    expect(renderedToolkitSlugs(container)).toEqual(['installed']);
    expect(mocks.loadBrowseInitial).toHaveBeenCalledTimes(1);
    expect(mocks.refreshCatalog).not.toHaveBeenCalled();
  });

  it('searches Recommended through the server-backed model', async () => {
    vi.useFakeTimers();
    const popular = integration('github');
    const nonPopular = integration('linear', { displayName: 'Linear Issues' });
    mocks.catalog = [popular, nonPopular];
    mocks.popular = [popular];
    mocks.featured = [popular];

    await act(async () =>
      root.render(<IntegrationSection showStatusTabs showSearch />),
    );
    await flushUpdates();
    await act(async () => clickButton(container, 'Recommended'));

    const search = container.querySelector<HTMLInputElement>(
      'input[aria-label="Search connectors"]',
    );
    if (!search) throw new Error('Search input was not found');
    await enterSearch(search, 'linear');

    expect(renderedToolkitSlugs(container)).toEqual(['linear']);
    expect(mocks.search).toHaveBeenCalledWith('linear');
    expect(mocks.loadCatalog).not.toHaveBeenCalled();
    expect(mocks.refreshCatalog).not.toHaveBeenCalled();
  });

  it('prompts without searching until the query has at least three characters', async () => {
    vi.useFakeTimers();
    const github = integration('github');
    mocks.catalog = [github];
    mocks.popular = [github];
    mocks.featured = [github];

    await act(async () =>
      root.render(<IntegrationSection showStatusTabs showSearch />),
    );
    await flushUpdates();

    const search = container.querySelector<HTMLInputElement>(
      'input[aria-label="Search connectors"]',
    );
    if (!search) throw new Error('Search input was not found');
    await enterSearch(search, 'g');

    expect(container.textContent).toContain('Please enter at least 3 characters');
    expect(mocks.search).not.toHaveBeenCalled();

    await enterSearch(search, 'go');

    expect(container.textContent).toContain('Please enter at least 3 characters');
    expect(mocks.search).not.toHaveBeenCalled();

    await enterSearch(search, 'git');

    expect(container.textContent).not.toContain('Please enter at least 3 characters');
    expect(mocks.search).toHaveBeenCalledWith('git');
  });

  it('keeps Connected search restricted to installed plugins', async () => {
    vi.useFakeTimers();
    const installed = integration('installed-linear', {
      displayName: 'Linear Installed',
      enabled: true,
      authStatus: 'connected',
    });
    const uninstalled = integration('uninstalled-linear', {
      displayName: 'Linear Uninstalled',
    });
    mocks.catalog = [installed, uninstalled];
    mocks.popular = [uninstalled];
    mocks.featured = [uninstalled];
    mocks.installedSnapshot = [installed];

    await act(async () =>
      root.render(<IntegrationSection showStatusTabs showSearch />),
    );
    await flushUpdates();
    await act(async () => clickButton(container, 'Connected'));
    await flushUpdates();

    const search = container.querySelector<HTMLInputElement>(
      'input[aria-label="Search connectors"]',
    );
    if (!search) throw new Error('Search input was not found');
    await enterSearch(search, 'linear');

    expect(renderedToolkitSlugs(container)).toEqual(['installed-linear']);
  });

  it('reuses the shared cached catalog and categories after remounting', async () => {
    const github = integration('github');
    mocks.catalog = [github];
    mocks.popular = [github];
    mocks.featured = [github];
    mocks.categories = [{ id: 'developer-tools', name: 'Developer Tools' }];

    await act(async () => root.render(<IntegrationSection showCategory />));
    await flushUpdates();
    await act(async () => root.render(null));
    await act(async () => root.render(<IntegrationSection showCategory />));
    await flushUpdates();

    expect(renderedToolkitSlugs(container)).toEqual(['github']);
    expect(mocks.loadCatalog).toHaveBeenCalledTimes(2);
    expect(mocks.loadBrowseInitial).toHaveBeenCalledTimes(2);
    expect(mocks.loadCategories).toHaveBeenCalledTimes(2);
    expect(mocks.refreshCatalog).not.toHaveBeenCalled();
  });

  it('refreshes only after an integration change event', async () => {
    const github = integration('github');
    const slack = integration('slack');
    mocks.catalog = [github];
    mocks.popular = [github];
    mocks.featured = [github];
    mocks.refreshInstalled.mockImplementation(async () => {
      mocks.featured = [slack, github];
    });

    await act(async () => root.render(<IntegrationSection />));
    await flushUpdates();

    await act(async () => {
      mocks.ipcEvent.handlers.get('integration:changed')?.();
    });
    await flushUpdates();

    expect(renderedToolkitSlugs(container)).toEqual(['slack', 'github']);
    expect(mocks.refreshInstalled).toHaveBeenCalledTimes(1);
  });

  it('renders All before Featured and the localized category labels', async () => {
    vi.useFakeTimers();
    const categories = [
      { id: 'developer-tools', name: 'Developer Tools' },
      { id: 'project-management', name: 'Project Management' },
      { id: 'team-collaboration', name: 'Team Collaboration' },
      { id: 'marketing-automation', name: 'Marketing Automation' },
      { id: 'analytics', name: 'Analytics' },
      { id: 'crm', name: 'CRM' },
      { id: 'ai-agents', name: 'AI Agents' },
      { id: 'ai-tools', name: 'AI Tools' },
      { id: 'ai-web-scraping', name: 'AI Web Scraping' },
      { id: 'other', name: 'Others' },
    ];
    const popular = integration('popular', {
      displayName: 'Shared Builder',
      category: categories[0],
    });
    const productivity = integration('productivity', {
      displayName: 'Shared Productivity',
      category: categories[1],
    });
    const installed = integration('installed', {
      enabled: true,
      authStatus: 'connected',
      category: categories[4],
    });
    mocks.catalog = [productivity, popular, installed];
    mocks.popular = [popular];
    mocks.featured = [popular];
    mocks.installedSnapshot = [installed];
    mocks.categories = categories;

    await act(async () =>
      root.render(
        <IntegrationSection showStatusTabs showSearch showCategory />,
      ),
    );
    await flushUpdates();

    const categoryNavigation = container.querySelector(
      '[data-testid="integration-category-navigation"]',
    );
    const scrollableCategories = container.querySelector(
      '[data-testid="integration-category-scroll"]',
    );
    expect(categoryNavigation).not.toBeNull();
    expect(scrollableCategories).not.toBeNull();
    expect(
      categoryNavigation?.querySelector('[data-testid="integration-category-divider"]'),
    ).not.toBeNull();
    expect(categoryNavigation?.querySelectorAll('button')).toHaveLength(12);
    expect(
      categoryNavigation?.querySelector('button')?.textContent?.trim(),
    ).toBe('All');
    expect(scrollableCategories?.querySelectorAll('button')).toHaveLength(11);
    expect(scrollableCategories?.textContent).not.toContain('All');
    expect(categoryNavigation?.textContent).toContain('All');
    expect(categoryNavigation?.textContent).toContain('Featured');
    expect(categoryNavigation?.textContent).toContain('Dev Tools');
    expect(categoryNavigation?.textContent).toContain('Productivity');
    expect(categoryNavigation?.textContent).toContain('Collaboration');
    expect(categoryNavigation?.textContent).toContain('Marketing');
    expect(categoryNavigation?.textContent).toContain('Analytics');
    expect(categoryNavigation?.textContent).toContain('AI Search');
    expect(categoryNavigation?.textContent).not.toContain('Developer Tools');
    expect(categoryNavigation?.textContent).not.toContain('Project Management');
    expect(categoryNavigation?.textContent).not.toContain('Team Collaboration');
    expect(categoryNavigation?.textContent).not.toContain('Marketing Automation');
    expect(renderedToolkitSlugs(container)).toEqual([
      'popular',
      'popular',
      'productivity',
      'installed',
    ]);

    await act(async () => clickButton(container, 'Productivity'));
    await flushUpdates();
    expect(renderedToolkitSlugs(container)).toEqual(['productivity']);
    expect(mocks.loadCategory).toHaveBeenCalledWith('project-management');

    const search = container.querySelector<HTMLInputElement>(
      'input[aria-label="Search connectors"]',
    );
    if (!search) throw new Error('Search input was not found');
    await enterSearch(search, 'shared');

    const productivityButton = Array.from(
      categoryNavigation?.querySelectorAll('button') ?? [],
    ).find(button => button.textContent?.trim() === 'Productivity');
    expect(productivityButton?.getAttribute('aria-pressed')).toBe('true');
    expect(renderedToolkitSlugs(container)).toEqual(['productivity', 'popular']);
    expect(mocks.search).toHaveBeenCalledWith('shared');
    await enterSearch(search, '');

    const categoryFeaturedButton = Array.from(
      categoryNavigation?.querySelectorAll('button') ?? [],
    ).find(button => button.textContent?.trim() === 'Featured');
    await act(async () => categoryFeaturedButton?.click());
    await flushUpdates();
    expect(renderedToolkitSlugs(container)).toEqual(['popular']);
    expect(mocks.loadCatalog).toHaveBeenCalledTimes(1);
    expect(mocks.loadBrowseInitial).toHaveBeenCalledTimes(1);
    expect(mocks.loadCategories).toHaveBeenCalledTimes(1);
    expect(mocks.refreshCatalog).not.toHaveBeenCalled();
  });

  it('shows six plugins per All group and opens the matching category from View more', async () => {
    const category = { id: 'developer-tools', name: 'Developer Tools' };
    const categoryItems = Array.from({ length: 8 }, (_, index) =>
      integration(`builder-${index}`, { category }),
    );
    mocks.catalog = categoryItems;
    mocks.categories = [category];

    await act(async () => root.render(<IntegrationSection showCategory />));
    await flushUpdates();

    expect(renderedToolkitSlugs(container)).toEqual(
      categoryItems.slice(0, 6).map(item => item.toolkitSlug),
    );
    expect(container.textContent).toContain('Show 2 more connectors');
    expect(container.querySelector('[data-testid="arrow-right-icon"]')).not.toBeNull();

    const viewMoreButton = Array.from(
      container.querySelectorAll('button'),
    ).find(button => button.textContent?.includes('Show 2 more connectors'));
    if (!viewMoreButton) throw new Error('View more button was not found');
    await act(async () => viewMoreButton.click());
    await flushUpdates();

    expect(mocks.loadCategory).toHaveBeenCalledWith('developer-tools');
    expect(renderedToolkitSlugs(container)).toEqual(
      categoryItems.map(item => item.toolkitSlug),
    );
    const devToolsButton = Array.from(
      container.querySelectorAll('button'),
    ).find(button => button.textContent?.trim() === 'Dev Tools');
    expect(devToolsButton?.getAttribute('aria-pressed')).toBe('true');
  });

  it('activates and refreshes a no-auth integration after Connect', async () => {
    const github = integration('github');
    const onPluginInstall = vi.fn();
    const onPluginAuthorize = vi.fn();
    mocks.catalog = [github];
    mocks.popular = [github];
    mocks.featured = [github];
    mocks.integrationApi.connect.mockResolvedValue({
      requiresAuthorization: false,
      connectedAccountId: 'ca_github',
    });

    await act(async () =>
      root.render(
        <IntegrationSection
          onPluginInstall={onPluginInstall}
          onPluginAuthorize={onPluginAuthorize}
        />,
      ),
    );
    await flushUpdates();
    await act(async () => clickButton(container, 'Connect'));
    await flushUpdates();

    expect(onPluginInstall).toHaveBeenCalledWith(github);
    expect(onPluginAuthorize).toHaveBeenCalledWith(github);
    expect(mocks.integrationApi.connect).toHaveBeenCalledWith({
      toolkitSlug: 'github',
      activationScope: { type: 'global' },
    });
    expect(mocks.integrationApi.activateAndRefresh).toHaveBeenCalledWith(
      'github',
      { type: 'global' },
    );
    expect(mocks.refreshInstalled).toHaveBeenCalledTimes(1);
  });

  it('uses the injected Cloud API, event source, and catalog cache', async () => {
    const github = integration('github');
    const googleCalendar = integration('googlecalendar', {
      enabled: true,
      available: true,
      authStatus: 'connected',
      connectedAccountId: 'ca_calendar',
    });
    mocks.catalog = [github, googleCalendar];
    mocks.popular = [github, googleCalendar];
    mocks.featured = [github, googleCalendar];
    const cloudApi = {
      getCachedCatalog: vi.fn(),
      listInstalled: vi.fn(),
      listPopular: vi.fn(),
      listPopularToolkitSlugs: vi.fn(),
      list: vi.fn(),
      categories: vi.fn(),
      authorize: vi.fn(),
      connect: vi.fn().mockResolvedValue({
        requiresAuthorization: false,
        connectedAccountId: 'ca_github',
      }),
      disconnect: vi.fn().mockResolvedValue({
        toolkitSlug: 'googlecalendar',
        connectedAccountId: 'ca_calendar',
        disconnected: true,
      }),
      activateAndRefresh: vi.fn().mockResolvedValue(undefined),
    };
    const cloudEventSource = {
      on: vi.fn(() => vi.fn()),
    };

    await act(async () =>
      root.render(
        <IntegrationSection
          dataSource={{
            api: cloudApi,
            cacheScope: 'user-1:cloud',
            eventSource: cloudEventSource,
          }}
        />,
      ),
    );
    await flushUpdates();
    await act(async () => clickButton(container, 'Connect'));
    await flushUpdates();

    expect(mocks.getIntegrationCatalogModel).toHaveBeenCalledWith(
      'user-1:cloud',
      cloudApi,
    );
    expect(cloudEventSource.on).toHaveBeenCalledWith(
      'integration:changed',
      expect.any(Function),
    );
    expect(cloudApi.connect).toHaveBeenCalledWith({
      toolkitSlug: 'github',
      activationScope: { type: 'global' },
    });
    expect(cloudApi.activateAndRefresh).toHaveBeenCalledWith(
      'github',
      { type: 'global' },
    );
    await act(async () => clickButton(container, 'Delete'));
    const confirmDelete = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Delete',
    );
    if (!confirmDelete) throw new Error('Delete confirmation was not rendered');
    await act(async () => confirmDelete.click());
    await flushUpdates();

    expect(cloudApi.disconnect).toHaveBeenCalledWith({
      toolkitSlug: 'googlecalendar',
      connectedAccountId: 'ca_calendar',
    });
    expect(mocks.integrationApi.connect).not.toHaveBeenCalled();
    expect(mocks.integrationApi.disconnect).not.toHaveBeenCalled();
  });

  it('leaves OAuth-required integration activation to the callback', async () => {
    const github = integration('github');
    const onPluginInstall = vi.fn();
    const onPluginAuthorize = vi.fn();
    mocks.catalog = [github];
    mocks.popular = [github];
    mocks.featured = [github];

    await act(async () =>
      root.render(
        <IntegrationSection
          onPluginInstall={onPluginInstall}
          onPluginAuthorize={onPluginAuthorize}
        />,
      ),
    );
    await flushUpdates();
    await act(async () => clickButton(container, 'Connect'));
    await flushUpdates();

    expect(onPluginInstall).toHaveBeenCalledWith(github);
    expect(onPluginAuthorize).toHaveBeenCalledWith(github);
    expect(mocks.integrationApi.connect).toHaveBeenCalledWith({
      toolkitSlug: 'github',
      activationScope: { type: 'global' },
    });
    expect(mocks.integrationApi.activateAndRefresh).not.toHaveBeenCalled();
    expect(mocks.refreshCatalog).not.toHaveBeenCalled();
  });

  it('virtualizes a large popular result in the section scroll container', async () => {
    const popular = Array.from({ length: 100 }, (_, index) =>
      integration(`popular-${index}`),
    );
    mocks.catalog = popular;
    mocks.popular = popular;
    mocks.featured = popular;

    await act(async () => root.render(<IntegrationSection />));
    await flushUpdates();

    const outerScroll = container.querySelector(
      '[data-testid="integration-section-scroll"]',
    );
    const virtualGrid = container.querySelector(
      '[data-testid="integration-virtual-grid"]',
    );
    expect(virtualGrid).not.toBeNull();
    expect(outerScroll?.classList.contains('overflow-y-auto')).toBe(true);
    expect(virtualGrid?.classList.contains('overflow-y-auto')).toBe(false);
  });

  it('loads the next Category page from the non-virtual outer scroll', async () => {
    const category = { id: 'project-management', name: 'Project Management' };
    const items = Array.from({ length: 50 }, (_, index) =>
      integration(`project-${index}`, { category }),
    );
    mocks.categories = [category];
    mocks.catalog = items;
    mocks.featured = [integration('featured')];
    mocks.loadCategory.mockImplementation(async categoryId => {
      mocks.categorySnapshots.set(categoryId, {
        items,
        nextCursor: 'page-2',
        loadedCursors: new Set(),
        loading: false,
        error: null,
        successfulPageCount: 1,
      });
    });

    await act(async () =>
      root.render(<IntegrationSection showCategory />),
    );
    await flushUpdates();
    await act(async () => clickButton(container, 'Productivity'));
    await flushUpdates();

    const outerScroll = container.querySelector<HTMLElement>(
      '[data-testid="integration-section-scroll"]',
    );
    if (!outerScroll) throw new Error('Outer integration scroll was not found');
    setScrollMetrics(outerScroll, {
      scrollHeight: 1200,
      clientHeight: 600,
      scrollTop: 500,
    });
    await act(async () => {
      outerScroll.dispatchEvent(new Event('scroll', { bubbles: true }));
    });
    await flushUpdates();

    expect(mocks.loadMoreCategory).toHaveBeenCalledWith('project-management');
  });

  it('loads the next Search page when searching from All', async () => {
    vi.useFakeTimers();
    const searchItems = Array.from({ length: 50 }, (_, index) =>
      integration(`search-${index}`, { displayName: `Shared ${index}` }),
    );
    mocks.catalog = searchItems;
    mocks.featured = [searchItems[0]];
    mocks.search.mockImplementation(async query => {
      mocks.activeSearch = {
        query,
        generation: 1,
        items: searchItems,
        nextCursor: 'page-2',
        loadedCursors: new Set(),
        loading: false,
        error: null,
        successfulPageCount: 1,
      };
    });

    await act(async () =>
      root.render(<IntegrationSection showSearch showCategory />),
    );
    await flushUpdates();

    const search = container.querySelector<HTMLInputElement>(
      'input[aria-label="Search connectors"]',
    );
    if (!search) throw new Error('Search input was not found');
    await enterSearch(search, 'shared');

    const outerScroll = container.querySelector<HTMLElement>(
      '[data-testid="integration-section-scroll"]',
    );
    if (!outerScroll) throw new Error('Outer integration scroll was not found');
    setScrollMetrics(outerScroll, {
      scrollHeight: 1200,
      clientHeight: 600,
      scrollTop: 500,
    });
    await act(async () => {
      outerScroll.dispatchEvent(new Event('scroll', { bubbles: true }));
    });
    await flushUpdates();

    expect(mocks.loadMoreSearch).toHaveBeenCalledTimes(1);
    expect(mocks.loadMoreCategory).not.toHaveBeenCalled();
  });

  it('loads the next Category page from the outer scroll for a virtual grid', async () => {
    const category = { id: 'project-management', name: 'Project Management' };
    const items = Array.from({ length: 80 }, (_, index) =>
      integration(`project-${index}`, { category }),
    );
    mocks.categories = [category];
    mocks.catalog = items;
    mocks.featured = [integration('featured')];
    mocks.loadCategory.mockImplementation(async categoryId => {
      mocks.categorySnapshots.set(categoryId, {
        items,
        nextCursor: 'page-2',
        loadedCursors: new Set(),
        loading: false,
        error: null,
        successfulPageCount: 1,
      });
    });

    await act(async () =>
      root.render(<IntegrationSection showCategory />),
    );
    await flushUpdates();
    await act(async () => clickButton(container, 'Productivity'));
    await flushUpdates();

    const outerScroll = container.querySelector<HTMLElement>(
      '[data-testid="integration-section-scroll"]',
    );
    if (!outerScroll) throw new Error('Outer integration scroll was not found');
    setScrollMetrics(outerScroll, {
      scrollHeight: 4000,
      clientHeight: 704,
      scrollTop: 3200,
    });
    await act(async () => {
      outerScroll.dispatchEvent(new Event('scroll', { bubbles: true }));
    });
    await flushUpdates();

    expect(mocks.loadMoreCategory).toHaveBeenCalledWith('project-management');
  });

});
