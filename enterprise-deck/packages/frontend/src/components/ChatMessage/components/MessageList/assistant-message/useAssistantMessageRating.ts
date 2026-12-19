import { t } from '@lingui/core/macro';
import type { ChatTurnData, TurnBoundaryId } from '@verdent/shared';
import { useMemoizedFn } from 'ahooks';
import { useEffect, useRef, useState } from 'react';
import { appViewModel } from '@/components/AppViewModel';
import type { RatingFeedbackSubmitValue } from '@/components/Rating';
import { toastController } from '@/components/Toast';
import { appController } from '../../../../../models/AppController';
import type { WorkspaceModel } from '../../../../../models/WorkspaceModel';
import {
  type AssistantMessageFeedbackPatch,
  mapRatingToRatingType,
  persistAssistantMessageFeedback,
  reportAssistantMessageRatingEvent,
} from './assistantMessageFeedback';
import { shouldShowAssistantMessageOperations } from './assistantMessageGuards';
import { logSatisfactionFeedback } from './logSatisfactionFeedback';

interface UseAssistantMessageRatingOptions {
  feedbackSource: 'project' | 'manager';
  isLastTurn: boolean;
  messageId?: TurnBoundaryId;
  sessionId: string;
  suppressRating: boolean;
  turn: ChatTurnData;
  workspace: WorkspaceModel;
}

