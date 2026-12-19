import { Radio as HeroRadio, type RadioProps as HeroRadioProps } from '@heroui/react';
import { forwardRef } from 'react';
import { RadioCheckedIcon } from '../icons/RadioCheckedIcon';
import { RadioUncheckedHoverIcon } from '../icons/RadioUncheckedHoverIcon';
import { RadioUncheckedIcon } from '../icons/RadioUncheckedIcon';
import { cn } from '../utils';

type RadioSize = 'xs' | 'sm' | 'md' | 'lg';

interface RadioProps extends Omit<HeroRadioProps, 'size'> {
  size?: RadioSize;
}

const sizeValues: Record<RadioSize, number> = {
  lg: 16,
  md: 14,
  sm: 13,
  xs: 12,
};

const labelSizeClasses: Record<RadioSize, string> = {
  lg: 'text-base', // 16px
  md: 'text-sm', // 14px
  sm: 'text-[13px]', // 13px
  xs: 'text-xs', // 12px
};

export const Radio = forwardRef<HTMLInputElement, RadioProps>(
  ({ size = 'md', className, classNames, children, ...rest }, ref) => {
    const iconSize = sizeValues[size];
    const labelClass = labelSizeClasses[size];

    return (
      <HeroRadio
        ref={ref}
        className={className}
        classNames={{
          ...classNames,
          base: cn('inline-flex items-center gap-2 p-0 m-0 max-w-full', classNames?.base),
          wrapper: 'hidden', // Hide default radio circle wrapper
          control: 'hidden', // Hide default radio circle control
          labelWrapper: 'm-0 p-0', // Reset label wrapper
          label: cn('text-black-clear-85-v2 p-0 m-0', labelClass, classNames?.label),
        }}
        {...rest}
      >
        <div className='flex items-center gap-2'>
          {/* Custom Icon Container */}
          <div
            className='relative shrink-0 text-black-clear-25-v2 group-data-[selected=true]:text-black-clear-100-v2 group-data-[disabled=true]:opacity-45'
            style={{ width: iconSize, height: iconSize }}
          >
            {/* Unchecked Icon */}
            <RadioUncheckedIcon
              size={iconSize}
              className={cn(
                'absolute inset-0 transition-opacity duration-200',
                'opacity-100',
                'group-data-[hover=true]:opacity-0',
                'group-data-[selected=true]:opacity-0',
              )}
            />
            {/* Unchecked Hover Icon */}
            <RadioUncheckedHoverIcon
              size={iconSize}
              className={cn(
                'absolute inset-0 transition-opacity duration-200',
                'opacity-0',
                'group-data-[hover=true]:opacity-100',
                'group-data-[selected=true]:!opacity-0', // Ensure hidden if selected
              )}
            />
            {/* Checked Icon */}
            <RadioCheckedIcon
              size={iconSize}
              className={cn(
                'absolute inset-0 transition-opacity duration-200',
                'opacity-0 group-data-[selected=true]:opacity-100',
              )}
            />
          </div>

          {/* Label Content */}
          {children && (
            <span
              className={cn(
                'text-black-clear-85-v2',
                labelClass,
                // If we want to allow classNames.label to affect this text, we can pass it here too or handle it differently
              )}
            >
              {children}
            </span>
          )}
        </div>
      </HeroRadio>
    );
  },
);

Radio.displayName = 'Radio';

export type { RadioProps, RadioSize };
