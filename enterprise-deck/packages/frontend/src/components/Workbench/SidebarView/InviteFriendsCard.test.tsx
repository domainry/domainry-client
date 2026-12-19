import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

vi.mock('./InviteFriendsGift', () => ({
  InviteFriendsGift: () => null,
}));

import { InviteFriendsCard, type InviteFriendsCardProps } from './InviteFriendsCard';

describe('InviteFriendsCard successful display', () => {
  let container: HTMLDivElement;
  let root: Root;
  let onDisplay: ReturnType<typeof vi.fn>;
  let onClose: ReturnType<typeof vi.fn>;
  let onCloseComplete: ReturnType<typeof vi.fn>;

  const renderCard = (overrides: Partial<InviteFriendsCardProps> = {}) => {
    const props: InviteFriendsCardProps = {
      visible: true,
      isSidebarVisible: true,
      isGiftPlaybackReady: true,
      variant: 'first-touch',
      onDisplay,
      onViewDetails: vi.fn(),
      onClose,
      onCloseComplete,
      ...overrides,
    };
    act(() =>
      root.render(
        <I18nProvider i18n={i18n}>
          <InviteFriendsCard {...props} />
        </I18nProvider>,
      ),
    );
  };

  const setPageVisibility = (visibilityState: DocumentVisibilityState) => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: visibilityState,
    });
    act(() => document.dispatchEvent(new Event('visibilitychange')));
  };

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers();
    setPageVisibility('visible');
    onDisplay = vi.fn();
    onClose = vi.fn();
    onCloseComplete = vi.fn();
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

  it('reports display only after three continuous visible seconds', () => {
    renderCard();

    act(() => vi.advanceTimersByTime(2_999));
    expect(onDisplay).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(onDisplay).toHaveBeenCalledTimes(1);

    act(() => vi.advanceTimersByTime(3_000));
    expect(onDisplay).toHaveBeenCalledTimes(1);
  });

  it('restarts the three-second window after the page becomes visible again', () => {
    renderCard();
    act(() => vi.advanceTimersByTime(2_000));

    setPageVisibility('hidden');
    act(() => vi.advanceTimersByTime(5_000));
    expect(onDisplay).not.toHaveBeenCalled();

    setPageVisibility('visible');
    act(() => vi.advanceTimersByTime(2_999));
    expect(onDisplay).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(onDisplay).toHaveBeenCalledTimes(1);
  });

  it('reports an active close immediately and cancels the pending display report', () => {
    renderCard();
    act(() => vi.advanceTimersByTime(1_000));

    const closeButton = container.querySelector<HTMLButtonElement>(
      '[aria-label="Close invite friends card"]',
    );
    expect(closeButton).not.toBeNull();
    act(() => closeButton?.click());

    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(5_000));
    expect(onDisplay).not.toHaveBeenCalled();
  });
});
