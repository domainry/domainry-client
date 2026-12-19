export interface SessionHierarchyItem {
  id: string;
  isLongRun: boolean;
  isLongRunContext?: boolean;
  orchestratorSessionId?: string | null;
}

export type SidebarSessionHierarchyRow<T extends SessionHierarchyItem> =
  | {
      kind: 'session';
      session: T;
      childCount: number;
      isLongRunParent: boolean;
    }
  | {
      kind: 'longrun-child';
      session: T;
      parentSessionId: string;
    };

export function buildLimitedSidebarSessionHierarchy<T extends SessionHierarchyItem>(params: {
  orderedSessions: readonly T[];
  maxTopLevelSessions: number;
  activeSessionId?: string;
  expandedLongRunSessionIds: ReadonlySet<string>;
  findSessionById: (sessionId: string) => T | undefined;
  getChildren: (parentSessionId: string) => readonly T[];
  hiddenSessionIds?: ReadonlySet<string>;
}): SidebarSessionHierarchyRow<T>[] {
  const {
    orderedSessions,
    maxTopLevelSessions,
    activeSessionId,
    expandedLongRunSessionIds,
    findSessionById,
    getChildren,
    hiddenSessionIds = new Set<string>(),
  } = params;
  const rows: SidebarSessionHierarchyRow<T>[] = [];
  const addedSessionIds = new Set<string>();
  let topLevelCount = 0;

  const isLongRunParent = (session: T): boolean =>
    session.isLongRun || session.isLongRunContext === true;
  const isLongRunChild = (session: T): boolean =>
    isLongRunManagedChildSession(session, findSessionById);

  const appendTopLevelSession = (session: T): boolean => {
    if (addedSessionIds.has(session.id) || hiddenSessionIds.has(session.id)) return false;
    const children = getChildren(session.id).filter(isLongRunChild);
    const isLrParent = isLongRunParent(session) && children.length > 0;
    rows.push({
      kind: 'session',
      session,
      childCount: children.length,
      isLongRunParent: isLrParent,
    });
    addedSessionIds.add(session.id);

    if (!isLrParent || !expandedLongRunSessionIds.has(session.id)) return true;
    for (const child of children) {
      if (hiddenSessionIds.has(child.id)) continue;
      rows.push({
        kind: 'longrun-child',
        session: child,
        parentSessionId: session.id,
      });
      addedSessionIds.add(child.id);
    }
    return true;
  };

  for (const session of orderedSessions) {
    if (topLevelCount >= maxTopLevelSessions) break;
    if (isLongRunChild(session) && session.orchestratorSessionId) {
      const parent = findSessionById(session.orchestratorSessionId);
      if (parent && appendTopLevelSession(parent)) topLevelCount += 1;
      continue;
    }
    if (appendTopLevelSession(session)) topLevelCount += 1;
  }

  if (!activeSessionId || addedSessionIds.has(activeSessionId)) return rows;
  const activeSession = findSessionById(activeSessionId);
  if (!activeSession || hiddenSessionIds.has(activeSession.id)) return rows;
  if (isLongRunChild(activeSession) && activeSession.orchestratorSessionId) {
    const parent = findSessionById(activeSession.orchestratorSessionId);
    if (parent) appendTopLevelSession(parent);
    return rows;
  }
  appendTopLevelSession(activeSession);
  return rows;
}

export function resolveExpandedLongRunSessionIdsByLookup<T extends SessionHierarchyItem>(
  params: {
    userExpandedSessionIds: ReadonlySet<string>;
    activeSessionId?: string;
    matchedLongRunParentIds?: ReadonlySet<string>;
  },
  findSessionById: (sessionId: string) => T | undefined,
): Set<string> {
  const expandedIds = new Set<string>();
  const addLongRunParent = (sessionId: string): void => {
    const session = findSessionById(sessionId);
    if (session?.isLongRun || session?.isLongRunContext === true) {
      expandedIds.add(sessionId);
    }
  };

  for (const sessionId of params.userExpandedSessionIds) addLongRunParent(sessionId);
  for (const sessionId of params.matchedLongRunParentIds ?? []) addLongRunParent(sessionId);

  const activeSession = params.activeSessionId
    ? findSessionById(params.activeSessionId)
    : undefined;
  if (!activeSession) return expandedIds;
  if (activeSession.isLongRun || activeSession.isLongRunContext === true) {
    expandedIds.add(activeSession.id);
    return expandedIds;
  }
  if (
    activeSession.orchestratorSessionId &&
    isLongRunManagedChildSession(activeSession, findSessionById)
  ) {
    expandedIds.add(activeSession.orchestratorSessionId);
  }
  return expandedIds;
}

export function isNestedLongRunChildSession<T extends SessionHierarchyItem>(
  session: T,
  sessions: readonly T[],
): boolean {
  return isLongRunManagedChildSession(session, id => sessions.find(parent => parent.id === id));
}

export function isLongRunManagedChildSession<T extends SessionHierarchyItem>(
  session: T,
  findSessionById: (sessionId: string) => T | undefined,
): boolean {
  if (!session.orchestratorSessionId) return false;
  const parentSession = findSessionById(session.orchestratorSessionId);
  return parentSession?.isLongRunContext === true || parentSession?.isLongRun === true;
}
