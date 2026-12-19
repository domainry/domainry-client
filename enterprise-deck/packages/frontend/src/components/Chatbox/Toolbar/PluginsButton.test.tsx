import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ManagerPluginsModel } from '../../../models/ManagerPluginsModel';
import type { ChatboxController } from '../ChatboxController';

const mocks = vi.hoisted(() => {
  const load = vi.fn();
  const refresh = vi.fn();
  return {
    connect: vi.fn(),
    activateAndRefresh: vi.fn(),
    load,
    refresh,
    showErrorToast: vi.fn(),
    openIntegration: vi.fn(),
    requestConfigure: vi.fn(),
    managerPluginSessionIds: [] as string[],
    vm: {
      connect: vi.fn((toolkitSlug: string) => mocks.connect(toolkitSlug)),
      activateAndRefresh: vi.fn((toolkitSlug: string) =>
        mocks.activateAndRefresh(toolkitSlug),
      ),
      load,
      refresh,
      loading: false,
      enabledPlugins: [],
      plugins: [],
    },
  };
});

vi.mock('@lingui/react', () => ({ useLingui: () => undefined }));
vi.mock('@verdent/design/icons', () => ({
  ConnectorsIcon: () => <span data-testid='connectors-icon' />,
}));
vi.mock('@verdent/design/v2', () => ({
  cn: (...values: unknown[]) => values.filter(Boolean).join(' '),
  Popover: ({
    children,
    onOpenChange,
  }: {
    children: React.ReactNode;
    onOpenChange?: (open: boolean) => void;
  }) => (
    <div
      onClickCapture={event => {
        const target = event.target as HTMLElement;
        if (target.closest('button[aria-label="Connectors"]')) onOpenChange?.(true);
      }}
    >
      {children}
    </div>
  ),
  PopoverContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  PopoverTrigger: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('../../../models/AppController', () => ({
  appController: {
    managerSession: {
      session: { id: 'stale-manager' },
      requestConfigure: mocks.requestConfigure,
    },
    router: { openIntegration: mocks.openIntegration },
  },
}));
vi.mock('../../../models/ManagerPluginsModel', () => ({
  getManagerPluginsModel: (managerSessionId: string) => {
    mocks.managerPluginSessionIds.push(managerSessionId);
    return mocks.vm;
  },
  getProjectPluginsModel: () => mocks.vm,
}));
vi.mock('../../../services/IPCService', () => ({
  ipcEvent: { on: () => vi.fn() },
}));
vi.mock('../../AppViewModel', () => ({
  appViewModel: { showErrorToast: mocks.showErrorToast },
}));
vi.mock('../../SettingsPage/pluginConstants', () => ({
  getPluginDisplayName: () => 'Weather',
  getPluginIcon: () => '/weather.svg',
}));
vi.mock('../../ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));
vi.mock('./PluginsPopover', () => ({
  PluginsPopover: ({
    vm,
    connectingToolkitSlugs,
    onConnect,
    onAddClick,
    onManageClick,
    loadingMessage,
  }: {
    vm: { loading: boolean };
    connectingToolkitSlugs: ReadonlySet<string>;
    onConnect: (toolkitSlug: string) => void;
    onAddClick?: () => void;
    onManageClick: () => void;
    loadingMessage?: React.ReactNode;
  }) => (
    <>
      {vm.loading ? (
        loadingMessage
      ) : (
        <>
          <button
            type='button'
            disabled={connectingToolkitSlugs.has('weather')}
            onClick={() => onConnect('weather')}
          >
            Connect Weather
          </button>
          <button
            type='button'
            disabled={connectingToolkitSlugs.has('news')}
            onClick={() => onConnect('news')}
          >
            Connect News
          </button>
          <button type='button' onClick={onManageClick}>
            Manage Connectors
          </button>
          {onAddClick ? (
            <button type='button' onClick={onAddClick}>
              Add Connectors
            </button>
          ) : null}
        </>
      )}
    </>
  ),
}));

import { PluginsButton } from './PluginsButton';

const projectTransport = { file: {}, integration: {} };
const projectEventSource = { on: vi.fn(() => vi.fn()) };
const controller = {
  managerMode: false,
  projectId: 42,
  projectSource: 'cloud',
  projectTransport,
  projectEventSource,
} as unknown as ChatboxController;

async function flushUpdates(): Promise<void> {
  await act(async () => {
    for (let index = 0; index < 5; index += 1) await Promise.resolve();
  });
}

function clickButton(container: HTMLElement, label: string): void {
  const button = Array.from(container.querySelectorAll('button')).find(
    candidate => candidate.textContent?.trim() === label,
  );
  if (!button) throw new Error(`Button "${label}" was not found`);
  button.click();
}

describe('PluginsButton', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.managerPluginSessionIds.length = 0;
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    mocks.load.mockResolvedValue(undefined);
    mocks.refresh.mockResolvedValue(undefined);
    mocks.vm.loading = false;
    mocks.connect.mockResolvedValue({
      requiresAuthorization: false,
      connectedAccountId: 'ca_weather',
    });
    mocks.activateAndRefresh.mockResolvedValue(undefined);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it('refreshes the plugin snapshot whenever the composer mounts', async () => {
    await act(async () => root.render(<PluginsButton controller={controller} />));
    await flushUpdates();
    await act(async () => root.render(null));
    await act(async () => root.render(<PluginsButton controller={controller} />));
    await flushUpdates();

    expect(mocks.refresh).toHaveBeenCalledTimes(2);
    expect(projectEventSource.on).toHaveBeenCalledWith(
      'integration:changed',
      expect.any(Function),
    );
  });

  it('defers plugin reads until the host runtime is enabled', async () => {
    const onRefreshRequest = vi.fn();
    mocks.vm.loading = true;
    await act(async () =>
      root.render(
        <PluginsButton
          controller={controller}
          refreshEnabled={false}
          onRefreshRequest={onRefreshRequest}
          loadingMessage='Preparing runtime'
        />,
      ),
    );
    await flushUpdates();

    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(projectEventSource.on).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Preparing runtime');

    const trigger = container.querySelector('button[aria-label="Connectors"]') as HTMLButtonElement;
    await act(async () => trigger.click());
    expect(onRefreshRequest).toHaveBeenCalledTimes(1);
    expect(mocks.refresh).not.toHaveBeenCalled();

    await act(async () =>
      root.render(
        <PluginsButton
          controller={controller}
          refreshEnabled
          onRefreshRequest={onRefreshRequest}
        />,
      ),
    );
    await flushUpdates();

    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(projectEventSource.on).toHaveBeenCalledWith(
      'integration:changed',
      expect.any(Function),
    );
  });

  it('renders the full plugin picker with a pending Project model before a Project exists', async () => {
    const unscopedController = {
      ...controller,
      projectId: undefined,
    } as unknown as ChatboxController;

    await act(async () => root.render(
      <PluginsButton
        controller={unscopedController}
        pluginsModel={mocks.vm as unknown as ManagerPluginsModel}
      />,
    ));
    await flushUpdates();

    const trigger = container.querySelector('button[aria-label="Connectors"]') as HTMLButtonElement;
    expect(trigger).not.toBeNull();
    expect(trigger.textContent).toContain('Connectors');
    expect(container.textContent).toContain('Connect Weather');
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it('opens the plugin page with the Cloud project identity', async () => {
    await act(async () => root.render(<PluginsButton controller={controller} />));
    await flushUpdates();

    await act(async () => clickButton(container, 'Manage Connectors'));

    expect(mocks.openIntegration).toHaveBeenCalledWith({
      source: 'cloud',
      projectId: 42,
    }, 'installed');
  });

  it('opens the project plugin marketplace on Recommended', async () => {
    await act(async () => root.render(<PluginsButton controller={controller} />));
    await flushUpdates();

    await act(async () => clickButton(container, 'Add Connectors'));

    expect(mocks.openIntegration).toHaveBeenCalledWith({
      source: 'cloud',
      projectId: 42,
    }, 'recommended');
  });

  it('uses the owning manager data and routes add and manage to its plugin surfaces', async () => {
    const managerController = {
      ...controller,
      managerMode: true,
      managerSessionId: 'manager-owned',
    } as ChatboxController;

    await act(async () => root.render(<PluginsButton controller={managerController} />));
    await flushUpdates();

    expect(mocks.managerPluginSessionIds).toContain('manager-owned');
    expect(container.textContent).toContain('Add Connectors');
    await act(async () => clickButton(container, 'Add Connectors'));

    expect(mocks.requestConfigure).toHaveBeenCalledWith(
      'manager-owned',
      'plugin',
      'recommended',
    );

    await act(async () => clickButton(container, 'Manage Connectors'));

    expect(mocks.requestConfigure).toHaveBeenLastCalledWith(
      'manager-owned',
      'plugin',
      'installed',
    );
    expect(mocks.openIntegration).not.toHaveBeenCalled();
  });

  it('renders the selected plugin icon without a label when the composer is compact', async () => {
    const compactPluginModel = {
      ...mocks.vm,
      enabledPlugins: [{ toolkitSlug: 'weather' }],
    } as unknown as ManagerPluginsModel;

    await act(async () =>
      root.render(
        <PluginsButton
          controller={controller}
          isCompact
          pluginsModel={compactPluginModel}
        />,
      ),
    );
    await flushUpdates();

    const trigger = container.querySelector('button[aria-label="Connectors"]');
    const visibleTrigger = trigger?.querySelector('[data-toolbar-left-visible]');
    expect(visibleTrigger?.textContent).not.toContain('Weather');
    expect(visibleTrigger?.querySelector('img')?.getAttribute('src')).toBe('/weather.svg');
    expect(visibleTrigger?.querySelector('[data-testid="connectors-icon"]')).toBeNull();
  });

  it('keeps the generic icon when no plugin is selected in compact mode', async () => {
    await act(async () =>
      root.render(
        <PluginsButton
          controller={controller}
          isCompact
          pluginsModel={mocks.vm as unknown as ManagerPluginsModel}
        />,
      ),
    );
    await flushUpdates();

    const trigger = container.querySelector('button[aria-label="Connectors"]');
    const visibleTrigger = trigger?.querySelector('[data-toolbar-left-visible]');
    expect(visibleTrigger?.querySelectorAll('[data-testid="connectors-icon"]')).toHaveLength(1);
  });

  it('activates a no-auth integration and clears the pending action', async () => {
    await act(async () => root.render(<PluginsButton controller={controller} />));
    await flushUpdates();
    mocks.refresh.mockClear();

    const connectButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Connect Weather',
    ) as HTMLButtonElement;
    await act(async () => connectButton.click());
    await flushUpdates();

    expect(mocks.connect).toHaveBeenCalledWith('weather');
    expect(mocks.activateAndRefresh).toHaveBeenCalledWith('weather');
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(connectButton.disabled).toBe(false);
  });

  it('keeps an OAuth-required integration pending until window focus', async () => {
    mocks.connect.mockResolvedValue({
      requiresAuthorization: true,
      attemptId: 'attempt-weather',
      redirectUrl: 'https://auth.example.test',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    await act(async () => root.render(<PluginsButton controller={controller} />));
    await flushUpdates();
    mocks.refresh.mockClear();

    const connectButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Connect Weather',
    ) as HTMLButtonElement;
    await act(async () => connectButton.click());
    await flushUpdates();

    expect(mocks.activateAndRefresh).not.toHaveBeenCalled();
    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(connectButton.disabled).toBe(true);
    await act(async () => window.dispatchEvent(new Event('focus')));
    expect(connectButton.disabled).toBe(false);
  });

  it('reports connection failures and restores the connect action', async () => {
    const error = new Error('authorization unavailable');
    mocks.connect.mockRejectedValue(error);
    await act(async () => root.render(<PluginsButton controller={controller} />));
    await flushUpdates();
    mocks.refresh.mockClear();

    const connectButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Connect Weather',
    ) as HTMLButtonElement;
    await act(async () => connectButton.click());
    await flushUpdates();

    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(mocks.activateAndRefresh).not.toHaveBeenCalled();
    expect(mocks.showErrorToast).toHaveBeenCalledWith(
      'Failed to connect connector',
      error,
    );
    expect(connectButton.disabled).toBe(false);
  });
});
