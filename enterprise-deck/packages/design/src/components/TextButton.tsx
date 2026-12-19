import { Button as HeroButton, type ButtonProps as HeroButtonProps } from '@heroui/react';
import { forwardRef } from 'react';
import { cn } from '../utils';

type TextButtonSize = 'xs' | 'sm' | 'md' | 'lg';

interface TextButtonProps extends Omit<HeroButtonProps, 'variant' | 'size' | 'isIconOnly'> {
  size?: TextButtonSize;
}

const sizeClasses: Record<TextButtonSize, string> = {
  xs: 'text-xs leading-[18px]',
  sm: 'text-[13px] leading-5',
  md: 'text-sm leading-[22px]',
  lg: 'text-base leading-6',
};

const isButtonElement = (props: TextButtonProps): boolean => {
  return !props.as && !props.href;
};

export const TextButton = forwardRef<HTMLButtonElement, TextButtonProps>(
  ({ size = 'md', type, className, children, ...rest }, ref) => {
    const resolvedType = isButtonElement(rest) ? (type ?? 'button') : undefined;

    return (
      <HeroButton
        ref={ref}
        type={resolvedType}
        variant='light'
        disableRipple
        className={cn(
          'transition-none font-semibold min-w-0 h-auto p-0 gap-1 bg-transparent whitespace-nowrap',
          'data-[hover=true]:bg-transparent',
          'text-black-clear-65-v2 hover:text-black-clear-100-v2 active:text-black-clear-100-v2',
          'disabled:opacity-45 disabled:cursor-not-allowed disabled:pointer-events-none',
          sizeClasses[size],
          className,
        )}
        {...rest}
      >
        {children}
      </HeroButton>
    );
  },
);

TextButton.displayName = 'TextButton';

export type { TextButtonProps, TextButtonSize };
