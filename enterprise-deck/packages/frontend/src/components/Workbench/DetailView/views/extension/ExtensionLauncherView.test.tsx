import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { toastInfo } = vi.hoisted(() => ({
  toastInfo: vi.fn(),
}));

vi.mock('../../../../../models/AppController', () => ({
  appController: {
  },
}));

vi.mock('../../../../Toast', () => ({
  toastController: {
    info: toastInfo,
  },
}));

import { ExtensionLauncherView } from './ExtensionLauncherView';

describe('ExtensionLauncherView catalog entries', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    toastInfo.mockClear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('opens the empty My app settings for an unpublished Project workspace', () => {
    const openDetail = vi.fn();
    const openMain = vi.fn();
    const setSidebarCatalog = vi.fn();

    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ExtensionLauncherView
            route={{ kind: 'extension-launcher' }}
            model={
              {
                activeMainRoute: { kind: 'new-task' },
                sidebarCatalog: 'projects',
                openDetail,
                openMain,
                setSidebarCatalog,
              } as never
            }
          />
        </I18nProvider>,
      );
    });

    const myAppButton = [...container.querySelectorAll('button')].find(button =>
      button.textContent?.includes('My app'),
    );
    expect(myAppButton).toBeDefined();
    expect(container.textContent).toContain('Browse the web and preview your app.');
    expect(container.textContent).toContain('View and edit your project files.');
    expect(myAppButton?.textContent).toContain(
      'View app details, database, users, and usage data.',
    );
    expect(container.textContent).not.toContain('Pulse');

    act(() => myAppButton?.click());
    expect(openDetail).toHaveBeenCalledWith('extension-deploy', {});
    expect(toastInfo).not.toHaveBeenCalled();
    expect(setSidebarCatalog).not.toHaveBeenCalled();
    expect(openMain).not.toHaveBeenCalled();
  });

  it('opens My app for a selected Cloud project', () => {
    const openDetail = vi.fn();
    const openMain = vi.fn();
    const setSidebarCatalog = vi.fn();

    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ExtensionLauncherView
            route={{ kind: 'extension-launcher' }}
            model={
              {
                activeMainRoute: {
                  kind: 'project-task',
                  projectId: 42,
                  projectSource: 'cloud',
                  taskId: 'task-1',
                },
                sidebarCatalog: 'projects',
                openDetail,
                openMain,
                setSidebarCatalog,
              } as never
            }
          />
        </I18nProvider>,
      );
    });

    const myAppButton = [...container.querySelectorAll('button')].find(button =>
      button.textContent?.includes('My app'),
    );

    act(() => myAppButton?.click());
    expect(openDetail).toHaveBeenCalledWith('extension-deploy', {});
    expect(openMain).not.toHaveBeenCalled();
    expect(setSidebarCatalog).not.toHaveBeenCalled();
    expect(toastInfo).not.toHaveBeenCalled();
  });

  it('opens My app for a selected Local project', () => {
    const openDetail = vi.fn();
    const openMain = vi.fn();
    const setSidebarCatalog = vi.fn();

    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ExtensionLauncherView
            route={{ kind: 'extension-launcher' }}
            model={
              {
                activeMainRoute: {
                  kind: 'project-task',
                  projectId: 42,
                  projectSource: 'local',
                  taskId: 'task-1',
                },
                sidebarCatalog: 'projects',
                openDetail,
                openMain,
                setSidebarCatalog,
              } as never
            }
          />
        </I18nProvider>,
      );
    });

    const myAppButton = [...container.querySelectorAll('button')].find(button =>
      button.textContent?.includes('My app'),
    );

    act(() => myAppButton?.click());
    expect(openDetail).toHaveBeenCalledWith('extension-deploy', {});
    expect(openMain).not.toHaveBeenCalled();
    expect(setSidebarCatalog).not.toHaveBeenCalled();
    expect(toastInfo).not.toHaveBeenCalled();
  });

  it('keeps the Managers launcher limited to Browser and Files', () => {
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ExtensionLauncherView
            route={{ kind: 'extension-launcher' }}
            model={
              {
                activeMainRoute: { kind: 'manager-session', id: 'manager-session' },
                sidebarCatalog: 'managers',
                openDetail: vi.fn(),
              } as never
            }
          />
        </I18nProvider>,
      );
    });

    expect(container.textContent).not.toContain('My app');
    expect(container.textContent).not.toContain('Pulse');
    expect(container.querySelectorAll('button')).toHaveLength(2);
  });

  it('does not render Pulse as a launcher card for a Managers new task', () => {
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ExtensionLauncherView
            route={{ kind: 'extension-launcher' }}
            model={
              {
                activeMainRoute: { kind: 'new-task' },
                sidebarCatalog: 'managers',
                openDetail: vi.fn(),
              } as never
            }
          />
        </I18nProvider>,
      );
    });

    expect(container.textContent).not.toContain('Pulse');
    expect(container.textContent).not.toContain('My app');
    expect(container.querySelectorAll('button')).toHaveLength(2);
  });
});
