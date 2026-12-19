import { LeftEllipsis } from '@/components/LeftEllipsis';
import ShinyText from '@/components/ShinyText';
import styled from '@emotion/styled';
import { ScrollShadow, Tooltip } from '@verdent/design';
import React, { ReactNode, useState } from 'react';
import { BorderedListContainer } from './BorderedListContainer';
import { ExpandableWithHeader } from './ExpandableWithHeader';

type ToolStatus = 'streaming' | 'calling' | 'success' | 'error';

const DEFAULT_MAX_HEIGHT = 142;

export interface ExpandableListItem {
  icon: ReactNode;
  title: string | ReactNode;
  tooltip?: string | ReactNode;
  tooltipOnlyWhenOverflow?: boolean;
  onClick?: () => void;
  clickable?: boolean;
}

export interface ExpandableListToolProps {
  toolStatus: ToolStatus;
  defaultIcon: ReactNode;
  loadingIcon?: ReactNode;
  renderLabel: (toolStatus: ToolStatus, expanded: boolean) => string;
  list: ExpandableListItem[];
  tooltipPlacement?: 'left' | 'right' | 'top' | 'bottom';
  maxHeight?: number;
  ellipsisDirection?: 'left' | 'right';
  itemGap?: number;
  defaultExpanded?: boolean;
}

export const ExpandableListTool: React.FC<ExpandableListToolProps> = ({
  toolStatus,
  defaultIcon,
  loadingIcon,
  renderLabel,
  list,
  tooltipPlacement = 'right',
  maxHeight = DEFAULT_MAX_HEIGHT,
  ellipsisDirection = 'right',
  itemGap,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const isExpandable = list.length > 0;
  const isLoading = toolStatus === 'streaming' || toolStatus === 'calling';
  const icon = isLoading ? (loadingIcon ?? defaultIcon) : defaultIcon;

  const renderListItem = (item: ExpandableListItem, index: number) => {
    const isClickable = item.clickable !== false && Boolean(item.onClick);

    return (
      <ListItem key={index} hasClick={isClickable} onClick={item.onClick}>
        <div className='item-icon'>{item.icon}</div>
        <ListItemTitle
          item={item}
          ellipsisDirection={ellipsisDirection}
          tooltipPlacement={tooltipPlacement}
        />
      </ListItem>
    );
  };

  return (
    <ExpandableWithHeader
      defaultIcon={icon}
      renderLabel={exp => {
        const label = renderLabel(toolStatus, exp);
        return isLoading ? <ShinyText>{label}</ShinyText> : label;
      }}
      disabled={!isExpandable}
      expanded={expanded}
      onExpandChange={setExpanded}
    >
      <BorderedListContainer>
        <ScrollShadow
          hideScrollBar
          isEnabled={false}
          orientation='vertical'
          className={itemGap === undefined ? 'overflow-x-hidden' : 'overflow-x-hidden flex flex-col'}
          style={{
            maxHeight: maxHeight ? `${maxHeight}px` : undefined,
            gap: itemGap === undefined ? undefined : `${itemGap}px`,
          }}
        >
          {list.map(renderListItem)}
        </ScrollShadow>
      </BorderedListContainer>
    </ExpandableWithHeader>
  );
};

interface ListItemTitleProps {
  item: ExpandableListItem;
  ellipsisDirection: 'left' | 'right';
  tooltipPlacement: 'left' | 'right' | 'top' | 'bottom';
}

const ListItemTitle: React.FC<ListItemTitleProps> = ({
  item,
  ellipsisDirection,
  tooltipPlacement,
}) => {
  const titleRef = React.useRef<HTMLDivElement>(null);
  const [isTooltipOpen, setIsTooltipOpen] = useState(false);

  const handleOpenChange = React.useCallback(
    (isOpen: boolean) => {
      const titleElement = titleRef.current;
      setIsTooltipOpen(
        isOpen && Boolean(titleElement && titleElement.scrollWidth > titleElement.clientWidth),
      );
    },
    [],
  );

  const titleContent =
    ellipsisDirection === 'left' ? (
      <LeftEllipsis className='item-title' tooltip={item.title}>
        {item.title}
      </LeftEllipsis>
    ) : (
      <div ref={titleRef} className='item-title truncate'>
        {item.title}
      </div>
    );

  const trigger = (
    <div className='flex items-center overflow-hidden flex-1 min-w-0 [&>span]:min-w-0 [&>span]:max-w-full'>
      {titleContent}
    </div>
  );

  if (!item.tooltip) return trigger;

  return (
    <Tooltip
      classNames={{
        content: 'break-all max-w-[300px]',
      }}
      content={item.tooltip}
      placement={tooltipPlacement}
      {...(item.tooltipOnlyWhenOverflow
        ? { isOpen: isTooltipOpen, onOpenChange: handleOpenChange }
        : {})}
    >
      {trigger}
    </Tooltip>
  );
};

const ListItem = styled.div<{ hasClick?: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: ${props => (props.hasClick ? 'pointer' : 'default')};
  color: var(--color-clear-600);

  .item-title:hover {
    color: ${props => (props.hasClick ? 'var(--color-clear-800)' : 'var(--color-clear-600)')};
    text-decoration: ${props => (props.hasClick ? 'underline' : 'none')};
  }

  .item-icon {
    width: 14px;
    height: 14px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;

    svg {
      width: 14px;
      height: 14px;
    }
  }

  .item-title {
    font-size: 14px;
    line-height: 20px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;
