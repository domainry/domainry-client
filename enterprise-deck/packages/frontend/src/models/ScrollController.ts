import { makeAutoObservable } from 'mobx';

/**
 * 用于聊天列表中的树形渲染结构中，锁定每个节点的滚动高度，防止流式过程自动滚动
 *
 * scrollTop values are stored outside MobX (plain Map) to avoid
 * triggering MobX reactions on every scroll event. Only lock/unlock
 * state changes (Set add/delete) are observable.
 */
export class ScrollController {
  private lockedNodeIds = new Set<string>();
  private scrollTopMap = new Map<string, number>();
  private _lastCooldownResetTime = 0;

  constructor() {
    makeAutoObservable(this, {
      // scrollTopMap is intentionally NOT observable — high-frequency writes
    });
  }

  isNodeLocked(nodeId: string): boolean {
    return this.lockedNodeIds.has(nodeId);
  }

  getLockedScrollTop(nodeId: string): number | undefined {
    if (!this.lockedNodeIds.has(nodeId)) return undefined;
    return this.scrollTopMap.get(nodeId);
  }

  lockNodeScrollTop(nodeId: string, scrollTop: number) {
    this.scrollTopMap.set(nodeId, scrollTop);
    if (!this.lockedNodeIds.has(nodeId)) {
      this.lockedNodeIds.add(nodeId);
    }
  }

  releaseNodeScrollTop(nodeId: string) {
    this.scrollTopMap.delete(nodeId);
    this.lockedNodeIds.delete(nodeId);
  }

  clear() {
    this.scrollTopMap.clear();
    this.lockedNodeIds.clear();
  }

  resetScrollCooldown() {
    this._lastCooldownResetTime = Date.now();
  }

  get lastCooldownResetTime(): number {
    return this._lastCooldownResetTime;
  }
}
