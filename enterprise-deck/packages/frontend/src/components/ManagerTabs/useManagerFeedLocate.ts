import type { MessageFeedLocateRequest } from '@/components/ChatMessage/components/MessageList';
import type { FeedLocateResult } from '@/components/ConversationSearch/feedLocate';
import type { ManagerSessionModel } from '@/models/ManagerSessionModel';
import type { SessionModel } from '@/models/SessionModel';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ManagerFeedLocateTarget } from './managerFeedLocate';
import {
  createManagerFeedLocateRequest,
  createManagerRouteLocateTarget,
  resolveManagerFeedLocateIndex,
} from './managerFeedLocate';

interface UseManagerFeedLocateOptions {
  managerSession: ManagerSessionModel;
  session: SessionModel | null | undefined;
  sessionId: string;
  routeMessageId?: number;
}

interface LocateInFeedOptions {
  onComplete?: (result: FeedLocateResult) => void;
  onFailed?: (result: FeedLocateResult) => void;
}

export function useManagerFeedLocate({
  managerSession,
  session,
  sessionId,
  routeMessageId,
}: UseManagerFeedLocateOptions) {
  const consumedRouteMessageRef = useRef<string | null>(null);
  const [failedRouteLocateKey, setFailedRouteLocateKey] = useState<string | null>(null);

  const settleLocateResult = useCallback(
    (result: FeedLocateResult) => {
      if (result.status === 'completed') {
        managerSession.completeFeedLocateTransaction(result.key);
      } else {
        managerSession.failFeedLocateTransaction(result.key, result.reason);
      }
    },
    [managerSession],
  );

  const locateInFeed = useCallback(
    (target: ManagerFeedLocateTarget, options?: LocateInFeedOptions): Promise<FeedLocateResult> => {
      return new Promise<FeedLocateResult>(resolve => {
        managerSession.startFeedLocateTransaction({
          surface: 'main',
          sessionId,
          channelId: managerSession.selectedGatewayChannelId ?? null,
          targetMessageId: target.messageId,
          surfaceHint: target.highlight?.surfaceHint,
          historyStrategy: target.historyStrategy,
          highlight: target.highlight,
          searchMatch: target.searchMatch,
          onComplete: result => {
            if (result.status === 'completed') {
              options?.onComplete?.(result);
            }
            resolve(result);
          },
          onFailed: result => {
            options?.onFailed?.(result);
            resolve(result);
          },
        });
      });
    },
    [managerSession, sessionId],
  );

  const transaction = managerSession.feedLocateTransaction;

  useEffect(() => {
    if (!session || !routeMessageId || session.id !== sessionId) return;
    const key = `${sessionId}:${routeMessageId}`;
    if (consumedRouteMessageRef.current === key) return;
    consumedRouteMessageRef.current = key;
    setFailedRouteLocateKey(null);

    void locateInFeed(createManagerRouteLocateTarget(routeMessageId)).then(result => {
      if (consumedRouteMessageRef.current !== key) return;
      if (result.status === 'failed') {
        setFailedRouteLocateKey(key);
      }
    });
  }, [locateInFeed, routeMessageId, session, sessionId]);

  const routeLocateKey = routeMessageId ? `${sessionId}:${routeMessageId}` : null;
  const routeLocateFailed = routeLocateKey !== null && failedRouteLocateKey === routeLocateKey;

  const scrollRequest = useMemo<MessageFeedLocateRequest | undefined>(() => {
    if (!transaction) return undefined;
    if (transaction.surface !== 'main') return undefined;
    if (transaction.sessionId !== sessionId) return undefined;
    if ((transaction.channelId ?? null) !== (managerSession.selectedGatewayChannelId ?? null)) {
      return undefined;
    }
    if (transaction.phase !== 'window-committed') return undefined;
    const currentIndex = resolveManagerFeedLocateIndex(
      managerSession.currentViewVisibleWindow,
      transaction.targetMessageId,
    );
    if (currentIndex === null) return undefined;
    return createManagerFeedLocateRequest({
      key: transaction.key,
      index: currentIndex,
      target: {
        messageId: transaction.targetMessageId,
        highlight: transaction.highlight,
        searchMatch: transaction.searchMatch,
      },
      onComplete: settleLocateResult,
      onFailed: settleLocateResult,
    });
  }, [
    managerSession.currentViewVisibleWindow,
    managerSession.selectedGatewayChannelId,
    sessionId,
    settleLocateResult,
    transaction,
  ]);

  return { locateInFeed, scrollRequest, routeLocateFailed };
}
