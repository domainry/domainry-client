import type { ChatTurnData } from '@verdent/shared';
import { ChatTurnStateMachine } from '@verdent/shared/functions';
import { describe, expect, it } from 'vitest';
import {
  getTurnForkState,
  shouldHydrateDiffSummary,
  shouldRenderDiffSummaryCardForTurn,
  shouldShowAssistantMessageOperations,
  shouldShowDiffSummaryCard,
  shouldUseAgentProcessSectionForTurn,
} from '../components/ChatMessage/components/MessageList/assistant-message/assistantMessageGuards';

function makeCompletedTurn(): ChatTurnData {
  const sm = new ChatTurnStateMachine();
  return {
    ...sm.getInitialState('turn-1'),
    statusMessageId: 101,
    wip: false,
    turnResult: { statusCode: 'success' },
    agentWorkingTree: {
      id: 'turn-1',
      todos: [],
      messages: [
        {
          id: 'view-1',
          type: 'view',
          textType: 'text',
          status: 'finished',
          text: 'done',
        },
      ],
    },
  };
}

describe('shouldShowAssistantMessageOperations', () => {
  it('shows operations only after the turn is complete', () => {
    const turn = makeCompletedTurn();
    expect(shouldShowAssistantMessageOperations(turn)).toBe(true);
  });

  it('hides operations while the turn is still in progress', () => {
    const turn = makeCompletedTurn();
    turn.wip = true;
    expect(shouldShowAssistantMessageOperations(turn)).toBe(false);
  });

  it('hides operations for pending turns', () => {
    const turn = makeCompletedTurn();
    turn.turnResult = { statusCode: 'pending' };
    expect(shouldShowAssistantMessageOperations(turn)).toBe(false);
  });

  it('shows operations as soon as the root final response finishes streaming', () => {
    const turn = makeCompletedTurn();
    turn.statusMessageId = undefined;
    turn.wip = true;
    turn.turnResult = { statusCode: 'pending' };
    turn.agentWorkingTree.messages = [
      {
        id: 'final-1',
        type: 'view',
        textType: 'text',
        phase: 'final',
        status: 'finished',
        text: 'done',
        endAt: '2026-07-30T05:23:00.000Z',
      },
    ];

    expect(shouldShowAssistantMessageOperations(turn)).toBe(true);
  });

  it('keeps operations hidden while the root final response is still streaming', () => {
    const turn = makeCompletedTurn();
    turn.statusMessageId = undefined;
    turn.wip = true;
    turn.agentWorkingTree.messages = [
      {
        id: 'final-1',
        type: 'view',
        textType: 'text',
        phase: 'final',
        status: 'streaming',
        text: 'still streaming',
      },
    ];

    expect(shouldShowAssistantMessageOperations(turn)).toBe(false);
  });

  it('does not treat a completed subagent final response as the parent turn ending', () => {
    const turn = makeCompletedTurn();
    turn.statusMessageId = undefined;
    turn.wip = true;
    turn.agentWorkingTree.messages = [
      {
        id: 'subagent-final-1',
        type: 'view',
        textType: 'text',
        phase: 'final',
        parentToolUseId: 'spawn-1',
        status: 'finished',
        text: 'subagent done',
      },
    ];

    expect(shouldShowAssistantMessageOperations(turn)).toBe(false);
  });
});

describe('shouldShowDiffSummaryCard', () => {
  it('keeps diff summary visible for legacy turns when checkpoint ids exist but checkpoint metadata has not been hydrated yet', () => {
    const turn = makeCompletedTurn();
    turn.userCheckpointId = 'ck_user_01';
    turn.statusCheckpointId = 'ck_status_01';
    turn.metadata = undefined;

    expect(shouldShowDiffSummaryCard(turn)).toBe(true);
  });

  it('hides diff summary for pending turns even when checkpoint ids exist', () => {
    const turn = makeCompletedTurn();
    turn.userCheckpointId = 'ck_user_01';
    turn.statusCheckpointId = 'ck_status_01';
    turn.turnResult = { statusCode: 'pending' };

    expect(shouldShowDiffSummaryCard(turn)).toBe(false);
  });

  it('shows diff summary for completed ts-agent turns even before checkpoint ids are projected', () => {
    const turn = makeCompletedTurn();
    turn.userMessageId = 'msg_user_1';
    turn.statusMessageId = 'msg_status_1';
    turn.userCheckpointId = undefined;
    turn.statusCheckpointId = undefined;
    turn.metadata = undefined;

    expect(shouldShowDiffSummaryCard(turn)).toBe(true);
  });
});

