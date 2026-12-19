import {
  NumberInput as HeroNumberInput,
  type NumberInputProps as HeroNumberInputProps,
} from '@heroui/react';
import { forwardRef, useInsertionEffect } from 'react';
import { cn } from '../utils';
import type { InputSize } from './Input';

type NumberInputSize = InputSize;

type NumberInputProps = Omit<
  HeroNumberInputProps,
  'variant' | 'radius' | 'size' | 'labelPlacement' | 'color'
> & {
  size?: NumberInputSize;
};

const sizeClasses: Record<NumberInputSize, string> = {
  20: 'h-5 min-h-5 rounded-[6px]',
  24: 'h-6 min-h-6 rounded-[6px]',
  28: 'h-7 min-h-7 rounded-[8px]',
  32: 'h-8 min-h-8 rounded-[8px]',
  36: 'h-9 min-h-9 rounded-[8px]',
  40: 'h-10 min-h-10 rounded-[8px]',
};

const inputSizeClasses: Record<NumberInputSize, string> = {
  20: 'text-xs leading-[18px]',
  24: 'text-xs leading-[18px]',
  28: 'text-sm leading-[22px]',
  32: 'text-sm leading-[22px]',
  36: 'text-sm leading-[22px]',
  40: 'text-sm leading-[22px]',
};

const stepperButtonSizeClasses: Record<NumberInputSize, string> = {
  20: 'before:h-2',
  24: 'before:h-2.5',
  28: 'before:h-3',
  32: 'before:h-3.5',
  36: 'before:h-3.5',
  40: 'before:h-3.5',
};

// Base64-encoded SVGs (filled triangles).
// We use `mask-image` so the icon color follows `currentColor` automatically.
const upIconUrl =
  'data:image/svg+xml;base64,PHN2ZyB2aWV3Qm94PSIwIDAgMTIgMTIiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHBhdGggZD0iTTIuNSA4LjVMNiA0LjVMOS41IDguNVoiIGZpbGw9ImJsYWNrIi8+PC9zdmc+';
const downIconUrl =
  'data:image/svg+xml;base64,PHN2ZyB2aWV3Qm94PSIwIDAgMTIgMTIiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHBhdGggZD0iTTIuNSAzLjVMNiA3LjVMOS41IDMuNVoiIGZpbGw9ImJsYWNrIi8+PC9zdmc+';

// A stable id so we can inject styles once globally (no CSS/CSS-module loader required).
const numberInputStyleId = 'verdent-design-number-input-styles';

function ensureNumberInputStyles() {
  // SSR-safe: `document` doesn't exist on the server.
  if (typeof document === 'undefined') return;
  // Avoid duplicating <style> tags when multiple NumberInput instances mount.
  if (document.getElementById(numberInputStyleId)) return;

  const styleEl = document.createElement('style');
  styleEl.id = numberInputStyleId;
  styleEl.textContent = `
    .verdent-ni-btn > svg {
      display: none !important;
    }
    .verdent-ni-btn::after {
      content: "";
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 10px;
      height: 10px;
      background-color: currentColor;
      -webkit-mask-repeat: no-repeat;
      mask-repeat: no-repeat;
      -webkit-mask-position: center;
      mask-position: center;
      -webkit-mask-size: contain;
      mask-size: contain;
    }
    .verdent-ni-btn:first-of-type::after {
      -webkit-mask-image: url("${upIconUrl}");
      mask-image: url("${upIconUrl}");
    }
    .verdent-ni-btn:last-of-type::after {
      -webkit-mask-image: url("${downIconUrl}");
      mask-image: url("${downIconUrl}");
    }
  `.trim();
  document.head.appendChild(styleEl);
}

const baseClassNames = {
  base: 'data-[disabled=true]:!opacity-[0.45]',
  label:
    'text-[13px] leading-5 !text-black-clear-85-v2 group-data-[invalid=true]:!text-black-clear-85-v2 pb-0',
  mainWrapper: 'h-auto',
  inputWrapper: [
    'px-2 py-0 shadow-none',
    'bg-background-feed-AI-background-v2',
    'border border-border-clear-6-4-v2',
    '!border-[1px] !border-solid',
    'data-[hover=true]:border-border-clear-6-4-v2',
    'data-[focus=true]:!border-black-clear-15-v2',
    'data-[disabled=true]:!bg-background-feed-AI-background-v2',
    'data-[disabled=true]:!border-border-clear-6-4-v2',
    'data-[disabled=true]:!opacity-100',
    'group-data-[invalid=true]:!border-status-error-error-v2',
    'hover:bg-background-feed-AI-background-v2',
    'data-[hover=true]:bg-background-feed-AI-background-v2',
    'data-[focus=true]:bg-background-feed-AI-background-v2',
  ].join(' '),
  input:
    'text-black-clear-85-v2 group-data-[invalid=true]:!text-black-clear-85-v2 read-only:!text-black-clear-35-v2 placeholder:text-black-clear-25-v2 outline-none focus:outline-none',
  innerWrapper: 'gap-1',
  stepperWrapper: 'flex-shrink-0 flex flex-col gap-[2px] justify-center h-full',
  stepperButton: [
    'w-1.5 h-1.5 min-w-0 p-0',
    'text-black-clear-85-v2',
    'data-[disabled=true]:text-black-clear-85-v2',
    'relative overflow-visible',
  ].join(' '),
  description: 'text-[11px] leading-4 text-black-clear-85-v2',
  errorMessage: 'text-[11px] leading-4 text-status-error-error-v2',
  helperWrapper: 'pt-0',
};

export const NumberInput = forwardRef<HTMLInputElement, NumberInputProps>(
  ({ size = 32, classNames, isDisabled, ...rest }, ref) => {
    useInsertionEffect(() => {
      // Ensure the icon override CSS is in the document before paint
      // (prevents a flash of the default HeroUI icons).
      ensureNumberInputStyles();
    }, []);

    return (
      <HeroNumberInput
        ref={ref}
        isDisabled={isDisabled}
        variant='bordered'
        radius='sm'
        size='sm'
        labelPlacement='outside'
        classNames={{
          ...classNames,
          base: cn(baseClassNames.base, isDisabled && '!opacity-[0.45]', classNames?.base),
          label: cn(baseClassNames.label, classNames?.label),
          mainWrapper: cn(baseClassNames.mainWrapper, classNames?.mainWrapper),
          inputWrapper: cn(
            baseClassNames.inputWrapper,
            sizeClasses[size],
            classNames?.inputWrapper,
          ),
          input: cn(baseClassNames.input, inputSizeClasses[size], classNames?.input),
          innerWrapper: cn(baseClassNames.innerWrapper, classNames?.innerWrapper),
          stepperWrapper: cn(baseClassNames.stepperWrapper, classNames?.stepperWrapper),
          stepperButton: cn(
            baseClassNames.stepperButton,
            stepperButtonSizeClasses[size],
            // Used by the injected global CSS to replace HeroUI's default SVG.
            'verdent-ni-btn',
            classNames?.stepperButton,
          ),
          description: cn(baseClassNames.description, classNames?.description),
          errorMessage: cn(baseClassNames.errorMessage, classNames?.errorMessage),
          helperWrapper: cn(baseClassNames.helperWrapper, classNames?.helperWrapper),
        }}
        {...rest}
      />
    );
  },
);

NumberInput.displayName = 'NumberInput';

export type { NumberInputProps, NumberInputSize };
