import { useEffect, useState } from 'react';
import {
  HintiFillingIcon,
  TerminalCompleteFillingIcon,
  WarnFillingIcon,
} from '@verdent/design/icons';

export type CopySuccessToastVariant = 'success' | 'info' | 'error';

interface CopySuccessToastProps {
  visible: boolean;
  message?: string;
  variant?: CopySuccessToastVariant;
  className?: string;
}

export function CopySuccessToast({
  visible,
  message = 'Link copied',
  variant = 'success',
  className = 'top-[50px]',
}: CopySuccessToastProps) {
  const [show, setShow] = useState(false);
  const [displayedMessage, setDisplayedMessage] = useState(message);
  const [displayedVariant, setDisplayedVariant] = useState(variant);

  useEffect(() => {
    if (visible) {
      setDisplayedMessage(message);
      setDisplayedVariant(variant);
      setShow(true);
    } else {
      const timer = setTimeout(() => setShow(false), 200);
      return () => clearTimeout(timer);
    }
  }, [message, variant, visible]);

  if (!show) return null;
  const isInfo = displayedVariant === 'info';
  const isError = displayedVariant === 'error';
  const containerClassName = isInfo || isError
    ? 'max-w-[min(280px,calc(100vw-32px))] items-start'
    : 'items-center';
  const messageClassName = isInfo || isError
    ? 'min-w-0 whitespace-normal break-words text-center'
    : 'whitespace-nowrap';

  return (
    <div
      role='status'
      aria-live='polite'
      className={`pointer-events-none absolute left-1/2 z-50 -translate-x-1/2 transition-all duration-200 ${className} ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div
        className={`flex gap-1 rounded-[6px] border px-2 py-[5px] shadow-[0px_4px_10px_0px_rgba(0,0,0,0.1)] backdrop-blur-[15px] ${containerClassName} ${
          isInfo
            ? 'border-status-info-info-transparent-v2 bg-[linear-gradient(90deg,rgba(56,123,255,0.2)_0%,rgba(56,123,255,0.2)_100%),linear-gradient(90deg,rgba(255,255,255,0.3)_0%,rgba(255,255,255,0.3)_100%)] dark:bg-[linear-gradient(90deg,rgba(56,123,255,0.2)_0%,rgba(56,123,255,0.2)_100%),linear-gradient(90deg,rgba(0,0,0,0.3)_0%,rgba(0,0,0,0.3)_100%)]'
            : isError
              ? 'border-status-error-error-transparent-v2 bg-[linear-gradient(90deg,rgba(255,77,79,0.2)_0%,rgba(255,77,79,0.2)_100%),linear-gradient(90deg,rgba(255,255,255,0.3)_0%,rgba(255,255,255,0.3)_100%)] dark:bg-[linear-gradient(90deg,rgba(255,77,79,0.2)_0%,rgba(255,77,79,0.2)_100%),linear-gradient(90deg,rgba(0,0,0,0.3)_0%,rgba(0,0,0,0.3)_100%)]'
            : 'border-status-success-success-transparent-v2 bg-[linear-gradient(90deg,rgba(12,186,140,0.2)_0%,rgba(12,186,140,0.2)_100%),linear-gradient(90deg,rgba(255,255,255,0.3)_0%,rgba(255,255,255,0.3)_100%)] dark:bg-[linear-gradient(90deg,rgba(12,186,140,0.2)_0%,rgba(12,186,140,0.2)_100%),linear-gradient(90deg,rgba(0,0,0,0.3)_0%,rgba(0,0,0,0.3)_100%)]'
        }`}
      >
        {isInfo ? (
          <HintiFillingIcon
            size={16}
            className='shrink-0 text-status-info-info-v2'
          />
        ) : isError ? (
          <WarnFillingIcon
            size={16}
            className='shrink-0 text-status-error-error-v2'
          />
        ) : (
          <TerminalCompleteFillingIcon
            size={16}
            className='shrink-0 text-status-success-success-v2'
          />
        )}
        <span
          className={`${messageClassName} text-[12px] leading-[18px] text-black-clear-85-v2 dark:text-white/[0.85]`}
        >
          {displayedMessage}
        </span>
      </div>
    </div>
  );
}
