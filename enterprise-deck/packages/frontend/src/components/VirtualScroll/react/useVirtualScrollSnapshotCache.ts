import { useCallback } from 'react';

import type {
  VirtualWindowEngine,
  ViewSnapshot,
} from '../engine/VirtualWindowEngine';
import { viewportPositionStore } from '../position/ViewportPositionStore';

function debugSnapshotCache(event: string, payload: Record<string, unknown>): void {
  if (process.env.NODE_ENV !== 'development') return;
  console.debug('[VirtualScroll manager probe]', {
    event,
    ...payload,
  });
}

interface UseVirtualScrollSnapshotCacheOptions {
  engine: VirtualWindowEngine;
}

interface UseVirtualScrollSnapshotCacheResult {
  getSnapshotForView: (viewKey: string) => ViewSnapshot | null;
  saveSnapshotForView: (viewKey: string, revision: number) => void;
}

export function useVirtualScrollSnapshotCache({
  engine,
}: UseVirtualScrollSnapshotCacheOptions): UseVirtualScrollSnapshotCacheResult {
  const getSnapshotForView = useCallback((viewKey: string) => {
    const snapshot = viewportPositionStore.read(viewKey);
    debugSnapshotCache('snapshot-read', {
      viewKey,
      hasSnapshot: snapshot !== null,
      position: snapshot?.position ?? null,
    });
    return snapshot;
  }, []);

  const saveSnapshotForView = useCallback(
    (viewKey: string, revision: number) => {
      const snapshot = engine.captureCommittedSnapshot();
      viewportPositionStore.save(viewKey, revision, snapshot);
      debugSnapshotCache('snapshot-save', {
        viewKey,
        revision,
        position: snapshot.position,
      });
    },
    [engine],
  );

  return {
    getSnapshotForView,
    saveSnapshotForView,
  };
}
