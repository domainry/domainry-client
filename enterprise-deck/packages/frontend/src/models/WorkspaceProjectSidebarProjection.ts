import { observable, runInAction } from 'mobx';

import { getSessionLatestActivityTime, toActivityTimestamp } from './projectActivity';
import type { SessionModel } from './SessionModel';
import {
  buildLimitedSidebarSessionHierarchy,
  resolveExpandedLongRunSessionIdsByLookup,
  type SidebarSessionHierarchyRow,
} from './workspaceSessionHierarchy';

export type ProjectSidebarSort = 'updated' | 'created';

interface IndexedSessionMetadata {
  activityTime: number;
  archived: boolean;
  createdTime: number;
  gatewayChannelId: string | null;
  orchestratorSessionId: string | null;
  pinned: boolean;
  running: boolean;
  unread: boolean;
}

interface PublishedProjection {
  latestActivityByCreated: number;
  latestActivityByUpdated: number;
  runningCount: number;
  sessionsByCreated: readonly SessionModel[];
  sessionsByUpdated: readonly SessionModel[];
  unreadCount: number;
}

export interface ProjectSidebarSummary {
  latestActivityTime: number;
  runningCount: number;
  sessions: readonly SessionModel[];
  unreadCount: number;
}

export interface ProjectSidebarWindow {
  expandedLongRunSessionIds: ReadonlySet<string>;
  rows: SidebarSessionHierarchyRow<SessionModel>[];
  totalCount: number;
}

/** Read-only boundary exposed by WorkspaceModel to Project sidebar consumers. */
export interface WorkspaceProjectSidebarReader {
  getLinkedSessions(): SessionModel[];
  getSummary(sort: ProjectSidebarSort): ProjectSidebarSummary;
  getWindow(options: ProjectSidebarWindowOptions): ProjectSidebarWindow;
}

export interface ProjectSidebarWindowOptions {
  activeSessionId?: string;
  boundGatewayChannelIds: readonly string[];
  expandedLongRunSessionIds: ReadonlySet<string>;
  limit: number;
  sort: ProjectSidebarSort;
}

const EMPTY_PROJECTION: PublishedProjection = {
  latestActivityByCreated: 0,
  latestActivityByUpdated: 0,
  runningCount: 0,
  sessionsByCreated: [],
  sessionsByUpdated: [],
  unreadCount: 0,
};

function removeSession(sessions: SessionModel[], session: SessionModel): void {
  const index = sessions.indexOf(session);
  if (index >= 0) sessions.splice(index, 1);
}

function metadataEquals(left: IndexedSessionMetadata, right: IndexedSessionMetadata): boolean {
  return (
    left.activityTime === right.activityTime &&
    left.archived === right.archived &&
    left.createdTime === right.createdTime &&
    left.gatewayChannelId === right.gatewayChannelId &&
    left.orchestratorSessionId === right.orchestratorSessionId &&
    left.pinned === right.pinned &&
    left.running === right.running &&
    left.unread === right.unread
  );
}

/**
 * Workspace-lifetime derived read model for the Project sidebar.
 * SessionModel remains authoritative; this projection can always be rebuilt with reset().
 */
export class WorkspaceProjectSidebarProjection {
  private readonly published = observable.box<PublishedProjection>(EMPTY_PROJECTION, {
    deep: false,
  });
  private readonly sessionById = new Map<string, SessionModel>();
  private readonly metadataById = new Map<string, IndexedSessionMetadata>();
  private readonly orderById = new Map<string, number>();
  private readonly childIdsByOrchestratorId = new Map<string, Set<string>>();
  private readonly gatewaySessionIds = new Set<string>();
  private sessionsByUpdated: SessionModel[] = [];
  private sessionsByCreated: SessionModel[] = [];
  private nextPrependOrder = -1;
  private latestActivityByUpdated = 0;
  private latestActivityByUpdatedSessionId: string | null = null;
  private latestActivityByCreated = 0;
  private latestActivityByCreatedSessionId: string | null = null;
  private unreadCount = 0;
  private runningCount = 0;
  private batchDepth = 0;
  private publishPending = false;

