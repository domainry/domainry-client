import { CheckIcon } from '@verdent/design/icons';
import { cn, PopoverContent, Tooltip } from '@verdent/design/v2';
import {
  type CSSProperties,
  forwardRef,
  type MouseEvent,
  type ReactNode,
} from 'react';

export interface MenuPopoverContentProps {
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  contentStyle?: CSSProperties;
  style?: CSSProperties;
}

export const MenuPopoverContent = forwardRef<HTMLDivElement, MenuPopoverContentProps>(
  ({ children, className, contentClassName, contentStyle, style }, ref) => (
    <PopoverContent
      className={cn('popover-dropdown', contentClassName)}
      style={contentStyle}
    >
      <div
        ref={ref}
        className={cn('flex min-w-[120px] flex-col gap-[2px]', className)}
        style={style}
        onClick={event => event.stopPropagation()}
        onContextMenu={event => event.stopPropagation()}
      >
        {children}
      </div>
    </PopoverContent>
  ),
);
MenuPopoverContent.displayName = 'MenuPopoverContent';

export interface MenuItemProps {
  icon?: ReactNode;
  label: ReactNode;
  labelClassName?: string;
  onClick?: (event: MouseEvent) => void;
  endContent?: ReactNode;
  className?: string;
  isHovered?: boolean;
  disabled?: boolean;
  tooltip?: string;
  isSelected?: boolean;
  testId?: string;
}

export const MenuItem = ({
  icon,
  label,
  labelClassName,
  onClick,
  endContent,
  className,
  isHovered,
  disabled,
  tooltip,
  isSelected,
  testId,
}: MenuItemProps) => {
  const button = (
    <button
      type='button'
      data-testid={testId}
      className={cn(
        'popover-dropdown-item min-w-[40px]',
        disabled
          ? 'cursor-not-allowed opacity-40'
          : 'cursor-pointer transition-colors',
        isHovered && !disabled && 'bg-black-clear-4-v2',
        isSelected && 'bg-black-clear-4-v2',
        className,
      )}
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
    >
      <div className={cn('flex min-w-0 flex-1 items-center', Boolean(icon) && 'gap-[4px]')}>
        {icon && <span className='shrink-0 text-black-clear-85-v2'>{icon}</span>}
        <span
          className={cn(
            'whitespace-nowrap text-[12px] font-normal leading-[18px] text-black-clear-85-v2',
            labelClassName,
          )}
        >
          {label}
        </span>
      </div>
      {endContent && <div className='shrink-0'>{endContent}</div>}
    </button>
  );

  if (tooltip) {
    return (
      <Tooltip content={tooltip} placement='right' triggerClassName='flex w-full'>
        {button}
      </Tooltip>
    );
  }

  return button;
};

export const MenuDivider = () => (
  <div className='mx-0 my-[6px] border-t-[0.5px] border-black-clear-6-v2' />
);

export interface MenuRadioItemProps {
  label: ReactNode;
  isSelected: boolean;
  onClick?: (event: MouseEvent) => void;
  className?: string;
  testId?: string;
}

export const MenuRadioItem = ({
  label,
  isSelected,
  onClick,
  className,
  testId,
}: MenuRadioItemProps) => (
  <button
    type='button'
    role='radio'
    aria-checked={isSelected}
    data-testid={testId}
    className={cn(
      'popover-dropdown-item cursor-pointer transition-colors',
      isSelected && 'bg-black-clear-4-v2',
      className,
    )}
    onClick={onClick}
  >
    <span className='flex-1 text-left text-[12px] font-normal leading-[18px] text-black-clear-85-v2'>
      {label}
    </span>
    {isSelected && <CheckIcon size={14} className='shrink-0 text-black-clear-85-v2' />}
  </button>
);
