import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  visibleConversationTarget: {
    kind: 'manager',
    sessionId: 'manager-session-1',
  } as Record<string, unknown>,
  getProjectByRef: vi.fn(),
  managerSession: {
    workspace: undefined as { findSessionById: (id: string) => unknown } | undefined,
    session: undefined as unknown,
    project: undefined as { path?: string } | undefined,
    embeddedSessionPane: { resolvedSession: undefined as unknown },
    chatboxData: { agentModel: 'manager-configured-model' },
  },
}));

vi.mock('@/models/AppController', () => ({
  appController: {
    getProjectByRef: mocks.getProjectByRef,
    managerSession: mocks.managerSession,
    router: {
      getVisibleConversationTarget: () => mocks.visibleConversationTarget,
    },
  },
}));

import {
  buildFeedbackSessionContext,
  buildFeedbackSessionContextFromState,
} from './feedbackSessionContext';

beforeEach(() => {
  mocks.visibleConversationTarget = { kind: 'manager', sessionId: 'manager-session-1' };
  mocks.getProjectByRef.mockReset();
  mocks.managerSession.workspace = undefined;
  mocks.managerSession.session = undefined;
  mocks.managerSession.project = undefined;
  mocks.managerSession.embeddedSessionPane.resolvedSession = undefined;
  mocks.managerSession.chatboxData.agentModel = 'manager-configured-model';
});

