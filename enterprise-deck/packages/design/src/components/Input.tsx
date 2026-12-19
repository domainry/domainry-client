import { Input as HeroInput, type InputProps as HeroInputProps } from '@heroui/react';
import { forwardRef } from 'react';
import { cn } from '../utils';

type InputSize = 20 | 24 | 28 | 32 | 36 | 40;

type InputProps = Omit<
  HeroInputProps,
  'variant' | 'radius' | 'size' | 'labelPlacement' | 'color'
> & {
  size?: InputSize;
};

const sizeClasses: Record<InputSize, string> = {
  20: 'h-5 min-h-5 rounded-[6px]',
  24: 'h-6 min-h-6 rounded-[6px]',
  28: 'h-7 min-h-7 rounded-[8px]',
  32: 'h-8 min-h-8 rounded-[8px]',
  36: 'h-9 min-h-9 rounded-[8px]',
  40: 'h-10 min-h-10 rounded-[8px]',
};

const inputSizeClasses: Record<InputSize, string> = {
  20: 'text-xs leading-[18px]',
  24: 'text-xs leading-[18px]',
  28: 'text-sm leading-[22px]',
  32: 'text-sm leading-[22px]',
  36: 'text-sm leading-[22px]',
  40: 'text-sm leading-[22px]',
};

const baseClassNames = {
  base: 'data-[disabled=true]:!opacity-[0.45]',
  label:
    'text-[13px] leading-5 !text-black-clear-85-v2 group-data-[invalid=true]:!text-black-clear-85-v2 pb-0',
  mainWrapper: 'h-auto',
  inputWrapper: [
    'px-2 py-0 shadow-none',
    'bg-background-feed-AI-background-v2',
    'border border-border-clear-6-4-v2',
    'data-[hover=true]:border-border-clear-6-4-v2',
    'data-[focus=true]:!border-black-clear-15-v2',
    'group-data-[invalid=true]:!border-status-error-error-hover-v2',
    'hover:bg-background-feed-AI-background-v2',
    'data-[hover=true]:bg-background-feed-AI-background-v2',
    'data-[focus=true]:bg-background-feed-AI-background-v2',
  ].join(' '),
  input:
    'text-black-clear-85-v2 group-data-[invalid=true]:!text-black-clear-85-v2 placeholder:text-black-clear-25-v2 outline-none focus:outline-none',
  innerWrapper: 'gap-1',
  description: 'text-[11px] leading-4 text-black-clear-85-v2',
  errorMessage: 'text-[11px] leading-4 text-status-error-error-v2',
  helperWrapper: 'pt-0',
};

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ size = 32, classNames, ...rest }, ref) => {
    return (
      <HeroInput
        ref={ref}
        variant='bordered'
        radius='sm'
        size='sm'
        labelPlacement='outside'
        classNames={{
          ...classNames,
          base: cn(baseClassNames.base, classNames?.base),
          label: cn(baseClassNames.label, classNames?.label),
          mainWrapper: cn(baseClassNames.mainWrapper, classNames?.mainWrapper),
          inputWrapper: cn(
            baseClassNames.inputWrapper,
            sizeClasses[size],
            classNames?.inputWrapper,
          ),
          input: cn(baseClassNames.input, inputSizeClasses[size], classNames?.input),
          innerWrapper: cn(baseClassNames.innerWrapper, classNames?.innerWrapper),
          description: cn(baseClassNames.description, classNames?.description),
          errorMessage: cn(baseClassNames.errorMessage, classNames?.errorMessage),
          helperWrapper: cn(baseClassNames.helperWrapper, classNames?.helperWrapper),
        }}
        {...rest}
      />
    );
  },
);

Input.displayName = 'Input';

export type { InputProps, InputSize };
