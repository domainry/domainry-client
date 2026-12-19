import { Checkbox as HeroCheckbox, type CheckboxProps as HeroCheckboxProps } from '@heroui/react';
import { forwardRef } from 'react';
import { NotSelectableIcon } from '../icons/NotSelectableIcon';
import { NotSelectedHoverIcon } from '../icons/NotSelectedHoverIcon';
import { NotSelectedIcon } from '../icons/NotSelectedIcon';
import { SelectedOkIcon } from '../icons/SelectedOkIcon';
import { cn } from '../utils';

type CheckboxSize = 'xs' | 'sm' | 'md' | 'lg';

interface CheckboxProps extends Omit<HeroCheckboxProps, 'size' | 'icon'> {
  /** Preset size, or an explicit icon pixel size. */
  size?: CheckboxSize | number;
}

const sizeValues: Record<CheckboxSize, number> = {
  lg: 16,
  md: 14,
  sm: 13,
  xs: 12,
};

const labelSizeClasses: Record<CheckboxSize, string> = {
  lg: 'text-base', // 16px
  md: 'text-sm', // 14px
  sm: 'text-[13px]', // 13px
  xs: 'text-xs', // 12px
};

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
  ({ size = 'md', color, className, classNames, children, ...rest }, ref) => {
    const iconSize = typeof size === 'number' ? size : sizeValues[size];
    const labelClass = typeof size === 'number' ? 'text-sm' : labelSizeClasses[size];
    const selectedColorClass =
      color === 'success'
        ? 'group-data-[selected=true]:text-status-success-success-v2 group-data-[indeterminate=true]:text-status-success-success-v2'
        : 'group-data-[selected=true]:text-black-clear-100-v2 group-data-[indeterminate=true]:text-black-clear-100-v2';

    return (
      <HeroCheckbox
        ref={ref}
        color={color}
        className={className}
        classNames={{
          ...classNames,
          base: cn('inline-flex items-center gap-2 p-0 m-0', classNames?.base),
          wrapper: 'hidden', // Hide default wrapper to use custom icon implementation
          icon: cn('relative w-auto h-auto', classNames?.icon),
          label: cn('text-black-clear-85-v2 p-0 m-0 min-w-0', labelClass, classNames?.label),
        }}
        {...rest}
      >
        <div className='flex min-w-0 items-center gap-2'>
          {/* Custom Icon Container */}
          <div
            className={cn(
              'relative shrink-0 text-black-clear-25-v2 group-data-[disabled=true]:opacity-45',
              selectedColorClass,
            )}
            style={{ width: iconSize, height: iconSize }}
          >
            {/* Unchecked Icon */}
            <NotSelectedIcon
              size={iconSize}
              className={cn(
                'absolute inset-0 transition-opacity duration-200',
                'opacity-100',
                'group-data-[hover=true]:opacity-0',
                'group-data-[selected=true]:opacity-0',
                'group-data-[indeterminate=true]:opacity-0', // Hide when indeterminate
              )}
            />
            {/* Unchecked Hover Icon */}
            <NotSelectedHoverIcon
              size={iconSize}
              className={cn(
                'absolute inset-0 transition-opacity duration-200',
                'opacity-0',
                'group-data-[hover=true]:opacity-100',
                'group-data-[selected=true]:!opacity-0',
                'group-data-[indeterminate=true]:!opacity-0', // Ensure hidden when indeterminate
              )}
            />
            {/* Selected Icon */}
            <SelectedOkIcon
              size={iconSize}
              className={cn(
                'absolute inset-0 transition-opacity duration-200',
                'opacity-0 group-data-[selected=true]:opacity-100',
                'group-data-[indeterminate=true]:!opacity-0', // Ensure hidden when indeterminate
              )}
            />
            {/* Indeterminate Icon */}
            <NotSelectableIcon
              size={iconSize}
              className={cn(
                'absolute inset-0 transition-opacity duration-200',
                'opacity-0 group-data-[indeterminate=true]:opacity-100',
                // Ensure other icons are hidden when this one is shown
                'group-data-[indeterminate=true]:z-10',
              )}
            />
          </div>

          {/* Label Content */}
          {children && <span className={cn('min-w-0 truncate text-black-clear-85-v2', labelClass)}>{children}</span>}
        </div>
      </HeroCheckbox>
    );
  },
);

Checkbox.displayName = 'Checkbox';

export type { CheckboxProps, CheckboxSize };
