import { Toast } from '@verdent/design/v2';
import React, { type ReactNode } from 'react';
import { ExpandableDescription } from './ExpandableDescription';
import { ChevronRightIcon } from './icons';
import { t } from '@lingui/core/macro';

const getErrorMessages = (): Record<number, string> => ({
  10006: t`Authentication failed. Please check your credentials and try again.`,
  10010: t`Version control error. Please update to the latest version.`,
  10004: t`Request failed. Please try again later.`,
  20004: t`Rate limit exceeded. Please try again later.`,
  20005: t`Request error. Please check your input and try again.`,
  30001: t`Insufficient account balance. Please top up your account or check your subscription.`,
  80001: t`Access from your region is not permitted for this model. Please try a different model or contact support.`,
});

export interface ToastData {
  title: string;
  description?: string;
  timeout?: number;
  onClick?: (close: () => void) => void;
  linkText?: string;
}

export interface ErrorToastData extends ToastData {
  error?: unknown;
}

function isErrorWithCode(error: unknown): error is { errorCode: number } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'errorCode' in error &&
    typeof error.errorCode === 'number'
  );
}

function isErrorWithMessage(error: unknown): error is { message: string } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  );
}

function extractErrorMessage(error: unknown): string {
  if (typeof error === 'string') {
    return error;
  }
  if (error instanceof Error) {
    return error.message;
  }
  if (isErrorWithMessage(error)) {
    return error.message;
  }
  return t`An unknown error occurred`;
}

function getFriendlyErrorMessage(errorCode: number): string {
  const errorMessages = getErrorMessages();
  return (
    errorMessages[errorCode] ||
    `${t`Error code:`} ${errorCode}. ${t`Try again or contact support.`}`
  );
}

function ToastLinkButton(props: { text: string; onClick: () => void }) {
  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    props.onClick();
  };

  return React.createElement(
    'button',
    {
      onClick: handleClick,
      className:
        'text-xs font-medium text-primary-500 hover:text-primary-600 hover:underline transition-colors',
    },
    props.text,
  );
}

function DescriptionWithLink(props: {
  description: string;
  linkText: string;
  onClick: () => void;
}) {
  return React.createElement(
    'span',
    { className: 'inline' },
    React.createElement(ExpandableDescription, { description: props.description }),
    ' ',
    React.createElement(ToastLinkButton, { text: props.linkText, onClick: props.onClick }),
  );
}

type ToastSeverity = 'info' | 'success' | 'warning' | 'error' | 'action';
type ToastErrorReporter = (data: { errorCode?: number; errorMessage: string }) => void;

let toastErrorReporter: ToastErrorReporter | null = null;

export function setToastErrorReporter(reporter: ToastErrorReporter | null): void {
  toastErrorReporter = reporter;
}

const SEVERITY_METHOD_MAP = {
  info: 'info',
  success: 'success',
  warning: 'warning',
  error: 'error',
  action: 'action',
} as const;

export class ToastController {
  private static instance: ToastController;
  private keyMap: Record<string, string> = {};

  private constructor() {}

  static getInstance(): ToastController {
    if (!ToastController.instance) {
      ToastController.instance = new ToastController();
    }
    return ToastController.instance;
  }

  error(data: ErrorToastData) {
    let description = '';
    const errorCode = isErrorWithCode(data.error) ? data.error.errorCode : undefined;
    const errorMessage = data.error ? extractErrorMessage(data.error) : data.description || '';

    if ('error' in data && data.error) {
      if (errorCode !== undefined) {
        description = getFriendlyErrorMessage(errorCode);
      } else {
        description = errorMessage;
      }
    } else {
      description = data.description || '';
    }

    toastErrorReporter?.({ errorCode, errorMessage });
    this.createToast('error', { ...data, description });
  }

  info(data: ToastData) {
    this.createToast('info', data);
  }

  success(data: ToastData) {
    this.createToast('success', data);
  }

  warn(data: ToastData) {
    this.createToast('warning', data);
  }

  createToast(severity: ToastSeverity, data: ToastData) {
    this.closeExistToast(data.title);
    const closeHandler = () => this.closeExistToast(data.title);

    let description: ReactNode;
    if (data.description && data.linkText && data.onClick) {
      description = React.createElement(DescriptionWithLink, {
        description: data.description,
        linkText: data.linkText,
        onClick: () => {
          closeHandler();
          data.onClick?.(closeHandler);
        },
      });
    } else if (data.description) {
      description = React.createElement(ExpandableDescription, {
        description: data.description,
      });
    } else {
      description = '';
    }

    // Build onClick: only when there's a direct click action (no linkText)
    let onClick: (() => void) | undefined;
    if (data.onClick && !data.linkText) {
      onClick = () => data.onClick?.(closeHandler);
    }

    const method = SEVERITY_METHOD_MAP[severity];
    const toastKey = Toast[method]({
      title: data.title,
      description,
      timeout: data.timeout,
      onClick,
      onClose: closeHandler,
    });

    this.addToastKey(data.title, toastKey);
  }

  private closeExistToast(key: string | undefined) {
    if (!key) return;
    const toastKey = this.keyMap[key];
    if (toastKey) {
      Toast.close(toastKey);
    }
  }

  private addToastKey(key: string | undefined, toastKey: string | null) {
    if (!key || !toastKey) return;
    this.keyMap[key] = toastKey;
  }
}

export const toastController = ToastController.getInstance();
