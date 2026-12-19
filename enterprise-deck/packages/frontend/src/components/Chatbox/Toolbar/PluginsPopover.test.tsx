import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  ManagerPluginItem,
  ManagerPluginsModel,
} from '../../../models/ManagerPluginsModel';
import type { ChatboxController } from '../ChatboxController';
import { PluginsPopover } from './PluginsPopover';

vi.mock('@verdent/design/icons', () => ({
  ArrowRightIcon: () => <span />,
  PlusAddIcon: () => <span />,
  SearchIcon: () => <span />,
  SetUpFloatIcon: () => <span />,
  ConnectorsIcon: () => <span />,
}));

vi.mock('@verdent/design/v2', () => {
  return {
    Tooltip: ({
      children,
      content,
      isOpen,
      classNames,
      style,
    }: {
      children?: React.ReactNode;
      content?: React.ReactNode;
      isOpen?: boolean;
      classNames?: { base?: string };
      style?: React.CSSProperties;
    }) => (
      <>
        {children}
        {isOpen ? (
          <div
            data-testid='plugin-description-tooltip'
            data-base-class={classNames?.base}
            data-z-index={style?.zIndex}
          >
            {content}
          </div>
        ) : null}
      </>
    ),
    Switch: ({ 'data-testid': testId }: { 'data-testid'?: string }) => (
      <button type='button' data-testid={testId}>Toggle</button>
    ),
  };
});

vi.mock('../../../models/ManagerPluginsModel', () => ({
  isIntegrationUsable: (plugin: ManagerPluginItem) =>
    plugin.authStatus === 'connected' ||
    (!plugin.authRequired && plugin.authStatus === 'not_required'),
}));

vi.mock('overlayscrollbars-react', () => ({
  OverlayScrollbarsComponent: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => (
    <div data-testid='plugin-scroll-region' className={className}>
      {children}
    </div>
  ),
}));

vi.mock('../../SettingsPage/pluginConstants', () => ({
  getPluginDisplayName: (plugin: ManagerPluginItem) => plugin.displayName,
  getPluginIcon: () => undefined,
}));

vi.mock('../../ThemeContext', () => ({
  useTheme: () => ({ theme: 'light' }),
}));

function integration(index: number): ManagerPluginItem {
  return {
    id: `plugin-${index}`,
    provider: 'composio',
    toolkitSlug: `plugin-${index}`,
    displayName: `Plugin ${index}`,
    description: `Plugin ${index} tools`,
    defaultPrompt: `Use plugin ${index}.`,
    authRequired: true,
    authStatus: index === 0 ? 'connected' : 'not_connected',
    enabled: index === 0,
    available: index === 0,
    toolCount: 1,
  };
}

describe('PluginsPopover', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    i18n.loadAndActivate({ locale: 'en', messages: {} });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it('keeps the bounded plugin list scrollable and the project actions below it', async () => {
    const plugins = Array.from({ length: 10 }, (_, index) => integration(index));
    const vm = {
      loading: false,
      plugins,
      installedPlugins: [plugins[0]],
      suggestedPlugins: plugins,
      searchPlugins: vi.fn(() => plugins),
      toggle: vi.fn(),
    } as unknown as ManagerPluginsModel;
    const onAddClick = vi.fn();
    const onManageClick = vi.fn();

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <PluginsPopover
            controller={{} as ChatboxController}
            vm={vm}
            onAddClick={onAddClick}
            onManageClick={onManageClick}
            connectingToolkitSlugs={new Set()}
            onConnect={vi.fn()}
          />
        </I18nProvider>,
      );
    });

    const scrollRegion = container.querySelector<HTMLElement>(
      '[data-testid="plugin-scroll-region"]',
    );
    const manageButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Manage Connectors',
    );
    const addButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Add Connectors',
    );

    expect(scrollRegion).not.toBeNull();
    expect(scrollRegion?.className).toContain('max-h-[218px]');
    expect(scrollRegion?.textContent).toContain('Plugin 9');
    expect(manageButton).toBeDefined();
    expect(addButton).toBeDefined();
    expect(
      scrollRegion?.compareDocumentPosition(manageButton as Node) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    await act(async () => addButton?.click());
    expect(onAddClick).toHaveBeenCalledTimes(1);
    await act(async () => manageButton?.click());
    expect(onManageClick).toHaveBeenCalledTimes(1);
  });

  it('shows auxiliary descriptions for connected and unconnected plugins on hover', async () => {
    const plugins = [integration(0), integration(1)];
    const vm = {
      loading: false,
      plugins,
      installedPlugins: [plugins[0]],
      suggestedPlugins: plugins,
      searchPlugins: vi.fn(() => plugins),
      toggle: vi.fn(),
    } as unknown as ManagerPluginsModel;

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <PluginsPopover
            controller={{} as ChatboxController}
            vm={vm}
            onManageClick={vi.fn()}
            connectingToolkitSlugs={new Set()}
            onConnect={vi.fn()}
          />
        </I18nProvider>,
      );
    });

    const connectedToggle = container.querySelector(
      '[data-testid="plugins-popover-plugin-plugin-0-toggle"]',
    );
    const unconnectedRow = container.querySelector(
      '[data-testid="plugins-popover-plugin-plugin-1-connect"]',
    );
    expect(connectedToggle).not.toBeNull();
    expect(unconnectedRow).not.toBeNull();
    expect(unconnectedRow?.textContent).toContain('Connect');
    expect(container.querySelector('[data-testid="plugins-popover-description-plugin-1"]')).toBeNull();

    act(() => {
      connectedToggle?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    });
    expect(
      container.querySelector('[data-testid="plugins-popover-description-plugin-0"]')?.textContent,
    ).toBe('Plugin 0 tools');
    act(() => {
      connectedToggle?.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
      unconnectedRow?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    });

    const description = container.querySelector<HTMLElement>(
      '[data-testid="plugins-popover-description-plugin-1"]',
    );
    expect(description?.textContent).toBe('Plugin 1 tools');
    expect(
      container.querySelector('[data-testid="plugin-description-tooltip"]')?.getAttribute(
        'data-base-class',
      ),
    ).toContain('z-[100003]');
    expect(
      container.querySelector('[data-testid="plugin-description-tooltip"]')?.getAttribute(
        'data-z-index',
      ),
    ).toBe('100003');

    act(() => {
      unconnectedRow?.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    });

    expect(container.querySelector('[data-testid="plugins-popover-description-plugin-1"]')).toBeNull();
  });
});
