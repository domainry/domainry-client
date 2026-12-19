import {
  Modal as HeroModal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  type ModalProps as HeroModalProps,
} from '@heroui/react';
import type { ReactNode } from 'react';
import { ClosureIcon } from '../../icons';
import { cn } from '../../utils';
import { Button, type ButtonProps } from '../Button';
import { IconButton } from '../IconButtonV2';
import { AlertMethodOptions, destroyAll, modalMethod, ModalMethodReturnType } from './useModal';

export type ModalButtonProps = Omit<ButtonProps, 'ref' | 'children'>;

type ModalFooterHorizontal = {
  footerLayout?: 'horizontal';
  footerAlign?: 'end' | 'stretch';
};

type ModalFooterVertical = {
  footerLayout: 'vertical';
  footerAlign?: never;
};

type ModalFooterConfig = ModalFooterHorizontal | ModalFooterVertical;

interface ModalBaseProps extends Omit<HeroModalProps, 'header' | 'onCancel'> {
  header?: ReactNode;
  footerContent?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
  confirmButtonProps?: ModalButtonProps;
  cancelButtonProps?: ModalButtonProps;
  showCloseButton?: boolean;
}

export type ModalProps = ModalBaseProps & ModalFooterConfig;

const ModalComponent = ({
  children,
  header,
  footerContent,
  footerLayout = 'horizontal',
  footerAlign,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  onConfirm,
  onCancel,
  confirmButtonProps,
  cancelButtonProps,
  showCloseButton = false,
  hideCloseButton,
  className,
  classNames: externalClassNames,
  ...props
}: ModalProps) => {
  const isVertical = footerLayout === 'vertical';
  const align = isVertical ? 'stretch' : footerAlign || 'end';
  const shouldShowCloseButton =
    hideCloseButton === true ? false : showCloseButton || hideCloseButton === false;

  return (
    <HeroModal
      className={className}
      hideCloseButton
      classNames={{
        wrapper: cn('z-[100001]', externalClassNames?.wrapper),
        base: cn(
          'relative bg-background-deck-overlay-modal-v2 rounded-[12px] shadow-sm',
          externalClassNames?.base,
        ),
        header: cn('px-4 pt-5 pb-0', externalClassNames?.header),
        body: cn('px-4 py-0', externalClassNames?.body),
        footer: cn('px-4 pb-4 pt-5', externalClassNames?.footer),
        backdrop: cn('z-[100001] bg-black/50', externalClassNames?.backdrop),
      }}
      {...props}
    >
      <ModalContent>
        {onClose => (
          <>
            {shouldShowCloseButton && (
              <IconButton
                aria-label='Close'
                className={cn(
                  'absolute right-3 top-3 z-10 text-black-clear-45-v2',
                  externalClassNames?.closeButton,
                )}
                icon={<ClosureIcon />}
                size={32}
                onPress={onClose}
              />
            )}
            {header && (
              <ModalHeader className='flex flex-col gap-1 text-[16px] font-semibold leading-[24px] text-black-clear-85-v2'>
                {header}
              </ModalHeader>
            )}
            <ModalBody
              className={cn(
                'min-h-[80px] max-h-[680px] overflow-y-auto scrollbar-hide block',
                !header && 'pt-5',
                externalClassNames?.body,
              )}
            >
              {children}
            </ModalBody>
            <ModalFooter
              className={cn(
                'flex gap-2',
                isVertical ? 'flex-col' : 'flex-row',
                align !== 'stretch' && 'justify-end',
              )}
            >
              {footerContent ? (
                footerContent
              ) : isVertical ? (
                <>
                  <Button
                    variant='primary'
                    onPress={onConfirm || onClose}
                    {...confirmButtonProps}
                    className={cn('w-full', confirmButtonProps?.className)}
                  >
                    {confirmText}
                  </Button>
                  <Button
                    variant='secondary'
                    onPress={onCancel || onClose}
                    {...cancelButtonProps}
                    className={cn('w-full', cancelButtonProps?.className)}
                  >
                    {cancelText}
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    variant='secondary'
                    onPress={onCancel || onClose}
                    {...cancelButtonProps}
                    className={cn(
                      align === 'stretch' ? 'flex-1' : undefined,
                      cancelButtonProps?.className,
                    )}
                  >
                    {cancelText}
                  </Button>
                  <Button
                    variant='primary'
                    onPress={onConfirm || onClose}
                    {...confirmButtonProps}
                    className={cn(
                      align === 'stretch' ? 'flex-1' : undefined,
                      confirmButtonProps?.className,
                    )}
                  >
                    {confirmText}
                  </Button>
                </>
              )}
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </HeroModal>
  );
};

type ModalStaticMethods = {
  confirm: (config: AlertMethodOptions) => ModalMethodReturnType;
  info: (config: AlertMethodOptions) => ModalMethodReturnType;
  error: (config: AlertMethodOptions) => ModalMethodReturnType;
  warning: (config: AlertMethodOptions) => ModalMethodReturnType;
  destroyAll: () => void;
};

type ModalWithStatic = typeof ModalComponent & ModalStaticMethods;

export const Modal = ModalComponent as ModalWithStatic;

Modal.confirm = (config: AlertMethodOptions) => modalMethod('confirm', config);
Modal.info = (config: AlertMethodOptions) => modalMethod('info', config);
Modal.error = (config: AlertMethodOptions) => modalMethod('error', config);
Modal.warning = (config: AlertMethodOptions) => modalMethod('warning', config);
Modal.destroyAll = destroyAll;
