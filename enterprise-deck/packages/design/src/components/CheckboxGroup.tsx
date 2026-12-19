import {
  CheckboxGroup as HeroCheckboxGroup,
  type CheckboxGroupProps as HeroCheckboxGroupProps,
} from '@heroui/react';
import { forwardRef } from 'react';
import { cn } from '../utils';

type CheckboxGroupProps = HeroCheckboxGroupProps;

export const CheckboxGroup = forwardRef<HTMLDivElement, CheckboxGroupProps>(
  ({ classNames, ...rest }, ref) => {
    return (
      <HeroCheckboxGroup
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

CheckboxGroup.displayName = 'CheckboxGroup';

export type { CheckboxGroupProps };
