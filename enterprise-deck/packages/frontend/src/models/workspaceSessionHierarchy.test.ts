import { describe, expect, it } from 'vitest';

import {
  buildLimitedSidebarSessionHierarchy,
  isLongRunManagedChildSession,
  isNestedLongRunChildSession,
  resolveExpandedLongRunSessionIdsByLookup,
  type SessionHierarchyItem,
} from './workspaceSessionHierarchy';

describe('isNestedLongRunChildSession', () => {
  it('only nests child sessions under LongRun parents', () => {
    const sessions: SessionHierarchyItem[] = [
      { id: 'manager-parent', isLongRun: false },
      { id: 'manager-child', isLongRun: false, orchestratorSessionId: 'manager-parent' },
      { id: 'lr-parent', isLongRun: true },
      { id: 'lr-child', isLongRun: false, orchestratorSessionId: 'lr-parent' },
    ];

    expect(isNestedLongRunChildSession(sessions[1], sessions)).toBe(false);
    expect(isNestedLongRunChildSession(sessions[3], sessions)).toBe(true);
  });

  it('does not treat generic orchestrator links as LongRun management', () => {
    const sessions: SessionHierarchyItem[] = [
      { id: 'manager-parent', isLongRun: false },
      { id: 'manager-child', isLongRun: false, orchestratorSessionId: 'manager-parent' },
    ];

    expect(isLongRunManagedChildSession(sessions[1], id => sessions.find(s => s.id === id))).toBe(
      false,
    );
  });

  it('treats child sessions as LongRun-managed only when the parent is LongRun', () => {
    const sessions: SessionHierarchyItem[] = [
      { id: 'lr-parent', isLongRun: true },
      { id: 'lr-child', isLongRun: false, orchestratorSessionId: 'lr-parent' },
    ];

    expect(isLongRunManagedChildSession(sessions[1], id => sessions.find(s => s.id === id))).toBe(
      true,
    );
  });

  it('treats children of legacy LongRun-context parents as LongRun-managed', () => {
    const sessions: SessionHierarchyItem[] = [
      { id: 'legacy-lr-parent', isLongRun: false, isLongRunContext: true },
      { id: 'lr-child', isLongRun: false, orchestratorSessionId: 'legacy-lr-parent' },
    ];

    expect(isNestedLongRunChildSession(sessions[1], sessions)).toBe(true);
  });
});

describe('buildLimitedSidebarSessionHierarchy', () => {
  it('keeps the LongRun parent at its newest child position while visiting only the visible window', () => {
    const sessions: SessionHierarchyItem[] = [
      { id: 'lr-child-new', isLongRun: false, orchestratorSessionId: 'lr-parent' },
      { id: 'regular', isLongRun: false },
      { id: 'lr-parent', isLongRun: true },
      { id: 'outside-window', isLongRun: false },
    ];
    const byId = new Map(sessions.map(session => [session.id, session]));

    const rows = buildLimitedSidebarSessionHierarchy({
      orderedSessions: sessions,
      maxTopLevelSessions: 2,
      expandedLongRunSessionIds: new Set(['lr-parent']),
      findSessionById: sessionId => byId.get(sessionId),
      getChildren: parentSessionId =>
        parentSessionId === 'lr-parent' ? [byId.get('lr-child-new')!] : [],
    });

    expect(rows.map(row => row.session.id)).toEqual([
      'lr-parent',
      'lr-child-new',
      'regular',
    ]);
  });

  it('adds the active LongRun group when it falls outside the visible window', () => {
    const sessions: SessionHierarchyItem[] = [
      { id: 'regular', isLongRun: false },
      { id: 'lr-parent', isLongRun: true },
      { id: 'lr-child', isLongRun: false, orchestratorSessionId: 'lr-parent' },
    ];
    const byId = new Map(sessions.map(session => [session.id, session]));

    const rows = buildLimitedSidebarSessionHierarchy({
      orderedSessions: sessions,
      maxTopLevelSessions: 1,
      activeSessionId: 'lr-child',
      expandedLongRunSessionIds: new Set(['lr-parent']),
      findSessionById: sessionId => byId.get(sessionId),
      getChildren: parentSessionId =>
        parentSessionId === 'lr-parent' ? [byId.get('lr-child')!] : [],
    });

    expect(rows.map(row => row.session.id)).toEqual(['regular', 'lr-parent', 'lr-child']);
  });
});

describe('resolveExpandedLongRunSessionIdsByLookup', () => {
  it('keeps LongRun parents collapsed by default', () => {
    const sessions: SessionHierarchyItem[] = [
      { id: 'lr-parent', isLongRun: true },
      { id: 'lr-child', isLongRun: false, orchestratorSessionId: 'lr-parent' },
    ];

    expect(
      [
        ...resolveExpandedLongRunSessionIdsByLookup(
          { userExpandedSessionIds: new Set() },
          id => sessions.find(session => session.id === id),
        ),
      ],
    ).toEqual([]);
  });

  it('expands LongRun parents when users open them', () => {
    const sessions: SessionHierarchyItem[] = [
      { id: 'lr-parent', isLongRun: true },
      { id: 'lr-child', isLongRun: false, orchestratorSessionId: 'lr-parent' },
    ];

    expect(
      [
        ...resolveExpandedLongRunSessionIdsByLookup(
          { userExpandedSessionIds: new Set(['lr-parent']) },
          id => sessions.find(session => session.id === id),
        ),
      ],
    ).toEqual(['lr-parent']);
  });

  it('expands the active LongRun parent', () => {
    const sessions: SessionHierarchyItem[] = [
      { id: 'lr-parent', isLongRun: true },
      { id: 'lr-child', isLongRun: false, orchestratorSessionId: 'lr-parent' },
    ];

    expect(
      [
        ...resolveExpandedLongRunSessionIdsByLookup(
          { userExpandedSessionIds: new Set(), activeSessionId: 'lr-parent' },
          id => sessions.find(session => session.id === id),
        ),
      ],
    ).toEqual(['lr-parent']);
  });

  it('expands the active child parent even without a user toggle', () => {
    const sessions: SessionHierarchyItem[] = [
      { id: 'lr-parent', isLongRun: true },
      { id: 'lr-child', isLongRun: false, orchestratorSessionId: 'lr-parent' },
    ];

    expect(
      [
        ...resolveExpandedLongRunSessionIdsByLookup(
          { userExpandedSessionIds: new Set(), activeSessionId: 'lr-child' },
          id => sessions.find(session => session.id === id),
        ),
      ],
    ).toEqual(['lr-parent']);
  });

  it('expands parents with tag-matched LongRun children', () => {
    const sessions: SessionHierarchyItem[] = [
      { id: 'lr-parent', isLongRun: true },
      { id: 'lr-child', isLongRun: false, orchestratorSessionId: 'lr-parent' },
    ];

    expect(
      [
        ...resolveExpandedLongRunSessionIdsByLookup(
          {
            userExpandedSessionIds: new Set(),
            matchedLongRunParentIds: new Set(['lr-parent']),
          },
          id => sessions.find(session => session.id === id),
        ),
      ],
    ).toEqual(['lr-parent']);
  });
});
