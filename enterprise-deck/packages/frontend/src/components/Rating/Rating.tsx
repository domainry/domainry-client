import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { StarFilledIcon } from '@verdent/design/icons';
import clsx from 'clsx';
import type { HTMLAttributes } from 'react';
import { useState } from 'react';

export interface RatingProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onClick'> {
  value?: number;
  max?: number;
  /** Caller-owned overrides must already be localized. */
  label?: string;
  isDisabled?: boolean;
  onClick?: (value: number) => void;
  /** Stable, owner-scoped prefix for the star controls. */
  testIdPrefix?: string;
}

export interface RatingStarsProps {
  value?: number;
  max?: number;
  isDisabled?: boolean;
  onChange?: (value: number) => void;
  /** Stable, resource-scoped test id prefix for the individual star controls. */
  testIdPrefix?: string;
}

function normalizeCount(value: number, fallback: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : fallback;
}

export function RatingStars({
  value = 0,
  max = 5,
  isDisabled = false,
  onChange,
  testIdPrefix,
}: RatingStarsProps) {
  useLingui();
  const starCount = normalizeCount(max, 5);
  const activeCount = Math.min(normalizeCount(value, 0), starCount);
  const [hoveredValue, setHoveredValue] = useState<number | null>(null);
  const visibleActiveCount = isDisabled ? activeCount : (hoveredValue ?? activeCount);

  return (
    <div
      className='flex shrink-0 items-center gap-[6px]'
      data-rating-stars
      onMouseLeave={() => setHoveredValue(null)}
    >
      {Array.from({ length: starCount }, (_, index) => {
        const ratingValue = index + 1;
        const isActive = index < visibleActiveCount;
        return (
          <button
            key={ratingValue}
            aria-label={t`Rate ${ratingValue} out of ${starCount}`}
            aria-pressed={ratingValue <= activeCount}
            className='flex size-[14px] shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent p-0 disabled:cursor-default'
            data-active={isActive}
            data-rating-value={ratingValue}
            data-testid={testIdPrefix ? `${testIdPrefix}-star-${ratingValue}` : undefined}
            disabled={isDisabled}
            onBlur={() => setHoveredValue(null)}
            onClick={() => onChange?.(ratingValue)}
            onFocus={() => setHoveredValue(ratingValue)}
            onMouseEnter={() => setHoveredValue(ratingValue)}
            type='button'
          >
            <StarFilledIcon
              aria-hidden
              size={14}
              className={
                isActive ? 'text-status-warning-warning-v2' : 'text-black-clear-15-v2'
              }
            />
          </button>
        );
      })}
    </div>
  );
}

export function Rating({
  value = 0,
  max = 5,
  label,
  isDisabled = false,
  onClick,
  testIdPrefix,
  className,
  ...props
}: RatingProps) {
  useLingui();
  const starCount = normalizeCount(max, 5);
  const activeCount = Math.min(normalizeCount(value, 0), starCount);
  const resolvedLabel = label ?? t`How did it turn out?`;

  return (
    <div
      {...props}
      aria-label={`${resolvedLabel}: ${activeCount}/${starCount}`}
      className={clsx('flex items-center gap-3 rounded-[6px]', className)}
      data-rating
      role='group'
    >
      <span className='shrink-0 whitespace-nowrap text-[11px] font-normal leading-4 text-black-clear-65-v2'>
        {resolvedLabel}
      </span>
      <RatingStars
        value={activeCount}
        max={starCount}
        isDisabled={isDisabled}
        onChange={onClick}
        testIdPrefix={testIdPrefix}
      />
    </div>
  );
}
