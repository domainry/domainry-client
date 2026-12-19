import { GripVertical, X } from 'lucide-react';
import { ReactNode, useState } from 'react';
export interface PaneHeaderProps {
  title: string;
  dragHandleProps: Record<string, unknown>;
  onClose: () => void;
  closable?: boolean;
  actions?: ReactNode;
}

export const PaneHeader = (props: PaneHeaderProps) => {
  const { title, dragHandleProps, onClose, closable = true, actions } = props;
  const [isHovered, setIsHovered] = useState(false);

  return (
    <div
      {...dragHandleProps}
      className='flex items-center justify-between px-3 py-1.5 text-clear-600 gap-2 cursor-grab active:cursor-grabbing'
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className='flex items-center gap-2'>
        <span className='text-[13px] font-semibold leading-[22px] text-clear-800'>{title}</span>
      </div>

      <div className='flex items-center gap-1'>
        {actions}
        {isHovered && (
          <div className='rounded p-0.5'>
            <GripVertical size={12} />
          </div>
        )}
        {closable && (
          <button
            className='rounded hover:bg-clear-100 hover:text-clear-900 w-[18px] h-[18px] flex items-center justify-center'
            onMouseDown={e => {
              e.stopPropagation();
              onClose();
            }}
          >
            <X size={14} />
          </button>
        )}
      </div>
    </div>
  );
};
