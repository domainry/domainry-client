import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const integrationTransport = { disconnect: vi.fn() };
  const eventSource = { on: vi.fn(() => vi.fn()) };
  const cloudApi = {
    disconnect: vi.fn().mockResolvedValue({ disconnected: true }),
  };
  return {
    cloudApi,
    createIntegrationApi: vi.fn(() => cloudApi),
    eventSource,
    integrationTransport,
  };
});

vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('../../../common/MainRouteHeader', () => ({
  MainRouteHeader: () => null,
}));
vi.mock('../MainTitleBar', () => ({ MainTitleBar: () => null }));
vi.mock('../../../SettingsPage/pluginConstants', () => ({
  createIntegrationApi: mocks.createIntegrationApi,
}));
vi.mock('../../../SettingsPage/IntegrationSection', () => ({
  IntegrationSection: ({
    dataSource,
  }: {
    dataSource?: {
      api: typeof mocks.cloudApi;
      cacheScope: string;
      eventSource: typeof mocks.eventSource;
    };
  }) => (
    <button
      type='button'
      data-cache-scope={dataSource?.cacheScope}
      onClick={() =>
        void dataSource?.api.disconnect({
          toolkitSlug: 'googlecalendar',
          connectedAccountId: 'ca_calendar',
        })
      }
    >
      Remove Google Calendar
    </button>
  ),
}));
vi.mock('../../../../models/AppController', () => ({
  appController: {
    user: { userId: 'user-1' },
    getProjectByRef: vi.fn(() => ({
      sourceKind: 'cloud',
      transport: { integration: mocks.integrationTransport },
      eventSource: mocks.eventSource,
    })),
  },
}));


describe('Desktop IntegrationView', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

});
