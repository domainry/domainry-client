import { cn, Tooltip } from '@verdent/design';
import type { ReactNode } from 'react';

interface BrowserToolbarProps {
  children: ReactNode;
  isLoading?: boolean;
}

export function BrowserToolbar({ children, isLoading = false }: BrowserToolbarProps) {
  return (
    <div className='relative flex items-center gap-2 border-b border-black-clear-4-v2 bg-transparent p-2'>
      {children}
      {isLoading && (
        <div
          className='pointer-events-none absolute inset-x-0 bottom-[-1px] h-[2px] overflow-hidden'
          aria-hidden='true'
        >
          <div className='h-full w-1/2 animate-slide-progress bg-status-success-success-v2' />
        </div>
      )}
    </div>
  );
}

interface BrowserToolbarIconButtonProps {
  label: string;
  testId?: string;
  icon: ReactNode;
  isDisabled?: boolean;
  onClick: () => void;
  placement?: 'top' | 'top-end' | 'bottom' | 'bottom-end';
}

export function BrowserToolbarIconButton({
  label,
  testId,
  icon,
  isDisabled = false,
  onClick,
  placement = 'bottom',
}: BrowserToolbarIconButtonProps) {
  return (
    <Tooltip content={label} closeDelay={0} placement={placement}>
      <button
        type='button'
        aria-disabled={isDisabled}
        aria-label={label}
        data-testid={testId}
        className={cn(
          'flex size-4 shrink-0 items-center justify-center text-black-clear-65-v2 transition-colors hover:text-black-clear-85-v2',
          isDisabled && 'cursor-not-allowed opacity-45',
        )}
        onClick={event => {
          event.stopPropagation();
          if (!isDisabled) onClick();
        }}
      >
        {icon}
      </button>
    </Tooltip>
  );
}
