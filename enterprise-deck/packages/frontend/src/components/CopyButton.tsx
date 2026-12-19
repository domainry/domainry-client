import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { CheckIcon, CopyAIcon } from '@verdent/design/icons';
import { IconButton, type IconButtonSize } from '@verdent/design/v2';
import clsx from 'clsx';
import { X } from 'lucide-react';
import { forwardRef, useState } from 'react';

interface CopyButtonProps {
  text?: string;
  size?: IconButtonSize;
  className?: string;
  disableTooltip?: boolean;
  tooltip?: string;
  /**
   * The function to call when the button is clicked.
   * If not provided, the default behavior is to copy the text to the clipboard using navigator.clipboard.writeText(text).
   */
  onCopy?: () => void | Promise<void>;
}

export const CopyButton = forwardRef<HTMLButtonElement, CopyButtonProps>(
  ({ text, size = 'sm', className = '', disableTooltip = false, tooltip, onCopy }, ref) => {
    useLingui();
    const defaultTooltip = t`Copy to clipboard`;
    const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');

    const defaultHandleCopy = async () => {
      if (!text) return;
      await navigator.clipboard.writeText(text);
    };

    const handleCopy = async () => {
      if (status !== 'idle') return;

      const action = onCopy ?? defaultHandleCopy;

      try {
        await action();
        setStatus('success');
        setTimeout(() => setStatus('idle'), 3000);
      } catch (err) {
        console.error('Failed to copy:', err);
        setStatus('error');
        setTimeout(() => setStatus('idle'), 3000);
      }
    };

    const getIcon = () => {
      switch (status) {
        case 'success':
          return <CheckIcon className="text-green-500" />;
        case 'error':
          return <X className="text-red-500" />;
        default:
          return <CopyAIcon />;
      }
    };

    const getTooltip = () => {
      if (disableTooltip) return undefined;
      return status === 'success' ? t`Copied` : (tooltip ?? defaultTooltip);
    };

    return (
      <IconButton
        ref={ref}
        icon={getIcon()}
        tooltip={getTooltip()}
        onPress={handleCopy}
        className={clsx('text-black-clear-65-v2', className)}
        size={size}
      />
    );
  },
);

CopyButton.displayName = 'CopyButton';
