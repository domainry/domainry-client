import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { observable, runInAction } from 'mobx';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionModel } from '../../models/SessionModel';
import { ManagerPluginPanel } from './ManagerPluginPanel';

const mocks = vi.hoisted(() => ({
  logManagerConfigClick: vi.fn(),
  logManagerConfigDisplay: vi.fn(),
  model: undefined as
    | {
        loading: boolean;
        installedPlugins: Array<{
          authRequired: boolean;
          authStatus: string;
          enabled: boolean;
          name: string;
          toolkitSlug: string;
        }>;
        load: ReturnType<typeof vi.fn>;
        toggle: ReturnType<typeof vi.fn>;
      }
    | undefined,
}));

vi.mock('../../models/ManagerPluginsModel', () => ({
  getManagerPluginsModel: () => mocks.model,
  isIntegrationUsable: (plugin: {
    authRequired: boolean;
    authStatus: string;
  }) =>
    plugin.authStatus === 'connected' ||
    (!plugin.authRequired && plugin.authStatus === 'not_required'),
}));

vi.mock('../../services/IPCService', () => ({
  ipcEvent: { on: vi.fn(() => vi.fn()) },
}));

vi.mock('../ManagerConfig/logManagerConfig', () => ({
  logManagerConfigClick: mocks.logManagerConfigClick,
  logManagerConfigDisplay: mocks.logManagerConfigDisplay,
}));

vi.mock('../SettingsPage/pluginConstants', () => ({
  getPluginDisplayName: (plugin: { name: string }) => plugin.name,
}));

vi.mock('../SettingsPage/IntegrationSection', () => ({
  IntegrationSection: ({
    initialCatalogTab,
    onSearchFocus,
    renderInstalledAction,
  }: {
    initialCatalogTab: string;
    onSearchFocus?: () => void;
    renderInstalledAction: (plugin: object) => React.ReactNode;
  }) => (
    <div data-testid='integration-section' data-initial-tab={initialCatalogTab}>
      <input data-testid='plugin-search' onFocus={onSearchFocus} />
      {mocks.model?.installedPlugins.map(plugin => (
        <div key={plugin.toolkitSlug}>{renderInstalledAction(plugin)}</div>
      ))}
    </div>
  ),
}));

vi.mock('@verdent/design/v2', () => ({
  Switch: ({ onValueChange }: { onValueChange: (value: boolean) => void }) => (
    <button type='button' data-testid='plugin-toggle' onClick={() => onValueChange(false)} />
  ),
}));

describe('ManagerPluginPanel telemetry', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    i18n.loadAndActivate({ locale: 'en', messages: {} });
    mocks.logManagerConfigClick.mockReset();
    mocks.logManagerConfigDisplay.mockReset();
    mocks.model = observable({
      loading: false,
      installedPlugins: [
        {
          authRequired: true,
          authStatus: 'connected',
          enabled: true,
          name: 'plugin-a',
          toolkitSlug: 'plugin-a',
        },
        {
          authRequired: false,
          authStatus: 'not_required',
          enabled: true,
          name: 'plugin-b',
          toolkitSlug: 'plugin-b',
        },
      ],
      load: vi.fn(),
      toggle: vi.fn(),
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('reports display once with the initial enabled count and ignores toggle changes', async () => {
    const session = { id: 'manager-1', name: 'Manager' } as SessionModel;

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ManagerPluginPanel session={session} />
        </I18nProvider>,
      );
    });

    expect(mocks.logManagerConfigDisplay).toHaveBeenCalledWith('plugin_section', session, {
      pluginEnabledCount: 2,
    });
    expect(container.querySelectorAll('[data-testid="plugin-toggle"]')).toHaveLength(2);

    await act(async () => {
      runInAction(() => {
        if (mocks.model) mocks.model.installedPlugins[0].enabled = false;
      });
    });

    expect(mocks.logManagerConfigDisplay).toHaveBeenCalledTimes(1);
  });

  it('reports search and toggle clicks with plugin metadata', async () => {
    const session = { id: 'manager-1', name: 'Manager' } as SessionModel;

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ManagerPluginPanel session={session} />
        </I18nProvider>,
      );
    });

    const search = container.querySelector<HTMLInputElement>('[data-testid="plugin-search"]');
    const toggle = container.querySelector<HTMLButtonElement>('[data-testid="plugin-toggle"]');
    await act(async () => {
      search?.focus();
      toggle?.click();
    });

    expect(mocks.logManagerConfigClick).toHaveBeenNthCalledWith(
      1,
      'plugin_section',
      'plugin_search',
      session,
    );
    expect(mocks.logManagerConfigClick).toHaveBeenNthCalledWith(
      2,
      'plugin_section',
      'plugin_toggle',
      session,
      {
        pluginId: 'plugin-a',
        pluginName: 'plugin-a',
        toggleStatus: 0,
      },
    );
  });

  it('opens the shared catalog on the requested initial tab', async () => {
    const session = { id: 'manager-1', name: 'Manager' } as SessionModel;

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ManagerPluginPanel session={session} initialView='recommended' />
        </I18nProvider>,
      );
    });

    expect(
      container.querySelector('[data-testid="integration-section"]')?.getAttribute(
        'data-initial-tab',
      ),
    ).toBe('recommended');
  });
});
