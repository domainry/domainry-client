import { cn } from '@verdent/design';
import type { ReactNode } from 'react';

interface MCPServerSummaryProps {
  name: string;
  statusSummary: ReactNode;
  statusBadgeClass: string;
  subtitle?: ReactNode;
  rightSlot?: ReactNode;
  onSummaryClick?: () => void;
  className?: string;
  nameClassName?: string;
  summaryClassName?: string;
  subtitleClassName?: string;
  avatarClassName?: string;
}

export function MCPServerSummary({
  name,
  statusSummary,
  statusBadgeClass,
  subtitle,
  rightSlot,
  onSummaryClick,
  className,
  nameClassName,
  summaryClassName,
  subtitleClassName,
  avatarClassName,
}: MCPServerSummaryProps) {
  const initial = name.charAt(0).toUpperCase();

  return (
    <div className={cn('flex items-center justify-between gap-3', className)}>
      <div className='flex min-w-0 items-center gap-3'>
        <div className='relative shrink-0'>
          <div
            className={cn(
              'flex h-8 w-8 items-center justify-center rounded-full bg-clear-500 font-semibold text-white',
              avatarClassName,
            )}
          >
            {initial}
          </div>
          <div
            className={cn('absolute right-[1px] top-[1px] h-2 w-2 rounded-full', statusBadgeClass)}
          />
        </div>

        <div className='min-w-0'>
          <p className={cn('truncate text-sm font-semibold', nameClassName)}>{name}</p>
          <div
            className={cn(
              'flex items-center gap-1 text-xs text-clear-600',
              onSummaryClick && 'cursor-pointer hover:text-clear-800',
              summaryClassName,
            )}
            onClick={onSummaryClick}
          >
            {statusSummary}
          </div>
          {subtitle ? (
            <div className={cn('truncate text-xs text-clear-500', subtitleClassName)}>
              {subtitle}
            </div>
          ) : null}
        </div>
      </div>

      {rightSlot ? <div className='flex shrink-0 items-center gap-2'>{rightSlot}</div> : null}
    </div>
  );
}
