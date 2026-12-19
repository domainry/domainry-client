import styled from '@emotion/styled';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { IncreaseIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import React, { useEffect, useRef } from 'react';

import { previewMarkdownComponents } from '@/components/PreviewMarkdownComponents';
import { MemoizedMarkdown, StreamingMarkdown } from '../../assistant-message/StreamingMarkdown';
import { StreamingTimelineReveal } from '../../assistant-message/StreamingTextSegments';

import { ClarificationAnswerItem } from './ClarificationAnswerItem';
import type {
  ClarificationController,
  PartialClarificationToolQuestion,
} from './ClarificationController';
import { CLARIFICATION_CONTROL_REVEAL_MAX_DELAY_MS } from './clarificationPresentation';
import { ClarificationTextarea } from './ClarificationTextarea';

interface QuestionItemProps {
  question: PartialClarificationToolQuestion;
  questionIndex: number;
  isLast: boolean;
  controller: ClarificationController;
  animatePresentation: boolean;
}

export const QuestionItem: React.FC<QuestionItemProps> = observer(
  ({ question, questionIndex, isLast, controller, animatePresentation }) => {
    useLingui();
    const customAnswers = controller.getCustomAnswers(questionIndex);
    const isMultiSelect = question.question_type === 'mult';
    const inputType = isMultiSelect ? 'checkbox' : 'radio';
    const additionalInfoRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
      if (controller.addingCustomForQuestion === questionIndex) {
        additionalInfoRef.current?.focus();
      }
    }, [controller.addingCustomForQuestion, questionIndex]);

    const renderFormInput = () => {
      const responseValue = customAnswers[0] ?? '';
      const draftValue = controller.customOptions[questionIndex] || responseValue || '';
      const formValue = controller.isResponded ? responseValue : draftValue;

      return (
        <StreamingTimelineReveal
          enabled={animatePresentation}
          preserveOrder
          animateLayout
          maxDelayMs={CLARIFICATION_CONTROL_REVEAL_MAX_DELAY_MS}
        >
          <div className='m-1 text-[0]'>
            <ClarificationTextarea
              value={formValue}
              onChange={value => controller.setFormInput(questionIndex, value)}
              placeholder={t`Enter your answer…`}
              readonly={controller.isResponded}
            />
          </div>
        </StreamingTimelineReveal>
      );
    };

    const renderRespondedOptions = () => {
      return (
        <>
          <OptionList>
            {(question.options ?? []).map((opt, optIndex) => {
              const selected = controller.isOptionSelectedInResponse(questionIndex, optIndex);
              // Use the edited text from response if available, otherwise fallback to original option
              const displayText =
                controller.getOptionTextFromResponse(questionIndex, optIndex) ?? opt;
              return (
                <ClarificationAnswerItem
                  key={optIndex}
                  checked={selected}
                  value={displayText}
                  onChange={() => {}}
                  onCheckedChange={() => {}}
                  type={inputType}
                  disabled
                />
              );
            })}
          </OptionList>
          {customAnswers.length > 0 && (
            <div className='m-1 text-[0]'>
              <ClarificationTextarea value={customAnswers[0]} onChange={() => {}} readonly />
            </div>
          )}
        </>
      );
    };

    const renderInteractiveOptions = () => {
      return (
        <OptionList>
          {(question.options ?? []).map((opt, optIndex) => {
            const selected = controller.isOptionSelected(questionIndex, optIndex);
            const editKey = `${questionIndex}-${optIndex}`;
            const editValue = controller.getEditValue(questionIndex, optIndex, opt);

            return (
              <ClarificationAnswerItem
                key={optIndex}
                checked={selected}
                value={editValue}
                onChange={value => controller.setEditValue(editKey, value)}
                onCheckedChange={checked =>
                  controller.handleOptionClick(questionIndex, optIndex, isMultiSelect, checked)
                }
                type={inputType}
                disabled={!controller.isInteractive}
                animatePresentation={animatePresentation}
              />
            );
          })}
        </OptionList>
      );
    };

    const renderAddCustomButton = () => {
      const shouldShow =
        question.question_type !== 'form' &&
        !controller.isResponded &&
        controller.addingCustomForQuestion !== questionIndex &&
        !controller.customOptions[questionIndex];

      if (!shouldShow) return null;

      return (
        <StreamingTimelineReveal
          enabled={animatePresentation}
          preserveOrder
          animateLayout
          maxDelayMs={CLARIFICATION_CONTROL_REVEAL_MAX_DELAY_MS}
        >
          <AddOptionButton
            type='button'
            disabled={!controller.isInteractive}
            onClick={() => controller.handleAddCustomOption(questionIndex)}
          >
            <div className='add-icon'>
              <IncreaseIcon />
              <span className='add-text'>
                <Trans>Additional information</Trans>
              </span>
            </div>
          </AddOptionButton>
        </StreamingTimelineReveal>
      );
    };

    const renderAdditionalInfoTextarea = () => {
      const shouldShow =
        question.question_type !== 'form' &&
        controller.isInteractive &&
        (controller.addingCustomForQuestion === questionIndex ||
          controller.customOptions[questionIndex]);

      if (!shouldShow) return null;

      return (
        <div className='m-1 text-[0]'>
          <ClarificationTextarea
            ref={additionalInfoRef}
            value={controller.customOptions[questionIndex] ?? ''}
            onChange={value => controller.setCustomOption(questionIndex, value)}
            onBlur={() => controller.handleCustomOptionBlur(questionIndex)}
            placeholder={t`Add more details`}
          />
        </div>
      );
    };

    const renderOptionsContent = () => {
      // If question_type is not present yet (still streaming), don't render body
      if (!question.question_type) {
        return null;
      }

      if (question.question_type === 'form') {
        return renderFormInput();
      }

      if (controller.isResponded) {
        return renderRespondedOptions();
      }

      return (
        <>
          {renderInteractiveOptions()}
          {renderAddCustomButton()}
          {renderAdditionalInfoTextarea()}
        </>
      );
    };

    // If question text is not present yet, don't render at all
    if (!question.question) {
      return null;
    }

    return (
      <QuestionItemContainer $isLast={isLast}>
        <div className='question-title'>
          <div className='question-text'>
            {animatePresentation ? (
              <StreamingMarkdown
                content={question.question}
                components={previewMarkdownComponents}
              />
            ) : (
              <MemoizedMarkdown
                content={question.question}
                components={previewMarkdownComponents}
              />
            )}
          </div>
        </div>
        {renderOptionsContent()}
      </QuestionItemContainer>
    );
  },
);

