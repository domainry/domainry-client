import type { MessageDescriptor } from '@lingui/core';
import { msg, t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Button, Select, SelectItem, Textarea } from '@verdent/design/v2';
import type { AssistantFeedbackIssueType } from '@verdent/shared';
import { useState } from 'react';
import { RatingStars } from './Rating';

export interface RatingIssueType {
  value: AssistantFeedbackIssueType;
  /**
   * String labels are caller-owned and must already be localized.
   * Default labels use Lingui descriptors and are resolved by the component.
   */
  label: string | MessageDescriptor;
}

export const RATING_ISSUE_TYPES = [
  { value: 'did_not_follow_instructions', label: msg`Didn’t follow my instructions` },
  { value: 'incorrect_or_unreliable', label: msg`Incorrect or unreliable result` },
  { value: 'incomplete_or_too_shallow', label: msg`Incomplete or too shallow` },
  { value: 'output_does_not_work', label: msg`Output doesn’t work` },
  { value: 'missing_or_cut_off_content', label: msg`Missing or cut-off content` },
  { value: 'context_lost_or_confused', label: msg`Forgot or confused context` },
  {
    value: 'agent_stuck_or_workflow_issue',
    label: msg`Agent got stuck or workflow went wrong`,
  },
  { value: 'poor_format_or_visual_quality', label: msg`Poor format or visual quality` },
  { value: 'too_slow_or_too_costly', label: msg`Too slow or too costly` },
  { value: 'other', label: msg`Other` },
] as const satisfies readonly RatingIssueType[];

export interface RatingFeedbackSubmitValue {
  issueType?: AssistantFeedbackIssueType;
  comment: string;
}

export interface RatingFeedbackPanelProps {
  starCount: number;
  showIssueType?: boolean;
  issueTypes?: readonly RatingIssueType[];
  isSubmitting?: boolean;
  onStarCountChange: (value: number) => void;
  onSkip: () => void;
  onSubmit: (value: RatingFeedbackSubmitValue) => void;
  testIdPrefix?: string;
}

const MAX_STARS = 5;
const MAX_COMMENT_LENGTH = 200;

function normalizeStarCount(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(Math.trunc(value), 0), MAX_STARS);
}

export function RatingFeedbackPanel({
  starCount,
  showIssueType = true,
  issueTypes = RATING_ISSUE_TYPES,
  isSubmitting = false,
  onStarCountChange,
  onSkip,
  onSubmit,
  testIdPrefix,
}: RatingFeedbackPanelProps) {
  const { i18n } = useLingui();
  const [issueType, setIssueType] = useState<AssistantFeedbackIssueType>();
  const [comment, setComment] = useState('');
  const activeStarCount = normalizeStarCount(starCount);

  return (
    <div
      className='popover flex w-full max-w-[960px] flex-col gap-4 !rounded-[12px] p-4 backdrop-blur-[15px]'
      data-rating-feedback-panel
      data-testid={testIdPrefix ? `${testIdPrefix}-panel` : undefined}
    >
      <div className='flex w-full items-center gap-[10px]'>
        <span className='min-w-0 flex-1 text-[14px] font-semibold leading-[22px] text-black-clear-85-v2'>
          {t`How did it turn out?`}
        </span>
        <RatingStars
          value={activeStarCount}
          max={MAX_STARS}
          isDisabled={isSubmitting}
          onChange={onStarCountChange}
          testIdPrefix={testIdPrefix ? `${testIdPrefix}-rating` : undefined}
        />
      </div>

      <div className='flex w-full flex-col gap-4' data-rating-feedback-fields>
        {showIssueType && (
          <Select
            aria-label={t`Issue type`}
            triggerTestId={testIdPrefix ? `${testIdPrefix}-issue-type-trigger` : undefined}
            label={
              <span>
                {t`Issue type`}{' '}
                <span className='text-black-clear-35-v2'>{t`(optional)`}</span>
              </span>
            }
            placeholder={t`Please select`}
            popoverProps={{ style: { zIndex: 100002 } }}
            classNames={{
              trigger: 'rounded-[8px]',
              value: 'text-black-clear-35-v2 group-data-[has-value=true]:text-black-clear-85-v2',
              popoverContent: 'popover-dropdown !w-[var(--trigger-width)]',
            }}
            listboxProps={{
              itemClasses: {
                base: 'popover-dropdown-item !h-[30px] !min-h-[30px] !rounded-[8px] !px-[6px] !py-[3px]',
                title: '!text-[12px] !font-normal !leading-[18px]',
              },
            }}
            selectedKeys={issueType ? [issueType] : []}
            onSelectionChange={keys => {
              const selectedValue = String(Array.from(keys)[0]);
              setIssueType(issueTypes.find(item => item.value === selectedValue)?.value);
            }}
          >
            {issueTypes.map(item => (
              <SelectItem key={item.value}>
                {typeof item.label === 'string' ? item.label : i18n._(item.label)}
              </SelectItem>
            ))}
          </Select>
        )}
        <Textarea
          aria-label={t`Comment`}
          data-testid={testIdPrefix ? `${testIdPrefix}-comment` : undefined}
          label={
            <span>
              {t`Comment`}{' '}
              <span className='text-black-clear-35-v2'>{t`(optional)`}</span>
            </span>
          }
          placeholder={t`Please enter`}
          value={comment}
          onValueChange={setComment}
          maxLength={MAX_COMMENT_LENGTH}
          minRows={3}
          classNames={{
            inputWrapper: 'h-[88px] min-h-[88px] rounded-[8px]',
            label: 'pb-2 text-[13px] font-normal',
          }}
          endContent={
            <span className='absolute bottom-1.5 right-2 text-[12px] leading-[18px] text-black-clear-25-v2'>
              {comment.length}/{MAX_COMMENT_LENGTH}
            </span>
          }
        />
      </div>

      <div className='flex w-full items-center justify-end gap-2'>
        <Button
          isDisabled={isSubmitting}
          onPress={onSkip}
          size={28}
          variant='outline'
          data-testid={testIdPrefix ? `${testIdPrefix}-skip` : undefined}
        >
          {t`Skip comment`}
        </Button>
        <Button
          isDisabled={isSubmitting}
          isLoading={isSubmitting}
          onPress={() => onSubmit({ issueType: showIssueType ? issueType : undefined, comment })}
          size={28}
          variant='primary'
          data-testid={testIdPrefix ? `${testIdPrefix}-submit` : undefined}
        >
          {t`Submit`}
        </Button>
      </div>
    </div>
  );
}
