import { ArrowDownAIcon, ArrowUpAIcon } from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import React, { ReactNode } from 'react';
import { Expandable } from '@/components/Expandable';
import ShinyText from '@/components/ShinyText';
import { SolidToolWrapper } from './SolidToolWrapper';

export interface SolidExpandableWithHeaderProps {
  icon: ReactNode;
  isLoading?: boolean;
  label: ReactNode;
  className?: string;
  headerClassName?: string;
  labelClassName?: string;
  iconSize?: number;
  suffix?: ReactNode;
  hideExpandButton?: boolean;
  isInteractionDisabled?: boolean;
  isExpanded: boolean;
  onExpandChange: (expanded: boolean) => void;
  children?: ReactNode;
  footer?: ReactNode;
  collapsedContent?: ReactNode;
  animateOnMount?: boolean;
}

export const SolidExpandableWithHeader: React.FC<SolidExpandableWithHeaderProps> = ({
  icon,
  isLoading = false,
  label,
  className,
  headerClassName,
  labelClassName,
  iconSize = 13,
  suffix,
  hideExpandButton = false,
  isInteractionDisabled = false,
  isExpanded,
  onExpandChange,
  children,
  footer,
  collapsedContent,
  animateOnMount,
}) => {
  return (
    <div className={className}>
      <SolidToolWrapper>
        <div
          className={`flex items-center justify-between px-[10px] py-[6px] transition-colors ${
            hideExpandButton || isInteractionDisabled ? '' : 'cursor-pointer'
          } ${headerClassName ?? ''}`}
          onClick={
            hideExpandButton || isInteractionDisabled
              ? undefined
              : () => onExpandChange(!isExpanded)
          }
        >
          <div
            data-readonly-feed-interaction='allow'
            className='flex min-w-0 flex-1 items-center gap-2'
          >
            <span
              className='flex shrink-0 items-center justify-center'
              style={{ width: iconSize, height: iconSize }}
            >
              {icon}
            </span>
            <span
              className={`relative top-px min-w-0 truncate text-[12px] font-[500] text-clear-700 ${labelClassName ?? ''}`}
            >
              {isLoading ? <ShinyText className='max-w-full truncate'>{label}</ShinyText> : label}
            </span>
          </div>
          <div className='flex shrink-0 items-center gap-1'>
            {suffix}
            {!hideExpandButton && (
              <IconButton
                data-readonly-feed-interaction='allow'
                icon={
                  isExpanded ? (
                    <ArrowUpAIcon size={14} />
                  ) : (
                    <ArrowDownAIcon size={14} />
                  )
                }
                size={24}
                className='text-clear-500 disabled:!opacity-100'
                isDisabled={isInteractionDisabled}
                onPress={() => onExpandChange(!isExpanded)}
                onClick={event => event.stopPropagation()}
              />
            )}
          </div>
        </div>

        <Expandable isExpanded={isExpanded} animateOnMount={animateOnMount}>
          {children}
        </Expandable>
        {!isExpanded && collapsedContent}
        {footer}
      </SolidToolWrapper>
    </div>
  );
};
