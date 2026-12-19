/** Clarification Tool - Clarification UI component */
import styled from '@emotion/styled';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Tooltip } from '@verdent/design';
import { FeedbackIcon, IncreaseIcon, RollbackLineIcon } from '@verdent/design/icons';
import { Button } from '@verdent/design/v2';
import { useCreation } from 'ahooks';
import { observer } from 'mobx-react-lite';
import React, { useContext, useEffect, useRef } from 'react';
import { ChatMessageContext } from '@/components/ChatMessage/context/ChatMessageContext';
import { useChatTurnItem } from '@/components/ChatMessage/context/ChatTurnItemContenxt';
import {
  StreamingSegmentTimelineProvider,
  StreamingTimelineReveal,
} from '../../assistant-message/StreamingTextSegments';
import { RestoreCheckpointCard } from '../../../cards/RestoreCheckpointCard';
import { SolidExpandableWithHeader, StatusIndicator } from '../../common';
import type { ToolPropsForName } from '../../hooks/helpers';
import { ClarificationController } from './ClarificationController';
import {
  CLARIFICATION_CONTROL_REVEAL_MAX_DELAY_MS,
  useClarificationPresentation,
} from './clarificationPresentation';
import { ClarificationTextarea } from './ClarificationTextarea';
import { logClarificationDisplay } from './logClarification';
import { QuestionItem } from './QuestionItem';

