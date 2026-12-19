import { cn, Modal, ModalContent, type ModalContentProps, type ModalProps } from '@verdent/design';
import { useEffect, type ReactNode } from 'react';

export interface ElectronModalProps extends ModalProps {
  children: ReactNode;
}

export const ElectronModal = ({
  className,
  classNames,
  children,
  ...props
}: ElectronModalProps) => {
  const { isOpen } = props;

  // electron 应用自带的背景模糊会和浏览器 blur 冲突，需要展开 modal 时手动设置纯色背景
  useEffect(() => {
    if (isOpen) {
      document.documentElement.style.backgroundColor = 'var(--color-clear-reverse-900)';
    } else {
      document.documentElement.style.backgroundColor = 'transparent';
    }
    return () => {
      document.documentElement.style.backgroundColor = 'transparent';
    };
  }, [isOpen]);

  return (
    <Modal
      backdrop='blur'
      {...props}
      className={className}
      classNames={{
        ...classNames,
        base: cn('bg-[#FAFAFA] dark:bg-[#212223] !outline-none !ring-0', classNames?.base),
        closeButton: cn('top-2 right-2 z-[20] rounded-[6px]', classNames?.closeButton),
      }}
    >
      {children}
    </Modal>
  );
};

export const ElectronModalContent: React.FC<ModalContentProps> = ({ className, ...props }) => {
  return <ModalContent {...props} className={cn('rounded-[6px] m-0', className)} />;
};
