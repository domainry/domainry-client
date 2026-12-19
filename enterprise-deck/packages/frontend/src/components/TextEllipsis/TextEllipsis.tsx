import { Tooltip, TooltipProps } from '@verdent/design';
import React, { useCallback, useRef, useState } from 'react';

interface TextEllipsisProps {
  children: React.ReactNode;
  placement?: TooltipProps['placement'];
  className?: string;
  tooltipClassName?: string;
  triggerClassName?: string;
  onDoubleClick?: React.MouseEventHandler<HTMLSpanElement>;
}

export function TextEllipsis({
  children,
  placement = 'top',
  className = '',
  tooltipClassName = '',
  triggerClassName,
  onDoubleClick,
}: TextEllipsisProps) {
  const [showTooltip, setShowTooltip] = useState(false);
  const textRef = useRef<HTMLSpanElement>(null);

  const handleOpenChange = useCallback((open: boolean) => {
    if (open && textRef.current) {
      const isOverflowing = textRef.current.scrollWidth > textRef.current.clientWidth;
      setShowTooltip(isOverflowing);
    } else {
      setShowTooltip(false);
    }
  }, []);

  return (
    <Tooltip
      closeDelay={0}
      isOpen={showTooltip}
      onOpenChange={handleOpenChange}
      classNames={{ base: `pointer-events-none max-w-[100px] ${tooltipClassName}` }}
      content={children}
      placement={placement}
      triggerClassName={triggerClassName}
    >
      <span ref={textRef} className={`block truncate ${className}`} onDoubleClick={onDoubleClick}>
        {children}
      </span>
    </Tooltip>
  );
}