const ClarificationTool: React.FC<ToolPropsForName<'clarification_tool'>> = observer(({ tool }) => {
  useLingui();
  const context = useContext(ChatMessageContext);
  const session = context?.session;
  const managerMode = context?.managerMode;
  const turn = useChatTurnItem();
  const controlCheckpoint = turn.controlCheckpoints?.[tool.id];
  const isBeforeForkPoint = !!session?.parentSessionId && !!turn.isBeforeForkPoint;

  const controller = useCreation(
    () =>
      new ClarificationController(
        tool,
        session ?? null,
        controlCheckpoint,
        context?.project,
        context?.workspace,
        !!managerMode,
      ),
    [],
  );
  const animatePresentation = useClarificationPresentation(tool.id, tool.toolStatus);

  // Update dependencies when they change
  useEffect(() => {
    controller.updateDependencies(
      tool,
      session ?? null,
      controlCheckpoint,
      context?.project,
      context?.workspace,
      !!managerMode,
    );
  }, [
    controller,
    tool,
    session,
    controlCheckpoint,
    context?.project,
    context?.workspace,
    managerMode,
  ]);

  // Auto-collapse when responded
  useEffect(() => {
    controller.handleRespondedChange();
  }, [controller, controller.isResponded]);

  // Display telemetry - only trigger once when complete questions are first shown
  const displayLoggedRef = useRef(false);

  // Reset display logged ref when tool changes (component reuse)
  useEffect(() => {
    displayLoggedRef.current = false;
  }, [tool.id]);

  useEffect(() => {
    if (!displayLoggedRef.current && controller.hasCompleteQuestions && !controller.isStreaming) {
      displayLoggedRef.current = true;
      logClarificationDisplay(
        {
          session: session ?? null,
          project: context?.project,
          workspace: context?.workspace,
        },
        controller.questions.length,
      );
    }
  }, [
    controller.hasCompleteQuestions,
    controller.isStreaming,
    controller.questions.length,
    session,
    context?.project,
    context?.workspace,
  ]);

  // Display telemetry for restore card
  useEffect(() => {
    if (controller.showRestoreCard) {
      logClarificationDisplay(
        {
          session: session ?? null,
          project: context?.project,
          workspace: context?.workspace,
        },
        'clarification_resubmit_show',
      );
    }
  }, [controller.showRestoreCard, session, context?.project, context?.workspace]);

  // Refs for focus management
  const additionalInfoRef = useRef<HTMLTextAreaElement>(null);

  const handleAddInfo = () => {
    controller.handleAddInfo();
    setTimeout(() => {
      additionalInfoRef.current?.focus();
    }, 0);
  };

  if (!controller.questions.length && !controller.isStreaming && !tool.toolInput) {
    return null;
  }

  const isError = tool.toolStatus === 'error';

  const footerContent = (
    <StreamingTimelineReveal
      enabled={animatePresentation}
      preserveOrder
      animateLayout
      maxDelayMs={CLARIFICATION_CONTROL_REVEAL_MAX_DELAY_MS}
      data-clarification-footer='true'
    >
      <Footer>
        <FooterLeft>
          {controller.isResponded && controller.hasControlCheckpoint && !isBeforeForkPoint && (
            <Tooltip content={t`Rollback to the state before this response`}>
              <ResubmitAction type='button' onClick={() => controller.handleRollback()}>
                <RollbackLineIcon size={16} />
                <Trans>Resubmit</Trans>
              </ResubmitAction>
            </Tooltip>
          )}
        </FooterLeft>
        <FooterRight>
          {!controller.isResponded && (
            <>
              <Tooltip content={t`Skip this step and let Verdent choose the best option for you.`}>
                <Button
                  variant='outline'
                  size={28}
                  className='font-normal'
                  onPress={() => controller.handleSkip()}
                  isDisabled={!controller.isInteractive}
                >
                  <Trans>Skip</Trans>
                </Button>
              </Tooltip>
              <Button
                variant='primary'
                size={28}
                onPress={() => controller.handleSubmit()}
                isDisabled={!controller.isInteractive}
              >
                <Trans>Submit</Trans>
              </Button>
            </>
          )}
          {controller.isResponded && (
            <SecondaryText>
              {tool.userPendingStatus === 'done' ? (
                <Trans>Submitted</Trans>
              ) : (
                <Trans>Skipped</Trans>
              )}
            </SecondaryText>
          )}
        </FooterRight>
      </Footer>
    </StreamingTimelineReveal>
  );

  return (
    <div className='flex flex-col gap-2'>
      <div>
        <StreamingSegmentTimelineProvider>
          <ClarificationCard
            icon={<FeedbackIcon size={16} />}
            iconSize={16}
            headerClassName='min-h-[var(--clarification-bar-height)] !px-3 !py-2'
            labelClassName='!text-[14px] !font-[400] !leading-5 !text-black-clear-85-v2'
            isLoading={controller.isStreaming}
            isInteractionDisabled={controller.isStreaming}
            suffix={isError ? <StatusIndicator isError /> : undefined}
            hideExpandButton={isError}
            label={t`Clarification`}
            isExpanded={controller.isExpanded}
            onExpandChange={expanded => controller.setExpanded(expanded)}
            animateOnMount={false}
            footer={
              !isError &&
              (controller.hasCompleteQuestions || controller.isResponded) &&
              footerContent
            }
            collapsedContent={
              tool.userPendingStatus === 'done' && controller.hasCompleteQuestions ? (
                <CollapsedSummary controller={controller} />
              ) : undefined
            }
          >
            {!isError && controller.hasVisibleQuestions && (
              <ContentWrapper data-text-selectable='true' $disabled={controller.isResponded}>
                <QuestionList>
                  {controller.questions.map((q, qIndex) => (
                    <QuestionItem
                      key={qIndex}
                      question={q}
                      questionIndex={qIndex}
                      isLast={qIndex === controller.questions.length - 1}
                      controller={controller}
                      animatePresentation={animatePresentation}
                    />
                  ))}
                </QuestionList>

                {controller.hasCompleteQuestions &&
                  !controller.isResponded &&
                  !controller.isAddingInfo && (
                    <StreamingTimelineReveal
                      enabled={animatePresentation}
                      preserveOrder
                      animateLayout
                      maxDelayMs={CLARIFICATION_CONTROL_REVEAL_MAX_DELAY_MS}
                      data-clarification-additional-info='true'
                    >
                      <AdditionalInfoButton
                        type='button'
                        disabled={!controller.isInteractive}
                        onClick={handleAddInfo}
                      >
                        <IncreaseIcon size={16} />
                        <span>
                          <Trans>Additional Information</Trans>
                        </span>
                      </AdditionalInfoButton>
                    </StreamingTimelineReveal>
                  )}

                {controller.isInteractive && controller.isAddingInfo && (
                  <AdditionalInfoWrapper>
                    <ClarificationTextarea
                      ref={additionalInfoRef}
                      value={controller.additionalInfo}
                      onChange={value => controller.setAdditionalInfo(value)}
                      onBlur={() => controller.handleInfoBlur()}
                      placeholder={t`Add more details`}
                    />
                  </AdditionalInfoWrapper>
                )}

                {/* Show additional info from response */}
                {controller.isResponded && controller.getAdditionalInfoFromResponse() && (
                  <AdditionalInfoWrapper>
                    <ClarificationTextarea
                      value={controller.getAdditionalInfoFromResponse() ?? ''}
                      onChange={() => {}}
                      readonly
                    />
                  </AdditionalInfoWrapper>
                )}
              </ContentWrapper>
            )}
          </ClarificationCard>
        </StreamingSegmentTimelineProvider>
      </div>
      {controller.showRestoreCard && controlCheckpoint && session && (
        <RestoreCheckpointCard
          sessionId={session.id}
          checkpointId={controlCheckpoint.checkpointId}
          onConfirm={() => controller.confirmRollback()}
          onCancel={() => controller.cancelRollback()}
          tips={
            managerMode
              ? t`Are you sure you want to roll back? This will not affect workspace files.`
              : t`Confirm rolling back and resubmit? All content after this point will be deleted.`
          }
          hideDiffFiles={!!managerMode}
        />
      )}
    </div>
  );
});

