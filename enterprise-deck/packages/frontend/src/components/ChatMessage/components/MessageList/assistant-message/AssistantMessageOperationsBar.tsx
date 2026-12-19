import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ChatInprogressLineIcon } from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import type { ChatTurnData, TurnBoundaryId } from '@verdent/shared';
import { getManagerTaskResponseContextForTurn } from '@verdent/shared/functions';
import { useMemoizedFn } from 'ahooks';
import { ArrowRightLeft } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { CopyButton } from '@/components/CopyButton';
import { Rating, RatingFeedbackPanel } from '@/components/Rating';
import { useProductCapabilities } from '@/contexts/ProductCapabilitiesContext';
import { appController } from '../../../../../models/AppController';
import type { WorkspaceModel } from '../../../../../models/WorkspaceModel';
import { TurnModelBadge } from '../common/TurnModelBadge';
import { MessageTimestamp } from '../user-message/MessageTimestamp';
import { hasFinishedRootFinalResponse } from './assistantMessageGuards';
import { ForkButton } from './ForkButton';
import { logConvFinish } from './logConvFinish';
import { toClipboardText } from './toClipboardText';
import { useAssistantMessageRating } from './useAssistantMessageRating';
import './AssistantMessageOperationsBar.css';

interface AssistantMessageOperationsOptions {
  disableFork?: boolean;
  feedbackSource?: 'project' | 'manager';
  hideCredits?: boolean;
  hideHandoff?: boolean;
  managerSessionId?: string;
  suppressRating?: boolean;
}

interface AssistantMessageOperationsBarProps {
  /** Stable, caller-owned source-qualified selector for this assistant turn. */
  testIdPrefix: string;
  sessionId: string;
  messageId?: TurnBoundaryId;
  workspace: WorkspaceModel;
  turn: ChatTurnData;
  isLastTurn: boolean;
  onReply?: () => void;
  options?: AssistantMessageOperationsOptions;
}

