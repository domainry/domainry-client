/**
 * Imperative Modal API - Provides imperative methods for displaying modals.
 * Prefer using `Modal.confirm()`, `Modal.info()`, etc. over declarative `<Modal>` components
 * for simpler code and better async/await support.
 *
 * @example
 * // Basic confirm dialog
 * const confirmed = await Modal.confirm({ title: 'Delete?', content: 'This cannot be undone.' });
 * if (confirmed) { ... }
 *
 * @example
 * // Info/Warning/Error dialogs
 * await Modal.info({ title: 'Notice', content: 'Operation completed.' });
 * await Modal.warning({ title: 'Warning', content: 'Please check your input.' });
 * await Modal.error({ title: 'Error', content: 'Something went wrong.' });
 *
 * @example
 * // Custom callback with loading state
 * Modal.confirm({
 *   title: 'Submit',
 *   content: 'Are you sure?',
 *   onConfirm: async () => {
 *     await submitData();
 *     return true; // close modal
 *   },
 * });
 *
 * @example
 * // Prevent closing by returning false
 * Modal.confirm({
 *   title: 'Form',
 *   onConfirm: () => {
 *     if (!isValid) return false; // keep modal open
 *   },
 * });
 */

import { createElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { HintiFillingIcon } from '../../icons/HintiFillingIcon';
import { TerminalFailureFillingIcon } from '../../icons/TerminalFailureFillingIcon';
import { WarnFillingIcon } from '../../icons/WarnFillingIcon';
import { AlertModal, type AlertModalProps } from './AlertModal';

/**
 * Custom callback handler that can control whether the modal should close and what value to resolve.
 * @returns `true` or `Promise<true>` to close the modal and resolve with `true`
 * @returns `false` or `Promise<false>` to prevent closing (keep modal open)
 * @returns `undefined` or `Promise<undefined>` to use default behavior (close and resolve with default value)
 */
type ModalCallbackHandler = () => boolean | Promise<boolean> | void;

/**
 * Extended options for modal methods that support custom callbacks.
 * Custom callbacks can control modal closing behavior and execute custom logic.
 */
type AlertMethodOptions = Omit<
  AlertModalProps,
  'isOpen' | 'onOpenChange' | 'onConfirm' | 'onCancel'
> & {
  /**
   * Custom confirm callback. If provided, will be called when confirm button is clicked.
   * Return `false` or `Promise<false>` to prevent closing.
   * Return `true` or `Promise<true>` to close and resolve with `true`.
   * Return `undefined` to close and resolve with default value (`true`).
   */
  onConfirm?: ModalCallbackHandler;
  /**
   * Custom cancel callback. If provided, will be called when cancel button is clicked.
   * Return `false` or `Promise<false>` to prevent closing.
   * Return `true` or `Promise<true>` to close and resolve with `true`.
   * Return `undefined` to close and resolve with default value (`false`).
   * Note: Closing via backdrop click or ESC key bypasses this callback and resolves with `false`.
   */
  onCancel?: ModalCallbackHandler;
};

type ModalMethodType = 'confirm' | 'info' | 'error' | 'warning';

interface ModalInstance {
  destroy: () => void;
  update: (config: Partial<AlertMethodOptions>) => void;
}

interface ModalMethodReturnType extends ModalInstance {
  then<T, TResult = never>(
    resolve: (confirmed: boolean) => T,
    reject?: ((reason: unknown) => TResult) | null,
  ): Promise<T | TResult>;
}

const MODAL_ANIMATION_DURATION = 300;

const closeFns: Array<() => void> = [];

const createContainer = (): HTMLDivElement | null => {
  if (typeof document === 'undefined') {
    return null;
  }
  const container = document.createElement('div');
  container.className = 'alert-modal-container';
  document.body.appendChild(container);
  return container;
};

const destroyContainer = (container: HTMLDivElement, root: Root) => {
  root.unmount();
  container.remove();
};

const getDefaultIcon = (type: ModalMethodType): ReactNode => {
  switch (type) {
    case 'confirm':
    case 'info':
      return createElement(HintiFillingIcon, {
        size: 24,
        className: 'text-blue-500',
      });
    case 'warning':
      return createElement(WarnFillingIcon, {
        size: 24,
        className: 'text-yellow-500',
      });
    case 'error':
      return createElement(TerminalFailureFillingIcon, {
        size: 24,
        className: 'text-red-500',
      });
    default:
      return null;
  }
};

export function modalMethod(
  type: ModalMethodType,
  config: AlertMethodOptions,
): ModalMethodReturnType {
  const containerEl = createContainer();

  if (!containerEl) {
    const noopPromise = Promise.resolve(false);
    return {
      destroy: () => {},
      update: () => {},
      then: <T, TResult = never>(
        resolve: (confirmed: boolean) => T,
        reject?: ((reason: unknown) => TResult) | null,
      ) => noopPromise.then(resolve, reject ?? undefined),
    };
  }

  let container: HTMLDivElement | null = containerEl;
  let root: Root | null = createRoot(container);

  const defaultIcon = getDefaultIcon(type);
  let currentConfig: (AlertMethodOptions & { icon: ReactNode }) | null = {
    icon: defaultIcon,
    ...config,
  };
  let resolvePromise: ((confirmed: boolean) => void) | null = null;
  let isDestroyed = false;
  let timerId: ReturnType<typeof setTimeout> | null = null;
  let isProcessingCallback = false;
  let confirmLoading = false;

  const promise = new Promise<boolean>(resolve => {
    resolvePromise = resolve;
  });

  const isSingleButton = type !== 'confirm';

  function removeFromCloseFns(fn: () => void) {
    const index = closeFns.indexOf(fn);
    if (index > -1) {
      closeFns.splice(index, 1);
    }
  }

  function resetLoadingState() {
    isProcessingCallback = false;
    confirmLoading = false;
  }

  function cleanup() {
    if (timerId) {
      clearTimeout(timerId);
      timerId = null;
    }
    if (root && container) {
      destroyContainer(container, root);
    }
    root = null;
    container = null;
    currentConfig = null;
    resolvePromise = null;
    resetLoadingState();
  }

  /**
   * Handle callback execution and determine if modal should close and what value to resolve.
   * @param callback - Custom callback handler (optional)
   * @param defaultValue - Default value to use if callback doesn't return a boolean
   * @returns Promise that resolves to { shouldClose: boolean, resolveValue: boolean }
   */
  async function executeCallback(
    callback: ModalCallbackHandler | undefined,
    defaultValue: boolean,
  ): Promise<{ shouldClose: boolean; resolveValue: boolean }> {
    if (!callback) {
      return { shouldClose: true, resolveValue: defaultValue };
    }

    try {
      const result = await callback();
      // If callback returns false, prevent closing
      if (result === false) {
        return { shouldClose: false, resolveValue: defaultValue };
      }
      // If callback returns true, close and use true as resolve value
      if (result === true) {
        return { shouldClose: true, resolveValue: true };
      }
      // If callback returns undefined/void, use default value
      return { shouldClose: true, resolveValue: defaultValue };
    } catch (error) {
      // If callback throws, still allow closing but log the error
      console.error('Modal callback error:', error);
      return { shouldClose: true, resolveValue: defaultValue };
    }
  }

  function close(confirmed: boolean) {
    if (isDestroyed) return;
    isDestroyed = true;

    removeFromCloseFns(closeWithFalse);
    resetLoadingState();

    resolvePromise?.(confirmed);
    resolvePromise = null;

    if (currentConfig && root) {
      render({ ...currentConfig, isOpen: false });
    }

    timerId = setTimeout(() => {
      cleanup();
    }, MODAL_ANIMATION_DURATION);
  }

  /**
   * Attempt to close the modal with confirmation state.
   * Executes custom callback if provided and respects its return value.
   * This function handles both sync and async callbacks.
   * Prevents concurrent execution to avoid race conditions.
   * @param defaultValue - Default resolve value if callback doesn't return a boolean
   * @param callback - Custom callback handler (optional)
   */
  function tryClose(defaultValue: boolean, callback?: ModalCallbackHandler) {
    if (isDestroyed || isProcessingCallback) return;

    isProcessingCallback = true;

    // Only show loading on confirm button; cancel typically closes immediately
    if (defaultValue) {
      confirmLoading = true;
    }

    // Re-render to update button loading state
    if (currentConfig && root) {
      render({ ...currentConfig, isOpen: true });
    }

    // Execute callback and handle the result
    Promise.resolve(executeCallback(callback, defaultValue))
      .then(({ shouldClose, resolveValue }) => {
        resetLoadingState();
        if (isDestroyed) return;
        if (shouldClose) {
          close(resolveValue);
        } else {
          if (currentConfig && root) {
            render({ ...currentConfig, isOpen: true });
          }
        }
      })
      .catch(error => {
        resetLoadingState();
        console.error('Error executing modal callback:', error);
        if (isDestroyed) return;
        if (currentConfig && root) {
          render({ ...currentConfig, isOpen: true });
        }
        close(defaultValue);
      });
  }

  function closeWithFalse() {
    close(false);
  }

  function update(newConfig: Partial<AlertMethodOptions>) {
    // Prevent update during callback execution to avoid state conflicts
    if (isDestroyed || !currentConfig || isProcessingCallback) return;
    currentConfig = { ...currentConfig, ...newConfig };
    render({ ...currentConfig, isOpen: true });
  }

  function render(props: AlertMethodOptions & { isOpen: boolean }) {
    if (!root) return;
    if (isDestroyed && props.isOpen) return;

    const currentRoot = root;
    const { onConfirm: customOnConfirm, onCancel: customOnCancel, ...restProps } = props;

    queueMicrotask(() => {
      if (!currentRoot || (isDestroyed && props.isOpen)) return;
      currentRoot.render(
        createElement(AlertModal, {
          ...restProps,
          onOpenChange: (open: boolean) => {
            if (!open) {
              // When closing via backdrop click or ESC key, close immediately without executing callbacks
              close(false);
            }
          },
          onConfirm: () => {
            // Execute custom confirm callback if provided; use callback return value or default to true
            tryClose(true, customOnConfirm);
          },
          onCancel: () => {
            // Execute custom cancel callback if provided; use callback return value or default to false
            tryClose(false, customOnCancel);
          },
          confirmButtonProps: {
            ...props.confirmButtonProps,
            isLoading: confirmLoading,
            isDisabled: confirmLoading || props.confirmButtonProps?.isDisabled,
          },
          cancelButtonProps: isSingleButton
            ? { className: 'hidden' }
            : {
                ...props.cancelButtonProps,
                isDisabled: confirmLoading || props.cancelButtonProps?.isDisabled,
              },
        }),
      );
    });
  }

  render({ ...currentConfig, isOpen: true });
  closeFns.push(closeWithFalse);

  return {
    destroy: closeWithFalse,
    update,
    then<T, TResult = never>(
      resolve: (confirmed: boolean) => T,
      reject?: ((reason: unknown) => TResult) | null,
    ): Promise<T | TResult> {
      return promise.then(resolve, reject ?? undefined);
    },
  };
}

export const destroyAll = () => {
  while (closeFns.length) {
    const closeFn = closeFns.pop();
    closeFn?.();
  }
};

export type { AlertMethodOptions, ModalCallbackHandler, ModalInstance, ModalMethodReturnType };
