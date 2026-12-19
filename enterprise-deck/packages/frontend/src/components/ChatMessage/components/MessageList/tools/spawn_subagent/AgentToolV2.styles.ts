import styled from '@emotion/styled';
import { SolidToolWrapper } from '../../common/SolidToolWrapper';

export const Container = styled.div`
  position: relative;
  width: 100%;
  padding: var(--tool-row-block-padding, 4px) 0;
`;

export const AgentToolCard = styled(SolidToolWrapper)`
  border-radius: 12px;
`;

export const HeaderSection = styled.div`
  min-height: 44px;
  padding: 8px 12px;
  display: flex;
  align-items: center;
  gap: 8px;
`;

export const HeaderTitle = styled.div`
  position: relative;
  flex-grow: 1;
  display: flex;
  align-items: center;
  min-width: 0;
`;

export const StatusRow = styled.div`
  padding: 8px 12px;
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  line-height: 16px;
  color: var(--color-clear-450);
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

export const WorkingTreeContainer = styled.div`
  padding: 0 12px 12px;
`;

export const ResultSection = styled.div`
  margin: 0 8px 8px;
  padding: 8px 12px;
  background-color: var(--color-background-feed-AI-black-background-v2);
  border: 0.5px solid var(--color-border-clear-10-6-v2);
  border-radius: 8px;
  max-height: 400px;
  overflow: auto;
`;

export const SummaryText = styled.div`
  font-size: 13px;
  line-height: 20px;
  color: var(--color-clear-850);
`;

export const LintCheckLine = styled.p`
  margin: 0;
  font-size: 13px;
  line-height: 20px;
`;

export const SeverityBadge = styled.span<{ severity: 'P0' | 'P1' | 'P2' }>`
  font-family: 'JetBrains Mono', monospace;
  font-weight: 500;
  font-size: 13px;
  line-height: 20px;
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
  gap: 8px;
  flex-wrap: wrap;
`;

export const IssueSeverityLabel = styled.span<{ severity: 'P0' | 'P1' | 'P2' }>`
  font-family: 'JetBrains Mono', monospace;
  font-weight: 500;
  font-size: 13px;
  line-height: 20px;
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

export const FileLocationBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 0 4px;
  background-color: var(--color-black-clear-6-v2);
  border-radius: 2px;
  font-size: 13px;
  line-height: 20px;
  color: var(--color-clear-850);
`;

export const IssueDescription = styled.div`
  margin: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--color-clear-650);
`;

export const FooterSection = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px;
  border-top: 0.5px solid var(--color-border-clear-10-6-v2);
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
  font-weight: 500;
  font-size: 12px;
  line-height: 18px;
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
