import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { Children, act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  identity: {
    signedIn: true,
    displayName: '管理员',
    state: {
      workspaceId: 'workspace-1',
      user: { name: '管理员', email: 'admin@example.com' },
    },
    busy: false,
    error: null,
    load: vi.fn().mockResolvedValue(undefined),
    login: vi.fn().mockResolvedValue(undefined),
    refresh: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn().mockResolvedValue(undefined),
  },
  showErrorToast: vi.fn(),
  openMain: vi.fn(),
  quotaSummary: vi.fn().mockResolvedValue({
    models: [
      {
        limitingScope: 'user',
        constraints: [{ scope: 'user', limit: 100, consumed: 25, remaining: 75 }],
      },
    ],
  }),
}));

vi.mock('@verdent/design/icons', () => ({
  ExitIcon: () => <span data-icon='exit' />,
  UsageIcon: () => <span data-icon='usage' />,
  UserIcon: () => <span data-icon='user' />,
}));

vi.mock('@verdent/design/v2', () => ({
  cn: (...values: unknown[]) => values.filter(Boolean).join(' '),
  Popover: ({
    children,
    isOpen,
    onOpenChange,
  }: {
    children: ReactNode;
    isOpen?: boolean;
    onOpenChange?: (open: boolean) => void;
  }) => {
    const [trigger, content] = Children.toArray(children);
    return (
      <div>
        <div onClick={() => onOpenChange?.(!isOpen)}>{trigger}</div>
        {isOpen ? content : null}
      </div>
    );
  },
  PopoverTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
  PopoverContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock('../../../models/EnterpriseIdentityModel', () => ({
  enterpriseIdentityModel: mocks.identity,
}));

vi.mock('../../../services/IPCService', () => ({
  ipcService: { enterprise: { quotaSummary: mocks.quotaSummary } },
}));

vi.mock('../../AppViewModel', () => ({
  appViewModel: { showErrorToast: mocks.showErrorToast },
}));

vi.mock('../../TabBar/AppSettingButton', () => ({
  AppSettingButton: () => <button type='button'>Settings</button>,
}));

vi.mock('../../TabBar/Feedback', () => ({
  Feedback: () => <button type='button'>Feedback</button>,
}));

vi.mock('./logSidebar', () => ({
  logSidebarClick: vi.fn(),
}));

import { SidebarFooter } from './SidebarFooter';
import type { WorkbenchModel } from '../WorkbenchModel';

describe('SidebarFooter', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    i18n.load('en', {});
    i18n.activate('en');
    vi.clearAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('opens the Enterprise account menu from the footer', async () => {
    await act(async () =>
      root.render(
        <I18nProvider i18n={i18n}>
          <SidebarFooter model={{ openMain: mocks.openMain } as unknown as WorkbenchModel} />
        </I18nProvider>,
      ),
    );

    expect(container.textContent).toContain('管理员');
    expect(mocks.identity.load).toHaveBeenCalledWith({ force: true, refreshSignedOut: true });
    expect(mocks.quotaSummary).not.toHaveBeenCalled();

    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[aria-label="Open account menu"]')?.click();
    });

    expect(mocks.quotaSummary).toHaveBeenCalledOnce();
    expect(container.textContent).toContain('admin@example.com');
    expect(container.textContent).toContain('Usage');
    expect(container.textContent).toContain('75% left');
    expect(container.textContent).not.toContain('Refresh account');
    expect(container.textContent).toContain('Sign out');

    const usageButton = container.querySelector<HTMLButtonElement>(
      '[data-testid="enterprise-usage-menu-item"]',
    );
    expect(usageButton?.querySelector('[data-icon="usage"]')).not.toBeNull();
    await act(async () => usageButton?.click());

    expect(mocks.openMain).toHaveBeenCalledWith('usage-report', {});
  });

  it('keeps sign-in clickable while a browser login is pending', async () => {
    mocks.identity.signedIn = false;
    mocks.identity.displayName = '';
    mocks.identity.busy = true;

    await act(async () =>
      root.render(
        <I18nProvider i18n={i18n}>
          <SidebarFooter model={{ openMain: mocks.openMain } as unknown as WorkbenchModel} />
        </I18nProvider>,
      ),
    );

    const signIn = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Sign in to Enterprise"]',
    );
    expect(signIn?.disabled).toBe(false);

    await act(async () => signIn?.click());
    expect(mocks.identity.login).toHaveBeenCalledOnce();

    mocks.identity.signedIn = true;
    mocks.identity.displayName = '管理员';
    mocks.identity.busy = false;
  });
});
