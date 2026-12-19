import type { ChatTurnData } from '@verdent/shared';
import { makeObservable, observable, runInAction } from 'mobx';
import { observer } from 'mobx-react-lite';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ManagerFeedLocateTransaction } from '@/models/ManagerSessionModel';
import {
  createManagerReplyLocateTarget,
  createManagerSearchLocateTarget,
  resolveManagerFeedLocateIndex,
} from './managerFeedLocate';
import { useManagerFeedLocate } from './useManagerFeedLocate';

const topicStoreMock = vi.hoisted(() => ({
  setActiveTab: vi.fn(),
}));

vi.mock('@/models/TopicStore', () => ({
  topicStore: topicStoreMock,
}));

vi.mock('@/utils/logger', () => ({
  logger: {
    warn: vi.fn(),
  },
}));

function turn(ids: {
  userMessageId?: number | string | null;
  statusMessageId?: number | string;
  dbMsgId?: number | string;
}): ChatTurnData {
  return {
    userMessageId: ids.userMessageId,
    statusMessageId: ids.statusMessageId,
    agentWorkingTree: {
      id: 'tree',
      todos: [],
      messages: ids.dbMsgId
        ? [
            {
              id: `agent-${ids.dbMsgId}-0`,
              type: 'view',
              textType: 'text',
              status: 'finished',
              text: 'assistant',
              dbMsgId: ids.dbMsgId,
            },
          ]
        : [],
    },
  } as ChatTurnData;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });
  return { promise, resolve };
}

function visibleWindow({
  turns,
  loadedStartIndex,
  totalTurnCount = 100,
}: {
  turns: ChatTurnData[];
  loadedStartIndex: number;
  totalTurnCount?: number;
}) {
  return {
    turns,
    loadedStartIndex,
    loadedEndIndex: loadedStartIndex + turns.length,
    totalTurnCount,
  };
}

function historyResult(anchorIndex: number, window: ReturnType<typeof visibleWindow>) {
  return {
    anchorIndex,
    visibleWindow: window,
  };
}

