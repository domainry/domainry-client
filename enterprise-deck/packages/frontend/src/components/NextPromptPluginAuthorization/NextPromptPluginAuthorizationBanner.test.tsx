import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  pending: {
    requestId: 'request-1',
    sessionId: 'session-1',
    prompt: 'Send to Slack',
    plugin: {
      id: 'slack',
      provider: 'composio' as const,
      toolkitSlug: 'slack',
      displayName: 'Slack',
      description: 'Send messages',
      defaultPrompt: 'Send a message',
      authRequired: true,
      authStatus: 'not_connected' as const,
      enabled: false,
      available: false,
      toolCount: 3,
    },
    status: 'idle' as 'idle' | 'authenticating' | 'failed',
    onSend: vi.fn(),
  },
  skip: vi.fn(),
  cancel: vi.fn(),
  authenticate: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('./nextPromptPluginAuthorization', () => ({
  nextPromptPluginAuthorizationController: {
    getPending: vi.fn(() => mocks.pending),
    skip: mocks.skip,
    cancel: mocks.cancel,
    authenticate: mocks.authenticate,
  },
}));

vi.mock('@/components/SettingsPage/pluginConstants', () => ({
  getPluginDisplayName: (plugin: { displayName: string }) => plugin.displayName,
  getPluginIcon: () => '/slack.svg',
}));

vi.mock('@/components/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light' }),
}));

describe('NextPromptPluginAuthorizationBanner', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    i18n.activate('en', {});
    mocks.pending.status = 'idle';
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.clearAllMocks();
  });

  it('renders the responsive authorization actions above the input surface', async () => {
    const { NextPromptPluginAuthorizationBanner } = await import(
      './NextPromptPluginAuthorizationBanner'
    );
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <NextPromptPluginAuthorizationBanner sessionId='session-1' />
        </I18nProvider>,
      );
    });

    expect(container.textContent).toContain('Connect with Slack');
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/slack.svg');
    expect(container.firstElementChild?.className).toContain('flex-wrap');

    const buttons = Array.from(container.querySelectorAll('button'));
    act(() => buttons[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    act(() => buttons[1]?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(mocks.skip).toHaveBeenCalledWith('session-1');
    expect(mocks.authenticate).toHaveBeenCalledWith('session-1');
  });

  it('cancels pending authorization when the session changes or the banner unmounts', async () => {
    const { NextPromptPluginAuthorizationBanner } = await import(
      './NextPromptPluginAuthorizationBanner'
    );
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <NextPromptPluginAuthorizationBanner sessionId='session-1' />
        </I18nProvider>,
      );
    });

    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <NextPromptPluginAuthorizationBanner sessionId='session-2' />
        </I18nProvider>,
      );
    });
    expect(mocks.cancel).toHaveBeenCalledWith('session-1', 'request-1');

    act(() => root.unmount());
    expect(mocks.cancel).toHaveBeenCalledWith('session-2', 'request-1');
    root = createRoot(container);
  });
});
