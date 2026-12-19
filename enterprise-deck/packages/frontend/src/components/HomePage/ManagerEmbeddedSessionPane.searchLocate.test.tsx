import type React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  managerSession: {
    currentViewChatTurns: [],
    session: null,
    isNewCommandTurn: vi.fn(() => false),
    shouldHideNotificationTurn: vi.fn(() => false),
    feedLocateTransaction: null as {
      key: number;
      surface: 'embedded';
      sessionId: string;
      channelId: string | null;
      index: number | null;
      targetMessageId: number;
      phase: 'requested' | 'window-committed';
    } | null,
    commitFeedLocateTransaction: vi.fn(input => {
      const transaction = {
        ...input,
        phase: 'window-committed' as const,
      };
      mocks.managerSession.feedLocateTransaction = transaction;
      return transaction;
    }),
    completeFeedLocateTransaction: vi.fn((key: number) => {
      if (mocks.managerSession.feedLocateTransaction?.key === key) {
        mocks.managerSession.feedLocateTransaction = null;
      }
    }),
    failFeedLocateTransaction: vi.fn((key: number) => {
      if (mocks.managerSession.feedLocateTransaction?.key === key) {
        mocks.managerSession.feedLocateTransaction = null;
      }
    }),
    embeddedSessionPane: {
      selectedSessionId: 'session-1',
    },
  },
}));

function formatMessage(strings: TemplateStringsArray, values: unknown[]): string {
  return strings.reduce(
    (result, part, index) => result + part + (index < values.length ? String(values[index]) : ''),
    '',
  );
}

vi.mock('@lingui/react', () => ({
  useLingui: () => ({}),
}));

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => formatMessage(strings, values),
}));

vi.mock('@/services/IPCService', () => ({
  ipcEvent: { on: vi.fn(() => vi.fn()), removeAllListeners: vi.fn() },
  ipcService: new Proxy({}, { get: () => vi.fn() }),
}));

vi.mock('@/components/AppViewModel', () => ({
  appViewModel: {
    showErrorToast: vi.fn(),
  },
}));

vi.mock('@/models/AppController', () => ({
  appController: {
    settings: {},
    managerSession: mocks.managerSession,
  },
}));

vi.mock('@/components/Motion', () => ({
  Motion: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/SessionConversationSurface', () => ({
  SessionConversationSurface: ({ scrollerId }: { scrollerId: string }) => (
    <div id={scrollerId} data-testid='session-surface'>
      <div data-user-message-id='101' />
    </div>
  ),
}));

vi.mock('../ConversationSearch/feedLocate', async importOriginal => {
  const actual = await importOriginal<typeof import('../ConversationSearch/feedLocate')>();
  const React = await import('react');
  return {
    ...actual,
    FeedLocateExecutionProvider: ({
      value,
      children,
    }: {
      value: import('../ConversationSearch/feedLocate').FeedLocateExecutionContextValue;
      children?: React.ReactNode;
    }) => {
      React.useEffect(() => {
        value.projectRequest?.onComplete?.({
          key: value.projectRequest.key,
          status: 'completed',
        });
      }, [value]);
      return <>{children}</>;
    },
  };
});

vi.mock('@/services/WindowNavigationService', () => ({
  openSessionTarget: vi.fn(),
}));

vi.mock('@verdent/design', () => ({
  Spinner: () => <div data-testid='spinner' />,
}));

vi.mock('@verdent/design/icons', () => ({
  BackIcon: () => <span />,
  ClosureIcon: () => <span />,
  ExpandLargeWindowIcon: () => <span />,
  SquareEnlargeIcon: () => <span />,
  SquareShrinkIcon: () => <span />,
  TodoIcon: () => <span />,
}));

vi.mock('@verdent/design/v2', () => ({
  IconButton: ({ onPress }: { onPress?: () => void }) => <button type='button' onClick={onPress} />,
}));

vi.mock('../AddToChat', () => ({
  AddToChatProvider: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  AddToChatTarget: { Main: 'main' },
  useAddToChatControllerBinding: () => vi.fn(),
}));

vi.mock('../Chatbox/logChatbox', () => ({
  logChatboxStop: vi.fn(),
}));

vi.mock('../ProjectPage/SessionHeader', () => ({
  SessionHeader: () => <div data-testid='session-header' />,
}));

vi.mock('./createEmbeddedSessionViewModels', () => ({
  createEmbeddedSessionViewModels: (project: unknown, workspace: unknown) => ({
    projectView: project,
    workspaceView: workspace,
  }),
}));

vi.mock('./logHome', () => ({
  logManagerPanelDisplay: vi.fn(),
}));

import { ManagerEmbeddedSessionPane } from './ManagerEmbeddedSessionPane';

describe('ManagerEmbeddedSessionPane search locate', () => {
  let container: HTMLDivElement;
  let root: Root;
  const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
  const originalCancelAnimationFrame = globalThis.cancelAnimationFrame;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.clearAllMocks();
    mocks.managerSession.feedLocateTransaction = null;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    globalThis.requestAnimationFrame = callback => {
      callback(0);
      return 0;
    };
    globalThis.cancelAnimationFrame = () => {};
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    globalThis.requestAnimationFrame = originalRequestAnimationFrame;
    globalThis.cancelAnimationFrame = originalCancelAnimationFrame;
  });

  it('loads and completes an embedded feed locate transaction through the feed locate executor', async () => {
    mocks.managerSession.feedLocateTransaction = {
      key: 9,
      surface: 'embedded',
      sessionId: 'session-1',
      channelId: null,
      index: 0,
      targetMessageId: 101,
      phase: 'window-committed',
    };
    const session = {
      id: 'session-1',
      name: 'Task title',
      status: 'idle',
      lastTurn: null,
      chatboxData: { configedByUser: true },
      lastModelConfig: null,
      updateChatboxAgentConfigData: vi.fn(),
      setTelemetryContext: vi.fn(),
    };

    await act(async () => {
      root.render(
        <ManagerEmbeddedSessionPane
          session={session as never}
          project={{ id: 1, name: 'Demo Project' } as never}
          workspace={{ name: 'main' } as never}
          projectId={1}
          onClose={() => {}}
        />,
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mocks.managerSession.completeFeedLocateTransaction).toHaveBeenCalledWith(9);
  });
});
