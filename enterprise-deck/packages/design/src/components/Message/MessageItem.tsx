import type React from 'react';
import { useEffect, useState } from 'react';
import { cn } from '../../utils';
import {
  TerminalCompleteIcon,
  TerminalFailureIcon,
  WarnLineIcon,
  HintiLineIcon,
} from '../../icons';

export type MessageType = 'success' | 'error' | 'warning' | 'info';

export interface MessageItemProps {
  id: string;
  type: MessageType;
  content: React.ReactNode;
  duration?: number;
  isPersistent?: boolean;
  iconSize?: number;
  alignIconToFirstLine?: boolean;
  className?: string;
  isClosing?: boolean;
  onClose: (id: string) => void;
  onExited?: (id: string) => void;
}

export const MESSAGE_EXIT_DURATION = 300;

const TYPE_CONFIG: Record<
  MessageType,
  {
    Icon: React.FC<{ size?: number | string; className?: string }>;
    iconClassName: string;
    bgClassName: string;
    borderClassName: string;
  }
> = {
  success: {
    Icon: TerminalCompleteIcon,
    iconClassName: 'text-status-success-success-v2',
    bgClassName: 'bg-message-success-background-v2',
    borderClassName: 'border-message-success-border-v2',
  },
  error: {
    Icon: TerminalFailureIcon,
    iconClassName: 'text-status-error-error-v2',
    bgClassName: 'bg-message-error-background-v2',
    borderClassName: 'border-message-error-border-v2',
  },
  warning: {
    Icon: WarnLineIcon,
    iconClassName: 'text-status-warning-warning-v2',
    bgClassName: 'bg-message-warning-background-v2',
    borderClassName: 'border-message-warning-border-v2',
  },
  info: {
    Icon: HintiLineIcon,
    iconClassName: 'text-status-info-info-v2',
    bgClassName: 'bg-message-info-background-v2',
    borderClassName: 'border-message-info-border-v2',
  },
};

export const MessageItem: React.FC<MessageItemProps> = ({
  id,
  type,
  content,
  duration = 3000,
  isPersistent = false,
  iconSize = 16,
  alignIconToFirstLine = false,
  className,
  isClosing = false,
  onClose,
  onExited,
}) => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      setIsVisible(true);
    });

    const timer = isPersistent ? undefined : setTimeout(() => onClose(id), duration);

    return () => {
      cancelAnimationFrame(rafId);
      if (timer) clearTimeout(timer);
    };
  }, [id, duration, isPersistent, onClose]);

  useEffect(() => {
    if (!isClosing) return;

    setIsVisible(false);
    const exitTimer = setTimeout(() => onExited?.(id), MESSAGE_EXIT_DURATION);
    return () => clearTimeout(exitTimer);
  }, [id, isClosing, onExited]);

  const config = TYPE_CONFIG[type];
  const { Icon } = config;

  return (
    <div
      className={cn(
        'flex max-w-[480px] px-[10px] py-[5px] rounded-[8px] border-[0.5px] border-solid shadow-[0px_4px_16px_0px_rgba(0,0,0,0.08)] mb-2 backdrop-blur-sm',
        alignIconToFirstLine ? 'items-start' : 'items-center',
        'transition-all duration-300 ease-out',
        config.bgClassName,
        config.borderClassName,
        isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4',
        className,
      )}
      data-testid={`message-${type}`}
    >
      <div
        className={cn(
          'flex-shrink-0 mr-2 flex items-center justify-center',
          alignIconToFirstLine && 'h-5',
          config.iconClassName,
        )}
      >
        <Icon size={iconSize} />
      </div>
      <div className='min-w-0 break-words text-black-clear-85-v2 dark:text-black-clear-100-v2 text-sm font-normal leading-5'>
        {content}
      </div>
    </div>
  );
};
