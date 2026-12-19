import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { cn } from '@verdent/design';
import { SendIcon, StopIcon } from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';

export interface SendButtonProps {
  onClick?: () => void;
  disabled?: boolean;
  type: 'send' | 'stop' | 'loading';
  tooltip?: string;
  testId?: string;
}

export const SendButton = ({
  onClick,
  disabled = false,
  type,
  tooltip,
  testId,
}: SendButtonProps) => {
  useLingui();
  const defaultTooltip = type === 'send' ? t`Send` : t`Stop`;
  return (
    <IconButton
      disableAnimation
      onPress={onClick}
      isDisabled={disabled}
      size='sm'
      className='size-6 rounded-[6px] p-0 data-[hover=true]:!bg-transparent active:!bg-transparent data-[pressed=true]:!bg-transparent'
      tooltip={tooltip ?? defaultTooltip}
      data-testid={testId}
      icon={
        type === 'loading' || type === 'send' ? (
          <SendIcon
            size='24'
            className={cn(
              `outline-none transition-colors text-button-solid-main-v2`,
              disabled && 'opacity-25',
            )}
          />
        ) : (
          <StopIcon
            size='24'
            className={cn(
              `outline-none transition-colors text-button-solid-main-v2`,
              disabled && 'opacity-25',
            )}
          />
        )
      }
    ></IconButton>
  );
};
