import type { ViewSnapshot } from '../engine/VirtualWindowEngine';

interface StoredViewportSnapshot {
  revision: number;
  snapshot: ViewSnapshot;
}

const MAX_SNAPSHOTS = 100;

export class ViewportPositionStore {
  private readonly snapshots = new Map<string, StoredViewportSnapshot>();

  read(viewKey: string): ViewSnapshot | null {
    const stored = this.snapshots.get(viewKey);
    if (!stored) return null;

    this.snapshots.delete(viewKey);
    this.snapshots.set(viewKey, stored);
    return {
      measuredHeights: new Map(stored.snapshot.measuredHeights),
      position: stored.snapshot.position,
    };
  }

  save(viewKey: string, revision: number, snapshot: ViewSnapshot): boolean {
    const current = this.snapshots.get(viewKey);
    if (current && current.revision > revision) return false;

    this.snapshots.delete(viewKey);
    this.snapshots.set(viewKey, {
      revision,
      snapshot: {
        measuredHeights: new Map(snapshot.measuredHeights),
        position: snapshot.position,
      },
    });
    this.trim();
    return true;
  }

  delete(viewKey: string): void {
    this.snapshots.delete(viewKey);
  }

  private trim(): void {
    while (this.snapshots.size > MAX_SNAPSHOTS) {
      const oldest = this.snapshots.keys().next().value;
      if (oldest === undefined) return;
      this.snapshots.delete(oldest);
    }
  }
}

export const viewportPositionStore = new ViewportPositionStore();