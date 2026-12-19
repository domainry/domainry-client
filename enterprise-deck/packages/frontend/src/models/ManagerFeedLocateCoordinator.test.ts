import type { ChatTurnData } from '@verdent/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  ManagerFeedLocateCoordinator,
  type ManagerFeedLocateCoordinatorHost,
  type ManagerFeedLocateTransaction,
} from './ManagerFeedLocateCoordinator';
import type { SessionModel } from './SessionModel';
import type { VisibleTurnWindow } from './visibleTurnWindow';

vi.mock('./TopicStore', () => ({
  topicStore: {
    setActiveTab: vi.fn(),
  },
}));

vi.mock('../services/IPCService', () => ({
  ipcService: {
    sessions: {
      getHistoryWindow: vi.fn(),
    },
  },
}));

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  return { promise, resolve, reject };
}

function createEmptyVisibleWindow(): VisibleTurnWindow {
  return {
    turns: [],
    loadedStartIndex: 0,
    loadedEndIndex: 0,
    totalTurnCount: 0,
  };
}

function createHost(): ManagerFeedLocateCoordinatorHost {
  let transaction: ManagerFeedLocateTransaction | null = null;
  let nextKey = 1;
  const emptyWindow = createEmptyVisibleWindow();

  return {
    getFeedLocateTransaction: () => transaction,
    setFeedLocateTransaction: nextTransaction => {
      transaction = nextTransaction;
    },
    createFeedLocateTransactionKey: () => nextKey++,
    getActiveMainLocateContext: () => ({ sessionId: 'session-1', channelId: null }),
    getEmbeddedLocateSession: () => undefined,
    getGatewaySourceSession: () => ({ id: 'session-1' }) as SessionModel,
    getSelectedGatewayChannelId: () => null,
    getSelectedChannelIndependentSession: () => undefined,
    getCurrentViewVisibleWindow: () => emptyWindow,
    getCurrentViewHistoryState: () => undefined,
    setCurrentViewHistoryState: vi.fn(),
    setCurrentViewLoading: vi.fn(),
    shouldHideCurrentViewTurn: () => false,
    projectMainChatTurnsFromState: () => [] as ChatTurnData[],
    getMainHistorySessionId: () => 'session-1',
    incrementMainHistoryLoadGeneration: vi.fn(() => 1),
    getMainHistoryLoadGeneration: () => 1,
    abortPendingCurrentViewFetch: vi.fn(),
    beginPendingCurrentViewFetch: vi.fn(),
    isPendingCurrentViewFetch: () => false,
    clearPendingCurrentViewFetch: vi.fn(),
  };
}

describe('ManagerFeedLocateCoordinator', () => {
  it('continues resolving the latest requested main locate after a superseded request finishes', async () => {
    const host = createHost();
    const coordinator = new ManagerFeedLocateCoordinator(host);
    const firstLoad = createDeferred<null>();
    const loadAround = vi
      .spyOn(coordinator, 'loadHistoryAroundCurrentViewMessage')
      .mockImplementationOnce(() => firstLoad.promise)
      .mockImplementationOnce(async (_messageId, options) => {
        const locateTransaction = options?.locateTransaction;
        if (locateTransaction) {
          coordinator.commitTransaction({
            ...locateTransaction,
            index: 42,
          });
        }
        return {
          anchorIndex: 42,
          visibleWindow: createEmptyVisibleWindow(),
        };
      });

    const first = coordinator.startTransaction({
      surface: 'main',
      sessionId: 'session-1',
      channelId: null,
      targetMessageId: 10,
      historyStrategy: 'around-message',
    });
    const firstResolution = coordinator.resolveRequestedMainTransaction(first.key, {
      sessionId: 'session-1',
      channelId: null,
    });

    expect(loadAround).toHaveBeenCalledTimes(1);

    const second = coordinator.startTransaction({
      surface: 'main',
      sessionId: 'session-1',
      channelId: null,
      targetMessageId: 20,
      historyStrategy: 'around-message',
    });
    await coordinator.resolveRequestedMainTransaction(second.key, {
      sessionId: 'session-1',
      channelId: null,
    });

    expect(loadAround).toHaveBeenCalledTimes(1);

    firstLoad.resolve(null);
    await firstResolution;
    await Promise.resolve();

    expect(loadAround).toHaveBeenCalledTimes(2);
    expect(host.getFeedLocateTransaction()).toMatchObject({
      key: second.key,
      phase: 'window-committed',
      index: 42,
      targetMessageId: 20,
    });
  });
});
