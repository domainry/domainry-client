import { cn } from '@verdent/design';
import type { AgentModelIcon } from '@verdent/main/types';
import type { ReactNode } from 'react';

interface ModelsConfigCardProps {
  testId?: string;
  title: ReactNode;
  icon: AgentModelIcon;
  description?: ReactNode;
  actions?: ReactNode;
  persistentActions?: ReactNode;
  headerActions?: ReactNode;
  children?: ReactNode;
  contentClassName?: string;
}

export function ModelsConfigCard({
  testId,
  title,
  description,
  actions,
  persistentActions,
  headerActions,
  children,
  contentClassName,
}: ModelsConfigCardProps) {
  const actionArea =
    actions || persistentActions ? (
      <div className='flex shrink-0 items-center gap-2'>
        {actions ? (
          <div className='invisible flex items-center opacity-0 transition-opacity group-hover/card:visible group-hover/card:opacity-100'>
            {actions}
          </div>
        ) : null}
        {persistentActions ? <div className='flex items-center'>{persistentActions}</div> : null}
      </div>
    ) : null;

  return (
    <section data-testid={testId} className='group/card flex flex-col gap-2.5'>
      <div className='pr-5'>
        <div className='flex items-center gap-3'>
          <div className='min-w-0 flex-1 text-sm font-semibold leading-[22px] text-black-clear-85-v2'>
            {title}
          </div>
          {description ? null : actionArea}
        </div>
        {description ? (
          <div className='flex items-center gap-3'>
            <div className='min-w-0 flex-1 text-[12px] leading-[18px] text-black-clear-45-v2'>
              {description}
            </div>
            {actionArea}
          </div>
        ) : null}
      </div>
      <div className='rounded-[12px] border-[0.5px] border-black-clear-8-v2 bg-white dark:bg-black-clear-4-v2'>
        {children ? (
          <div className={cn('px-5 py-3', contentClassName)}>
            {headerActions ? (
              <div className='mb-3 flex items-center justify-between border-b-[0.5px] border-black-clear-8-v2 pb-3'>
                {headerActions}
              </div>
            ) : null}
            {children}
          </div>
        ) : null}
      </div>
    </section>
  );
}
