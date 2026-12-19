import { Tooltip } from '@verdent/design';
import type { LucideIcon } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';

interface IconComponentProps {
  className?: string;
  size?: number | string;
  strokeWidth?: number | string;
}

export interface ActionButtonProps {
  Icon: LucideIcon | ComponentType<IconComponentProps>;
  title: string;
  onClick: () => void;
  disabled?: boolean;
}

export const ActionButton = ({ Icon, title, onClick, disabled = false }: ActionButtonProps) => (
  <Tooltip content={title} placement='bottom' closeDelay={0}>
    <button
      className='p-1 rounded hover:bg-clear-100 hover:text-clear-900 text-clear-600 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent'
      onClick={e => {
        e.stopPropagation();
        onClick();
      }}
      disabled={disabled}
      aria-label={title}
    >
      <Icon size={14} />
    </button>
  </Tooltip>
);

export interface ActionButtonGroupProps {
  children: ReactNode;
  forceVisible?: boolean;
}

export const ActionButtonGroup = ({ children, forceVisible = false }: ActionButtonGroupProps) => (
  <div
    className={`flex-shrink-0 items-center gap-0.5 ${forceVisible ? 'flex' : 'hidden group-hover:flex'}`}
  >
    {children}
  </div>
);
