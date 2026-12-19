import {
  ButtonGroup as HeroButtonGroup,
  type ButtonGroupProps as HeroButtonGroupProps,
} from '@heroui/react';
import { forwardRef } from 'react';
import { cn } from '../utils';
import type { ButtonProps } from './Button';
import { ButtonGroupContext } from './ButtonGroupContext';

export interface ButtonGroupProps
  extends Omit<HeroButtonGroupProps, 'variant' | 'size' | 'color' | 'isIconOnly'> {
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
}

const radiusClasses: Record<NonNullable<ButtonProps['size']>, string> = {
  xl: '[&>button:first-child]:!rounded-l-[12px] [&>button:last-child]:!rounded-r-[12px]',
  lg: '[&>button:first-child]:!rounded-l-[8px] [&>button:last-child]:!rounded-r-[8px]',
  md: '[&>button:first-child]:!rounded-l-[8px] [&>button:last-child]:!rounded-r-[8px]',
  sm: '[&>button:first-child]:!rounded-l-[6px] [&>button:last-child]:!rounded-r-[6px]',
  xs: '[&>button:first-child]:!rounded-l-[6px] [&>button:last-child]:!rounded-r-[6px]',
  20: '[&>button:first-child]:!rounded-l-[6px] [&>button:last-child]:!rounded-r-[6px]',
  24: '[&>button:first-child]:!rounded-l-[6px] [&>button:last-child]:!rounded-r-[6px]',
  28: '[&>button:first-child]:!rounded-l-[8px] [&>button:last-child]:!rounded-r-[8px]',
  32: '[&>button:first-child]:!rounded-l-[8px] [&>button:last-child]:!rounded-r-[8px]',
  36: '[&>button:first-child]:!rounded-l-[8px] [&>button:last-child]:!rounded-r-[8px]',
  40: '[&>button:first-child]:!rounded-l-[8px] [&>button:last-child]:!rounded-r-[8px]',
  48: '[&>button:first-child]:!rounded-l-[12px] [&>button:last-child]:!rounded-r-[12px]',
};

export const ButtonGroup = forwardRef<HTMLDivElement, ButtonGroupProps>(
  ({ className, children, variant = 'brand', size = 'md', isDisabled, ...props }, ref) => {
    return (
      <ButtonGroupContext.Provider value={{ variant, size, isDisabled }}>
        <HeroButtonGroup
          ref={ref}
          className={cn(
            '[&>button:first-child]:!rounded-r-none',
            '[&>button:last-child]:!rounded-l-none',
            '[&>button:not(:first-child):not(:last-child)]:!rounded-none',
            radiusClasses[size],
            className,
          )}
          variant='solid'
          isDisabled={isDisabled}
          {...props}
        >
          {children}
        </HeroButtonGroup>
      </ButtonGroupContext.Provider>
    );
  },
);

ButtonGroup.displayName = 'ButtonGroup';
