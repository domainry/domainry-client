import { css } from '@emotion/react';
import styled from '@emotion/styled';

export const CODE_REVIEW_CHECKBOX_SIZE = 'lg' as const;
export const CODE_REVIEW_FIX_BUTTON_SIZE = 28 as const;
export const CODE_REVIEW_FIX_ACTION_GROUP_CLASS_NAME =
  'flex h-7 items-center overflow-hidden rounded-[8px] bg-transparent';
export const CODE_REVIEW_FIX_BUTTON_CLASS_NAME = '!rounded-r-none !font-normal';
export const CODE_REVIEW_FIXED_BUTTON_CLASS_NAME = '!font-normal !leading-[18px]';
export const CODE_REVIEW_FIX_MENU_BUTTON_CLASS_NAME =
  '!h-7 !w-7 !min-w-0 !rounded-none !px-0 !py-0';
export const CODE_REVIEW_FIX_DIVIDER_CLASS_NAME =
  'h-4 w-[0.5px] shrink-0 bg-white-clear-15-v2';
export const CODE_REVIEW_FIX_MORE_ICON_SIZE = 18;

export const Container = styled.div`
  position: relative;
  width: 100%;
  padding: var(--tool-row-block-padding, 4px) 0;
`;

export const HeaderSection = styled.div`
  padding: 8px;
  display: flex;
  align-items: center;
  gap: 4px;
`;

export const HeaderTitle = styled.div`
  position: relative;
  flex-grow: 1;
  display: flex;
  align-items: center;
`;

export const StatusRow = styled.div`
  padding: 8px 16px;
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 14px;
  line-height: 22px;
  color: var(--color-clear-450);
`;

export const EmbeddedStatusRow = styled(StatusRow)`
  padding: 0;
  margin-bottom: 12px;
`;

export const StatusText = styled.span`
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

export const StatusRowIconWrapper = styled.div`
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 3px;
`;

export const ContentSection = styled.div`
  border-top: 0.5px solid var(--color-border-clear-10-6-v2);
  display: flex;
  flex-direction: column;
`;

const reviewContentFrameStyles = css`
  margin: 0 12px 12px;
  padding: 8px 12px;
  background-color: var(--color-background-feed-AI-black-background-v2);
  border: 0.5px solid var(--color-border-clear-10-6-v2);
  border-radius: 8px;
  overflow: hidden;
`;

export const WorkingTreeContainer = styled.div<{ $maxHeight?: number }>`
  ${reviewContentFrameStyles}
  ${props =>
    props.$maxHeight === undefined
      ? undefined
      : css`
          display: flex;
          flex-direction: column;
          max-height: ${props.$maxHeight}px;
        `}
`;

export const ResultSection = styled.div<{
  $constrainHeight?: boolean;
  $maxHeight?: number;
}>`
  ${reviewContentFrameStyles}
  display: flex;
  flex-direction: column;
  padding-right: 0;
  max-height: ${props =>
    props.$constrainHeight === false ? 'none' : `${props.$maxHeight ?? 400}px`};
`;

export const ResultBody = styled.div<{ $constrainHeight?: boolean }>`
  flex: 1 1 auto;
  min-height: 0;
  padding-right: 12px;
  overflow-x: hidden;
  overflow-y: ${props => (props.$constrainHeight === false ? 'visible' : 'auto')};
  overscroll-behavior: contain;
`;

export const SummaryText = styled.div`
  font-size: 14px;
  line-height: 22px;
  color: var(--color-clear-850);
`;

export const LintCheckLine = styled.p`
  margin: 0;
  font-size: 14px;
  line-height: 22px;
`;

export const SeverityBadge = styled.span<{ severity: 'P0' | 'P1' | 'P2' }>`
  font-family: 'JetBrains Mono', monospace;
  font-weight: 500;
  font-size: 14px;
  line-height: 22px;
  color: ${props => {
    switch (props.severity) {
      case 'P0':
        return 'var(--color-base-text-red-v2)';
      case 'P1':
        return 'var(--color-base-text-orange-v2)';
      case 'P2':
        return 'var(--color-base-text-yellow-v2)';
    }
  }};
