import { cn } from '@verdent/design';
import type { ReactNode } from 'react';

interface TitleContentPageProps {
  title: ReactNode;
  subtitle?: ReactNode;
  headerActions?: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  headerClassName?: string;
}

export function TitleContentPage({
  title,
  subtitle,
  headerActions,
  children,
  className,
  contentClassName,
  headerClassName,
}: TitleContentPageProps) {
  return (
    <div
      className={cn(
        'flex h-full min-h-0 w-full overflow-y-auto bg-background-deck-bg-v2 p-3',
        className,
      )}
    >
      <div className='flex min-h-full w-full flex-col gap-4'>
        <header className={cn('flex shrink-0 flex-col gap-0.5', headerClassName)}>
          <div className='flex items-center justify-between gap-3'>
            <h1 className='min-w-0 text-[18px] font-medium leading-7 text-black-clear-85-v2'>{title}</h1>
            {headerActions ? <div className='flex shrink-0 items-center'>{headerActions}</div> : null}
          </div>
          {subtitle ? (
            <div className='text-[13px] leading-[22px] text-black-clear-65-v2'>{subtitle}</div>
          ) : null}
        </header>
        <div className={cn('flex min-h-[240px] flex-1 flex-col gap-4', contentClassName)}>
          {children}
        </div>
      </div>
    </div>
  );
}
