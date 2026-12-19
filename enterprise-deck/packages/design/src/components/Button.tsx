import { Button as HeroButton, type ButtonProps as HeroButtonProps } from '@heroui/react';
import { forwardRef } from 'react';
import { cn } from '../utils';
import { useButtonGroupContext } from './ButtonGroupContext';

type LegacyButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
type ButtonPixelSize = 20 | 24 | 28 | 32 | 36 | 40 | 48;
type ButtonSize = LegacyButtonSize | ButtonPixelSize;
type ButtonVariant = 'brand' | 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';

interface ButtonProps extends Omit<HeroButtonProps, 'variant' | 'size' | 'isIconOnly'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const variantClasses: Record<ButtonVariant, string> = {
  brand:
    'bg-button-solid-brand-v2 hover:bg-button-solid-brand-hover-v2 active:bg-button-solid-brand-active-v2 !text-[#ffffff] hover:!text-[#ffffff] active:!text-[#ffffff] [&_*]:!text-[#ffffff] [&_svg]:!text-[#ffffff]',
  primary:
    'bg-black-clear-100-v2 hover:bg-black-clear-85-v2 active:bg-black-clear-65-v2 text-white-clear-100-v2 active:text-white-clear-85-v2',
  secondary:
    'bg-black-clear-6-v2 hover:bg-black-clear-10-v2 active:bg-black-clear-15-v2 text-black-clear-85-v2 hover:text-black-clear-100-v2 active:text-black-clear-100-v2',
  outline:
    'border border-black-clear-10-v2 bg-transparent text-black-clear-85-v2 hover:border-black-clear-15-v2 hover:bg-black-clear-4-v2 hover:text-black-clear-100-v2 active:border-black-clear-15-v2 active:bg-black-clear-10-v2 active:text-black-clear-100-v2',
  danger:
    'bg-status-error-error-v2 hover:bg-status-error-error-hover-v2 active:bg-status-error-error-active-v2 !text-[#ffffff] hover:!text-[#ffffff] active:!text-[#ffffff] [&_*]:!text-[#ffffff] [&_svg]:!text-[#ffffff]',
  ghost:
    'bg-transparent text-black-clear-85-v2 hover:bg-black-clear-4-v2 hover:text-black-clear-100-v2 active:bg-black-clear-6-v2 active:text-black-clear-100-v2',
};

const legacySizeMap: Record<LegacyButtonSize, ButtonPixelSize> = {
  xs: 20,
  sm: 24,
  md: 32,
  lg: 40,
  xl: 48,
};

const sizeClasses: Record<ButtonPixelSize, string> = {
  20: 'h-5 min-w-12 px-2 py-px rounded-[6px] text-xs font-normal leading-[18px] [&_svg]:size-[14px]',
  24: 'h-6 min-w-12 px-3 py-[3px] rounded-[6px] text-xs font-normal leading-[18px] [&_svg]:size-[14px]',
  28: 'h-7 min-w-12 px-3 py-[3px] rounded-[8px] text-sm font-normal leading-[22px] [&_svg]:size-4',
  32: 'h-8 min-w-12 px-[14px] py-[5px] rounded-[8px] text-sm font-normal leading-[22px] [&_svg]:size-4',
  36: 'h-9 min-w-12 px-4 py-[7px] rounded-[8px] text-sm font-normal leading-[22px] [&_svg]:size-4',
  40: 'h-10 min-w-12 px-5 py-[9px] rounded-[8px] text-sm font-medium leading-[22px] [&_svg]:size-4',
  48: 'h-12 min-w-12 px-6 py-3 rounded-[12px] text-base font-medium leading-6 [&_svg]:size-5',
};

const isButtonElement = (props: ButtonProps): boolean => {
  return !props.as && !props.href;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant, size, isDisabled, type, className, children, ...rest }, ref) => {
    const groupContext = useButtonGroupContext();
    const resolvedType = isButtonElement(rest) ? (type ?? 'button') : undefined;

    const finalVariant = variant ?? groupContext.variant ?? 'brand';
    const finalSize = size ?? groupContext.size ?? 'md';
    const finalIsDisabled = isDisabled ?? groupContext.isDisabled;
    const pixelSize = typeof finalSize === 'number' ? finalSize : legacySizeMap[finalSize];

    return (
      <HeroButton
        ref={ref}
        type={resolvedType}
        variant='solid'
        isDisabled={finalIsDisabled}
        disableRipple
        className={cn(
          'gap-1 transition-none data-[pressed=true]:scale-100 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-45 data-[disabled=true]:opacity-45',
          variantClasses[finalVariant],
          sizeClasses[pixelSize],
          className,
        )}
        {...rest}
      >
        {children}
      </HeroButton>
    );
  },
);

Button.displayName = 'Button';

export type { ButtonPixelSize, ButtonProps, ButtonSize, ButtonVariant, LegacyButtonSize };
