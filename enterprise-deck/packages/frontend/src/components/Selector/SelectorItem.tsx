import { CheckIcon } from '@verdent/design/icons';
import { Tooltip } from '@verdent/design/v2';
import clsx from 'clsx';
import { PropsWithChildren } from 'react';

export interface SelectorItemProps {
  active: boolean;
  selected?: boolean;
  disabled?: boolean;
  disabledReason?: string;
  className?: string;
}

/**
 * 纯 UI 样式，方便快速构建选择器
 */
export const SelectorItem = ({
  active,
  selected,
  disabled,
  disabledReason,
  children,
  className,
}: PropsWithChildren<SelectorItemProps>) => {
  const content = (
    <div
      role='button'
      className={clsx(
        'text-[12px] rounded-[8px] py-[4px] px-[6px] text-black-clear-85-v2 select-none flex items-center justify-between gap-[15px]',
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
        active && !disabled && 'bg-black-clear-4-v2',
        className,
      )}
    >
      <span className='flex-1 overflow-hidden'>{children}</span>
      {selected && <CheckIcon size={14} className='text-black-clear-85-v2 flex-none' />}
    </div>
  );

  if (disabled && disabledReason) {
    return (
      <Tooltip
        content={disabledReason}
        placement='right'
        delay={200}
        triggerClassName='block w-full'
      >
        {content}
      </Tooltip>
    );
  }

  return content;
};
