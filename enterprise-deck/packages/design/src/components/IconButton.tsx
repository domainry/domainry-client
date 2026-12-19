import { Button } from '@heroui/react';
import type { ReactNode } from 'react';
import { cn } from '../utils';
import { Tooltip } from './Tooltip';

interface IconButtonProps {
  icon: ReactNode;
  tooltip?: string;
  onPress?: () => void;
  className?: string;
  size?: number;
  placement?: 'top' | 'bottom' | 'left' | 'right';
}

export const IconButton = ({
  icon,
  tooltip,
  onPress,
  className,
  size = 32,
  placement = 'bottom',
}: IconButtonProps) => {
  return (
    <Tooltip
      classNames={{
        base: 'pointer-events-none',
      }}
      isDisabled={!tooltip}
      content={tooltip}
      placement={placement}
      closeDelay={0}
    >
      <Button
        style={{ height: size, width: size, minHeight: size, minWidth: size }}
        isIconOnly
        size='sm'
        variant='light'
        aria-label={tooltip}
        className={cn('rounded transition-none text-clear-700', className)}
        onPress={onPress}
      >
        {icon}
      </Button>
    </Tooltip>
  );
};
