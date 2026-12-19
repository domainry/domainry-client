import { appController, type VisibleConversationTarget } from '@/models/AppController';

type FeedbackViewMode = 'manager' | 'worker';

interface FeedbackSessionLike {
  id: string;
  parentSessionId?: string | null;
  orchestratorSessionId?: string | null;
  workingDir?: string;
  lastTurn?: {
    agentModel?: string | null;
    userMessage?: {
      initiatedByManager?: boolean;
      resolvedModel?: string;
    } | null;
    usage?: {
      model?: string | null;
      turnConvIdSeed?: string | null;
    };
  };
  chatboxData?: {
    agentModel?: string;
  };
}

interface FeedbackSessionContextInput {
  // Decides which session id ends up as the top-level `session_id` in the feedback
  // payload: 'manager' uses the manager session, 'worker' uses the active worker
  // session. log_info still carries both ids when present.
  viewMode: FeedbackViewMode;
  activeSession?: FeedbackSessionLike;
  activeProjectPath?: string;
  managerSession?: FeedbackSessionLike;
  managerProjectPath?: string;
  embeddedWorkerSession?: FeedbackSessionLike;
  managerModel?: string;
  expectedSessionId?: string;
  scopeKey?: string;
}

interface ResolvedRouteFeedbackState {
  viewMode: FeedbackViewMode;
  activeSession?: FeedbackSessionLike;
  activeProjectPath?: string;
  managerSession?: FeedbackSessionLike;
  embeddedWorkerSession?: FeedbackSessionLike;
  expectedSessionId?: string;
  scopeKey: string;
}

interface FeedbackTraceContext {
  conversationSource?: 'manager' | 'worker';
}

export interface FeedbackSessionContext {
  scopeKey: string;
  /** Exact routed session is hydrated; controls metadata/log enrichment only. */
  isContextReady: boolean;
  /** Feedback attribution target. May be present before its SessionModel hydrates. */
  sessionId?: string;
  parentSessionId?: string;
  isManager: boolean;
  traceContext?: FeedbackTraceContext;
  turnConvIdSeed?: string;
  model?: string;
  workspace: string;
  logInfo?: Record<string, string>;
}

const compactLogInfo = (
  values: Record<string, string | undefined>,
): Record<string, string> | undefined => {
  const result = Object.fromEntries(
    Object.entries(values).filter(([, value]) => typeof value === 'string' && value.length > 0),
  ) as Record<string, string>;
  return Object.keys(result).length > 0 ? result : undefined;
};

const normalizeOptionalId = (value: string | null | undefined): string | undefined => {
  return value ?? undefined;
};

