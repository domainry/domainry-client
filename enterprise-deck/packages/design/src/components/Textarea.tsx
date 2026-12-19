import { Textarea as HeroTextarea, type TextAreaProps as HeroTextareaProps } from '@heroui/react';
import { forwardRef } from 'react';
import { cn } from '../utils';

type TextareaProps = Omit<
  HeroTextareaProps,
  'variant' | 'radius' | 'size' | 'labelPlacement' | 'color'
>;

const baseClassNames = {
  base: 'data-[disabled=true]:!opacity-[0.45]',
  label:
    'text-[13px] leading-5 !text-black-clear-85-v2 group-data-[invalid=true]:!text-black-clear-85-v2 pb-0',
  inputWrapper: [
    'min-h-[88px] w-full px-2 py-[6px] rounded-[8px] shadow-none !items-start',
    'bg-background-feed-AI-background-v2',
    'border border-border-clear-6-4-v2',
    'data-[hover=true]:border-border-clear-6-4-v2',
    'data-[focus=true]:!border-black-clear-15-v2',
    'group-data-[invalid=true]:!border-status-error-error-hover-v2',
    'hover:bg-background-feed-AI-background-v2',
    'data-[hover=true]:bg-background-feed-AI-background-v2',
    'data-[focus=true]:bg-background-feed-AI-background-v2',
  ].join(' '),
  input: [
    'text-sm leading-[22px] text-black-clear-85-v2',
    'group-data-[invalid=true]:!text-black-clear-85-v2',
    'placeholder:text-black-clear-25-v2',
    'read-only:!text-black-clear-35-v2',
    'outline-none focus:outline-none',
    'resize-none',
  ].join(' '),
  description: 'text-[11px] leading-4 text-black-clear-85-v2',
  errorMessage: 'text-[11px] leading-4 text-status-error-error-v2',
  helperWrapper: 'pt-0',
};

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ classNames, ...rest }, ref) => {
    return (
      <HeroTextarea
        ref={ref}
        variant='bordered'
        radius='sm'
        size='sm'
        labelPlacement='outside'
        classNames={{
          ...classNames,
          base: cn(baseClassNames.base, classNames?.base),
          label: cn(baseClassNames.label, classNames?.label),
          inputWrapper: cn(baseClassNames.inputWrapper, classNames?.inputWrapper),
          input: cn(baseClassNames.input, classNames?.input),
          description: cn(baseClassNames.description, classNames?.description),
          errorMessage: cn(baseClassNames.errorMessage, classNames?.errorMessage),
          helperWrapper: cn(baseClassNames.helperWrapper, classNames?.helperWrapper),
        }}
        {...rest}
      />
    );
  },
);

Textarea.displayName = 'Textarea';

export type { TextareaProps };