describe('buildFeedbackSessionContextFromState', () => {
  describe('manager view', () => {
    it('prefers the live manager chatbox model over the manager session stale model', () => {
      const context = buildFeedbackSessionContextFromState({
        viewMode: 'manager',
        managerSession: {
          id: 'manager-session-1',
          workingDir: '/manager',
          lastTurn: {
            usage: { turnConvIdSeed: 'manager-seed' },
          },
          // stale per-session value that must NOT be reported
          chatboxData: { agentModel: 'stale-session-model' },
        },
        managerProjectPath: '/manager-project',
        // live model currently selected in the manager composer
        managerModel: 'manager-model',
        // dirty worker state from a prior project tab — must NOT leak into top-level session_id
        activeSession: {
          id: 'worker-session-stale',
          parentSessionId: 'parent-stale',
          workingDir: '/repo',
          chatboxData: { agentModel: 'worker-model' },
        },
        activeProjectPath: '/repo',
      });

      expect(context).toMatchObject({
        sessionId: 'manager-session-1',
        parentSessionId: undefined,
        isManager: true,
        traceContext: {
          conversationSource: 'worker',
        },
        turnConvIdSeed: 'manager-seed',
        model: 'manager-model',
        workspace: '/manager',
        logInfo: {
          manager_session_id: 'manager-session-1',
          worker_session_id: 'worker-session-stale',
        },
      });
    });

    it('falls back to the manager session model when no live manager model is set', () => {
      const context = buildFeedbackSessionContextFromState({
        viewMode: 'manager',
        managerSession: {
          id: 'manager-session-1',
          workingDir: '/manager',
          chatboxData: { agentModel: 'session-model' },
        },
        managerProjectPath: '/manager-project',
      });

      expect(context.model).toBe('session-model');
    });

    it('returns empty session id and isManager=false when manager session is absent', () => {
      const context = buildFeedbackSessionContextFromState({
        viewMode: 'manager',
        managerProjectPath: '/manager-project',
        managerModel: 'manager-fallback-model',
      });

      expect(context.sessionId).toBeUndefined();
      expect(context.parentSessionId).toBeUndefined();
      expect(context.isManager).toBe(false);
      expect(context.traceContext).toBeUndefined();
      expect(context.model).toBe('manager-fallback-model');
      expect(context.workspace).toBe('/manager-project');
      expect(context.logInfo).toBeUndefined();
    });
  });

  describe('worker view', () => {
    it('uses worker session id as primary and carries parent + both ids in logInfo', () => {
      const context = buildFeedbackSessionContextFromState({
        viewMode: 'worker',
        activeSession: {
          id: 'worker-session-1',
          parentSessionId: 'manager-session-1',
          workingDir: '/repo',
          lastTurn: {
            userMessage: { initiatedByManager: true },
            usage: { turnConvIdSeed: 'conv-seed-1' },
          },
          chatboxData: { agentModel: 'worker-model' },
        },
        activeProjectPath: '/repo',
        managerSession: {
          id: 'manager-session-1',
          chatboxData: { agentModel: 'manager-model' },
        },
      });

      expect(context).toMatchObject({
        sessionId: 'worker-session-1',
        parentSessionId: 'manager-session-1',
        isManager: false,
        traceContext: {
          conversationSource: 'manager',
        },
        turnConvIdSeed: 'conv-seed-1',
        model: 'worker-model',
        workspace: '/repo',
        logInfo: {
          manager_session_id: 'manager-session-1',
          worker_session_id: 'worker-session-1',
        },
      });
    });

    it('returns empty session id when no active worker session exists', () => {
      const context = buildFeedbackSessionContextFromState({
        viewMode: 'worker',
        activeProjectPath: '/repo',
        managerSession: {
          id: 'manager-session-1',
          chatboxData: { agentModel: 'manager-model' },
        },
      });

      expect(context.sessionId).toBeUndefined();
      expect(context.parentSessionId).toBeUndefined();
      expect(context.isManager).toBe(false);
      expect(context.traceContext).toBeUndefined();
      expect(context.workspace).toBe('/repo');
      expect(context.logInfo).toBeUndefined();
    });

    it('uses embedded worker pane selection when present', () => {
      const context = buildFeedbackSessionContextFromState({
        viewMode: 'worker',
        managerSession: { id: 'manager-session-1' },
        embeddedWorkerSession: {
          id: 'worker-session-2',
          workingDir: '/embedded',
          chatboxData: { agentModel: 'embedded-model' },
        },
      });

      expect(context).toMatchObject({
        sessionId: 'worker-session-2',
        parentSessionId: 'manager-session-1',
        isManager: false,
        traceContext: {
          conversationSource: 'worker',
        },
        model: 'embedded-model',
        workspace: '/embedded',
        logInfo: {
          manager_session_id: 'manager-session-1',
          worker_session_id: 'worker-session-2',
        },
      });
    });

    it('does not let an embedded worker override the active project task', () => {
      const context = buildFeedbackSessionContextFromState({
        viewMode: 'worker',
        activeSession: {
          id: 'visible-worker',
          parentSessionId: 'visible-parent',
          workingDir: '/visible',
          chatboxData: { agentModel: 'visible-model' },
        },
        embeddedWorkerSession: {
          id: 'stale-embedded-worker',
          parentSessionId: 'stale-parent',
          workingDir: '/stale',
          chatboxData: { agentModel: 'stale-model' },
        },
        managerSession: { id: 'manager-session-1' },
      });

      expect(context).toMatchObject({
        sessionId: 'visible-worker',
        parentSessionId: 'visible-parent',
        model: 'visible-model',
        workspace: '/visible',
        logInfo: {
          worker_session_id: 'visible-worker',
        },
      });
      expect(context.logInfo?.manager_session_id).toBeUndefined();
    });

    it('prefers the runtime model recorded on the turn', () => {
      const context = buildFeedbackSessionContextFromState({
        viewMode: 'worker',
        activeSession: {
          id: 'worker-session-1',
          lastTurn: {
            agentModel: 'requested-model',
            userMessage: { resolvedModel: 'started-runtime-model' },
            usage: { model: 'runtime-model' },
          },
          chatboxData: { agentModel: 'configured-model' },
        },
      });

      expect(context.model).toBe('runtime-model');
    });

    it('uses the model resolved at runtime when a failed turn has no usage model', () => {
      const context = buildFeedbackSessionContextFromState({
        viewMode: 'worker',
        activeSession: {
          id: 'worker-session-1',
          lastTurn: {
            agentModel: 'configured-preset',
            userMessage: { resolvedModel: 'runtime-kimi-k3' },
          },
          chatboxData: { agentModel: 'configured-kimi-k2.7' },
        },
      });

      expect(context.model).toBe('runtime-kimi-k3');
    });

    it('does not infer manager-dispatched turns from a non-manager parent', () => {
      const context = buildFeedbackSessionContextFromState({
        viewMode: 'worker',
        activeSession: {
          id: 'worker-session-1',
          parentSessionId: 'fork-parent-session',
          lastTurn: {
            userMessage: { initiatedByManager: false },
            usage: { turnConvIdSeed: 'conv-seed-1' },
          },
        },
        managerSession: {
          id: 'manager-session-1',
        },
      });

      expect(context).toMatchObject({
        sessionId: 'worker-session-1',
        parentSessionId: 'fork-parent-session',
        isManager: false,
        traceContext: {
          conversationSource: 'worker',
        },
      });
      expect(context.logInfo?.manager_session_id).toBeUndefined();
    });

    it('does not infer manager-dispatched turns from a manager parent', () => {
      const context = buildFeedbackSessionContextFromState({
        viewMode: 'worker',
        activeSession: {
          id: 'worker-session-1',
          parentSessionId: 'manager-session-1',
          lastTurn: {
            userMessage: { initiatedByManager: false },
            usage: { turnConvIdSeed: 'conv-seed-1' },
          },
        },
        managerSession: {
          id: 'manager-session-1',
        },
      });

      expect(context).toMatchObject({
        traceContext: {
          conversationSource: 'worker',
        },
      });
    });
  });
});

