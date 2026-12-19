import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionModel } from '../../models/SessionModel';

const getCachedCatalogMock = vi.hoisted(() => vi.fn());
const listPopularToolkitSlugsMock = vi.hoisted(() => vi.fn());
const readWhitelistMock = vi.hoisted(() => vi.fn());

vi.mock('@verdent/design', () => ({
  SearchInput: () => <input aria-label='Search integrations' />,
}));

vi.mock('@lingui/react', () => ({
  Trans: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  useLingui: () => ({
    i18n: {
      locale: 'en',
      _: (descriptor: { id?: string; message?: string }) => descriptor.message ?? descriptor.id ?? '',
    },
  }),
}));

vi.mock('@lingui/core/macro', () => ({
  msg: (descriptor: { id: string; message: string }) => descriptor,
}));

vi.mock('@verdent/design/v2', () => ({
  Switch: ({ isSelected }: { isSelected: boolean }) => (
    <span data-testid='switch'>{String(isSelected)}</span>
  ),
}));

vi.mock('../SettingsPage/pluginConstants', () => ({
  integrationApi: {
    activateAndRefresh: vi.fn(),
    getCachedCatalog: getCachedCatalogMock,
    listPopularToolkitSlugs: listPopularToolkitSlugsMock,
  },
  getPluginDisplayName: (plugin: { displayName: string }) => plugin.displayName,
  getPluginIcon: () => '',
}));

vi.mock('../SettingsPage/IntegrationSection', () => ({
  IntegrationSection: ({
    installedItemFilter,
    renderInstalledAction,
  }: {
    installedItemFilter: (plugin: object) => boolean;
    renderInstalledAction: (plugin: object) => React.ReactNode;
  }) => {
    const plugins = [
      {
        id: 'linear',
        provider: 'composio',
        toolkitSlug: 'linear',
        displayName: 'Linear',
        description: 'Linear tools',
        authRequired: true,
        authStatus: 'disconnected',
        enabled: false,
      },
      {
        id: 'notion',
        provider: 'composio',
        toolkitSlug: 'notion',
        displayName: 'Notion',
        description: 'Notion tools',
        authRequired: true,
        authStatus: 'connected',
        enabled: true,
      },
    ];
    return (
      <div>
        {plugins.filter(installedItemFilter).map(plugin => (
          <div key={plugin.toolkitSlug}>
            {plugin.displayName}
            {renderInstalledAction(plugin)}
          </div>
        ))}
      </div>
    );
  },
}));

vi.mock('../../services/IPCService', () => ({
  ipcEvent: {
    on: vi.fn(() => () => undefined),
  },
  ipcService: {
    file: {
      readManagerPluginWhitelistForSession: readWhitelistMock,
      writeManagerPluginWhitelistForSession: vi.fn(),
    },
  },
}));

vi.mock('./ManagerPluginAddModal', () => ({
  ManagerPluginAddModal: () => null,
}));

vi.mock('../ManagerConfig/logManagerConfig', () => ({
  logManagerConfigClick: vi.fn(),
  logManagerConfigDisplay: vi.fn(),
}));

vi.mock('../ThemeContext', () => ({
  useTheme: () => ({ theme: 'light' as const }),
}));

import { ManagerPluginCard } from './ManagerPluginCard';
import { ManagerPluginPanel } from './ManagerPluginPanel';

describe('ManagerPluginCard', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    getCachedCatalogMock.mockReset();
    listPopularToolkitSlugsMock.mockReset();
    readWhitelistMock.mockReset();
    getCachedCatalogMock.mockResolvedValue([]);
    listPopularToolkitSlugsMock.mockResolvedValue([]);
    readWhitelistMock.mockResolvedValue([]);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it('shows the researched description instead of API copy', async () => {
    await act(async () => {
      root.render(
        <ManagerPluginCard
          plugin={{
            id: 'gmail',
            provider: 'composio',
            toolkitSlug: 'gmail',
            displayName: 'Gmail',
            description: 'Verbose API product introduction',
            defaultPrompt: 'Use Gmail.',
            authRequired: true,
            authStatus: 'connected',
            enabled: true,
            available: true,
            toolCount: 61,
          }}
          onToggle={() => undefined}
        />,
      );
    });

    expect(container.textContent).toContain(
      'Draft, search, send, and organize emails and threads',
    );
    expect(container.textContent).not.toContain('Verbose API product introduction');
  });

  it('keeps a connected installed toolkit from the second catalog page enabled', async () => {
    getCachedCatalogMock.mockResolvedValue([
      {
        id: 'linear',
        provider: 'composio',
        toolkitSlug: 'linear',
        displayName: 'Linear',
        description: 'Linear tools',
        defaultPrompt: 'Use Linear.',
        authRequired: true,
        authStatus: 'disconnected',
        enabled: false,
        available: false,
        toolCount: 20,
      },
      {
        id: 'notion',
        provider: 'composio',
        toolkitSlug: 'notion',
        displayName: 'Notion',
        description: 'Notion tools',
        defaultPrompt: 'Use Notion.',
        authRequired: true,
        authStatus: 'connected',
        enabled: true,
        available: true,
        toolCount: 10,
      },
    ]);
    readWhitelistMock.mockResolvedValue(['linear', 'notion']);
    const session = { id: 'manager-1', name: 'Manager' } as SessionModel;

    await act(async () => {
      root.render(<ManagerPluginPanel session={session} />);
    });

    expect(getCachedCatalogMock).toHaveBeenCalledTimes(1);
    expect(container.textContent).not.toContain('Linear');
    expect(container.textContent).toContain('Notion');
    expect(container.querySelector('[data-testid="switch"]')?.textContent).toBe('true');
  });
});