export const AssistantMessageOperationsBar = observer(
  ({
    testIdPrefix,
    sessionId,
    messageId,
    workspace,
    turn,
    isLastTurn,
    onReply,
    options,
  }: AssistantMessageOperationsBarProps) => {
    useLingui();
    const { hostedProductServices } = useProductCapabilities();
    const replyRatingTestId = `${testIdPrefix}-rating`;
    const {
      disableFork,
      feedbackSource = 'project',
      hideCredits,
      hideHandoff,
      managerSessionId,
      suppressRating = false,
    } = options ?? {};
    const {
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
    } = useAssistantMessageRating({
      feedbackSource,
      isLastTurn,
      messageId,
      sessionId,
      suppressRating: suppressRating || !hostedProductServices,
      turn,
      workspace,
    });

    const handleCopy = useMemoizedFn(async () => {
      const session = workspace.findSessionById(sessionId) ?? null;
      const orchestratorSession = session?.orchestratorSessionId
        ? workspace.findSessionById(session.orchestratorSessionId)
        : undefined;
      const text = toClipboardText(
        turn,
        getManagerTaskResponseContextForTurn(
          turn.userMessage,
          session
            ? {
                isManagerWorkerSession: Boolean(
                  session.orchestratorSessionId?.trim() &&
                    !session.gatewayChannelId?.trim() &&
                    orchestratorSession?.isLongRunContext !== true,
                ),
              }
            : undefined,
        ),
      );
      await navigator.clipboard.writeText(text);

      const project = appController.getProjectByRef({
        source: workspace.runtime.source,
        projectId: workspace.projectId,
      });
      logConvFinish('conv_finish_copy', { session, project, workspace });
    });

    const handleReply = useMemoizedFn(() => {
      const session = workspace.findSessionById(sessionId) ?? null;
      const project = appController.getProjectByRef({
        source: workspace.runtime.source,
        projectId: workspace.projectId,
      });
      logConvFinish('replies_item', { session, project, workspace });
      onReply?.();
    });

    const handoffButton = () => {
      if (hideHandoff || !appController.featureFlags?.handoff) return null;
      return (
        <IconButton
          tooltip={t`Handoff`}
          onPress={() => {
            // TODO: implement handoff logic
          }}
          icon={<ArrowRightLeft />}
          size='sm'
          className='!rounded-[6px] !text-black-clear-45-v2'
        />
      );
    };

    const willShowCredits =
      showOperations &&
      !hideCredits &&
      !!turn.usage?.turnConvIdSeed &&
      turn.userMessageTimestamp != null &&
      sessionId !== managerSessionId;
    const finalResponseTimestamp = (() => {
      if (!hasFinishedRootFinalResponse(turn)) return null;
      for (let index = turn.agentWorkingTree.messages.length - 1; index >= 0; index--) {
        const message = turn.agentWorkingTree.messages[index];
        if (
          message.type === 'view' &&
          message.textType === 'text' &&
          message.phase === 'final' &&
          message.parentToolUseId == null &&
          message.status === 'finished'
        ) {
          const timestamp = Date.parse(message.endAt ?? message.startAt ?? '');
          return Number.isNaN(timestamp) ? null : timestamp;
        }
      }
      return null;
    })();
    const displayedTimestamp = turn.assistantTimestamp ?? finalResponseTimestamp;

    if (!showOperations && !retainHiddenOperations) return null;

    return (
      <div
        aria-hidden={retainHiddenOperations || undefined}
        className={`assistant-message-operations-container streaming-segment-fade mt-2${
          retainHiddenOperations ? ' invisible pointer-events-none' : ''
        }`}
        data-testid={testIdPrefix}
      >
        {showFeedbackPanel && selectedRating != null ? (
          <div
            className='assistant-message-feedback-reveal'
            data-assistant-feedback-reveal
          >
            <div className='streaming-layout-reveal-content'>
              <div className='flex w-full justify-end'>
                <RatingFeedbackPanel
                  starCount={selectedRating}
                  showIssueType={selectedRating <= 3}
                  isSubmitting={isSavingFeedback}
                  onStarCountChange={handleRatingClick}
                  onSkip={closeFeedbackPanel}
                  onSubmit={handleRatingSubmit}
                  testIdPrefix={replyRatingTestId}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className='assistant-message-operations-layout'>
            <div className='assistant-message-operations-actions'>
              <CopyButton
                size='sm'
                className='!rounded-[6px] !text-black-clear-45-v2'
                onCopy={handleCopy}
                tooltip={t`Copy`}
              />
              {!disableFork && (
                <ForkButton
                  sessionId={sessionId}
                  messageId={messageId}
                  workspace={workspace}
                  managerSessionId={managerSessionId}
                  isDisabled={!hasDurableBoundary}
                />
              )}
              {onReply && (
                <IconButton
                  tooltip={t`Reply`}
                  onPress={handleReply}
                  icon={<ChatInprogressLineIcon />}
                  size='sm'
                  className='!rounded-[6px] !text-black-clear-45-v2'
                />
              )}
              {handoffButton()}
              {willShowCredits && (
                <>
                  {turn.usage?.model && (
                    <TurnModelBadge
                      model={turn.usage.model}
                      isEcoModel={turn.userMessage?.isEcoMode}
                      className='assistant-message-operations-detail opacity-0 transition-opacity duration-150 group-hover/assistant:opacity-100 motion-reduce:transition-none'
                    />
                  )}

                </>
              )}
              {displayedTimestamp != null && (
                <MessageTimestamp
                  timestamp={displayedTimestamp}
                  className='assistant-message-operations-detail ml-1 opacity-0 transition-opacity duration-150 group-hover/assistant:opacity-100 motion-reduce:transition-none'
                />
              )}
            </div>
            {(showRating ||
              showPendingRating ||
              retainHiddenRating ||
              retainHiddenOperations) && (
              <Rating
                aria-hidden={!showRating && !showPendingRating}
                className={
                  showRating || showPendingRating
                    ? 'assistant-message-operations-rating'
                    : 'assistant-message-operations-rating invisible pointer-events-none'
                }
                isDisabled={!showRating}
                onClick={showRating ? handleRatingClick : undefined}
                data-testid={replyRatingTestId}
                testIdPrefix={`${replyRatingTestId}-control`}
              />
            )}
          </div>
        )}
      </div>
    );
  },
);
