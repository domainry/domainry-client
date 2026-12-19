import { useMemoizedFn } from 'ahooks';
import React, { ReactNode, useRef, useState } from 'react';
import { Tooltip } from '@verdent/design';

export interface LeftEllipsisTextProps
  extends Omit<React.HTMLAttributes<HTMLSpanElement>, 'tooltip'> {
  maxWidth?: React.CSSProperties['maxWidth'];
  tooltip?: string | ReactNode;
  /**
   * @default false
   * If true, the tooltip will always be shown, even if the text is not overflowing.
   */
  alwaysShowTooltip?: boolean;
}

export const LeftEllipsis: React.FC<LeftEllipsisTextProps> = ({
  children,
  maxWidth = '100%',
  tooltip,
  className = '',
  style,
  alwaysShowTooltip = false,
  ...rest
}) => {
  const [showTooltip, setShowTooltip] = useState(false);
  const textRef = useRef<HTMLSpanElement>(null);

  const handleOpenChange = useMemoizedFn((open: boolean) => {
    if (alwaysShowTooltip) {
      setShowTooltip(open);
      return;
    }
    if (open && textRef.current) {
      const isOverflowing = textRef.current.scrollWidth > textRef.current.clientWidth;
      setShowTooltip(isOverflowing);
    } else {
      setShowTooltip(false);
    }
  });

  const content = (
    <span
      ref={textRef}
      {...rest}
      className={`inline-block truncate [direction:rtl] text-left ${className}`}
      style={{ maxWidth, ...style }}
    >
      <span className='[direction:ltr] [unicode-bidi:isolate-override]'>{children}</span>
    </span>
  );

  if (!tooltip) {
    return content;
  }

  return (
    <Tooltip
      closeDelay={0}
      isOpen={showTooltip}
      onOpenChange={handleOpenChange}
      classNames={{ base: 'pointer-events-none max-w-[600px] break-all' }}
      content={tooltip}
      placement='top'
    >
      {content}
    </Tooltip>
  );
};
