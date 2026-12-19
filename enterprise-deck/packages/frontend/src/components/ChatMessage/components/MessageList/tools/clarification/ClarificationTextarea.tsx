import styled from '@emotion/styled';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Textarea } from '@verdent/design/v2';
import { forwardRef } from 'react';

interface ClarificationTextareaProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  readonly?: boolean;
  className?: string;
  onBlur?: () => void;
}

export const ClarificationTextarea = forwardRef<HTMLTextAreaElement, ClarificationTextareaProps>(
  ({ value, onChange, placeholder, readonly = false, className, onBlur }, ref) => {
    useLingui();
    const defaultPlaceholder = t`Enter your answer…`;
    if (readonly) {
      return (
        <ReadonlyDisplay className={className}>
          {value || (placeholder ?? defaultPlaceholder)}
        </ReadonlyDisplay>
      );
    }

    return (
      <Textarea
        ref={ref}
        value={value}
        onValueChange={onChange}
        placeholder={placeholder ?? defaultPlaceholder}
        onBlur={onBlur}
        className={className}
        minRows={2}
        maxRows={7}
        classNames={{
          inputWrapper:
            '!min-h-[60px] !max-h-[150px] !overflow-y-auto !rounded-[6px]',
          innerWrapper: '!flex-col !items-stretch !gap-0',
          input: '!min-h-[40px] !px-0 !text-[14px] !leading-5',
        }}
      />
    );
  },
);

ClarificationTextarea.displayName = 'ClarificationTextarea';

const ReadonlyDisplay = styled.div`
  padding: 10px 12px;
  border-radius: 8px;
  background-color: var(--color-black-clear-4-v2);
  font-size: 14px;
  line-height: 20px;
  color: var(--color-black-clear-65-v2);
  white-space: pre-wrap;
  max-height: 200px;
  overflow-y: auto;
`;