  reset(sessions: readonly SessionModel[]): void {
    this.sessionById.clear();
    this.metadataById.clear();
    this.orderById.clear();
    this.childIdsByOrchestratorId.clear();
    this.gatewaySessionIds.clear();
    this.unreadCount = 0;
    this.runningCount = 0;

    sessions.forEach((session, index) => {
      const metadata = this.readMetadata(session);
      this.sessionById.set(session.id, session);
      this.metadataById.set(session.id, metadata);
      this.orderById.set(session.id, index);
      this.addRelations(session.id, metadata);
      if (!metadata.archived && metadata.unread) this.unreadCount += 1;
      if (!metadata.archived && metadata.running) this.runningCount += 1;
    });
    this.nextPrependOrder = -1;
    const visibleSessions = sessions.filter(session => !session.archived);
    this.sessionsByUpdated = [...visibleSessions].sort(this.comparator('updated'));
    this.sessionsByCreated = [...visibleSessions].sort(this.comparator('created'));
    this.recomputeLatestActivity('updated');
    this.recomputeLatestActivity('created');
    this.requestPublish();
  }

  /** Coalesces observable publication while WorkspaceModel reconciles a session snapshot. */
  batch(update: () => void): void {
    this.batchDepth += 1;
    try {
      update();
    } finally {
      this.batchDepth -= 1;
      if (this.batchDepth === 0 && this.publishPending) this.publish();
    }
  }

  reconcile(sessions: readonly SessionModel[]): void {
    this.batch(() => {
      const nextIds = new Set(sessions.map(session => session.id));
      for (const sessionId of this.sessionById.keys()) {
        if (!nextIds.has(sessionId)) this.removeInternal(sessionId);
      }
      for (const session of sessions) this.upsertInternal(session);
    });
  }

  refresh(sessionId: string): void {
    const session = this.sessionById.get(sessionId);
    if (session) this.upsertInternal(session);
  }

  upsert(session: SessionModel): void {
    this.upsertInternal(session);
  }

  remove(sessionId: string): void {
    this.removeInternal(sessionId);
  }

  getSummary(sort: ProjectSidebarSort): ProjectSidebarSummary {
    const snapshot = this.published.get();
    return {
      sessions: sort === 'created' ? snapshot.sessionsByCreated : snapshot.sessionsByUpdated,
      latestActivityTime:
        sort === 'created'
          ? snapshot.latestActivityByCreated
          : snapshot.latestActivityByUpdated,
      unreadCount: snapshot.unreadCount,
      runningCount: snapshot.runningCount,
    };
  }

  getWindow(options: ProjectSidebarWindowOptions): ProjectSidebarWindow {
    const snapshot = this.published.get();
    const orderedSessions =
      options.sort === 'created' ? snapshot.sessionsByCreated : snapshot.sessionsByUpdated;
    const hiddenSessionIds = this.getVisibleSessionIdsMatchingGatewayChannels(
      options.boundGatewayChannelIds,
    );
    const findSessionById = (sessionId: string) => this.findVisibleSessionById(sessionId);
    const expandedLongRunSessionIds = resolveExpandedLongRunSessionIdsByLookup(
      {
        userExpandedSessionIds: options.expandedLongRunSessionIds,
        activeSessionId: options.activeSessionId,
      },
      findSessionById,
    );
    return {
      expandedLongRunSessionIds,
      rows: buildLimitedSidebarSessionHierarchy({
        orderedSessions,
        maxTopLevelSessions: options.limit,
        activeSessionId: options.activeSessionId,
        expandedLongRunSessionIds,
        findSessionById,
        getChildren: parentSessionId => this.getChildren(parentSessionId, options.sort),
        hiddenSessionIds,
      }),
      totalCount: this.getVisibleTopLevelSessionCount(hiddenSessionIds),
    };
  }

  getLinkedSessions(): SessionModel[] {
    this.published.get();
    const sessions: SessionModel[] = [];
    for (const sessionId of this.gatewaySessionIds) {
      const session = this.sessionById.get(sessionId);
      if (session) sessions.push(session);
    }
    return sessions;
  }

  private upsertInternal(session: SessionModel): void {
    const previousSession = this.sessionById.get(session.id);
    const previous = this.metadataById.get(session.id);
    const next = this.readMetadata(session);
    if (previousSession === session && previous && metadataEquals(previous, next)) return;

    if (!previous) this.orderById.set(session.id, this.nextPrependOrder--);
    if (previousSession && previous) {
      this.removeRelations(session.id, previous);
      this.removeVisibleCounters(previous);
    }
    this.sessionById.set(session.id, session);
    this.metadataById.set(session.id, next);
    this.addRelations(session.id, next);
    this.addVisibleCounters(next);

    if (
      !previous ||
      previousSession !== session ||
      previous.archived !== next.archived ||
      previous.pinned !== next.pinned ||
      previous.activityTime !== next.activityTime
    ) {
      if (previousSession) removeSession(this.sessionsByUpdated, previousSession);
      if (!next.archived) {
        this.insertSorted(this.sessionsByUpdated, session, this.comparator('updated'));
      }
    }
    if (
      !previous ||
      previousSession !== session ||
      previous.archived !== next.archived ||
      previous.pinned !== next.pinned ||
      previous.createdTime !== next.createdTime
    ) {
      if (previousSession) removeSession(this.sessionsByCreated, previousSession);
      if (!next.archived) {
        this.insertSorted(this.sessionsByCreated, session, this.comparator('created'));
      }
    }

    this.updateLatestActivity('updated', session.id, previous?.activityTime, next.activityTime);
    this.updateLatestActivity('created', session.id, previous?.createdTime, next.createdTime);
    this.requestPublish();
  }

