import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCurrentMessageView } from './useCurrentMessageView';

const contextState = {
  session: {
    id: 'session-1',
    chatTurns: [],
    hasMoreHistory: false,
    isLoadingHistory: false,
    totalTurnCount: 0,
    loadedStartIndex: 0,
    loadedEndIndex: 0,
    loading: false,
    hasLoadedHistoryOnce: false,
    hasUsableHistoryCache: false,
    loadMoreHistory: vi.fn(async () => {}),
    loadHistory: vi.fn(async () => {}),
    initialize: vi.fn(async () => true),
    resumeStream: vi.fn(),
  },
  managerMode: false,
  managerSession: undefined as
    | {
        currentViewSession?: {
          id: string;
          gatewayChannelId?: string | null;
          orchestratorSessionId?: string | null;
        };
        currentViewId: string;
        currentViewHasLoaded: boolean;
        currentViewVisibleWindow: {
          turns: Array<{ userMessageId: number }>;
          loadedStartIndex: number;
          loadedEndIndex: number;
          totalTurnCount: number;
        };
        channelHasMore: boolean;
        channelIsLoading: boolean;
        loadMoreCurrentViewHistory: () => Promise<void>;
        loadCurrentViewHistory: () => Promise<void>;
      }
    | undefined,
};

vi.mock('./useChatMessageContext', () => ({
  useChatMessageContext: () => contextState,
}));

function HookProbe({
  onReady,
}: {
  onReady: (value: ReturnType<typeof useCurrentMessageView>) => void;
}) {
  const value = useCurrentMessageView();

  React.useEffect(() => {
    onReady(value);
  }, [onReady, value]);

  return null;
}

