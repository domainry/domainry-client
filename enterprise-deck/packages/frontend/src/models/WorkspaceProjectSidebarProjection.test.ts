import { autorun } from 'mobx';
import { describe, expect, it } from 'vitest';

import type { SessionModel } from './SessionModel';
import { WorkspaceProjectSidebarProjection } from './WorkspaceProjectSidebarProjection';

interface MutableSession {
  id: string;
  archived: boolean;
  createdAt: Date;
  gatewayChannelId: string | null;
  isLongRun: boolean;
  isLongRunContext: boolean;
  name: string;
  orchestratorSessionId: string | null;
  pinned: boolean;
  runStartedAt: Date;
  status: 'completed' | 'running';
  unread: boolean;
  updatedAt: Date;
}

function createSession(
  id: string,
  activity: number,
  overrides: Partial<MutableSession> = {},
): MutableSession {
  const timestamp = new Date(activity);
  return {
    id,
    archived: false,
    createdAt: timestamp,
    gatewayChannelId: null,
    isLongRun: false,
    isLongRunContext: false,
    name: id,
    orchestratorSessionId: null,
    pinned: false,
    runStartedAt: timestamp,
    status: 'completed',
    unread: false,
    updatedAt: timestamp,
    ...overrides,
  };
}

function asSessionModel(session: MutableSession): SessionModel {
  return session as unknown as SessionModel;
}

describe('WorkspaceProjectSidebarProjection', () => {
  it('updates ordering and visible counters from relevant metadata changes', () => {
    const older = createSession('older', 1, { unread: true });
    const newer = createSession('newer', 2, { status: 'running' });
    const projection = new WorkspaceProjectSidebarProjection();
    projection.reset([asSessionModel(older), asSessionModel(newer)]);

    expect(projection.getSummary('updated')).toMatchObject({
      unreadCount: 1,
      runningCount: 1,
    });
    expect(projection.getSummary('updated').sessions.map(session => session.id)).toEqual([
      'newer',
      'older',
    ]);

    older.pinned = true;
    older.unread = false;
    older.status = 'running';
    projection.refresh('older');

    expect(projection.getSummary('updated')).toMatchObject({
      unreadCount: 0,
      runningCount: 2,
    });
    expect(projection.getSummary('updated').sessions.map(session => session.id)).toEqual([
      'older',
      'newer',
    ]);
  });

  it('keeps archived activity in workspace ordering but removes it from the visible summary', () => {
    const latest = createSession('latest', 3);
    const visible = createSession('visible', 2);
    const projection = new WorkspaceProjectSidebarProjection();
    projection.reset([asSessionModel(latest), asSessionModel(visible)]);

    latest.archived = true;
    latest.unread = true;
    projection.refresh('latest');

    expect(projection.getSummary('updated')).toMatchObject({
      latestActivityTime: 3,
      unreadCount: 0,
      runningCount: 0,
    });
    expect(projection.getSummary('updated').sessions.map(session => session.id)).toEqual([
      'visible',
    ]);
  });

  it('does not restore an archived active session outside the visible window', () => {
    const archived = createSession('archived', 2, { archived: true });
    const visible = createSession('visible', 1);
    const projection = new WorkspaceProjectSidebarProjection();
    projection.reset([asSessionModel(archived), asSessionModel(visible)]);

    const window = projection.getWindow({
      sort: 'updated',
      limit: 1,
      activeSessionId: archived.id,
      expandedLongRunSessionIds: new Set(),
      boundGatewayChannelIds: [],
    });

    expect(window.rows.map(row => row.session.id)).toEqual(['visible']);
  });

  it('does not publish when unrelated Session metadata changes', () => {
    const session = createSession('session', 1);
    const projection = new WorkspaceProjectSidebarProjection();
    projection.reset([asSessionModel(session)]);
    let reactions = 0;
    const dispose = autorun(() => {
      projection.getSummary('updated');
      reactions += 1;
    });

    session.name = 'Renamed';
    projection.refresh(session.id);

    expect(reactions).toBe(1);
    dispose();
  });

  it('recomputes the latest activity when the previous maximum is removed', () => {
    const latest = createSession('latest', 3);
    const remaining = createSession('remaining', 2);
    const projection = new WorkspaceProjectSidebarProjection();
    projection.reset([asSessionModel(latest), asSessionModel(remaining)]);

    projection.remove(latest.id);

    expect(projection.getSummary('updated').latestActivityTime).toBe(2);
  });

  it('builds the visible LongRun window and hides bound gateway sessions', () => {
    const parent = createSession('parent', 4, { isLongRun: true });
    const child = createSession('child', 3, { orchestratorSessionId: 'parent' });
    const linked = createSession('linked', 2, {
      gatewayChannelId: 'slack:project:1:thread',
    });
    const regular = createSession('regular', 1);
    const projection = new WorkspaceProjectSidebarProjection();
    projection.reset(
      [parent, child, linked, regular].map(session => asSessionModel(session)),
    );

    const window = projection.getWindow({
      sort: 'updated',
      limit: 2,
      activeSessionId: 'child',
      expandedLongRunSessionIds: new Set(),
      boundGatewayChannelIds: ['slack:project:1'],
    });

    expect(window.rows.map(row => row.session.id)).toEqual(['parent', 'child', 'regular']);
    expect(window.totalCount).toBe(2);
    expect(projection.getLinkedSessions().map(session => session.id)).toEqual(['linked']);
  });
});
