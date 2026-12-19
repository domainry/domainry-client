import {
  Popover as HeroUIPopover,
  PopoverContent as HeroUIPopoverContent,
  PopoverContentProps as HeroUIPopoverContentProps,
  PopoverProps as HeroUIPopoverProps,
  PopoverTrigger as HeroUIPopoverTrigger,
} from '@heroui/react';
import type { FC, ReactNode } from 'react';

const contentBaseStyles = [
  'relative z-10',
  'bg-background-deck-overlay-modal-v2',
  'border-[0.5px] border-black-clear-10-v2',
  'text-black-clear-65-v2 text-[11px] leading-4',
  'rounded-[12px] p-[6px]',
  'shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)]',
  'backdrop-blur-[15px]',
];

const arrowStyles = [
  "before:!block before:content-[''] before:absolute before:rotate-45 before:!w-2 before:!h-2 before:rounded-none before:!shadow-none before:!bg-background-deck-overlay-modal-v2 before:!z-[11]",
  'before:border-black-clear-10-v2',
  'data-[placement=top]:before:!-bottom-[3px] data-[placement=top]:before:!left-1/2 data-[placement=top]:before:!-translate-x-1/2',
  'data-[placement=top-start]:before:!-bottom-[3px] data-[placement=top-start]:before:!left-3',
  'data-[placement=top-end]:before:!-bottom-[3px] data-[placement=top-end]:before:!right-3',
  'data-[placement=bottom]:before:!-top-[3px] data-[placement=bottom]:before:!left-1/2 data-[placement=bottom]:before:!-translate-x-1/2',
  'data-[placement=bottom-start]:before:!-top-[3px] data-[placement=bottom-start]:before:!left-3',
  'data-[placement=bottom-end]:before:!-top-[3px] data-[placement=bottom-end]:before:!right-3',
  'data-[placement=left]:before:!-right-[3px] data-[placement=left]:before:!top-1/2 data-[placement=left]:before:!-translate-y-1/2',
  'data-[placement=left-start]:before:!-right-[3px] data-[placement=left-start]:before:!top-1/4',
  'data-[placement=left-end]:before:!-right-[3px] data-[placement=left-end]:before:!bottom-1/4',
  'data-[placement=right]:before:!-left-[3px] data-[placement=right]:before:!top-1/2 data-[placement=right]:before:!-translate-y-1/2',
  'data-[placement=right-start]:before:!-left-[3px] data-[placement=right-start]:before:!top-1/4',
  'data-[placement=right-end]:before:!-left-[3px] data-[placement=right-end]:before:!bottom-1/4',
  'data-[placement*="top"]:before:rounded-br-[2px]',
  'data-[placement*="bottom"]:before:rounded-tl-[2px]',
  'data-[placement*="left"]:before:rounded-tr-[2px]',
  'data-[placement*="right"]:before:rounded-bl-[2px]',
  'data-[placement*="top"]:before:border-b-[0.5px] data-[placement*="top"]:before:border-r-[0.5px] data-[placement*="top"]:before:border-t-0 data-[placement*="top"]:before:border-l-0',
  'data-[placement*="bottom"]:before:border-t-[0.5px] data-[placement*="bottom"]:before:border-l-[0.5px] data-[placement*="bottom"]:before:border-b-0 data-[placement*="bottom"]:before:border-r-0',
  'data-[placement*="left"]:before:border-t-[0.5px] data-[placement*="left"]:before:border-r-[0.5px] data-[placement*="left"]:before:border-b-0 data-[placement*="left"]:before:border-l-0',
  'data-[placement*="right"]:before:border-b-[0.5px] data-[placement*="right"]:before:border-l-[0.5px] data-[placement*="right"]:before:border-t-0 data-[placement*="right"]:before:border-r-0',
];

interface CustomPopoverProps extends Omit<HeroUIPopoverProps, 'className' | 'classNames'> {
  className?: string;
  classNames?: HeroUIPopoverProps['classNames'];
  showCssArrow?: boolean;
}

interface CustomPopoverContentProps extends Omit<HeroUIPopoverContentProps, 'className'> {
  className?: string;
  children?: ReactNode;
}

export const Popover: FC<CustomPopoverProps> = ({
  className,
  classNames,
  showCssArrow = false,
  style,
  children,
  ...props
}) => {
  const customClassNames = {
    ...classNames,
    base: [
      'z-[100001] bg-transparent [transform-origin:var(--trigger-anchor-point)] outline-solid outline-transparent',
      'data-[focus-visible=true]:z-[100001] data-[focus-visible=true]:outline-2 data-[focus-visible=true]:outline-focus data-[focus-visible=true]:outline-offset-2',
      ...(showCssArrow ? arrowStyles : []),
      classNames?.base,
    ]
      .filter(Boolean)
      .join(' '),
    content: [...contentBaseStyles, classNames?.content].filter(Boolean).join(' '),
  };

  const customProps: Omit<HeroUIPopoverProps, 'children'> = {
    ...props,
    showArrow: false,
    style: { zIndex: 100002, ...style },
  };

  return (
    <HeroUIPopover {...customProps} className={className} classNames={customClassNames}>
      {children}
    </HeroUIPopover>
  );
};

export const PopoverTrigger = HeroUIPopoverTrigger;

export const PopoverContent: FC<CustomPopoverContentProps> = ({
  className,
  children,
  ...props
}) => {
  return (
    <HeroUIPopoverContent {...props} className={className}>
      {children}
    </HeroUIPopoverContent>
  );
};

export type {
  CustomPopoverContentProps as PopoverContentProps,
  CustomPopoverProps as PopoverProps,
};
export default Popover;
