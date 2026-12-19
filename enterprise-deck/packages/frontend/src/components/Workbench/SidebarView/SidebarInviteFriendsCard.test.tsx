import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { makeAutoObservable, runInAction } from 'mobx';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  appViewModel: {
    updateNotificationVisible: false,
  },
  telemetryService: {
    log: vi.fn(),
  },
  acknowledgeReferralFirstTouch: vi.fn(async () => {}),
  acknowledgeReferralUrgent: vi.fn(async () => {}),
  user: {
    userId: 'user-1',
    shouldShowAccountSelectionPrompt: false,
    isLoggedIn: true,
    canPopupReferralModal: true,
    referralModalVisible: true,
    referralModalDisplayReported: false,
    markReferralModalDisplayed() {
      if (this.referralModalDisplayReported) return false;
      this.referralModalDisplayReported = true;
      return true;
    },
    closeReferralModal() {
      this.referralModalVisible = false;
      this.referralModalDisplayReported = false;
    },
    referralUrgentVisible: false,
    closeReferralUrgent: vi.fn(),
    showReferralEntry: false,
  },
}));

vi.mock('@verdent/design/icons', () => ({
  ClosureIcon: () => null,
}));

vi.mock('@verdent/design/v2', () => ({
  Button: ({ children, onPress }: { children: ReactNode; onPress?: () => void }) => (
    <button type='button' onClick={onPress}>
      {children}
    </button>
  ),
  Tooltip: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('@/models/AppController', () => ({
  appController: { user: mocks.user },
}));

vi.mock('@/services/IPCService', () => ({
  ipcService: {
    file: { openExternal: vi.fn() },
    user: {
      acknowledgeReferralFirstTouch: mocks.acknowledgeReferralFirstTouch,
      acknowledgeReferralUrgent: mocks.acknowledgeReferralUrgent,
    },
  },
}));

vi.mock('@/services/LogEntry', () => ({
  LogEntry: { chatPayment: 'chatPayment' },
}));

vi.mock('@/services/TelemetryService', () => ({
  telemetryService: mocks.telemetryService,
}));

vi.mock('@/services/orchestratorApiConfig', () => ({
  buildWebsiteOutboundUrl: (url: string) => url,
  resolveApiOrigin: () => undefined,
}));

vi.mock('@/utils/viewport', () => ({
  viewportStore: { isMobile: false },
}));

vi.mock('../../AppViewModel', () => ({
  appViewModel: mocks.appViewModel,
}));

vi.mock('./InviteFriendsGift', () => ({
  InviteFriendsGift: () => null,
}));

import type { WorkbenchModel } from '../WorkbenchModel';
import { SidebarInviteFriendsCard } from './SidebarInviteFriendsCard';

makeAutoObservable(mocks.user);
makeAutoObservable(mocks.appViewModel);

describe('SidebarInviteFriendsCard entry timing', () => {
  let container: HTMLDivElement;
  let root: Root;
  const model = {
    activeMainRoute: { kind: 'home' },
    isSidebarEffectivelyVisible: true,
  } as unknown as WorkbenchModel;

  const renderCard = () => {
    act(() =>
      root.render(
        <I18nProvider i18n={i18n}>
          <SidebarInviteFriendsCard model={model} />
        </I18nProvider>,
      ),
    );
  };

  const findCard = () => container.querySelector('[aria-label="Invite friends"]');

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers();
    localStorage.clear();
    sessionStorage.clear();
    runInAction(() => {
      mocks.user.userId = 'user-1';
      mocks.user.shouldShowAccountSelectionPrompt = false;
      mocks.user.isLoggedIn = true;
      mocks.user.canPopupReferralModal = true;
      mocks.user.referralModalVisible = true;
      mocks.user.referralModalDisplayReported = false;
      mocks.user.referralUrgentVisible = false;
      mocks.user.showReferralEntry = false;
      mocks.appViewModel.updateNotificationVisible = false;
    });
    mocks.telemetryService.log.mockClear();
    mocks.acknowledgeReferralFirstTouch.mockClear();
    mocks.acknowledgeReferralUrgent.mockClear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('mounts after the first screen commit when the first-touch interface approves it', () => {
    renderCard();
    expect(findCard()).toBeNull();

    act(() => vi.advanceTimersByTime(0));
    expect(findCard()).not.toBeNull();
  });

  it('uses the active first-touch presentation instead of the permanent referral entry decision', () => {
    runInAction(() => {
      mocks.user.referralModalVisible = false;
      mocks.user.showReferralEntry = true;
    });
    renderCard();
    act(() => vi.advanceTimersByTime(0));
    expect(findCard()).toBeNull();

    act(() => {
      runInAction(() => {
        mocks.user.referralModalVisible = true;
        mocks.user.showReferralEntry = false;
      });
    });
    expect(findCard()).not.toBeNull();
  });

  it('waits for the account selection prompt exit before mounting', () => {
    runInAction(() => {
      mocks.user.shouldShowAccountSelectionPrompt = true;
    });
    renderCard();
    act(() => vi.advanceTimersByTime(1_000));
    expect(findCard()).toBeNull();

    act(() => {
      runInAction(() => {
        mocks.user.shouldShowAccountSelectionPrompt = false;
      });
    });
    act(() => vi.advanceTimersByTime(299));
    expect(findCard()).toBeNull();

    act(() => vi.advanceTimersByTime(1));
    expect(findCard()).not.toBeNull();
  });

  it('waits for the version upgrade notification exit before mounting', () => {
    runInAction(() => {
      mocks.appViewModel.updateNotificationVisible = true;
    });
    renderCard();
    act(() => vi.advanceTimersByTime(1_000));
    expect(findCard()).toBeNull();

    act(() => {
      runInAction(() => {
        mocks.appViewModel.updateNotificationVisible = false;
      });
    });
    act(() => vi.advanceTimersByTime(299));
    expect(findCard()).toBeNull();

    act(() => vi.advanceTimersByTime(1));
    expect(findCard()).not.toBeNull();
  });

  it('ignores stale client dismissal state when the server-triggered presentation is active', () => {
    localStorage.setItem('verdent:sidebar-invite-friends-dismissed:v1:user-1', 'true');
    renderCard();
    act(() => vi.advanceTimersByTime(0));
    expect(findCard()).not.toBeNull();
  });

  it('does not persist client dismissal state after a qualified display', () => {
    renderCard();
    act(() => vi.advanceTimersByTime(0));
    act(() => vi.advanceTimersByTime(3_000));

    expect(
      localStorage.getItem('verdent:sidebar-invite-friends-dismissed:v1:user-1'),
    ).toBeNull();
    expect(
      sessionStorage.getItem(
        'verdent:sidebar-invite-friends-active-presentation:v1:user-1',
      ),
    ).toBeNull();
    expect(findCard()).not.toBeNull();
    expect(mocks.acknowledgeReferralFirstTouch).not.toHaveBeenCalled();
  });

  it('keeps the qualified first-touch card visible after the sidebar remounts', () => {
    renderCard();
    act(() => vi.advanceTimersByTime(0));
    act(() => vi.advanceTimersByTime(3_000));

    act(() => root.unmount());
    root = createRoot(container);
    renderCard();
    act(() => vi.advanceTimersByTime(0));
    act(() => vi.advanceTimersByTime(3_000));

    expect(findCard()).not.toBeNull();
    expect(
      mocks.telemetryService.log.mock.calls.filter(
        ([, data]) => data.type === 'display' && data.target === 'refer_a_friend',
      ),
    ).toHaveLength(1);
  });

  it('ends the active first-touch presentation only after an explicit close', () => {
    renderCard();
    act(() => vi.advanceTimersByTime(0));

    const closeButton = container.querySelector<HTMLButtonElement>(
      '[aria-label="Close invite friends card"]',
    );
    expect(closeButton).not.toBeNull();
    act(() => closeButton?.click());
    expect(mocks.acknowledgeReferralFirstTouch).toHaveBeenCalledWith('user-1');
    act(() => vi.advanceTimersByTime(250));

    expect(mocks.user.referralModalVisible).toBe(false);
    expect(findCard()).toBeNull();
  });

  it('renders the low-credit variant when the urgent trigger is active', () => {
    runInAction(() => {
      mocks.user.canPopupReferralModal = false;
      mocks.user.referralModalVisible = false;
      mocks.user.referralUrgentVisible = true;
    });
    renderCard();
    act(() => vi.advanceTimersByTime(0));

    expect(container.textContent).toContain('Low on credits?');
    expect(container.textContent).toContain('Earn up to 900 credits per referral');
  });

  it('acknowledges the urgent trigger only after an explicit close', () => {
    runInAction(() => {
      mocks.user.canPopupReferralModal = false;
      mocks.user.referralModalVisible = false;
      mocks.user.referralUrgentVisible = true;
    });
    renderCard();
    act(() => vi.advanceTimersByTime(3_000));

    expect(mocks.acknowledgeReferralUrgent).not.toHaveBeenCalled();

    const closeButton = container.querySelector<HTMLButtonElement>(
      '[aria-label="Close invite friends card"]',
    );
    expect(closeButton).not.toBeNull();
    act(() => closeButton?.click());

    expect(mocks.acknowledgeReferralUrgent).toHaveBeenCalledWith('user-1');
  });

});
