import { Button as HeroButton, type ButtonProps as HeroButtonProps } from '@heroui/react';
import { cloneElement, forwardRef, isValidElement, type ReactElement, type ReactNode } from 'react';
import { cn } from '../utils';
import { Tooltip } from './Tooltip';

type LegacyIconButtonSize = 'xs' | 'sm' | 'md' | 'lg';
type IconButtonPixelSize = 20 | 24 | 28 | 32 | 36 | 40 | 48;
type IconButtonSize = LegacyIconButtonSize | IconButtonPixelSize;

interface IconProps {
  size?: number;
}

interface IconButtonProps
  extends Omit<HeroButtonProps, 'variant' | 'size' | 'isIconOnly' | 'children'> {
  icon: ReactElement<IconProps>;
  size?: IconButtonSize;
  isSelected?: boolean;
  tooltip?: ReactNode;
  hideTooltipArrow?: boolean;
  placement?:
    | 'top'
    | 'bottom'
    | 'left'
    | 'right'
    | 'top-end'
    | 'top-start'
    | 'bottom-end'
    | 'bottom-start';
}

const legacySizeClasses: Record<LegacyIconButtonSize, string> = {
  xs: 'size-5 p-1 rounded-[3px]',
  sm: 'size-5 p-[3px] rounded',
  md: 'size-7 p-1.5 rounded',
  lg: 'size-7 p-[5px] rounded',
};

const pixelSizeClasses: Record<IconButtonPixelSize, string> = {
  20: 'size-5 rounded-[6px] !p-0',
  24: 'size-6 rounded-[6px] !p-0',
  28: 'size-7 rounded-[8px] !p-0',
  32: 'size-8 rounded-[8px] !p-0',
  36: 'size-9 rounded-[8px] !p-0',
  40: 'size-10 rounded-[8px] !p-0',
  48: 'size-12 rounded-[12px] !p-0',
};

const legacyIconSizeMap: Record<LegacyIconButtonSize, number> = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
};

const pixelIconSizeMap: Record<IconButtonPixelSize, number> = {
  20: 14,
  24: 14,
  28: 16,
  32: 16,
  36: 16,
  40: 16,
  48: 20,
};

const isButtonElement = (props: Partial<IconButtonProps>): boolean => {
  return !props.as && !props.href;
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    {
      icon,
      size = 'md',
      isSelected = false,
      tooltip,
      hideTooltipArrow = false,
      placement = 'bottom',
      type,
      className,
      ...rest
    },
    ref,
  ) => {
    const resolvedType = isButtonElement(rest) ? (type ?? 'button') : undefined;
    const isPixelSize = typeof size === 'number';
    const iconSize = isPixelSize ? pixelIconSizeMap[size] : legacyIconSizeMap[size];
    const sizeClassName = isPixelSize ? pixelSizeClasses[size] : legacySizeClasses[size];

    const renderedIcon =
      isValidElement(icon) && icon.props.size === undefined
        ? cloneElement(icon, { size: iconSize })
        : icon;

    const button = (
      <HeroButton
        ref={ref}
        type={resolvedType}
        variant='light'
        isIconOnly
        disableRipple
        aria-label={typeof tooltip === 'string' ? tooltip : rest['aria-label']}
        className={cn(
          'min-w-0 bg-transparent text-black-clear-85-v2 transition-none',
          'data-[hover=true]:bg-black-clear-4-v2 data-[hover=true]:text-black-clear-100-v2',
          'active:bg-black-clear-6-v2 active:text-black-clear-100-v2 data-[pressed=true]:scale-100 data-[pressed=true]:bg-black-clear-6-v2 data-[pressed=true]:text-black-clear-100-v2',
          isSelected && 'bg-black-clear-6-v2 text-black-clear-100-v2',
          'disabled:opacity-45 disabled:cursor-not-allowed disabled:pointer-events-none',
          sizeClassName,
          className,
        )}
        {...rest}
      >
        {renderedIcon}
      </HeroButton>
    );

    if (!tooltip) {
      return button;
    }

    return (
      <Tooltip
        classNames={{ base: cn('pointer-events-none', hideTooltipArrow && 'before:!hidden') }}
        content={tooltip}
        placement={placement}
        closeDelay={0}
      >
        {button}
      </Tooltip>
    );
  },
);

IconButton.displayName = 'IconButton';

export type {
  IconButtonPixelSize,
  IconButtonProps,
  IconButtonSize,
  LegacyIconButtonSize,
};