export const buildFeedbackSessionContextFromState = ({
  viewMode,
  activeSession,
  activeProjectPath,
  managerSession,
  managerProjectPath,
  embeddedWorkerSession,
  managerModel,
  expectedSessionId,
  scopeKey,
}: FeedbackSessionContextInput): FeedbackSessionContext => {
  const managerSessionId = managerSession?.id;
  const selectedEmbeddedWorker =
    embeddedWorkerSession?.id && embeddedWorkerSession.id !== managerSessionId
      ? embeddedWorkerSession
      : undefined;
  const activeWorkerSession =
    activeSession?.id && activeSession.id !== managerSessionId ? activeSession : undefined;
  const workerSession = activeWorkerSession ?? selectedEmbeddedWorker;
  const workerSessionId = workerSession?.id;
  const isEmbeddedWorker = !!workerSession && workerSession === selectedEmbeddedWorker;

  // The top-level route decides the primary session. Never fall back across
  // manager and worker routes when the routed session is missing.
  const primarySession = viewMode === 'manager' ? managerSession : workerSession;
  const primarySessionId = primarySession?.id;
  const targetSessionId = expectedSessionId ?? primarySessionId;
  const parentSessionId =
    viewMode === 'worker'
      ? (normalizeOptionalId(workerSession?.parentSessionId) ??
        normalizeOptionalId(workerSession?.orchestratorSessionId) ??
        (isEmbeddedWorker ? managerSessionId : undefined))
      : undefined;
  const parentMatchesManager = !!managerSessionId && parentSessionId === managerSessionId;
  const correlatedManagerSessionId =
    viewMode === 'manager' || isEmbeddedWorker || parentMatchesManager
      ? managerSessionId
      : undefined;
  const isManager = viewMode === 'manager' && !!targetSessionId;
  const conversationSource =
    viewMode === 'worker' && primarySession?.lastTurn?.userMessage?.initiatedByManager === true
      ? 'manager'
      : 'worker';

  return {
    scopeKey: scopeKey ?? `${viewMode}:${targetSessionId ?? 'unscoped'}`,
    isContextReady: !expectedSessionId || primarySessionId === expectedSessionId,
    sessionId: targetSessionId,
    parentSessionId,
    isManager,
    traceContext: primarySessionId
      ? {
        conversationSource,
      }
      : undefined,
    turnConvIdSeed: normalizeOptionalId(primarySession?.lastTurn?.usage?.turnConvIdSeed),
    model:
      normalizeOptionalId(primarySession?.lastTurn?.usage?.model) ??
      normalizeOptionalId(primarySession?.lastTurn?.userMessage?.resolvedModel) ??
      normalizeOptionalId(primarySession?.lastTurn?.agentModel) ??
      (viewMode === 'manager'
        ? (managerModel ?? primarySession?.chatboxData?.agentModel)
        : primarySession?.chatboxData?.agentModel),
    workspace:
      primarySession?.workingDir ||
      (viewMode === 'manager' ? managerProjectPath : activeProjectPath) ||
      '',
    logInfo: compactLogInfo({
      manager_session_id: correlatedManagerSessionId,
      worker_session_id: workerSessionId,
    }),
  };
};

const getPersistedSessionId = (sessionId: string | undefined): string | undefined =>
  sessionId && !sessionId.startsWith('pending:') ? sessionId : undefined;

const buildFeedbackScopeKey = (target: VisibleConversationTarget | undefined): string => {
  if (target?.kind === 'worker') {
    const projectScope = target.projectRef
      ? `${target.projectRef.source}:${target.projectRef.projectId}`
      : 'unscoped';
    return `worker:${projectScope}:${target.sessionId ?? 'new'}`;
  }
  return `manager:${target?.sessionId ?? 'unscoped'}`;
};

export const getFeedbackScopeKey = (): string => {
  return buildFeedbackScopeKey(appController.router?.getVisibleConversationTarget());
};

const resolveRouteFeedbackState = (
  target: VisibleConversationTarget | undefined,
): ResolvedRouteFeedbackState => {
  const scopeKey = buildFeedbackScopeKey(target);
  if (target?.kind === 'worker') {
    const expectedSessionId = getPersistedSessionId(target.sessionId);
    const project = target.projectRef
      ? appController.getProjectByRef(target.projectRef)
      : undefined;
    return {
      viewMode: 'worker',
      activeSession: expectedSessionId ? project?.findSessionById(expectedSessionId) : undefined,
      activeProjectPath: project?.path,
      managerSession: appController.managerSession.session,
      expectedSessionId,
      scopeKey,
    };
  }

  const currentManagerSession = appController.managerSession.session;
  const routedManagerSessionId = getPersistedSessionId(target?.sessionId);
  const managerSession =
    routedManagerSessionId
      ? (appController.managerSession.workspace?.findSessionById(routedManagerSessionId) ??
        (currentManagerSession?.id === routedManagerSessionId ? currentManagerSession : undefined))
      : currentManagerSession;
  return {
    viewMode: 'manager',
    managerSession,
    embeddedWorkerSession: appController.managerSession.embeddedSessionPane.resolvedSession,
    expectedSessionId: routedManagerSessionId,
    scopeKey,
  };
};

export const buildFeedbackSessionContext = (): FeedbackSessionContext => {
  const target = appController.router?.getVisibleConversationTarget();
  const routeState = resolveRouteFeedbackState(target);
  return buildFeedbackSessionContextFromState({
    ...routeState,
    managerProjectPath: appController.managerSession.project?.path,
    managerModel: appController.managerSession.chatboxData.agentModel,
  });
};
