import { ClosureIcon } from '@verdent/design/icons';
import clsx from 'clsx';
import { ReactNode } from 'react';

export interface InlineNodeProps {
  prefix: ReactNode;
  text: string;
  /** Secondary text rendered after the main text in a lighter color */
  secondaryText?: string;
  /** Trailing status kept visible when the main text is truncated. */
  trailingText?: string;
  className?: string;
  /** 是否可点击（显示手型指针和 hover 效果） */
  clickable?: boolean;
  /** 删除回调，存在时 hover 显示关闭按钮 */
  onDelete?: () => void;
}

export const InlineNode = (props: InlineNodeProps) => {
  const {
    prefix,
    text,
    secondaryText,
    trailingText,
    className,
    clickable,
    onDelete,
  } = props;

  const handleDeleteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onDelete?.();
  };

  return (
    <span
      className={clsx(
        'chatbox-inline-node group inline-flex max-w-[280px] select-none items-center gap-1 rounded-[6px] border-[1px] border-black-clear-10-v2 bg-transparent py-[1px] pr-[8px] pl-[4px] text-[13px] text-clear-900',
        clickable ? 'cursor-pointer hover:opacity-80' : 'cursor-default',
        className,
      )}
    >
      <span className='flex-shrink-0 relative flex items-center justify-center'>
        <span className={clsx(onDelete && 'group-hover:invisible')}>{prefix}</span>
        {onDelete && (
          <span
            onClick={handleDeleteClick}
            className='absolute left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center justify-center cursor-pointer hover:text-danger-500-v2'
          >
            <ClosureIcon size={12} />
          </span>
        )}
      </span>
      <span className='min-w-0 overflow-hidden text-ellipsis whitespace-nowrap font-[500] leading-4'>
        {text}
        {secondaryText && <span className='text-black-clear-45-v2 ml-1'>{secondaryText}</span>}
      </span>
      {trailingText && <span className='shrink-0 font-[500] leading-4'>{trailingText}</span>}
    </span>
  );
};