describe('useCurrentMessageView', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    contextState.session = {
      id: 'session-1',
      chatTurns: [],
      hasMoreHistory: false,
      isLoadingHistory: false,
      totalTurnCount: 0,
      loadedStartIndex: 0,
      loadedEndIndex: 0,
      loading: false,
      hasLoadedHistoryOnce: false,
      hasUsableHistoryCache: false,
      loadMoreHistory: vi.fn(async () => {}),
      loadHistory: vi.fn(async () => {}),
      initialize: vi.fn(async () => true),
      resumeStream: vi.fn(),
    };
    contextState.managerMode = false;
    contextState.managerSession = undefined;
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('does not treat live manager turns as a ready cached history window', async () => {
    const loadCurrentViewHistory = vi.fn(async () => {});
    contextState.managerMode = true;
    contextState.managerSession = {
      currentViewId: 'manager-view-1',
      currentViewHasLoaded: false,
      currentViewVisibleWindow: {
        turns: [{ userMessageId: 1 }],
        loadedStartIndex: 0,
        loadedEndIndex: 1,
        totalTurnCount: 1,
      },
      channelHasMore: true,
      channelIsLoading: false,
      loadMoreCurrentViewHistory: vi.fn(async () => {}),
      loadCurrentViewHistory,
    };

    let latest: ReturnType<typeof useCurrentMessageView> | null = null;

    await act(async () => {
      root.render(<HookProbe onReady={value => (latest = value)} />);
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(latest).not.toBeNull();
    expect(loadCurrentViewHistory).toHaveBeenCalledTimes(1);
  });

  it('initializes a regular session instead of loading history directly', async () => {
    const initialize = vi.fn(async () => {
      contextState.session = {
        ...contextState.session,
        hasLoadedHistoryOnce: true,
        hasUsableHistoryCache: true,
      };
      return true;
    });
    const loadHistory = vi.fn(async () => {});
    contextState.session = {
      ...contextState.session,
      hasLoadedHistoryOnce: false,
      hasUsableHistoryCache: false,
      initialize,
      loadHistory,
    };

    let latest: ReturnType<typeof useCurrentMessageView> | null = null;

    await act(async () => {
      root.render(<HookProbe onReady={value => (latest = value)} />);
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(latest).not.toBeNull();
    expect(initialize).toHaveBeenCalledTimes(1);
    expect(loadHistory).not.toHaveBeenCalled();
  });

  it('keeps a regular session view pending until initialize completes', async () => {
    let resolveInitialize: ((value: boolean) => void) | undefined;
    const initialize = vi.fn(
      () =>
        new Promise<boolean>(resolve => {
          resolveInitialize = resolve;
        }),
    );
    contextState.session = {
      ...contextState.session,
      hasLoadedHistoryOnce: false,
      initialize,
    };

    let latest: ReturnType<typeof useCurrentMessageView> | null = null;

    await act(async () => {
      root.render(<HookProbe onReady={value => (latest = value)} />);
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(latest).not.toBeNull();
    expect(initialize).toHaveBeenCalledTimes(1);
    expect(latest?.ready).toBe(false);

    await act(async () => {
      contextState.session = {
        ...contextState.session,
        hasLoadedHistoryOnce: true,
        hasUsableHistoryCache: true,
      };
      resolveInitialize?.(true);
      await Promise.resolve();
    });

    expect(latest?.ready).toBe(true);
  });

  it('resumes stream for a cached regular session', async () => {
    const initialize = vi.fn(async () => true);
    const resumeStream = vi.fn();
    contextState.session = {
      ...contextState.session,
      hasLoadedHistoryOnce: true,
      hasUsableHistoryCache: true,
      initialize,
      resumeStream,
    };

    let latest: ReturnType<typeof useCurrentMessageView> | null = null;

    await act(async () => {
      root.render(<HookProbe onReady={value => (latest = value)} />);
    });

    expect(latest).not.toBeNull();
    expect(latest?.ready).toBe(true);
    expect(resumeStream).toHaveBeenCalledTimes(1);
    expect(initialize).not.toHaveBeenCalled();
  });

  it('does not treat a failed history attempt as a usable cache', async () => {
    const initialize = vi.fn(async () => false);
    contextState.session = {
      ...contextState.session,
      hasLoadedHistoryOnce: true,
      hasUsableHistoryCache: false,
      initialize,
    };

    let latest: ReturnType<typeof useCurrentMessageView> | null = null;

    await act(async () => {
      root.render(<HookProbe onReady={value => (latest = value)} />);
      await Promise.resolve();
    });

    expect(initialize).toHaveBeenCalledTimes(1);
    expect(latest?.ready).toBe(false);
  });

  it('does not render a manager view owned by a different session', async () => {
    const loadCurrentViewHistory = vi.fn(async () => {});
    contextState.managerMode = true;
    contextState.session = {
      ...contextState.session,
      id: 'session-a',
    };
    contextState.managerSession = {
      currentViewSession: { id: 'session-b' },
      currentViewId: 'session-b:manager-main',
      currentViewHasLoaded: true,
      currentViewVisibleWindow: {
        turns: [{ userMessageId: 1 }],
        loadedStartIndex: 0,
        loadedEndIndex: 1,
        totalTurnCount: 1,
      },
      channelHasMore: true,
      channelIsLoading: false,
      loadMoreCurrentViewHistory: vi.fn(async () => {}),
      loadCurrentViewHistory,
    };

    let latest: ReturnType<typeof useCurrentMessageView> | null = null;

    await act(async () => {
      root.render(<HookProbe onReady={value => (latest = value)} />);
    });

    expect(latest).not.toBeNull();
    expect(latest?.ready).toBe(false);
    expect(latest?.viewId).toBe('session-a:manager');
    expect(latest?.chatTurns).toEqual([]);
    expect(loadCurrentViewHistory).not.toHaveBeenCalled();
  });

  it('renders an independent IM session owned by the routed manager session', async () => {
    contextState.managerMode = true;
    contextState.session = {
      ...contextState.session,
      id: 'manager-session',
    };
    contextState.managerSession = {
      currentViewSession: {
        id: 'line-channel-session',
        gatewayChannelId: 'line:line-bot:line-user',
        orchestratorSessionId: 'manager-session',
      },
      currentViewId: 'line-channel-session:manager-channel:line-user',
      currentViewHasLoaded: true,
      currentViewVisibleWindow: {
        turns: [{ userMessageId: 1 }],
        loadedStartIndex: 0,
        loadedEndIndex: 1,
        totalTurnCount: 1,
      },
      channelHasMore: false,
      channelIsLoading: false,
      loadMoreCurrentViewHistory: vi.fn(async () => {}),
      loadCurrentViewHistory: vi.fn(async () => {}),
    };

    let latest: ReturnType<typeof useCurrentMessageView> | null = null;

    await act(async () => {
      root.render(<HookProbe onReady={value => (latest = value)} />);
    });

    expect(latest?.ready).toBe(true);
    expect(latest?.viewId).toBe('line-channel-session:manager-channel:line-user');
    expect(latest?.chatTurns).toEqual([{ userMessageId: 1 }]);
  });
});
