import { Button as V2Button, Modal as V2Modal } from '@verdent/design/v2';

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void | Promise<void>;
  isLoading?: boolean;
  closeOnConfirm?: boolean;
  /** Destructive actions keep the red confirm button; use 'primary' for neutral ones. */
  confirmVariant?: 'danger' | 'primary';
}

export const ConfirmDialog = ({
  isOpen,
  onClose,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  isLoading = false,
  closeOnConfirm = true,
  confirmVariant = 'danger',
}: ConfirmDialogProps) => {
  return (
    <V2Modal
      isOpen={isOpen}
      onOpenChange={open => !open && onClose()}
      placement='center'
      showCloseButton
      header={title}
      className='w-[480px] max-w-[calc(100vw-32px)]'
      classNames={{
        base: 'border-[0.5px] border-black-clear-10-v2',
        body: 'min-h-0 max-h-none overflow-visible pt-3',
        wrapper: 'items-center justify-center z-[100002]',
        backdrop: 'z-[100002]',
      }}
      footerContent={
        <>
          <V2Button variant='secondary' size={32} isDisabled={isLoading} onPress={onClose}>
            {cancelLabel}
          </V2Button>
          <V2Button
            variant={confirmVariant}
            size={32}
            isLoading={isLoading}
            onPress={async () => {
              await onConfirm();
              if (closeOnConfirm) {
                onClose();
              }
            }}
          >
            {confirmLabel}
          </V2Button>
        </>
      }
    >
      <div className='text-[13px] leading-5 text-black-clear-65-v2'>{description}</div>
    </V2Modal>
  );
};
