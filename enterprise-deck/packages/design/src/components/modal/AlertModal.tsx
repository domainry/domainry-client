import type { ReactNode } from 'react';
import { Modal, type ModalProps } from './Modal';

type AlertModalFooterLayout = 'horizontal' | 'vertical';

export interface AlertModalProps
  extends Omit<ModalProps, 'children' | 'header' | 'title' | 'footerLayout' | 'footerAlign'> {
  icon?: ReactNode;
  title?: ReactNode;
  description?: ReactNode;
  footerLayout?: AlertModalFooterLayout;
}

export const AlertModal = ({
  icon,
  title,
  description,
  footerLayout = 'horizontal',
  className,
  ...props
}: AlertModalProps) => {
  const modalFooterProps =
    footerLayout === 'horizontal'
      ? { footerLayout: 'horizontal' as const, footerAlign: 'stretch' as const }
      : { footerLayout: 'vertical' as const };

  return (
    <Modal {...props} {...modalFooterProps} className={className}>
      <div className='flex flex-col items-center justify-center text-center w-full'>
        {icon && (
          <div className='size-6 flex items-center justify-center overflow-hidden shrink-0 mb-2'>
            {icon}
          </div>
        )}
        <div className='flex flex-col items-center gap-1 w-full'>
          {title && (
            <h3 className='text-[14px] font-semibold leading-[22px] text-black-clear-85-v2 w-full'>
              {title}
            </h3>
          )}
          {description && (
            <p className='text-[12px] font-normal leading-[18px] text-black-clear-45-v2 w-full'>
              {description}
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
};