`;

export const IssueListSection = styled.div`
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 8px;
`;

export const IssueItem = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

export const IssueHeader = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 8px;
`;

export const IssueCheckboxSlot = styled.div`
  flex-shrink: 0;
  height: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
`;

export const CheckboxWrapper = styled.div<{ checked?: boolean }>`
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  border-radius: 3px;

  &:hover {
    background-color: var(--color-black-clear-6-v2);
  }

  svg {
    width: 12px;
    height: 12px;
  }
`;

export const IssueContent = styled.div`
  flex: 1;
  min-width: 0;
`;

export const IssueTitleRow = styled.div`
  display: flex;
  align-items: center;
  min-height: 22px;
  gap: 8px;
  flex-wrap: wrap;
`;

export const IssueSeverityLabel = styled.span<{ severity: 'P0' | 'P1' | 'P2' }>`
  font-family: 'JetBrains Mono', monospace;
  font-weight: 500;
  font-size: 14px;
  line-height: 22px;
  color: ${props => {
    switch (props.severity) {
      case 'P0':
        return 'var(--color-base-text-red-v2)';
      case 'P1':
        return 'var(--color-base-text-orange-v2)';
      case 'P2':
        return 'var(--color-base-text-yellow-v2)';
    }
  }};
`;

export const FILE_LOCATION_BADGE_LINK_CLASS_NAME = 'text-blue-500';

export const FileLocationBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 14px;
  line-height: 22px;
`;

export const IssueDescription = styled.div`
  margin: 0;
  font-size: 14px;
  line-height: 22px;
  color: var(--color-clear-650);

  p,
  li,
  code,
  a,
  h1,
  h2,
  h3,
  h4,
  h5,
  h6,
  th,
  td {
    font-size: 14px;
  }

`;

export const FooterSection = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 16px;
  border-top-width: 0.5px;
  border-top-style: solid;
  border-top-color: var(--color-border-clear-10-6-v2);
`;

export const FooterLeft = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  gap: 4px;
  height: 20px;

  &:hover > .selection-panel {
    display: block;
  }
`;

export const SelectionPanel = styled.div`
  position: absolute;
  bottom: 100%;
  left: 0;
  padding-bottom: 4px;
  z-index: 10;
  display: none;
`;

export const SelectionPanelInner = styled.div<{ isHorizontal?: boolean }>`
  display: flex;
  flex-direction: ${props => (props.isHorizontal ? 'row' : 'column')};
  gap: ${props => (props.isHorizontal ? '2px' : '0')};
  border: 0.5px solid var(--color-black-clear-10-v2);
  border-radius: 6px;
  padding: 8px 6px;
  min-width: ${props => (props.isHorizontal ? 'auto' : '126px')};
`;

export const FooterStats = styled.span`
  font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif;
  font-weight: 400;
  font-size: 14px;
  line-height: 22px;
`;

export const SelectionPanelItem = styled.div<{ isHovered?: boolean }>`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 3px 6px;
  height: 24px;
  border-radius: 4px;
  cursor: pointer;
  background-color: ${props => (props.isHovered ? 'var(--color-black-clear-4-v2)' : 'transparent')};

  &:hover {
    background-color: var(--color-black-clear-4-v2);
  }
`;

export const SelectionPanelLabel = styled.span<{ severity: 'P0' | 'P1' | 'P2' }>`
  font-family: 'JetBrains Mono', monospace;
  font-weight: 500;
  font-size: 12px;
  line-height: 18px;
  color: ${props => {
    switch (props.severity) {
      case 'P0':
        return 'var(--color-base-text-red-v2)';
      case 'P1':
        return 'var(--color-base-text-orange-v2)';
      case 'P2':
        return 'var(--color-base-text-yellow-v2)';
    }
  }};
`;

export const SelectionPanelCount = styled.span`
  font-size: 12px;
  line-height: 18px;
  color: var(--color-clear-850);
`;

export const FooterRight = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

export const SecondaryText = styled.span`
  font-size: 12px;
  line-height: 1.5;
  font-weight: 600;
  color: var(--color-4);
  user-select: none;
`;
