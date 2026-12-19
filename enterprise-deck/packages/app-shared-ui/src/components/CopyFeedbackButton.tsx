import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { CheckIcon, CopyAIcon } from '@verdent/design/icons';
import { useEffect, useRef, useState } from 'react';

interface CopyFeedbackButtonProps {
  ariaLabel: string;
  className?: string;
  iconSize?: number;
  onCopy: () => void;
}

export function CopyFeedbackButton({
  ariaLabel,
  className,
  iconSize = 16,
  onCopy,
}: CopyFeedbackButtonProps) {
  useLingui();
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<number | undefined>(undefined);

  const handleCopy = () => {
    onCopy();
    window.clearTimeout(copiedTimerRef.current);
    setCopied(true);
    copiedTimerRef.current = window.setTimeout(() => setCopied(false), 1500);
  };

  useEffect(() => () => window.clearTimeout(copiedTimerRef.current), []);

  return (
    <button
      type='button'
      aria-label={copied ? t`Copied` : ariaLabel}
      className={className}
      onClick={handleCopy}
    >
      {copied ? (
        <CheckIcon
          size={iconSize}
          className='text-status-success-success-v2'
        />
      ) : (
        <CopyAIcon size={iconSize} />
      )}
    </button>
  );
}