describe('shouldRenderDiffSummaryCardForTurn', () => {
  const visibleInput = {
    enabled: true,
    hasStatusMessage: true,
    isPending: false,
    managerMode: false,
  };

  it('shows Changes for a completed project turn', () => {
    expect(shouldRenderDiffSummaryCardForTurn(visibleInput)).toBe(true);
  });
});

describe('shouldUseAgentProcessSectionForTurn', () => {
  const projectInput = {
    managerMode: false,
    hasCliAgent: false,
    isNotification: false,
    agentMode: undefined,
  };

  it('uses the Project process layout for regular Project turns', () => {
    expect(shouldUseAgentProcessSectionForTurn(projectInput)).toBe(true);
  });

  it('uses the same process layout for Manager turns', () => {
    expect(
      shouldUseAgentProcessSectionForTurn({
        ...projectInput,
        managerMode: true,
        agentMode: 'manager',
      }),
    ).toBe(true);
  });

  it('uses the Project process layout for Manager notification turns', () => {
    expect(
      shouldUseAgentProcessSectionForTurn({
        ...projectInput,
        managerMode: true,
        isNotification: true,
        agentMode: 'manager',
      }),
    ).toBe(true);
  });

  it('keeps non-Manager notification, CLI-agent, and LongRun layouts unchanged', () => {
    expect(
      shouldUseAgentProcessSectionForTurn({ ...projectInput, isNotification: true }),
    ).toBe(false);
    expect(
      shouldUseAgentProcessSectionForTurn({ ...projectInput, hasCliAgent: true }),
    ).toBe(false);
    expect(
      shouldUseAgentProcessSectionForTurn({ ...projectInput, agentMode: 'longrun' }),
    ).toBe(false);
  });

  it('does not reinterpret a manager-agent turn outside Manager mode', () => {
    expect(
      shouldUseAgentProcessSectionForTurn({ ...projectInput, agentMode: 'manager' }),
    ).toBe(false);
  });
});

describe('shouldHydrateDiffSummary', () => {
  it('hydrates legacy diff status when checkpoint ids already exist but files metadata is missing', () => {
    const turn = makeCompletedTurn();
    turn.userMessageId = 11;
    turn.userCheckpointId = 'ck_user_01';
    turn.statusCheckpointId = 'ck_status_01';
    turn.metadata = undefined;

    expect(shouldHydrateDiffSummary(turn)).toBe(true);
  });

  it('does not hydrate when the turn has neither diff metadata nor checkpoint ids', () => {
    const turn = makeCompletedTurn();
    turn.userMessageId = 11;
    turn.metadata = undefined;

    expect(shouldHydrateDiffSummary(turn)).toBe(false);
  });

  it('hydrates ts-agent diff status when durable message boundaries exist without checkpoint ids', () => {
    const turn = makeCompletedTurn();
    turn.userMessageId = 'msg_user_1';
    turn.statusMessageId = 'msg_status_1';
    turn.userCheckpointId = undefined;
    turn.statusCheckpointId = undefined;
    turn.metadata = undefined;

    expect(shouldHydrateDiffSummary(turn)).toBe(true);
  });

  it('keeps hydrating when checkpoint metadata exists but fileChangesCount is still missing', () => {
    const turn = makeCompletedTurn();
    turn.userMessageId = 'msg_user_1';
    turn.statusMessageId = 'msg_status_1';
    turn.userCheckpointId = undefined;
    turn.statusCheckpointId = undefined;
    turn.metadata = {
      checkpoint: {
        files: [],
      },
    };

    expect(shouldHydrateDiffSummary(turn)).toBe(true);
  });
});

describe('getTurnForkState', () => {
  it('uses projected fork flags instead of comparing raw message ids', () => {
    const turn = makeCompletedTurn();
    turn.statusMessageId = 'msg_assistant_2';
    turn.isForkBoundary = false;
    turn.isBeforeForkPoint = true;

    expect(getTurnForkState(turn)).toEqual({
      isForkBoundary: false,
      isBeforeForkPoint: true,
    });
  });

  it('does not infer fork state from message ids when projection flags are absent', () => {
    const turn = makeCompletedTurn();
    turn.statusMessageId = 20;
    turn.isForkBoundary = undefined;
    turn.isBeforeForkPoint = undefined;

    expect(getTurnForkState(turn)).toEqual({
      isForkBoundary: false,
      isBeforeForkPoint: false,
    });
  });
});
