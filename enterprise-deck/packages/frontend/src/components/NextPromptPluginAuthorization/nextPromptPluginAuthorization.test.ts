import type { ComposioIntegrationItem } from '@verdent/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  items: [] as ComposioIntegrationItem[],
  integrationChanged: undefined as (() => void) | undefined,
  removeListener: vi.fn(),
  getCachedCatalog: vi.fn(),
}));

vi.mock('@/components/AppViewModel', () => ({
  appViewModel: { showErrorToast: vi.fn() },
}));

vi.mock('@/components/SettingsPage/pluginConstants', () => ({
  integrationApi: {
    activateAndRefresh: vi.fn(),
    connect: vi.fn(),
    getCachedCatalog: mocks.getCachedCatalog,
  },
}));

vi.mock('@/services/IPCService', () => ({
  ipcEvent: {
    on: vi.fn((_eventName: string, callback: () => void) => {
      mocks.integrationChanged = callback;
      return mocks.removeListener;
    }),
  },
}));

function createPlugin(
  authStatus: ComposioIntegrationItem['authStatus'],
): ComposioIntegrationItem {
  return {
    id: 'slack',
    provider: 'composio',
    toolkitSlug: 'slack',
    displayName: 'Slack',
    description: 'Send messages',
    defaultPrompt: 'Send a message',
    authRequired: true,
    authStatus,
    enabled: false,
    available: authStatus === 'connected',
    toolCount: 3,
  };
}

describe('waitForIntegrationConnected', () => {
  beforeEach(() => {
    mocks.items = [createPlugin('not_connected')];
    mocks.integrationChanged = undefined;
    mocks.getCachedCatalog.mockImplementation(async () => mocks.items);
    vi.clearAllMocks();
  });

  it('waits for the integration changed event before resolving connected state', async () => {
    const { waitForIntegrationConnected } = await import('./nextPromptPluginAuthorization');
    const controller = new AbortController();
    const waiting = waitForIntegrationConnected(
      'slack',
      new Date(Date.now() + 60_000).toISOString(),
      controller.signal,
    );
    await vi.waitFor(() => expect(mocks.getCachedCatalog).toHaveBeenCalled());

    mocks.items = [createPlugin('connected')];
    mocks.integrationChanged?.();

    await expect(waiting).resolves.toMatchObject({
      toolkitSlug: 'slack',
      authStatus: 'connected',
    });
    expect(mocks.removeListener).toHaveBeenCalledOnce();
  });

  it('cleans up and rejects when a newer request aborts the wait', async () => {
    const { waitForIntegrationConnected } = await import('./nextPromptPluginAuthorization');
    const controller = new AbortController();
    const waiting = waitForIntegrationConnected(
      'slack',
      new Date(Date.now() + 60_000).toISOString(),
      controller.signal,
    );

    controller.abort();

    await expect(waiting).rejects.toMatchObject({ name: 'AbortError' });
    expect(mocks.removeListener).toHaveBeenCalledOnce();
  });
});
