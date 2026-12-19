import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionModel } from '../../models/SessionModel';
import { ManagerPluginAddModal } from './ManagerPluginAddModal';

const mocks = vi.hoisted(() => ({
  logManagerConfigClick: vi.fn(),
  togglePlugin: vi.fn(),
}));

vi.mock('@/models/ManagerPluginsModel', () => ({
  getManagerPluginsModel: () => ({
    toggle: mocks.togglePlugin,
  }),
}));

vi.mock('@/components/ElectronModal', () => ({
  ElectronModal: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  ElectronModalContent: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => (
    <div data-testid='manager-plugin-marketplace-container' className={className}>
      {children}
    </div>
  ),
}));

vi.mock('../ManagerConfig/logManagerConfig', () => ({
  logManagerConfigClick: mocks.logManagerConfigClick,
}));

vi.mock('../SettingsPage/pluginConstants', () => ({
  getPluginDisplayName: (plugin: { displayName: string }) => plugin.displayName,
}));

vi.mock('../SettingsPage/IntegrationSection', () => ({
  IntegrationSection: ({
    onSearchFocus,
    onPluginInstall,
    onPluginInstalled,
    onPluginAuthorize,
    onPluginDelete,
  }: {
    onSearchFocus?: () => void;
    onPluginInstall?: (plugin: { toolkitSlug: string; displayName: string }) => void;
    onPluginInstalled?: (plugin: { toolkitSlug: string; displayName: string }) => void;
    onPluginAuthorize?: (plugin: { toolkitSlug: string; displayName: string }) => void;
    onPluginDelete?: (plugin: { toolkitSlug: string; displayName: string }) => void;
  }) => (
    <div>
      <button type='button' data-testid='search' onClick={onSearchFocus} />
      <button
        type='button'
        data-testid='install'
        onClick={() => onPluginInstall?.({ toolkitSlug: 'github', displayName: 'Github' })}
      />
      <button
        type='button'
        data-testid='installed'
        onClick={() => onPluginInstalled?.({ toolkitSlug: 'github', displayName: 'Github' })}
      />
      <button
        type='button'
        data-testid='authorize'
        onClick={() => onPluginAuthorize?.({ toolkitSlug: 'github', displayName: 'Github' })}
      />
      <button
        type='button'
        data-testid='delete'
        onClick={() => onPluginDelete?.({ toolkitSlug: 'github', displayName: 'Github' })}
      />
    </div>
  ),
}));

vi.mock('@verdent/design/icons', () => ({
  ClosureIcon: () => <span />,
}));

describe('ManagerPluginAddModal telemetry', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    i18n.loadAndActivate({ locale: 'en', messages: {} });
    mocks.logManagerConfigClick.mockReset();
    mocks.togglePlugin.mockReset();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it('maps marketplace search, install, and delete actions to 142 plugin targets', async () => {
    const session = { id: 'manager-1', name: 'Manager' } as SessionModel;

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ManagerPluginAddModal isOpen onClose={vi.fn()} session={session} />
        </I18nProvider>,
      );
    });

    const marketplaceContainer = container.querySelector(
      '[data-testid="manager-plugin-marketplace-container"]',
    );
    expect(marketplaceContainer?.className).toContain('h-[768px]');
    expect(marketplaceContainer?.className).toContain('max-h-[calc(100vh-40px)]');
    expect(marketplaceContainer?.className).toContain('max-w-[1244px]');

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="search"]')?.click();
      container.querySelector<HTMLButtonElement>('[data-testid="install"]')?.click();
      container.querySelector<HTMLButtonElement>('[data-testid="installed"]')?.click();
      container.querySelector<HTMLButtonElement>('[data-testid="authorize"]')?.click();
      container.querySelector<HTMLButtonElement>('[data-testid="delete"]')?.click();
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
      'install_plugin',
      session,
      { pluginId: 'github', pluginName: 'Github' },
    );
    expect(mocks.togglePlugin).toHaveBeenNthCalledWith(1, 'github', true);
    expect(mocks.togglePlugin).toHaveBeenNthCalledWith(2, 'github', true);
    expect(mocks.logManagerConfigClick).toHaveBeenNthCalledWith(
      3,
      'plugin_section',
      'delete_plugin',
      session,
      { pluginId: 'github', pluginName: 'Github' },
    );
  });
});