export function useAssistantMessageRating({
  feedbackSource,
  isLastTurn,
  messageId,
  sessionId,
  suppressRating,
  turn,
  workspace,
}: UseAssistantMessageRatingOptions) {
  const [selectedRating, setSelectedRating] = useState<number | null>(null);
  const [hasPersistedRating, setHasPersistedRating] = useState(false);
  const [isSavingFeedback, setIsSavingFeedback] = useState(false);
  const isSavingFeedbackRef = useRef(false);
  const satisfactionScoreDisplayedRef = useRef(false);
  const satisfactionPageDisplayedRef = useRef(false);
  const ratingWasShownRef = useRef(false);

  const persistedFeedback = turn.metadata?.assistantFeedback;
  const showOperations = shouldShowAssistantMessageOperations(turn);
  const hasDurableBoundary = messageId != null;
  const canRate =
    showOperations &&
    hasDurableBoundary &&
    isLastTurn &&
    !suppressRating &&
    !persistedFeedback?.rating &&
    !hasPersistedRating;
  const showRating = canRate && selectedRating == null;
  const ratingConversationId =
    turn.usage?.turnConvIdSeed || turn.agentSessionId || undefined;
  const showPendingRating =
    showOperations &&
    !hasDurableBoundary &&
    isLastTurn &&
    !suppressRating &&
    selectedRating == null &&
    !persistedFeedback?.rating &&
    !hasPersistedRating;
  const showFeedbackPanel =
    showOperations && isLastTurn && !suppressRating && selectedRating != null;
  if (showRating) ratingWasShownRef.current = true;
  const retainHiddenOperations =
    !showOperations &&
    !suppressRating &&
    ratingWasShownRef.current &&
    selectedRating == null &&
    !persistedFeedback?.rating &&
    !hasPersistedRating;
  const retainHiddenRating =
    !showRating &&
    !isLastTurn &&
    !suppressRating &&
    ratingWasShownRef.current &&
    selectedRating == null &&
    !persistedFeedback?.rating &&
    !hasPersistedRating;

  const getSession = useMemoizedFn(() => {
    const session = workspace.findSessionById(sessionId);
    if (!session) throw new Error(`Session ${sessionId} was not found`);
    return session;
  });

  const getSatisfactionContext = useMemoizedFn(() => ({
    session: workspace.findSessionById(sessionId) ?? null,
    project: appController.getProjectByRef({
      source: workspace.runtime.source,
      projectId: workspace.projectId,
    }),
    workspace,
  }));

  useEffect(() => {
    if (!showRating || satisfactionScoreDisplayedRef.current) return;
    satisfactionScoreDisplayedRef.current = true;
    void logSatisfactionFeedback(
      'display',
      'satisfaction_score',
      getSatisfactionContext(),
      { conversationId: ratingConversationId },
    );
  }, [getSatisfactionContext, ratingConversationId, showRating]);

  useEffect(() => {
    if (!showFeedbackPanel || satisfactionPageDisplayedRef.current) return;
    satisfactionPageDisplayedRef.current = true;
    void logSatisfactionFeedback(
      'display',
      'satisfaction_page',
      getSatisfactionContext(),
      { conversationId: ratingConversationId },
    );
  }, [getSatisfactionContext, ratingConversationId, showFeedbackPanel]);

  useEffect(() => {
    if (showOperations && isLastTurn && !suppressRating) return;
    setSelectedRating(null);
  }, [isLastTurn, showOperations, suppressRating]);

  const persistFeedbackPatch = useMemoizedFn(
    async (patch: AssistantMessageFeedbackPatch): Promise<boolean> => {
      if (isSavingFeedbackRef.current || messageId == null) return false;
      isSavingFeedbackRef.current = true;
      setIsSavingFeedback(true);
      try {
        await persistAssistantMessageFeedback({
          messageId,
          session: getSession(),
          patch,
          transport: workspace.runtime.transport,
        });
        return true;
      } catch (error) {
        appViewModel.showErrorToast(t`Failed to save feedback`, error);
        return false;
      } finally {
        isSavingFeedbackRef.current = false;
        setIsSavingFeedback(false);
      }
    },
  );

  const handleRatingSubmit = useMemoizedFn(async (value: RatingFeedbackSubmitValue) => {
    if (selectedRating == null) return;
    const score = selectedRating as 1 | 2 | 3 | 4 | 5;
    void logSatisfactionFeedback(
      'click',
      'satisfaction_submit',
      getSatisfactionContext(),
      {
        conversationId: ratingConversationId,
        businessExt: {
          score,
          ...(value.issueType ? { issue_type: value.issueType } : {}),
          ...(value.comment ? { comment: value.comment } : {}),
        },
      },
    );
    reportAssistantMessageRatingEvent({
      source: feedbackSource,
      ratingType: mapRatingToRatingType(score),
      score,
      issueType: value.issueType,
      reason: value.comment,
      sessionId,
      conversationId: ratingConversationId,
      transport: workspace.runtime.transport,
    });
    const didSave = await persistFeedbackPatch({
      rating: {
        score,
        issueType: value.issueType,
        comment: value.comment,
        submittedAt: Date.now(),
      },
    });
    if (didSave) {
      setHasPersistedRating(true);
      setSelectedRating(null);
      toastController.success({ title: t`Feedback submitted successfully` });
    }
  });

  const handleRatingClick = useMemoizedFn(async (value: number) => {
    if (isSavingFeedbackRef.current) return;
    const score = value as 1 | 2 | 3 | 4 | 5;
    setSelectedRating(score);
    void logSatisfactionFeedback(
      'click',
      'satisfaction_score',
      getSatisfactionContext(),
      {
        conversationId: ratingConversationId,
        businessExt: { score },
      },
    );
    reportAssistantMessageRatingEvent({
      source: feedbackSource,
      ratingType: mapRatingToRatingType(score),
      score,
      sessionId,
      conversationId: ratingConversationId,
      transport: workspace.runtime.transport,
    });
    const didSave = await persistFeedbackPatch({
      rating: {
        score,
        comment: '',
        submittedAt: Date.now(),
      },
    });
    if (didSave) setHasPersistedRating(true);
  });

  const closeFeedbackPanel = useMemoizedFn(() => {
    if (
      isSavingFeedbackRef.current ||
      (!persistedFeedback?.rating && !hasPersistedRating)
    ) {
      return;
    }
    void logSatisfactionFeedback(
      'click',
      'satisfaction_skip',
      getSatisfactionContext(),
      { conversationId: ratingConversationId },
    );
    setSelectedRating(null);
  });

  return {
    closeFeedbackPanel,
    handleRatingClick,
    handleRatingSubmit,
    hasDurableBoundary,
    isSavingFeedback,
    retainHiddenOperations,
    retainHiddenRating,
    selectedRating,
    showFeedbackPanel,
    showOperations,
    showPendingRating,
    showRating,
  };
}
