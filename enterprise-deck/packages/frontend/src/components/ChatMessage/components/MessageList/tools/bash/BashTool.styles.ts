import styled from '@emotion/styled';
import { SolidToolWrapper } from '../../common/SolidToolWrapper';

export const Container = styled.div`
  position: relative;
  padding: var(--tool-row-block-padding, 4px) 0;
  overflow: hidden;
`;

export const InnerContainer = styled(SolidToolWrapper)`
  position: relative;
  border-radius: 12px;
`;

export const Header = styled.div<{ $isSingleLine: boolean }>`
  min-height: 44px;
  padding: 8px 12px;
  display: flex;
  align-items: ${props => (props.$isSingleLine ? 'center' : 'flex-start')};
`;

export const IconSection = styled.div<{ $isSingleLine: boolean }>`
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  margin-top: ${props => (props.$isSingleLine ? '0' : '4px')};
  margin-right: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-black-clear-65-v2);
  user-select: none;
`;

export const TerminalContent = styled.div`
  flex: 1 1 auto;
  min-width: 0;
  font-family: 'JetBrains Mono', 'SF Mono', 'Menlo', 'Monaco', 'Courier New', monospace;
  font-weight: 400;
  font-size: 13px;
  line-height: 20px;
  white-space: pre-wrap;
  word-wrap: break-word;
  overflow-wrap: anywhere;
  color: var(--color-black-clear-85-v2);
  overflow: hidden;
`;

export const Token = styled.span<{ tokenType: string }>`
  ${props => {
    switch (props.tokenType) {
      case 'command':
        return `
          color: rgb(59, 130, 246);
          @media (prefers-color-scheme: dark) {
            color: rgb(96, 165, 250);
          }
        `;
      case 'option':
        return `
          color: rgb(16, 185, 129);
          @media (prefers-color-scheme: dark) {
            color: rgb(52, 211, 153);
          }
        `;
      case 'variable':
        return `
          color: rgb(245, 158, 11);
          @media (prefers-color-scheme: dark) {
            color: rgb(251, 191, 36);
          }
        `;
      case 'operator':
        return `
          color: rgb(239, 68, 68);
          @media (prefers-color-scheme: dark) {
            color: rgb(248, 113, 113);
          }
        `;
      default:
        return `
          color: var(--color-clear-800);
        `;
    }
  }}
`;

export const SummaryRow = styled.span`
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 5px;
  overflow: hidden;
`;

export const SummaryLabel = styled.span`
  flex: 0 0 auto;
  font-size: 14px;
  line-height: 20px;
  color: var(--color-clear-450);
  white-space: nowrap;
`;

export const SummaryFileLink = styled.span<{ $clickable: boolean }>`
  min-width: 0;
  flex: 1 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  text-decoration: underline;
  text-decoration-thickness: 0.5px;
  text-underline-offset: 2px;
  cursor: ${props => (props.$clickable ? 'pointer' : 'default')};
`;

export const StatusSection = styled.div<{ $isSingleLine: boolean }>`
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  align-self: ${props => (props.$isSingleLine ? 'center' : 'flex-start')};
  justify-content: flex-end;
  gap: 4px;
  user-select: none;
`;

export const ResultWrapper = styled.div<{ needsFold?: boolean; isExpanded?: boolean }>`
  position: relative;
  padding: 12px;
  padding-bottom: 24px;
  border-top: 0.5px solid var(--color-border-clear-10-6-v2);
`;

export const TerminalResult = styled.div<{ isExpanded?: boolean }>`
  position: relative;
  max-height: ${props => (props.isExpanded ? '166px' : '54px')};
  overflow: auto;
`;

export const ResultText = styled.pre`
  white-space: pre;
  font-weight: 400;
  font-size: 13px;
  line-height: 20px;
  color: var(--color-black-clear-85-v2);
  font-family: 'JetBrains Mono', 'SF Mono', 'Menlo', 'Monaco', 'Courier New', monospace;
`;

export const FoldWrapper = styled.div`
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: transparent;
  color: var(--color-clear-600);
  cursor: pointer;
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  border-top: 0.5px solid var(--color-border-clear-10-6-v2);
  font-size: 12px;
  transition: all 0.2s ease;
  z-index: 1;

  &:hover {
    background-color: var(--color-black-clear-6-v2);
    color: var(--color-clear-800);
  }
`;

export const FoldText = styled.span`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  font-size: 12px;
  line-height: 16px;
`;

export const FoldIcon = styled.span<{ isExpanded?: boolean }>`
  transition: transform 0.3s ease;
  display: flex;
  align-items: center;

  ${props => props.isExpanded && 'transform: rotate(180deg);'}
`;
