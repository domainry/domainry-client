import { useMemoizedFn } from 'ahooks';
import { useEffect, useRef, useState } from 'react';

import type { ChatTurnData, DiffStatusMeta, TurnBoundaryId } from '@verdent/shared';

import type { ModelTransport } from '@/models/modelTransport';
import { ipcService } from '@/services/IPCService';
import { shouldHydrateDiffSummary } from '../MessageList/assistant-message/assistantMessageGuards';
import {
  getHydratedDiffStatusTurnKey,
  shouldApplyHydratedDiffStatus,
  shouldFetchHydratedDiffStatus,
} from './shouldFetchHydratedDiffStatus';

export function hasResolvedDiffStatusMeta(
  diffStatus: DiffStatusMeta | null | undefined,
): diffStatus is DiffStatusMeta {
  return diffStatus?.fileChangesCount != null;
}

/**
 * 解析某个 turn 的 diff 状态：优先使用 checkpoint metadata 中已解析的结果，
 * 缺失时按需向主进程 hydrate。整个 hydration 逻辑集中在此，供 DiffSummaryCard 与
 * TurnItem（用于 MyCreations 中展示 md 改动）共用，避免重复的 IPC 请求。
 */
export function useHydratedDiffStatus(
  turn: ChatTurnData | null | undefined,
  sessionId: string,
  transport: Pick<ModelTransport, 'sessions'> = ipcService,
): DiffStatusMeta | null {
  const [hydrated, setHydrated] = useState<{
    turnKey: string;
    status: DiffStatusMeta;
  } | null>(null);

  const userMessageId = turn?.userMessageId;
  const statusMessageId = turn?.statusMessageId;
  const checkpointMetadata = turn?.metadata?.checkpoint;
  const resolvedCheckpointMetadata = hasResolvedDiffStatusMeta(checkpointMetadata)
    ? checkpointMetadata
    : null;
  const currentTurnKey = getHydratedDiffStatusTurnKey(userMessageId, statusMessageId);
  const hydratedTurnKey = hydrated?.turnKey ?? null;
  const hydratedStatus = hydrated?.status ?? null;
  const appliedHydratedStatus = hydratedTurnKey === currentTurnKey ? hydratedStatus : null;
  const diffStatus = resolvedCheckpointMetadata ?? appliedHydratedStatus;
  const shouldFetchDiffStatus = shouldFetchHydratedDiffStatus(
    turn,
    currentTurnKey,
    hydratedTurnKey,
    hydratedStatus,
  );
  const activeHydrationTurnKeyRef = useRef<string | null>(null);

  const hydrateDiffStatus = useMemoizedFn(
    async (uid: TurnBoundaryId, sid: TurnBoundaryId, requestTurnKey: string) => {
      if (turn && shouldHydrateDiffSummary(turn)) {
        const nextDiffStatus = await transport.sessions.getAndUpdateDiffStatus(sessionId, uid, sid);
        if (
          nextDiffStatus &&
          shouldApplyHydratedDiffStatus(requestTurnKey, activeHydrationTurnKeyRef.current)
        ) {
          setHydrated({ turnKey: requestTurnKey, status: nextDiffStatus });
        }
      }
    },
  );

  useEffect(() => {
    if (resolvedCheckpointMetadata || !currentTurnKey) {
      activeHydrationTurnKeyRef.current = null;
      setHydrated(prev => (prev === null ? prev : null));
      return;
    }
    if (shouldFetchDiffStatus && userMessageId && statusMessageId) {
      activeHydrationTurnKeyRef.current = currentTurnKey;
      void hydrateDiffStatus(userMessageId, statusMessageId, currentTurnKey).catch(() => undefined);
      return () => {
        if (shouldApplyHydratedDiffStatus(currentTurnKey, activeHydrationTurnKeyRef.current)) {
          activeHydrationTurnKeyRef.current = null;
        }
      };
    }
    if (!shouldApplyHydratedDiffStatus(currentTurnKey, hydratedTurnKey)) {
      setHydrated(prev => (prev === null ? prev : null));
    }
  }, [
    resolvedCheckpointMetadata,
    currentTurnKey,
    userMessageId,
    statusMessageId,
    shouldFetchDiffStatus,
    hydrateDiffStatus,
    hydratedTurnKey,
  ]);

  return diffStatus;
}