  private removeInternal(sessionId: string): void {
    const session = this.sessionById.get(sessionId);
    const metadata = this.metadataById.get(sessionId);
    if (!session || !metadata) return;
    removeSession(this.sessionsByUpdated, session);
    removeSession(this.sessionsByCreated, session);
    this.removeRelations(sessionId, metadata);
    this.removeVisibleCounters(metadata);
    this.sessionById.delete(sessionId);
    this.metadataById.delete(sessionId);
    this.orderById.delete(sessionId);
    if (this.latestActivityByUpdatedSessionId === sessionId) {
      this.recomputeLatestActivity('updated');
    }
    if (this.latestActivityByCreatedSessionId === sessionId) {
      this.recomputeLatestActivity('created');
    }
    this.requestPublish();
  }

  private readMetadata(session: SessionModel): IndexedSessionMetadata {
    return {
      activityTime: getSessionLatestActivityTime(session),
      archived: session.archived,
      createdTime: toActivityTimestamp(session.createdAt),
      gatewayChannelId: session.gatewayChannelId ?? null,
      orchestratorSessionId: session.orchestratorSessionId ?? null,
      pinned: session.pinned,
      running: session.status === 'running',
      unread: session.unread,
    };
  }

  private addVisibleCounters(metadata: IndexedSessionMetadata): void {
    if (metadata.archived) return;
    if (metadata.unread) this.unreadCount += 1;
    if (metadata.running) this.runningCount += 1;
  }

  private removeVisibleCounters(metadata: IndexedSessionMetadata): void {
    if (metadata.archived) return;
    if (metadata.unread) this.unreadCount -= 1;
    if (metadata.running) this.runningCount -= 1;
  }

  private addRelations(sessionId: string, metadata: IndexedSessionMetadata): void {
    if (metadata.gatewayChannelId) this.gatewaySessionIds.add(sessionId);
    if (!metadata.orchestratorSessionId) return;
    const childIds =
      this.childIdsByOrchestratorId.get(metadata.orchestratorSessionId) ?? new Set<string>();
    childIds.add(sessionId);
    this.childIdsByOrchestratorId.set(metadata.orchestratorSessionId, childIds);
  }

  private removeRelations(sessionId: string, metadata: IndexedSessionMetadata): void {
    this.gatewaySessionIds.delete(sessionId);
    if (!metadata.orchestratorSessionId) return;
    const childIds = this.childIdsByOrchestratorId.get(metadata.orchestratorSessionId);
    childIds?.delete(sessionId);
    if (childIds?.size === 0) {
      this.childIdsByOrchestratorId.delete(metadata.orchestratorSessionId);
    }
  }

  private getChildren(parentSessionId: string, sort: ProjectSidebarSort): SessionModel[] {
    const childIds = this.childIdsByOrchestratorId.get(parentSessionId);
    if (!childIds) return [];
    const children: SessionModel[] = [];
    for (const childId of childIds) {
      const child = this.sessionById.get(childId);
      if (child && !child.archived) children.push(child);
    }
    return children.sort(this.comparator(sort));
  }

  private findVisibleSessionById(sessionId: string): SessionModel | undefined {
    if (this.metadataById.get(sessionId)?.archived !== false) return undefined;
    return this.sessionById.get(sessionId);
  }

  private getVisibleSessionIdsMatchingGatewayChannels(
    gatewayChannelIds: readonly string[],
  ): Set<string> {
    if (gatewayChannelIds.length === 0) return new Set();
    const matched = new Set<string>();
    for (const sessionId of this.gatewaySessionIds) {
      const session = this.sessionById.get(sessionId);
      if (!session || session.archived || !session.gatewayChannelId) continue;
      if (
        gatewayChannelIds.some(
          gatewayChannelId =>
            session.gatewayChannelId === gatewayChannelId ||
            session.gatewayChannelId?.startsWith(`${gatewayChannelId}:`),
        )
      ) {
        matched.add(sessionId);
      }
    }
    return matched;
  }

