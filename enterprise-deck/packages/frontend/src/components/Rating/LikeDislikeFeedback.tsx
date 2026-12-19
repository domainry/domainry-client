import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ThumbDownLineIcon, ThumbUpFilledIcon } from '@verdent/design/icons';
import clsx from 'clsx';
import type { HTMLAttributes } from 'react';

export type LikeDislikeValue = 'like' | 'dislike' | null;

export interface LikeDislikeFeedbackProps
  extends Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onChange'> {
  value?: LikeDislikeValue;
  onChange?: (value: LikeDislikeValue) => void;
  /** Caller-owned overrides must already be localized. */
  likeLabel?: string;
  /** Caller-owned overrides must already be localized. */
  dislikeLabel?: string;
  isDisabled?: boolean;
}

function ThumbGlyph({
  reaction,
  selected,
}: {
  reaction: Exclude<LikeDislikeValue, null>;
  selected: boolean;
}) {
  const Icon = selected ? ThumbUpFilledIcon : ThumbDownLineIcon;
  const rotated = reaction === 'like' ? !selected : selected;

  return (
    <Icon
      aria-hidden
      className={clsx('block size-3', rotated && 'rotate-180')}
      data-filled={selected}
      size={12}
    />
  );
}

export function LikeDislikeFeedback({
  value = null,
  onChange,
  likeLabel,
  dislikeLabel,
  isDisabled = false,
  className,
  ...props
}: LikeDislikeFeedbackProps) {
  useLingui();
  const reactions = [
    { value: 'like' as const, label: likeLabel ?? t`Like` },
    { value: 'dislike' as const, label: dislikeLabel ?? t`Dislike` },
  ];

  return (
    <div {...props} className={clsx('flex items-center gap-1', className)} role='group'>
      {reactions.map(reaction => {
        const selected = reaction.value === value;
        return (
          <button
            key={reaction.value}
            aria-label={reaction.label}
            aria-pressed={selected}
            disabled={isDisabled}
            className={clsx(
              'flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border-0 bg-transparent p-0 text-black-clear-100-v2',
              'hover:bg-black-clear-4-v2 active:bg-black-clear-6-v2',
              'disabled:cursor-default disabled:opacity-50',
            )}
            data-reaction={reaction.value}
            data-selected={selected}
            onClick={() => onChange?.(selected ? null : reaction.value)}
            type='button'
          >
            <ThumbGlyph reaction={reaction.value} selected={selected} />
          </button>
        );
      })}
    </div>
  );
}