describe('buildFeedbackSessionContext', () => {
  it('resolves the exact manager session from the route instead of the current manager session', () => {
    const routedManagerSession = {
      id: 'routed-manager-session',
      workingDir: '/routed-manager',
      lastTurn: { usage: { model: 'runtime-manager-model' } },
    };
    mocks.visibleConversationTarget = { kind: 'manager', sessionId: routedManagerSession.id };
    mocks.managerSession.workspace = {
      findSessionById: id => (id === routedManagerSession.id ? routedManagerSession : undefined),
    };
    mocks.managerSession.session = {
      id: 'stale-current-manager-session',
      workingDir: '/stale-manager',
    };

    expect(buildFeedbackSessionContext()).toMatchObject({
      scopeKey: 'manager:routed-manager-session',
      sessionId: 'routed-manager-session',
      isManager: true,
      model: 'runtime-manager-model',
      workspace: '/routed-manager',
      logInfo: { manager_session_id: 'routed-manager-session' },
    });
  });

  it('resolves a project task from the source-qualified route instead of global active state', () => {
    const visibleSession = {
      id: 'visible-worker',
      parentSessionId: 'manager-session-1',
      workingDir: '/visible-project',
      lastTurn: {
        usage: { model: 'runtime-kimi-k3', turnConvIdSeed: 'visible-conv-seed' },
      },
      chatboxData: { agentModel: 'configured-kimi-k2.7' },
    };
    mocks.visibleConversationTarget = {
      kind: 'worker',
      projectRef: { source: 'cloud', projectId: 42 },
      sessionId: 'visible-worker',
    };
    mocks.getProjectByRef.mockReturnValue({
      path: '/visible-project',
      findSessionById: (id: string) => (id === visibleSession.id ? visibleSession : undefined),
    });
    mocks.managerSession.session = { id: 'manager-session-1' };
    mocks.managerSession.embeddedSessionPane.resolvedSession = {
      id: 'stale-embedded-worker',
      chatboxData: { agentModel: 'stale-model' },
    };

    expect(buildFeedbackSessionContext()).toMatchObject({
      scopeKey: 'worker:cloud:42:visible-worker',
      sessionId: 'visible-worker',
      parentSessionId: 'manager-session-1',
      isManager: false,
      turnConvIdSeed: 'visible-conv-seed',
      model: 'runtime-kimi-k3',
      workspace: '/visible-project',
      logInfo: {
        manager_session_id: 'manager-session-1',
        worker_session_id: 'visible-worker',
      },
    });
    expect(mocks.getProjectByRef).toHaveBeenCalledWith({ source: 'cloud', projectId: 42 });
  });

  it('keeps the routed session id while its context hydrates and ignores pending ids', () => {
    mocks.visibleConversationTarget = {
      kind: 'worker',
      projectRef: { source: 'cloud', projectId: 42 },
      sessionId: 'restored-worker',
    };
    mocks.getProjectByRef.mockReturnValue({
      path: '/visible-project',
      findSessionById: () => undefined,
    });

    expect(buildFeedbackSessionContext()).toMatchObject({
      scopeKey: 'worker:cloud:42:restored-worker',
      isContextReady: false,
      sessionId: 'restored-worker',
    });

    mocks.visibleConversationTarget = {
      kind: 'worker',
      projectRef: { source: 'cloud', projectId: 42 },
      sessionId: 'pending:new-worker',
    };

    expect(buildFeedbackSessionContext()).toMatchObject({
      scopeKey: 'worker:cloud:42:pending:new-worker',
      isContextReady: true,
      sessionId: undefined,
    });
  });
});