  private getVisibleTopLevelSessionCount(hiddenSessionIds: ReadonlySet<string>): number {
    let count = this.sessionsByUpdated.length;
    const nestedChildIds = new Set<string>();
    for (const [parentSessionId, childIds] of this.childIdsByOrchestratorId) {
      const parent = this.sessionById.get(parentSessionId);
      if (!parent || parent.archived || (!parent.isLongRun && parent.isLongRunContext !== true)) {
        continue;
      }
      for (const childId of childIds) {
        const child = this.sessionById.get(childId);
        if (!child || child.archived) continue;
        nestedChildIds.add(childId);
        count -= 1;
      }
    }
    for (const hiddenSessionId of hiddenSessionIds) {
      const session = this.sessionById.get(hiddenSessionId);
      if (!session || session.archived || nestedChildIds.has(hiddenSessionId)) continue;
      count -= 1;
    }
    return count;
  }

  private updateLatestActivity(
    sort: ProjectSidebarSort,
    sessionId: string,
    previousTime: number | undefined,
    nextTime: number,
  ): void {
    const isUpdatedSort = sort === 'updated';
    const latestTime = isUpdatedSort
      ? this.latestActivityByUpdated
      : this.latestActivityByCreated;
    const latestSessionId = isUpdatedSort
      ? this.latestActivityByUpdatedSessionId
      : this.latestActivityByCreatedSessionId;
    if (nextTime >= latestTime) {
      if (isUpdatedSort) {
        this.latestActivityByUpdated = nextTime;
        this.latestActivityByUpdatedSessionId = sessionId;
      } else {
        this.latestActivityByCreated = nextTime;
        this.latestActivityByCreatedSessionId = sessionId;
      }
      return;
    }
    if (latestSessionId === sessionId && previousTime !== nextTime) {
      this.recomputeLatestActivity(sort);
    }
  }

  private recomputeLatestActivity(sort: ProjectSidebarSort): void {
    let latestTime = 0;
    let latestSessionId: string | null = null;
    for (const [sessionId, metadata] of this.metadataById) {
      const time = sort === 'created' ? metadata.createdTime : metadata.activityTime;
      if (time > latestTime) {
        latestTime = time;
        latestSessionId = sessionId;
      }
    }
    if (sort === 'created') {
      this.latestActivityByCreated = latestTime;
      this.latestActivityByCreatedSessionId = latestSessionId;
    } else {
      this.latestActivityByUpdated = latestTime;
      this.latestActivityByUpdatedSessionId = latestSessionId;
    }
  }

  private comparator(sort: ProjectSidebarSort) {
    return (left: SessionModel, right: SessionModel): number => {
      if (left.pinned !== right.pinned) return left.pinned ? -1 : 1;
      const leftMetadata = this.metadataById.get(left.id);
      const rightMetadata = this.metadataById.get(right.id);
      const leftTime =
        sort === 'created' ? leftMetadata?.createdTime : leftMetadata?.activityTime;
      const rightTime =
        sort === 'created' ? rightMetadata?.createdTime : rightMetadata?.activityTime;
      const timeDifference = (rightTime ?? 0) - (leftTime ?? 0);
      if (timeDifference !== 0) return timeDifference;
      const orderDifference =
        (this.orderById.get(left.id) ?? Number.MAX_SAFE_INTEGER) -
        (this.orderById.get(right.id) ?? Number.MAX_SAFE_INTEGER);
      if (orderDifference !== 0) return orderDifference;
      return left.id.localeCompare(right.id);
    };
  }

  private insertSorted(
    sessions: SessionModel[],
    session: SessionModel,
    compare: (left: SessionModel, right: SessionModel) => number,
  ): void {
    let low = 0;
    let high = sessions.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (compare(session, sessions[middle]) < 0) high = middle;
      else low = middle + 1;
    }
    sessions.splice(low, 0, session);
  }

  private requestPublish(): void {
    this.publishPending = true;
    if (this.batchDepth === 0) this.publish();
  }

  private publish(): void {
    this.publishPending = false;
    const snapshot: PublishedProjection = {
      latestActivityByCreated: this.latestActivityByCreated,
      latestActivityByUpdated: this.latestActivityByUpdated,
      runningCount: this.runningCount,
      sessionsByCreated: this.sessionsByCreated,
      sessionsByUpdated: this.sessionsByUpdated,
      unreadCount: this.unreadCount,
    };
    runInAction(() => this.published.set(snapshot));
  }
}
