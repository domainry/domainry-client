import type { ChatTurnData } from '@verdent/shared';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkspaceModel } from '../../../../../models/WorkspaceModel';

const {
  persistAssistantMessageFeedback,
  reportAssistantMessageRatingEvent,
  logSatisfactionFeedback,
  showErrorToast,
  showSuccessToast,
  getProjectByRef,
  featureFlags,
} = vi.hoisted(() => ({
  persistAssistantMessageFeedback: vi.fn(),
  reportAssistantMessageRatingEvent: vi.fn(),
  logSatisfactionFeedback: vi.fn(),
  showErrorToast: vi.fn(),
  showSuccessToast: vi.fn(),
  getProjectByRef: vi.fn(),
  featureFlags: { handoff: false },
}));

vi.mock('@/components/AppViewModel', () => ({
  appViewModel: { showErrorToast },
}));
vi.mock('@/components/Toast', () => ({
  toastController: { success: showSuccessToast },
}));
vi.mock('@/components/CopyButton', () => ({
  CopyButton: () => <button data-testid='copy'>Copy</button>,
}));
vi.mock('@/components/Rating', () => ({
  Rating: ({ onClick, className, isDisabled }: {
    onClick?: (value: number) => void;
    className: string;
    isDisabled?: boolean;
  }) => (
    <div data-testid='rating' className={className} data-disabled={isDisabled}>
      <button data-testid='rate-2' onClick={() => onClick?.(2)}>2 stars</button>
      <button data-testid='rate-4' onClick={() => onClick?.(4)}>4 stars</button>
    </div>
  ),
  RatingFeedbackPanel: ({ starCount, showIssueType, isSubmitting, onStarCountChange, onSkip, onSubmit }: {
    starCount: number;
    showIssueType: boolean;
    isSubmitting: boolean;
    onStarCountChange: (value: number) => void;
    onSkip: () => void;
    onSubmit: (value: { issueType?: 'other'; comment: string }) => void;
  }) => (
    <div
      data-testid='feedback-panel'
      data-star-count={starCount}
      data-show-issue-type={showIssueType}
      data-submitting={isSubmitting}
    >
      <button data-testid='panel-rate-2' onClick={() => onStarCountChange(2)}>2 stars</button>
      <button data-testid='panel-rate-4' onClick={() => onStarCountChange(4)}>4 stars</button>
      <button
        data-testid='rating-submit'
        onClick={() => onSubmit({ issueType: showIssueType ? 'other' : undefined, comment: 'Good' })}
      >
        Submit
      </button>
      <button data-testid='feedback-skip' onClick={onSkip}>Skip</button>
    </div>
  ),
}));
vi.mock('@verdent/design/icons', () => ({ ChatInprogressLineIcon: () => null }));
vi.mock('@verdent/design/v2', () => ({
  IconButton: () => <button>Icon</button>,
  Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));
vi.mock('@lingui/react', () => ({ useLingui: () => ({}) }));
vi.mock('../../../../../models/AppController', () => ({
  appController: { featureFlags, getProjectByRef },
}));
vi.mock('../common/TurnCreditsBadge', () => ({
  TurnCreditsBadge: () => <span data-testid='credits' />,
}));
vi.mock('../user-message/MessageTimestamp', () => ({
  MessageTimestamp: () => <span data-testid='timestamp' />,
}));
vi.mock('./assistantMessageFeedback', () => ({
  mapRatingToRatingType: (score: number) => (score <= 3 ? 2 : 1),
  persistAssistantMessageFeedback,
  reportAssistantMessageRatingEvent,
}));
vi.mock('./assistantMessageGuards', () => ({
  hasFinishedRootFinalResponse: () => false,
  shouldShowAssistantMessageOperations: (turn: ChatTurnData) => !turn.wip,
}));
vi.mock('./ForkButton', () => ({
  ForkButton: ({ isDisabled }: { isDisabled?: boolean }) => (
    <button data-testid='fork' disabled={isDisabled}>Fork</button>
  ),
}));
vi.mock('./logConvFinish', () => ({ logConvFinish: vi.fn() }));
vi.mock('./logSatisfactionFeedback', () => ({ logSatisfactionFeedback }));
vi.mock('./toClipboardText', () => ({ toClipboardText: () => '' }));

import { AssistantMessageOperationsBar } from './AssistantMessageOperationsBar';

function createTurn(metadata?: ChatTurnData['metadata']): ChatTurnData {
  return {
    userMessage: null,
    userMessageId: null,
    agentSessionId: null,
    agentWorkingTree: { id: 'turn', messages: [], todos: [] },
    wip: false,
    turnResult: { statusCode: 'success' },
    statusMessageId: 42,
    metadata,
  };
}

describe('AssistantMessageOperationsBar', () => {
  let container: HTMLDivElement;
  let root: Root;
  const session = { updateTurnMetadataByStatusMessageId: vi.fn() };
  const transport = { source: 'cloud' };
  const workspace = {
    projectId: 1,
    runtime: {
      source: 'cloud',
      transport,
    },
    findSessionById: () => session,
  } as unknown as WorkspaceModel;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    persistAssistantMessageFeedback.mockReset();
    persistAssistantMessageFeedback.mockResolvedValue({});
    reportAssistantMessageRatingEvent.mockReset();
    logSatisfactionFeedback.mockReset();
    logSatisfactionFeedback.mockResolvedValue(undefined);
    showErrorToast.mockReset();
    showSuccessToast.mockReset();
    getProjectByRef.mockReset();
    featureFlags.handoff = false;
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  function renderBar(
    turn = createTurn(),
    isLastTurn = true,
    messageId: ChatTurnData['statusMessageId'] | null = 42,
    suppressRating = false,
  ) {
    return act(async () =>
      root.render(
        <AssistantMessageOperationsBar
          testIdPrefix='assistant-reply-operations-test'
          sessionId='session-1'
          messageId={messageId ?? undefined}
          workspace={workspace}
          turn={turn}
          isLastTurn={isLastTurn}
          options={{ suppressRating }}
        />,
      ),
    );
  }

  it('shows star rating after the actions for every latest unsubmitted turn', async () => {
    await renderBar();

    const layout = container.querySelector('.assistant-message-operations-layout');
    expect(layout?.children[0]?.classList).toContain('assistant-message-operations-actions');
    expect(layout?.children[1]?.getAttribute('data-testid')).toBe('rating');
    expect(container.querySelector('[data-testid="rating"]')).not.toBeNull();
  });

  it('shows the complete footer immediately while durable actions finish hydrating', async () => {
    await renderBar(createTurn(), true, null);

    expect(container.querySelector('.assistant-message-operations-container')).not.toBeNull();
    expect(container.querySelector('[data-testid="fork"]')?.hasAttribute('disabled')).toBe(true);
    expect(container.querySelector('[data-testid="rating"]')?.getAttribute('data-disabled')).toBe(
      'true',
    );
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[data-testid="rate-4"]')?.click(),
    );
    expect(persistAssistantMessageFeedback).not.toHaveBeenCalled();
  });

  it('logs each satisfaction display target once per operations bar instance', async () => {
    await renderBar();

    expect(logSatisfactionFeedback).toHaveBeenCalledWith(
      'display',
      'satisfaction_score',
      expect.objectContaining({ session, workspace }),
      { conversationId: undefined },
    );
    expect(getProjectByRef).toHaveBeenCalledWith({
      source: 'cloud',
      projectId: 1,
    });

    await renderBar();
    expect(
      logSatisfactionFeedback.mock.calls.filter(
        ([type, target]) => type === 'display' && target === 'satisfaction_score',
      ),
    ).toHaveLength(1);

    await act(async () =>
      container.querySelector<HTMLButtonElement>('[data-testid="rate-2"]')?.click(),
    );
    expect(logSatisfactionFeedback).toHaveBeenCalledWith(
      'display',
      'satisfaction_page',
      expect.objectContaining({ session, workspace }),
      { conversationId: undefined },
    );

    await act(async () =>
      container.querySelector<HTMLButtonElement>('[data-testid="feedback-skip"]')?.click(),
    );
    expect(
      logSatisfactionFeedback.mock.calls.filter(
        ([type, target]) => type === 'display' && target === 'satisfaction_page',
      ),
    ).toHaveLength(1);
  });

  it('does not duplicate the score display in React StrictMode', async () => {
    await act(async () =>
      root.render(
        <React.StrictMode>
          <AssistantMessageOperationsBar
            testIdPrefix='assistant-reply-operations-test'
            sessionId='session-1'
            messageId={42}
            workspace={workspace}
            turn={createTurn()}
            isLastTurn
          />
        </React.StrictMode>,
      ),
    );

    expect(
      logSatisfactionFeedback.mock.calls.filter(
        ([type, target]) => type === 'display' && target === 'satisfaction_score',
      ),
    ).toHaveLength(1);
  });

  it('shows no rating or reaction controls for an older turn', async () => {
    await renderBar(createTurn(), false);

    expect(container.querySelector('[data-testid="rating"]')).toBeNull();
    expect(container.querySelector('[data-testid="feedback-panel"]')).toBeNull();
    expect(container.querySelectorAll('.assistant-message-operations-actions button')).toHaveLength(2);
  });

  it('supports the manager reply visibility policy', async () => {
    featureFlags.handoff = true;
    const turn = {
      ...createTurn(),
      userMessageTimestamp: 100,
      assistantTimestamp: 200,
      usage: { turnConvIdSeed: 'seed' },
    };

    await act(async () =>
      root.render(
        <AssistantMessageOperationsBar
          testIdPrefix='assistant-reply-operations-test'
          sessionId='session-1'
          messageId={42}
          workspace={workspace}
          turn={turn}
          isLastTurn
          options={{
            feedbackSource: 'manager',
            disableFork: true,
            hideCredits: true,
            hideHandoff: true,
          }}
        />,
      ),
    );

    expect(container.querySelector('[data-testid="copy"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="rating"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="timestamp"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="fork"]')).toBeNull();
    expect(container.querySelector('[data-testid="credits"]')).toBeNull();
    expect(container.querySelectorAll('.assistant-message-operations-actions button')).toHaveLength(1);
  });

  it('removes rating immediately when a newer user message has been sent', async () => {
    await renderBar();
    expect(container.querySelector('[data-testid="rating"]')).not.toBeNull();

    await renderBar(createTurn(), true, 42, true);

    expect(container.querySelector('[data-testid="rating"]')).toBeNull();
    expect(container.querySelector('[data-testid="feedback-panel"]')).toBeNull();
    expect(container.querySelector('[data-testid="copy"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="fork"]')).not.toBeNull();
  });

  it('closes an open feedback form as soon as a newer user message is sent', async () => {
    const turn = createTurn();
    await renderBar(turn);
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[data-testid="rate-2"]')?.click(),
    );
    expect(container.querySelector('[data-testid="feedback-panel"]')).not.toBeNull();

    await renderBar(turn, true, 42, true);

    expect(container.querySelector('[data-testid="feedback-panel"]')).toBeNull();
    expect(container.querySelector('[data-testid="rating"]')).toBeNull();
  });

  it('retains an invisible rating slot when the latest turn becomes older', async () => {
    const turn = createTurn();
    await renderBar(turn);
    expect(container.querySelector('[data-testid="rating"]')).not.toBeNull();

    await renderBar(turn, false);

    const rating = container.querySelector('[data-testid="rating"]');
    expect(rating).not.toBeNull();
    expect(rating?.className).toContain('invisible');
  });

  it('retains the operations footprint while an unrated turn transitions into the next prompt', async () => {
    const turn = createTurn();
    await renderBar(turn);

    await renderBar({ ...turn, wip: true });

    const operations = container.querySelector('.assistant-message-operations-container');
    const rating = container.querySelector('[data-testid="rating"]');
    expect(operations).not.toBeNull();
    expect(operations?.className).toContain('invisible');
    expect(rating).not.toBeNull();
    expect(rating?.className).toContain('invisible');
  });

  it('shows the runtime model before credits and hides it for legacy usage', async () => {
    await renderBar({
      ...createTurn(),
      userMessageTimestamp: 100,
      assistantTimestamp: 200,
      usage: { turnConvIdSeed: 'seed', model: 'claude-opus-5' },
    });

    const model = container.querySelector('[data-testid="turn-model"]');
    const modelIcon = model?.querySelector('[data-testid="turn-model-icon"]');
    const credits = container.querySelector('[data-testid="credits"]');
    expect(model).not.toBeNull();
    expect(model?.tagName).toBe('BUTTON');
    expect(modelIcon).not.toBeNull();
    expect(modelIcon?.classList).toContain('text-black-clear-45-v2');
    expect(credits).not.toBeNull();
    expect(model?.compareDocumentPosition(credits!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    await renderBar({
      ...createTurn(),
      userMessageTimestamp: 100,
      assistantTimestamp: 200,
      usage: { turnConvIdSeed: 'seed' },
    });

    expect(container.querySelector('[data-testid="turn-model"]')).toBeNull();
    expect(container.querySelector('[data-testid="credits"]')).not.toBeNull();
  });

  it('persists the selected score immediately and keeps the feedback form open', async () => {
    await renderBar({ ...createTurn(), agentSessionId: 'conversation-1' });
    await act(async () => container.querySelector<HTMLButtonElement>('[data-testid="rate-4"]')?.click());

    const panel = container.querySelector('[data-testid="feedback-panel"]');
    expect(panel?.getAttribute('data-star-count')).toBe('4');
    expect(panel?.getAttribute('data-show-issue-type')).toBe('false');
    const reveal = container.querySelector('[data-assistant-feedback-reveal]');
    expect(reveal?.classList).toContain('assistant-message-feedback-reveal');
    expect(reveal?.classList).not.toContain('streaming-segment-fade');
    expect(reveal?.querySelector('.streaming-layout-reveal-content')).not.toBeNull();
    expect(container.querySelector('[data-testid="rating"]')).toBeNull();
    expect(container.querySelector('.assistant-message-operations-layout')).toBeNull();
    expect(container.querySelector('[data-testid="copy"]')).toBeNull();
    expect(container.querySelector('[data-testid="fork"]')).toBeNull();
    expect(persistAssistantMessageFeedback).toHaveBeenCalledWith({
      messageId: 42,
      session,
      transport,
      patch: {
        rating: {
          score: 4,
          comment: '',
          submittedAt: expect.any(Number),
        },
      },
    });
    expect(reportAssistantMessageRatingEvent).toHaveBeenCalledOnce();
    expect(reportAssistantMessageRatingEvent).toHaveBeenCalledWith({
      source: 'project',
      ratingType: 1,
      score: 4,
      sessionId: 'session-1',
      conversationId: 'conversation-1',
      transport,
    });
    expect(logSatisfactionFeedback).toHaveBeenCalledWith(
      'click',
      'satisfaction_score',
      expect.objectContaining({ session, workspace }),
      {
        conversationId: 'conversation-1',
        businessExt: { score: 4 },
      },
    );
  });

  it('prefers the turn conversation seed over the agent session id for rating events', async () => {
    await renderBar({
      ...createTurn(),
      agentSessionId: 'conversation-fallback',
      usage: { turnConvIdSeed: 'turn-conversation-seed' },
    });
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[data-testid="rate-4"]')?.click(),
    );

    expect(reportAssistantMessageRatingEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: 'turn-conversation-seed',
        transport,
      }),
    );
    expect(logSatisfactionFeedback).toHaveBeenCalledWith(
      'click',
      'satisfaction_score',
      expect.anything(),
      {
        conversationId: 'turn-conversation-seed',
        businessExt: { score: 4 },
      },
    );
  });

  it('updates the inline rating and issue visibility when its stars change', async () => {
    await renderBar({ ...createTurn(), agentSessionId: 'conversation-1' });
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[data-testid="rate-2"]')?.click(),
    );
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[data-testid="panel-rate-4"]')?.click(),
    );

    const panel = container.querySelector('[data-testid="feedback-panel"]');
    expect(panel?.getAttribute('data-star-count')).toBe('4');
    expect(panel?.getAttribute('data-show-issue-type')).toBe('false');
    expect(reportAssistantMessageRatingEvent).toHaveBeenCalledTimes(2);
    expect(reportAssistantMessageRatingEvent).toHaveBeenLastCalledWith({
      source: 'project',
      ratingType: 1,
      score: 4,
      sessionId: 'session-1',
      conversationId: 'conversation-1',
      transport,
    });
    expect(logSatisfactionFeedback).toHaveBeenLastCalledWith(
      'click',
      'satisfaction_score',
      expect.objectContaining({ session, workspace }),
      {
        conversationId: 'conversation-1',
        businessExt: { score: 4 },
      },
    );
    expect(persistAssistantMessageFeedback).toHaveBeenCalledTimes(2);
    expect(persistAssistantMessageFeedback).toHaveBeenLastCalledWith({
      messageId: 42,
      session,
      transport,
      patch: {
        rating: {
          score: 4,
          comment: '',
          submittedAt: expect.any(Number),
        },
      },
    });
  });

  it('keeps the inline form visible until persistence succeeds, then hides all rating UI', async () => {
    let resolvePersistence: (value: object) => void = () => undefined;
    await act(async () =>
      root.render(
        <AssistantMessageOperationsBar
          testIdPrefix='assistant-reply-operations-test'
          sessionId='session-1'
          messageId={42}
          workspace={workspace}
          turn={{ ...createTurn(), agentSessionId: 'conversation-1' }}
          isLastTurn
          options={{
            feedbackSource: 'manager',
            managerSessionId: 'session-1',
          }}
        />,
      ),
    );
    await act(async () => container.querySelector<HTMLButtonElement>('[data-testid="rate-4"]')?.click());
    persistAssistantMessageFeedback.mockImplementationOnce(
      () => new Promise(resolve => {
        resolvePersistence = resolve;
      }),
    );
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="rating-submit"]')?.click();
      await Promise.resolve();
    });

    expect(container.querySelector('[data-testid="feedback-panel"]')?.getAttribute('data-submitting')).toBe('true');
    expect(persistAssistantMessageFeedback).toHaveBeenCalledWith({
      messageId: 42,
      session,
      transport,
      patch: {
        rating: {
          score: 4,
          issueType: undefined,
          comment: 'Good',
          submittedAt: expect.any(Number),
        },
      },
    });
    expect(reportAssistantMessageRatingEvent).toHaveBeenCalledWith({
      source: 'manager',
      ratingType: 1,
      score: 4,
      issueType: undefined,
      reason: 'Good',
      sessionId: 'session-1',
      conversationId: 'conversation-1',
      transport,
    });
    expect(reportAssistantMessageRatingEvent).toHaveBeenCalledTimes(2);
    expect(logSatisfactionFeedback).toHaveBeenCalledWith(
      'click',
      'satisfaction_submit',
      expect.objectContaining({ session, workspace }),
      {
        conversationId: 'conversation-1',
        businessExt: {
          score: 4,
          comment: 'Good',
        },
      },
    );
    expect(showSuccessToast).not.toHaveBeenCalled();

    await act(async () => resolvePersistence({}));
    expect(container.querySelector('[data-testid="feedback-panel"]')).toBeNull();
    expect(container.querySelector('[data-testid="rating"]')).toBeNull();
    expect(showSuccessToast).toHaveBeenCalledWith({
      title: 'Feedback submitted successfully',
    });
  });

  it('shows issue type and the negative API mapping for a low rating', async () => {
    await renderBar();
    await act(async () => container.querySelector<HTMLButtonElement>('[data-testid="rate-2"]')?.click());

    expect(container.querySelector('[data-testid="feedback-panel"]')?.getAttribute('data-show-issue-type')).toBe('true');
    await act(async () => container.querySelector<HTMLButtonElement>('[data-testid="rating-submit"]')?.click());

    expect(reportAssistantMessageRatingEvent).toHaveBeenCalledWith(
      expect.objectContaining({ ratingType: 2, score: 2, issueType: 'other', transport }),
    );
    expect(logSatisfactionFeedback).toHaveBeenCalledWith(
      'click',
      'satisfaction_submit',
      expect.objectContaining({ session, workspace }),
      {
        conversationId: undefined,
        businessExt: {
          score: 2,
          issue_type: 'other',
          comment: 'Good',
        },
      },
    );
  });

  it('hides the inline form and rating entry when feedback is skipped', async () => {
    await renderBar();
    await act(async () => container.querySelector<HTMLButtonElement>('[data-testid="rate-2"]')?.click());
    await act(async () => container.querySelector<HTMLButtonElement>('[data-testid="feedback-skip"]')?.click());

    expect(container.querySelector('[data-testid="feedback-panel"]')).toBeNull();
    expect(container.querySelector('[data-testid="rating"]')).toBeNull();
    expect(persistAssistantMessageFeedback).toHaveBeenCalledWith({
      messageId: 42,
      session,
      transport,
      patch: {
        rating: {
          score: 2,
          comment: '',
          submittedAt: expect.any(Number),
        },
      },
    });
    expect(logSatisfactionFeedback).toHaveBeenCalledWith(
      'click',
      'satisfaction_skip',
      expect.objectContaining({ session, workspace }),
      { conversationId: undefined },
    );
  });

  it('does not restore the rating entry after the feedback panel unmounts', async () => {
    const turn = createTurn();
    await renderBar(turn);
    await act(async () => container.querySelector<HTMLButtonElement>('[data-testid="rate-4"]')?.click());

    await renderBar(turn, false);
    expect(container.querySelector('[data-testid="feedback-panel"]')).toBeNull();
    expect(container.querySelector('[data-testid="rating"]')).toBeNull();

    await renderBar(turn);
    expect(container.querySelector('[data-testid="feedback-panel"]')).toBeNull();
    expect(container.querySelector('[data-testid="rating"]')).toBeNull();
  });

  it('keeps the inline form open when immediate persistence fails', async () => {
    persistAssistantMessageFeedback.mockRejectedValue(new Error('write failed'));
    await renderBar();
    await act(async () => container.querySelector<HTMLButtonElement>('[data-testid="rate-4"]')?.click());
    await act(async () => container.querySelector<HTMLButtonElement>('[data-testid="feedback-skip"]')?.click());

    expect(container.querySelector('[data-testid="feedback-panel"]')).not.toBeNull();
    expect(showErrorToast).toHaveBeenCalledOnce();
    expect(showSuccessToast).not.toHaveBeenCalled();
  });

  it('hides rating for a latest turn that already has persisted feedback', async () => {
    await renderBar(
      createTurn({
        assistantFeedback: {
          rating: { score: 5, comment: '', submittedAt: 10 },
          updatedAt: 10,
        },
      }),
    );

    expect(container.querySelector('[data-testid="rating"]')).toBeNull();
    expect(container.querySelector('[data-testid="feedback-panel"]')).toBeNull();
  });
});
