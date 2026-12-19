import styled from '@emotion/styled';
import { ChevronDown, ChevronRight } from 'lucide-react';
import React, { ReactNode, useState } from 'react';
import { Expandable } from '@/components/Expandable';

export interface ExpandableWithHeaderProps {
  defaultIcon: ReactNode;
  iconAfterDisclosure?: ReactNode;
  renderLabel: (expanded: boolean) => ReactNode;
  disabled?: boolean;
  expanded: boolean;
  onExpandChange: (expanded: boolean) => void;
  expandIndicatorPosition?: 'start' | 'end';
  showDefaultIcon?: boolean;
  alwaysShowExpandIndicator?: boolean;
  suffix?: ReactNode;
  children?: ReactNode;
}

export const ExpandableWithHeader: React.FC<ExpandableWithHeaderProps> = ({
  defaultIcon,
  iconAfterDisclosure,
  renderLabel,
  disabled = false,
  expanded,
  onExpandChange,
  expandIndicatorPosition = 'end',
  showDefaultIcon = true,
  alwaysShowExpandIndicator = false,
  suffix,
  children,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const showIconAfterDisclosure = !disabled && iconAfterDisclosure != null;

  const renderExpandIndicator = () => {
    if (expanded) {
      return (
        <div className='expand-indicator'>
          <ChevronDown size={14} />
        </div>
      );
    }

    if (!disabled && (alwaysShowExpandIndicator || isHovered || showIconAfterDisclosure)) {
      return (
        <div className='expand-indicator'>
          <ChevronRight size={14} />
        </div>
      );
    }

    return null;
  };

  const handleClick = () => {
    if (!disabled) {
      onExpandChange(!expanded);
    }
  };

  return (
    <Container>
      <HeaderSection
        disabled={disabled}
        onClick={handleClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        <HeaderMain data-readonly-feed-interaction='allow'>
          {showIconAfterDisclosure ? (
            <>
              {renderExpandIndicator()}
              <div className='icon-wrapper'>{iconAfterDisclosure}</div>
            </>
          ) : expandIndicatorPosition === 'start' ? (
            (renderExpandIndicator() ??
            (showDefaultIcon ? <div className='icon-wrapper'>{defaultIcon}</div> : null))
          ) : showDefaultIcon ? (
            <div className='icon-wrapper'>{defaultIcon}</div>
          ) : null}
          <div className='label-text'>{renderLabel(expanded)}</div>
          {!showIconAfterDisclosure && expandIndicatorPosition === 'end' && !disabled ? (
            <div className='expand-indicator-slot'>{renderExpandIndicator()}</div>
          ) : null}
        </HeaderMain>
        {suffix ? (
          <div className='suffix' onClick={event => event.stopPropagation()}>
            {suffix}
          </div>
        ) : null}
      </HeaderSection>

      {!disabled && <Expandable isExpanded={expanded}>{children}</Expandable>}
    </Container>
  );
};

const Container = styled.div`
  width: 100%;
  padding: var(--tool-row-block-padding, 4px) 0;
  min-height: calc(20px + var(--tool-row-block-padding, 4px) * 2);
`;

const HeaderSection = styled.div<{ disabled?: boolean }>`
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--color-black-clear-45-v2);
  cursor: ${props => (props.disabled ? 'default' : 'pointer')};
  transition: color 150ms ease;

  &:hover {
    color: ${props =>
      props.disabled ? 'var(--color-black-clear-45-v2)' : 'var(--color-black-clear-65-v2)'};

    .icon-wrapper,
    .expand-indicator {
      color: ${props =>
        props.disabled ? 'var(--color-black-clear-55-v2)' : 'var(--color-black-clear-65-v2)'};
    }
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }

  .suffix {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
  }
`;

const HeaderMain = styled.div`
  min-width: 0;
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  gap: 4px;
  overflow: hidden;

  .icon-wrapper,
  .expand-indicator {
    width: 14px;
    height: 14px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--color-black-clear-55-v2);

    svg {
      width: 14px;
      height: 14px;
    }
  }

  .expand-indicator {
    opacity: 0.85;
  }

  .expand-indicator-slot {
    width: 16px;
    height: 14px;
    flex: 0 0 16px;
    display: flex;
    align-items: center;
    justify-content: flex-end;
  }

  .label-text {
    min-width: 0;
    font-weight: 400;
    font-size: 14px;
    line-height: 20px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;