const QuestionItemContainer = styled.div<{ $isLast?: boolean }>`
  padding: 12px 0;
  border-bottom: ${({ $isLast }) => ($isLast ? 'none' : '1px solid var(--color-black-clear-6-v2)')};

  .question-title {
    position: relative;
    display: flex;
    align-items: flex-start;
    padding: 0 0 8px;
    font-weight: 600;
    font-size: 14px;
    line-height: 20px;
    color: var(--color-black-clear-85-v2);

    .question-text {
      flex: 1;
      min-width: 0;

      &,
      * {
        font-size: 14px;
        line-height: 20px;
      }

      > *:first-of-type,
      > *:first-of-type > *:first-of-type {
        margin-top: 0 !important;
      }

      > *:last-child,
      > *:last-child > *:last-of-type {
        margin-bottom: 0 !important;
      }
    }
  }
`;

const OptionList = styled.div`
  display: flex;
  flex-direction: column;
`;

const AddOptionButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  width: 100%;
  min-height: 36px;
  padding: 6px 4px;
  background: none;
  border: none;
  cursor: pointer;

  .add-icon {
    height: 24px;
    min-width: 24px;
    border-radius: 8px;
    border: 1px dashed var(--color-black-clear-25-v2);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0;
    color: var(--color-black-clear-45-v2);
    transition: all 0.15s ease;
    padding: 2px 0;

    svg {
      width: 16px;
      height: 16px;
      flex-shrink: 0;
    }

    .add-text {
      font-size: 14px;
      line-height: 20px;
      white-space: nowrap;
      max-width: 0;
      overflow: hidden;
      transition: max-width 0.15s ease;
    }
  }

  &:hover .add-icon {
    gap: 4px;
    padding: 2px 8px;
    color: var(--color-black-clear-55-v2);
    border-color: var(--color-black-clear-25-v2);

    .add-text {
      max-width: 180px;
    }
  }

  &:disabled {
    cursor: default;
  }

  &:disabled:hover .add-icon {
    gap: 0;
    padding: 2px 0;
    color: var(--color-black-clear-25-v2);

    .add-text {
      max-width: 0;
    }
  }
`;
