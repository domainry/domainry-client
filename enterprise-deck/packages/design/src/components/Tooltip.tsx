import { Tooltip as HeroUITooltip, TooltipProps } from '@heroui/react';
import type { CSSProperties, FC } from 'react';

interface CustomTooltipProps extends Omit<TooltipProps, 'className' | 'classNames'> {
  className?: string;
  classNames?: TooltipProps['classNames'];
  triggerClassName?: string;
  triggerStyle?: CSSProperties;
}

export const Tooltip: FC<CustomTooltipProps> = ({
  className,
  classNames,
  triggerClassName,
  triggerStyle,
  children,
  ...props
}) => {
  const customClassNames = {
    ...classNames,
    base: ['group', 'relative', 'max-w-[288px]', classNames?.base].filter(Boolean).join(' '),
    content: [
      'relative',
      'bg-background-deck-overlay-modal-v2',
      'border-[0.5px] border-black-clear-10-v2',
      'text-black-clear-65-v2 text-[11px] leading-4',
      'rounded-[8px] px-1.5 py-[3px]',
      'shadow-[0_2px_4px_rgba(0,0,0,0.1)]',
      classNames?.content,
    ]
      .filter(Boolean)
      .join(' '),
    arrow: classNames?.arrow,
  };

  const customProps: TooltipProps = {
    delay: 150,
    closeDelay: 0,
    // allow all HeroUI defaults; only force disable library arrow
    ...props,
    showArrow: false,
  };

  return (
    <HeroUITooltip {...customProps} className={className} classNames={customClassNames}>
      <span className={triggerClassName ?? 'inline-flex'} style={triggerStyle}>
        {children}
      </span>
    </HeroUITooltip>
  );
};

export type { CustomTooltipProps as TooltipProps };
export default Tooltip;