function createManagerSessionMock() {
  let locateKey = 0;
  const managerSession = {
    feedLocateTransaction: null as ManagerFeedLocateTransaction | null,
    selectedGatewayChannelId: null as string | null,
    loadHistoryAroundCurrentViewMessage: vi.fn<
      (
        messageId: number,
        options?: {
          locateTransaction?: {
            key: number;
            surface: ManagerFeedLocateTransaction['surface'];
            sessionId: string;
            channelId: string | null;
            targetMessageId: number;
            surfaceHint?: ManagerFeedLocateTransaction['surfaceHint'];
            historyStrategy?: ManagerFeedLocateTransaction['historyStrategy'];
            highlight?: ManagerFeedLocateTransaction['highlight'];
            searchMatch?: ManagerFeedLocateTransaction['searchMatch'];
            onComplete?: ManagerFeedLocateTransaction['onComplete'];
            onFailed?: ManagerFeedLocateTransaction['onFailed'];
          };
        },
      ) => Promise<ReturnType<typeof historyResult> | null>
    >(),
    createFeedLocateTransactionKey: vi.fn(() => {
      locateKey += 1;
      return locateKey;
    }),
    startFeedLocateTransaction: vi.fn(
      (input: {
        surface: ManagerFeedLocateTransaction['surface'];
        sessionId: string;
        channelId: string | null;
        targetMessageId: number;
        surfaceHint?: ManagerFeedLocateTransaction['surfaceHint'];
        historyStrategy?: ManagerFeedLocateTransaction['historyStrategy'];
        highlight?: ManagerFeedLocateTransaction['highlight'];
        searchMatch?: ManagerFeedLocateTransaction['searchMatch'];
        onComplete?: ManagerFeedLocateTransaction['onComplete'];
        onFailed?: ManagerFeedLocateTransaction['onFailed'];
      }) => {
        const previous = managerSession.feedLocateTransaction;
        previous?.onFailed?.({
          key: previous.key,
          status: 'failed',
          reason: 'superseded',
        });
        const transaction: ManagerFeedLocateTransaction = {
          key: ++locateKey,
          surface: input.surface,
          sessionId: input.sessionId,
          channelId: input.channelId,
          index: null,
          targetMessageId: input.targetMessageId,
          surfaceHint: input.surfaceHint,
          historyStrategy: input.historyStrategy,
          highlight: input.highlight,
          searchMatch: input.searchMatch,
          onComplete: input.onComplete,
          onFailed: input.onFailed,
          phase: 'requested',
        };
        runInAction(() => {
          managerSession.feedLocateTransaction = transaction;
        });
        void Promise.resolve().then(() => {
          topicStoreMock.setActiveTab('chat');
          const currentIndex =
            input.historyStrategy !== 'around-message'
              ? resolveManagerFeedLocateIndex(
                  managerSession.currentViewVisibleWindow,
                  input.targetMessageId,
                )
              : null;
          if (currentIndex !== null) {
            managerSession.commitFeedLocateTransaction({
              ...input,
              key: transaction.key,
              index: currentIndex,
            });
          } else {
            void managerSession
              .loadHistoryAroundCurrentViewMessage(input.targetMessageId, {
                locateTransaction: {
                  ...input,
                  key: transaction.key,
                },
              })
              .then(result => {
                if (
                  result === null &&
                  managerSession.feedLocateTransaction?.key === transaction.key
                ) {
                  managerSession.failFeedLocateTransaction(transaction.key);
                }
              });
          }
        });
        return transaction;
      },
    ),
    commitFeedLocateTransaction: vi.fn(
      (input: {
        key: number;
        surface: ManagerFeedLocateTransaction['surface'];
        sessionId: string;
        channelId: string | null;
        index: number;
        targetMessageId: number;
        surfaceHint?: ManagerFeedLocateTransaction['surfaceHint'];
        historyStrategy?: ManagerFeedLocateTransaction['historyStrategy'];
        highlight?: ManagerFeedLocateTransaction['highlight'];
        searchMatch?: ManagerFeedLocateTransaction['searchMatch'];
        onComplete?: ManagerFeedLocateTransaction['onComplete'];
        onFailed?: ManagerFeedLocateTransaction['onFailed'];
      }) => {
        const transaction: ManagerFeedLocateTransaction = {
          key: input.key,
          surface: input.surface,
          sessionId: input.sessionId,
          channelId: input.channelId,
          index: input.index,
          targetMessageId: input.targetMessageId,
          surfaceHint: input.surfaceHint,
          historyStrategy: input.historyStrategy,
          highlight: input.highlight,
          searchMatch: input.searchMatch,
          onComplete: input.onComplete,
          onFailed: input.onFailed,
          phase: 'window-committed',
        };
        runInAction(() => {
          managerSession.feedLocateTransaction = transaction;
        });
        return transaction;
      },
    ),
    completeFeedLocateTransaction: vi.fn((key: number) => {
      runInAction(() => {
        if (managerSession.feedLocateTransaction?.key === key) {
          const transaction = managerSession.feedLocateTransaction;
          managerSession.feedLocateTransaction = null;
          transaction.onComplete?.({ key, status: 'completed' });
          transaction.afterLocate?.();
        }
      });
    }),
    failFeedLocateTransaction: vi.fn((key: number, reason = 'target-not-loaded') => {
      runInAction(() => {
        if (managerSession.feedLocateTransaction?.key === key) {
          const transaction = managerSession.feedLocateTransaction;
          managerSession.feedLocateTransaction = null;
          transaction.onFailed?.({
            key,
            status: 'failed',
            reason: reason as Parameters<NonNullable<ManagerFeedLocateTransaction['onFailed']>>[0]['reason'],
          });
        }
      });
    }),
    currentViewVisibleWindow: {
      turns: [] as ChatTurnData[],
      loadedStartIndex: 0,
    },
  };
  makeObservable(managerSession, {
    feedLocateTransaction: observable.ref,
    currentViewVisibleWindow: observable.ref,
  });
  return managerSession;
}

