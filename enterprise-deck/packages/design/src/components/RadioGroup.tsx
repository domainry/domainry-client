import {
  RadioGroup as HeroRadioGroup,
  type RadioGroupProps as HeroRadioGroupProps,
} from '@heroui/react';
import { forwardRef } from 'react';
import { cn } from '../utils';

type RadioGroupProps = HeroRadioGroupProps;

export const RadioGroup = forwardRef<HTMLDivElement, RadioGroupProps>(
  ({ classNames, ...rest }, ref) => {
    return (
      <HeroRadioGroup
        ref={ref}
        classNames={{
          ...classNames,
          label: cn('text-black-clear-65-v2 text-sm', classNames?.label),
          errorMessage: cn('text-status-error-error-v2 text-xs', classNames?.errorMessage),
        }}
        {...rest}
      />
    );
  },
);

RadioGroup.displayName = 'RadioGroup';

export type { RadioGroupProps };
