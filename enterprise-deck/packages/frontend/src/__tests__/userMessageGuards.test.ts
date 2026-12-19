import type { ChatTurnData } from '@verdent/shared';
import { describe, expect, it } from 'vitest';

import {
  isLongRunManagedSession,
  shouldShowUserRollback,
} from '../components/ChatMessage/components/MessageList/user-message/userMessageGuards';

function makeTurn(): ChatTurnData {
  return {
    userMessage: null,
    userMessageId: 11,
    agentSessionId: null,
    agentWorkingTree: {
      id: 'turn-user-1',
      messages: [],
      todos: [],
    },
    userCheckpointId: 'ck_user_01',
    wip: false,
    turnResult: { statusCode: 'success' },
  };
}

describe('shouldShowUserRollback', () => {
  it('shows rollback only after a turn is complete and has a rollback anchor', () => {
    expect(shouldShowUserRollback(makeTurn())).toBe(true);
  });

  it('shows rollback while the turn is still generating', () => {
    const turn = makeTurn();
    turn.wip = true;

    expect(shouldShowUserRollback(turn)).toBe(true);
  });

  it('shows rollback for pending turns when checkpoint ids already exist', () => {
    const turn = makeTurn();
    turn.turnResult = { statusCode: 'pending' };

    expect(shouldShowUserRollback(turn)).toBe(true);
  });

  it('hides rollback when the caller disables rollback explicitly', () => {
    expect(shouldShowUserRollback(makeTurn(), { disableRollback: true })).toBe(false);
  });

  it('hides rollback when no user checkpoint is available', () => {
    const turn = makeTurn();
    turn.userCheckpointId = null;

    expect(shouldShowUserRollback(turn)).toBe(false);
  });

  it('shows manager rollback when a numeric user message boundary exists without checkpoint', () => {
    const turn = makeTurn();
    turn.userCheckpointId = null;

    expect(shouldShowUserRollback(turn, { managerMode: true })).toBe(true);
  });

  it('hides checkpointless manager rollback for non-legacy turn boundaries', () => {
    const turn = makeTurn();
    turn.userMessageId = 'durable-turn-1';
    turn.userCheckpointId = null;

    expect(shouldShowUserRollback(turn, { managerMode: true })).toBe(false);
  });
});

describe('isLongRunManagedSession', () => {
  it('does not classify manager-owned worker sessions as LongRun-managed', () => {
    const managerParent = { id: 'manager-parent', isLongRun: false };
    const workerSession = {
      id: 'worker',
      isLongRun: false,
      orchestratorSessionId: 'manager-parent',
    };
    const project = {
      findSessionById: (id: string) => (id === managerParent.id ? managerParent : undefined),
    };

    expect(isLongRunManagedSession(workerSession as never, project as never)).toBe(false);
  });

  it('classifies children of LongRun parents as LongRun-managed', () => {
    const lrParent = { id: 'lr-parent', isLongRun: true };
    const childSession = {
      id: 'worker',
      isLongRun: false,
      orchestratorSessionId: 'lr-parent',
    };
    const project = {
      findSessionById: (id: string) => (id === lrParent.id ? lrParent : undefined),
    };

    expect(isLongRunManagedSession(childSession as never, project as never)).toBe(true);
  });

  it('classifies legacy LongRun-context root sessions as LongRun-managed', () => {
    const lrSession = { id: 'legacy-lr-parent', isLongRun: false, isLongRunContext: true };
    const project = {
      findSessionById: () => undefined,
    };

    expect(isLongRunManagedSession(lrSession as never, project as never)).toBe(true);
  });

  it('classifies children of legacy LongRun-context parents as LongRun-managed', () => {
    const lrParent = { id: 'legacy-lr-parent', isLongRun: false, isLongRunContext: true };
    const childSession = {
      id: 'worker',
      isLongRun: false,
      orchestratorSessionId: 'legacy-lr-parent',
    };
    const project = {
      findSessionById: (id: string) => (id === lrParent.id ? lrParent : undefined),
    };

    expect(isLongRunManagedSession(childSession as never, project as never)).toBe(true);
  });
});
