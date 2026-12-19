import { addToast, closeToast, ToastProvider as HeroToastProvider } from '@heroui/react';
import { type KeyboardEvent, type ReactNode } from 'react';
import {
  ClosureIcon,
  CursorIcon,
  HintiFillingIcon,
  TerminalCompleteFillingIcon,
  WarnFillingIcon,
} from '../icons';
import { cn } from '../utils';

export type ToastType = 'success' | 'error' | 'warning' | 'info' | 'action';

export interface ToastShowOptions {
  icon: ReactNode;
  title?: string;
  description: ReactNode;
  timeout?: number;
  hideCloseButton?: boolean;
  onClose?: () => void;
  onClick?: () => void;
}

export interface ToastTypeOptions {
  title?: string;
  description: ReactNode;
  timeout?: number;
  hideCloseButton?: boolean;
  onClose?: () => void;
  onClick?: () => void;
}

interface ToastProviderProps {
  placement?:
    | 'top-right'
    | 'top-left'
    | 'bottom-right'
    | 'bottom-left'
    | 'top-center'
    | 'bottom-center';
  maxVisibleToasts?: number;
  toastOffset?: number;
}

const DEFAULT_TIMEOUT = 6000;

const toastBaseClassNames = {
  base: 'bg-transparent shadow-none border-none p-0 max-w-none hover:bg-transparent',
  content: 'p-0',
  closeButton: '!hidden', // Force hide default close button
  icon: 'hidden',
};

function ToastContent({
  icon,
  title,
  description,
  hideCloseButton = false,
  onClose,
  onClick,
}: {
  icon: ReactNode;
  title?: string;
  description: ReactNode;
  hideCloseButton?: boolean;
  onClose?: () => void;
  onClick?: () => void;
}) {
  const isTitleOnly = Boolean(title) && !description;

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      !onClick ||
      event.target !== event.currentTarget ||
      (event.key !== 'Enter' && event.key !== ' ')
    ) {
      return;
    }
    event.preventDefault();
    onClick();
  };

  return (
    <div
      className={cn(
        'relative flex w-[360px] max-w-[calc(100vw-24px)] gap-2.5 p-3',
        isTitleOnly ? 'min-h-12 items-center' : 'items-start',
        'rounded-[12px]',
        'bg-background-deck-overlay-modal-v2',
        'border-[0.5px] border-black-clear-10-v2',
        'shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)]',
        'backdrop-blur-[15px]',
        'transition-[background-color,border-color,box-shadow,transform] duration-150 ease-out',
        onClick
          ? 'cursor-pointer hover:bg-background-deck-home-modal-hover-v2 active:scale-[0.995] focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-2'
          : 'cursor-default',
      )}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
    >
      <div className='flex h-5 w-4 shrink-0 items-center justify-center'>
        <div className='flex size-4 items-center justify-center'>{icon}</div>
      </div>
      <div className={cn('min-w-0 flex-1', !hideCloseButton && 'pr-6')}>
        {title ? (
          <div className='flex flex-col gap-1'>
            <p className='break-words text-[14px] font-semibold leading-5 text-black-clear-85-v2'>
              {title}
            </p>
            {description ? (
              <div className='break-words text-[14px] leading-5 text-black-clear-65-v2'>
                {description}
              </div>
            ) : null}
          </div>
        ) : (
          <div className='break-words text-[14px] leading-5 text-black-clear-85-v2'>
            {description}
          </div>
        )}
      </div>
      {!hideCloseButton && (
        <button
          type='button'
          aria-label='Close notification'
          onClick={e => {
            e.stopPropagation();
            onClose?.();
          }}
          className={cn(
            'absolute right-2',
            isTitleOnly ? 'top-1/2 -translate-y-1/2' : 'top-2',
            'flex size-6 items-center justify-center rounded-[8px]',
            'bg-black-clear-4-v2 text-black-clear-65-v2',
            'hover:bg-black-clear-6-v2',
            'hover:text-black-clear-85-v2',
            'focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-1',
            'transition-[background-color,color]',
            'cursor-pointer',
            'z-10',
          )}
        >
          <ClosureIcon size={16} />
        </button>
      )}
    </div>
  );
}

export const ToastProvider = ({
  placement = 'top-right',
  maxVisibleToasts = 3,
  toastOffset = 48,
}: ToastProviderProps) => {
  return (
    <HeroToastProvider
      placement={placement}
      maxVisibleToasts={maxVisibleToasts}
      toastOffset={toastOffset}
      regionProps={{ className: 'z-[100010]' }}
      toastProps={{
        classNames: toastBaseClassNames,
        hideIcon: true,
        hideCloseButton: true,
      }}
    />
  );
};

function createToastContent(options: ToastShowOptions, closeHandler: () => void) {
  return (
    <ToastContent
      icon={options.icon}
      title={options.title}
      description={options.description}
      hideCloseButton={options.hideCloseButton}
      onClose={() => {
        closeHandler();
        options.onClose?.();
      }}
      onClick={options.onClick}
    />
  );
}

function showToast(options: ToastShowOptions): string | null {
  let toastKey: string | null = null;

  const closeHandler = () => {
    if (toastKey) {
      closeToast(toastKey);
    }
  };

  toastKey = addToast({
    title: createToastContent(options, closeHandler),
    timeout: options.timeout ?? DEFAULT_TIMEOUT,
    hideCloseButton: true,
    hideIcon: true,
  });

  return toastKey;
}

function normalizeOptions(options: string | ToastTypeOptions): ToastTypeOptions {
  return typeof options === 'string' ? { description: options } : options;
}

function createTypeMethod(iconElement: ReactNode) {
  return (options: string | ToastTypeOptions): string | null => {
    const opts = normalizeOptions(options);
    return showToast({
      icon: iconElement,
      ...opts,
    });
  };
}

export const Toast = {
  show: showToast,

  success: createTypeMethod(
    <TerminalCompleteFillingIcon size={16} className='text-status-success-success-v2' />,
  ),

  error: createTypeMethod(<WarnFillingIcon size={16} className='text-status-error-error-v2' />),

  warning: createTypeMethod(
    <WarnFillingIcon size={16} className='text-status-warning-warning-v2' />,
  ),

  info: createTypeMethod(<HintiFillingIcon size={16} className='text-status-info-info-v2' />),

  action: createTypeMethod(<CursorIcon size={16} className='text-status-info-info-v2' />),

  close: closeToast,
};