const ClarificationCard = styled(SolidExpandableWithHeader)`
  --clarification-bar-height: 44px;

  > div {
    border-radius: 12px;
  }
`;

const ContentWrapper = styled.div<{ $disabled?: boolean }>`
  padding: 0 12px 12px;
  border-top: 0.5px solid var(--color-border-clear-10-6-v2);
  opacity: ${({ $disabled }) => ($disabled ? 0.45 : 1)};
`;

const QuestionList = styled.div`
  display: flex;
  flex-direction: column;
`;

const Footer = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: var(--clarification-bar-height);
  padding: 8px 12px;
  border-top: 0.5px solid var(--color-border-clear-10-6-v2);
`;

const FooterLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
`;

const FooterRight = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const SecondaryText = styled.span`
  font-size: 14px;
  line-height: 20px;
  font-weight: 400;
  color: var(--color-black-clear-45-v2);
  user-select: none;
`;

const ResubmitAction = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-black-clear-85-v2);
  font-size: 14px;
  font-weight: 400;
  line-height: 20px;
  cursor: pointer;

  svg {
    flex-shrink: 0;
  }

  &:focus-visible {
    outline: 2px solid var(--color-black-clear-15-v2);
    outline-offset: 2px;
  }
`;

const AdditionalInfoButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  width: 100%;
  min-height: 36px;
  margin-top: 4px;
  padding: 8px 4px 0;
  background: none;
  border-top: 0.5px solid var(--color-border-clear-10-6-v2);
  cursor: pointer;
  color: var(--color-black-clear-45-v2);
  font-size: 14px;
  font-weight: 400;
  line-height: 20px;

  svg {
    width: 16px;
    height: 16px;
  }

  &:hover {
    color: var(--color-black-clear-65-v2);
  }

  &:disabled {
    cursor: default;
    color: var(--color-black-clear-25-v2);
  }
`;

const AdditionalInfoWrapper = styled.div`
  margin: 12px 4px 0;
  font-size: 0;

  .info-label {
    font-size: 14px;
    font-weight: 600;
    line-height: 20px;
    color: var(--color-black-clear-85-v2);
    margin-bottom: 4px;
  }
`;

export default ClarificationTool;

const CollapsedSummary: React.FC<{ controller: ClarificationController }> = observer(
  ({ controller }) => {
    const questionSummaries = controller.questions.map((q, qIndex) => {
      if (!q.question || !q.question_type) return null;
      const response = controller.getQuestionResponse(qIndex);
      const customAnswers = controller.getCustomAnswers(qIndex);
      if (!response && customAnswers.length === 0) return null;

      const selectedAnswers =
        response?.answerList
          .filter((a): a is Extract<typeof a, { type: 'select' }> => a.type === 'select')
          .map(a => a.text) ?? [];

      const allAnswers = [...selectedAnswers, ...customAnswers];
      if (allAnswers.length === 0) return null;

      const isMulti = q.question_type === 'mult';

      return (
        <SummaryItem key={qIndex}>
          <SummaryQuestion>{q.question}</SummaryQuestion>
          {isMulti && allAnswers.length > 1 ? (
            <SummaryAnswerList>
              {allAnswers.map((answer, answerIndex) => (
                <li key={answerIndex}>{answer}</li>
              ))}
            </SummaryAnswerList>
          ) : (
            <SummaryAnswer>{allAnswers.join(', ')}</SummaryAnswer>
          )}
        </SummaryItem>
      );
    });
    const additionalInfo = controller.getAdditionalInfoFromResponse();

    if (!questionSummaries.some(Boolean) && !additionalInfo) {
      return null;
    }

    return (
      <CollapsedSummaryWrapper
        data-text-selectable='true'
        data-clarification-collapsed-summary='true'
      >
        {questionSummaries}
        {additionalInfo && (
          <SummaryItem>
            <SummaryAnswer>{additionalInfo}</SummaryAnswer>
          </SummaryItem>
        )}
      </CollapsedSummaryWrapper>
    );
  },
);

const CollapsedSummaryWrapper = styled.div`
  padding: 12px;
  border-top: 0.5px solid var(--color-border-clear-10-6-v2);
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const SummaryItem = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const SummaryQuestion = styled.div`
  font-size: 14px;
  font-weight: 600;
  line-height: 20px;
  color: var(--color-black-clear-85-v2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const SummaryAnswer = styled.div`
  font-size: 14px;
  line-height: 20px;
  color: var(--color-black-clear-45-v2);
`;

const SummaryAnswerList = styled.ul`
  margin: 0;
  padding-left: 16px;
  font-size: 14px;
  line-height: 20px;
  color: var(--color-black-clear-45-v2);
  list-style: disc;
`;
