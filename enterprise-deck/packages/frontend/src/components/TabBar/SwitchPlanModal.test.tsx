import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  appController: {
    user: {
      userInfo: { email: 'ppt@codeck.ai' },
      teams: [
        { id: 'team-1', name: 'Verdent Team', role: 'owner' },
        { id: 'team-2', name: 'The strongest team', role: 'member' },
      ],
      currentContext: { type: 'team', teamId: 'team-1', teamName: 'Verdent Team' },
      switchToPersonal: vi.fn().mockResolvedValue(undefined),
      switchToTeam: vi.fn().mockResolvedValue(undefined),
    },
    activeProject: null,
  },
  openExternal: vi.fn(),
  logSwitchAccountClick: vi.fn(),
  logSwitchAccountDisplay: vi.fn(),
  telemetryLog: vi.fn(),
}));

vi.mock('../../models/AppController', () => ({
  appController: mocks.appController,
}));

vi.mock('../../services/IPCService', () => ({
  ipcService: {
    file: {
      openExternal: mocks.openExternal,
    },
  },
}));

vi.mock('../../services/TelemetryService', () => ({
  telemetryService: {
    log: mocks.telemetryLog,
  },
}));

vi.mock('../../services/orchestratorApiConfig', () => ({
  buildWebsiteOutboundUrl: (url: string) => url,
}));

vi.mock('../ElectronModal', () => ({
  ElectronModal: ({
    children,
    isOpen,
    onOpenChange,
  }: {
    children?: ReactNode;
    isOpen?: boolean;
    onOpenChange?: (open: boolean) => void;
  }) =>
    isOpen ? (
      <div data-testid='electron-modal' onClick={() => onOpenChange?.(false)}>
        {children}
      </div>
    ) : null,
  ElectronModalContent: ({
    children,
  }: {
    children?: ReactNode | (() => ReactNode);
  }) => <div>{typeof children === 'function' ? children() : children}</div>,
}));

vi.mock('@verdent/design', () => ({
  ModalHeader: ({ children, className }: { children?: ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
  ModalBody: ({ children, className }: { children?: ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
}));

vi.mock('./logUserAccount', () => ({
  logSwitchAccountClick: mocks.logSwitchAccountClick,
  logSwitchAccountDisplay: mocks.logSwitchAccountDisplay,
}));

import { SwitchPlanModal } from './SwitchPlanModal';

describe('SwitchPlanModal', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.clearAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('renders the choose mode without switch affordances', async () => {
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <SwitchPlanModal isOpen onClose={vi.fn()} mode='choose' />
        </I18nProvider>,
      );
    });

    expect(container.textContent).toContain('Choose an account to continue');
    expect(container.textContent).toContain('Verdent Team');
    expect(container.textContent).not.toContain('Manage');
    expect(container.textContent).not.toContain('Current');
    expect(container.textContent).not.toContain('Switch');
    expect(container.querySelector('[aria-label="Close"]')).toBeNull();
  });
});