type HookResult = ReturnType<typeof useManagerFeedLocate>;

const HookHarness = observer(function HookHarness({
  managerSession,
  sessionId = 'session-1',
  routeMessageId,
  onResult,
}: {
  managerSession: ReturnType<typeof createManagerSessionMock>;
  sessionId?: string;
  routeMessageId?: number;
  onResult: (result: HookResult) => void;
}) {
  const result = useManagerFeedLocate({
    managerSession: managerSession as never,
    session: { id: sessionId } as never,
    sessionId,
    routeMessageId,
  });
  onResult(result);
  return null;
});

async function commitHistoryLocateTransaction(
  managerSession: ReturnType<typeof createManagerSessionMock>,
  result: ReturnType<typeof historyResult> | null,
  options?: Parameters<typeof managerSession.loadHistoryAroundCurrentViewMessage>[1],
) {
  if (result && options?.locateTransaction) {
    const index = resolveManagerFeedLocateIndex(
      result.visibleWindow,
      options.locateTransaction.targetMessageId,
    );
    if (index !== null) {
      runInAction(() => {
        managerSession.currentViewVisibleWindow = result.visibleWindow;
        managerSession.commitFeedLocateTransaction({
          ...options.locateTransaction,
          index,
        });
      });
    }
  }
  return result;
}

