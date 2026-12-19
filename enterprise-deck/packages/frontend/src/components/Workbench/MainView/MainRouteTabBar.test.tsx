import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../models/AppController', () => ({
  appController: {
    managerSession: { workspace: undefined },
    getProjectByRef: () => undefined,
  },
}));

import { MAIN_TAB_ORIGIN_ID, type MainTabRoute } from '../mainRouteTabs';
import type { WorkbenchModel } from '../WorkbenchModel';
import { MainRouteTabBar } from './MainRouteTabBar';

function createModel() {
  const activateMainTab = vi.fn();
  const closeMainTab = vi.fn();
  const model = {
    activeMainTabId: 'skills',
    mainTabOriginRoute: { kind: 'new-task' },
    mainTabs: [
      { kind: 'skills', catalogTab: 'installed' },
      { kind: 'integration' },
    ] satisfies MainTabRoute[],
    splitPanel: { animating: false },
    activateMainTab,
    closeMainTab,
  } as unknown as WorkbenchModel;
  return { model, activateMainTab, closeMainTab };
}

describe('MainRouteTabBar', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('uses equal tab widths, switches every tab, and only closes utility tabs', () => {
    const { model, activateMainTab, closeMainTab } = createModel();
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <MainRouteTabBar model={model} />
        </I18nProvider>,
      );
    });

    const tabItems = container.querySelectorAll<HTMLElement>('[data-tab-scroll-item-id]');
    expect(tabItems).toHaveLength(3);
    for (const tab of tabItems) expect(tab.className).toContain('w-[120px]');

    const tabs = container.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    expect([...tabs].map(tab => tab.textContent?.trim())).toEqual([
      'New task',
      'Skills',
      'Connectors',
    ]);
    act(() => {
      tabs[0]?.click();
      tabs[1]?.click();
      tabs[2]?.click();
    });

    expect(activateMainTab.mock.calls).toEqual([
      [MAIN_TAB_ORIGIN_ID],
      ['skills'],
      ['integration'],
    ]);

    const closeButtons = container.querySelectorAll<HTMLButtonElement>('button[aria-label="Close"]');
    expect(closeButtons).toHaveLength(2);
    act(() => closeButtons[1]?.click());
    expect(closeMainTab).toHaveBeenCalledWith('integration');
  });
});