describe('useManagerFeedLocate', () => {
  let container: HTMLDivElement;
  let root: Root;
  let latest: HookResult;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    topicStoreMock.setActiveTab.mockReset();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('turns a currently visible manager locate target into a virtual scroll request', async () => {
    const managerSession = createManagerSessionMock();
    managerSession.currentViewVisibleWindow = {
      turns: [
        turn({ userMessageId: 11 }),
        turn({ userMessageId: 12 }),
        turn({ statusMessageId: 13, dbMsgId: 130 }),
      ],
      loadedStartIndex: 40,
    };

    await act(async () => {
      root.render(
        <HookHarness managerSession={managerSession} onResult={result => (latest = result)} />,
      );
    });

    await act(async () => {
      void latest.locateInFeed(createManagerSearchLocateTarget(12));
      await Promise.resolve();
    });

    expect(topicStoreMock.setActiveTab).toHaveBeenCalledWith('chat');
    expect(managerSession.loadHistoryAroundCurrentViewMessage).not.toHaveBeenCalled();
    expect(latest.scrollRequest).toMatchObject({
      key: 1,
      index: 41,
      scroll: { offset: 120 },
      messageId: 12,
      highlightTarget: {
        surface: { type: 'turn', messageId: 12 },
        style: 'search',
        durationMs: 800,
      },
    });
  });

  it('loads history when the locate target is not in the current visible window', async () => {
    const managerSession = createManagerSessionMock();
    const loadedResult = historyResult(
      41,
      visibleWindow({
        turns: [turn({ userMessageId: 11 }), turn({ userMessageId: 12 })],
        loadedStartIndex: 40,
      }),
    );
    managerSession.loadHistoryAroundCurrentViewMessage.mockImplementation((_messageId, options) =>
      commitHistoryLocateTransaction(managerSession, loadedResult, options),
    );
    managerSession.currentViewVisibleWindow = {
      turns: [turn({ userMessageId: 11 })],
      loadedStartIndex: 40,
    };

    await act(async () => {
      root.render(
        <HookHarness managerSession={managerSession} onResult={result => (latest = result)} />,
      );
    });

    await act(async () => {
      void latest.locateInFeed(createManagerSearchLocateTarget(12));
      await Promise.resolve();
    });

    expect(managerSession.loadHistoryAroundCurrentViewMessage).toHaveBeenCalledWith(12, {
      locateTransaction: expect.objectContaining({
        key: 1,
        targetMessageId: 12,
      }),
    });
  });

  it('loads an around-message window for global search even when the live window contains the target', async () => {
    const managerSession = createManagerSessionMock();
    const loadedResult = historyResult(
      41,
      visibleWindow({
        turns: [turn({ userMessageId: 11 }), turn({ userMessageId: 12 })],
        loadedStartIndex: 40,
      }),
    );
    managerSession.loadHistoryAroundCurrentViewMessage.mockImplementation((_messageId, options) =>
      commitHistoryLocateTransaction(managerSession, loadedResult, options),
    );
    managerSession.currentViewVisibleWindow = {
      turns: [turn({ userMessageId: 11 }), turn({ userMessageId: 12 })],
      loadedStartIndex: 40,
    };

    await act(async () => {
      root.render(
        <HookHarness managerSession={managerSession} onResult={result => (latest = result)} />,
      );
    });

    await act(async () => {
      void latest.locateInFeed(
        createManagerSearchLocateTarget(12, { historyStrategy: 'around-message' }),
      );
      await Promise.resolve();
    });

    expect(managerSession.loadHistoryAroundCurrentViewMessage).toHaveBeenCalledWith(12, {
      locateTransaction: expect.objectContaining({
        key: 1,
        targetMessageId: 12,
      }),
    });
    expect(latest.scrollRequest).toMatchObject({
      key: 1,
      index: 41,
      scroll: { offset: 120 },
      messageId: 12,
    });
  });

  it('carries feed search occurrence metadata on the existing virtual scroll request', async () => {
    const managerSession = createManagerSessionMock();
    managerSession.currentViewVisibleWindow = {
      turns: [turn({ userMessageId: 11 }), turn({ userMessageId: 12 })],
      loadedStartIndex: 40,
    };

    await act(async () => {
      root.render(
        <HookHarness managerSession={managerSession} onResult={result => (latest = result)} />,
      );
    });

    await act(async () => {
      void latest.locateInFeed(
        createManagerSearchLocateTarget(12, {
          searchMatch: {
            messageId: 12,
            role: 'user',
            query: 'hello',
            occurrenceIndex: 2,
          },
        }),
      );
    });

    expect(latest.scrollRequest).toMatchObject({
      key: 1,
      index: 41,
      scroll: { offset: 120 },
      messageId: 12,
      highlightTarget: undefined,
      searchMatch: {
        messageId: 12,
        role: 'user',
        query: 'hello',
        occurrenceIndex: 2,
      },
    });
  });

  it('uses the current visible window before loading history', async () => {
    const managerSession = createManagerSessionMock();
    managerSession.currentViewVisibleWindow = {
      turns: [turn({ userMessageId: 11 }), turn({ userMessageId: 12 })],
      loadedStartIndex: 40,
    };

    await act(async () => {
      root.render(
        <HookHarness managerSession={managerSession} onResult={result => (latest = result)} />,
      );
    });

    await act(async () => {
      void latest.locateInFeed(
        createManagerSearchLocateTarget(12, {
          searchMatch: {
            messageId: 12,
            role: 'user',
            query: 'hello',
            occurrenceIndex: 0,
          },
        }),
      );
    });

    expect(managerSession.loadHistoryAroundCurrentViewMessage).not.toHaveBeenCalled();
    expect(latest.scrollRequest).toMatchObject({
      key: 1,
      index: 41,
      messageId: 12,
      searchMatch: {
        messageId: 12,
        role: 'user',
        query: 'hello',
        occurrenceIndex: 0,
      },
    });
  });

  it('attaches completion callbacks to the emitted locate request', async () => {
    const managerSession = createManagerSessionMock();
    const onComplete = vi.fn();
    const onFailed = vi.fn();
    let locateResult: Promise<unknown> | undefined;
    managerSession.currentViewVisibleWindow = {
      turns: [turn({ userMessageId: 11 }), turn({ userMessageId: 12 })],
      loadedStartIndex: 40,
    };

    await act(async () => {
      root.render(
        <HookHarness managerSession={managerSession} onResult={result => (latest = result)} />,
      );
    });

    await act(async () => {
      locateResult = latest.locateInFeed(createManagerSearchLocateTarget(12), {
        onComplete,
        onFailed,
      });
      await Promise.resolve();
    });

    expect(latest.scrollRequest).toMatchObject({
      key: 1,
      index: 41,
      messageId: 12,
      onComplete: expect.any(Function),
      onFailed: expect.any(Function),
    });
    expect(onComplete).not.toHaveBeenCalled();

    await act(async () => {
      latest.scrollRequest?.onComplete?.({ key: 1, status: 'completed' });
      await locateResult;
    });

    expect(onComplete).toHaveBeenCalledWith({ key: 1, status: 'completed' });
    expect(onFailed).not.toHaveBeenCalled();
  });

  it('reports failed locate when history loading cannot find the target', async () => {
    const managerSession = createManagerSessionMock();
    const onFailed = vi.fn();
    managerSession.loadHistoryAroundCurrentViewMessage.mockResolvedValue(null);

    await act(async () => {
      root.render(
        <HookHarness managerSession={managerSession} onResult={result => (latest = result)} />,
      );
    });

    await act(async () => {
      await latest.locateInFeed(createManagerSearchLocateTarget(12), { onFailed });
    });

    expect(latest.scrollRequest).toBeUndefined();
    expect(onFailed).toHaveBeenCalledWith({
      key: 1,
      status: 'failed',
      reason: 'target-not-loaded',
    });
  });

  it('commits the locate request after loading an around-message history window', async () => {
    const managerSession = createManagerSessionMock();
    const locateLoad = deferred<ReturnType<typeof historyResult> | null>();
    managerSession.loadHistoryAroundCurrentViewMessage.mockImplementation(async (_messageId, options) => {
      const result = await locateLoad.promise;
      return commitHistoryLocateTransaction(managerSession, result, options);
    });

    await act(async () => {
      root.render(
        <HookHarness managerSession={managerSession} onResult={result => (latest = result)} />,
      );
    });

    await act(async () => {
      void latest.locateInFeed(createManagerSearchLocateTarget(12));
      await Promise.resolve();
    });

    expect(latest.scrollRequest).toBeUndefined();

    await act(async () => {
      locateLoad.resolve(
        historyResult(
          41,
          {
            turns: [turn({ userMessageId: 11 }), turn({ userMessageId: 12 })],
            loadedStartIndex: 40,
            loadedEndIndex: 42,
            totalTurnCount: 100,
          },
        ),
      );
      await locateLoad.promise;
    });

    expect(latest.scrollRequest).toMatchObject({
      key: 1,
      index: 41,
      scroll: { offset: 120 },
      messageId: 12,
    });
  });

  it('resolves assistant db message ids even when the loaded turn stores them as strings', async () => {
    const managerSession = createManagerSessionMock();
    managerSession.currentViewVisibleWindow = {
      turns: [turn({ userMessageId: 11 }), turn({ userMessageId: 12, dbMsgId: '130' })],
      loadedStartIndex: 40,
    };

    await act(async () => {
      root.render(
        <HookHarness managerSession={managerSession} onResult={result => (latest = result)} />,
      );
    });

    await act(async () => {
      void latest.locateInFeed(createManagerSearchLocateTarget(130));
      await Promise.resolve();
    });

    expect(latest.scrollRequest).toMatchObject({
      key: 1,
      index: 41,
      scroll: { offset: 120 },
      messageId: 130,
      highlightTarget: {
        surface: { type: 'turn', messageId: 130 },
        style: 'search',
        durationMs: 800,
      },
    });
  });

  it('highlights task-card search targets on the status message surface', async () => {
    const managerSession = createManagerSessionMock();
    managerSession.currentViewVisibleWindow = {
      turns: [turn({ userMessageId: 11 }), turn({ statusMessageId: 13 })],
      loadedStartIndex: 40,
    };

    await act(async () => {
      root.render(
        <HookHarness managerSession={managerSession} onResult={result => (latest = result)} />,
      );
    });

    await act(async () => {
      void latest.locateInFeed(createManagerSearchLocateTarget(13, { surfaceHint: 'task-card' }));
      await Promise.resolve();
    });

    expect(latest.scrollRequest).toMatchObject({
      key: 1,
      index: 41,
      scroll: { offset: 120 },
      messageId: 13,
      highlightTarget: {
        surface: { type: 'task-card', messageId: 13 },
        style: 'search',
        durationMs: 800,
      },
    });
  });

  it('keeps stale locate requests from overwriting the latest request', async () => {
    const first = deferred<ReturnType<typeof historyResult> | null>();
    const second = deferred<ReturnType<typeof historyResult> | null>();
    const managerSession = createManagerSessionMock();
    managerSession.loadHistoryAroundCurrentViewMessage
      .mockImplementationOnce(async (_messageId, options) => {
        const result = await first.promise;
        if (options?.locateTransaction?.key === 2) {
          return commitHistoryLocateTransaction(managerSession, result, options);
        }
        return result;
      })
      .mockImplementationOnce(async (_messageId, options) => {
        const result = await second.promise;
        return commitHistoryLocateTransaction(managerSession, result, options);
      });
    managerSession.currentViewVisibleWindow = {
      turns: [turn({ userMessageId: 10 })],
      loadedStartIndex: 0,
    };

    await act(async () => {
      root.render(
        <HookHarness managerSession={managerSession} onResult={result => (latest = result)} />,
      );
    });

    const firstTarget = createManagerSearchLocateTarget(20);
    const secondTarget = createManagerReplyLocateTarget({
      threadMessageId: 99,
      parentMsgId: 30,
      replyTurns: [],
      assistantMessageId: 'agent-300-0',
      surfaceMessageId: 300,
    });

    if (!secondTarget) throw new Error('expected second locate target');
    await act(async () => {
      void latest.locateInFeed(firstTarget);
      void latest.locateInFeed(secondTarget);
      await Promise.resolve();
    });

    await act(async () => {
      second.resolve(
        historyResult(
          6,
          visibleWindow({
            turns: [turn({ statusMessageId: 20 }), turn({ statusMessageId: 30, dbMsgId: 300 })],
            loadedStartIndex: 5,
          }),
        ),
      );
      await second.promise;
    });

    expect(latest.scrollRequest).toMatchObject({
      key: 2,
      index: 6,
      scroll: { offset: 120 },
      messageId: 30,
      highlightTarget: {
        surface: { type: 'assistant-block', messageId: 300, assistantMessageId: 'agent-300-0' },
        style: 'reply',
        durationMs: 800,
      },
    });

    await act(async () => {
      first.resolve(
        historyResult(
          5,
          visibleWindow({
            turns: [turn({ statusMessageId: 20 })],
            loadedStartIndex: 5,
          }),
        ),
      );
      await first.promise;
    });
    expect(latest.scrollRequest?.key).toBe(2);
  });

  it('consumes route message ids through the same locate path only once per session/message', async () => {
    const managerSession = createManagerSessionMock();
    managerSession.currentViewVisibleWindow = {
      turns: [turn({ userMessageId: 10 })],
      loadedStartIndex: 40,
    };

    await act(async () => {
      root.render(
        <HookHarness
          managerSession={managerSession}
          routeMessageId={10}
          onResult={result => (latest = result)}
        />,
      );
    });

    expect(managerSession.loadHistoryAroundCurrentViewMessage).not.toHaveBeenCalled();
    expect(latest.scrollRequest?.highlightTarget).toEqual({
      surface: { type: 'turn', messageId: 10 },
      style: 'route',
      durationMs: 2200,
    });

    await act(async () => {
      root.render(
        <HookHarness
          managerSession={managerSession}
          routeMessageId={10}
          onResult={result => (latest = result)}
        />,
      );
    });

    expect(managerSession.loadHistoryAroundCurrentViewMessage).not.toHaveBeenCalled();
  });
});
