import styled from '@emotion/styled';

export const Container = styled.div`
  position: relative;
  width: 100%;
  padding: var(--tool-row-block-padding, 4px) 0;
`;

export const TabsBar = styled.div`
  display: flex;
  gap: 4px;
  width: 100%;
  height: 28px;

  > span {
    flex: 1 1 0;
    min-width: 0;
  }
`;

export const TabItem = styled.div<{ isActive: boolean }>`
  flex: 1 1 0;
  min-width: 0;
  height: 28px;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 5px 8px;
  border-radius: 4px;
  cursor: pointer;
  border: 0.5px solid
    ${({ isActive }) =>
      isActive
        ? 'var(--color-black-clear-25-v2, rgba(0,0,0,0.25))'
        : 'var(--color-black-clear-10-v2, rgba(0,0,0,0.1))'};
  background: ${({ isActive }) =>
    isActive
      ? 'var(--color-background-deck-leftnewtask-v2, rgba(255,255,255,0.65))'
      : 'var(--color-background-deck-leftbutton-v2, rgba(0,0,0,0.04))'};
`;

export const TabName = styled.span<{ isActive: boolean }>`
  flex: 1 0 0;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  line-height: 16px;
  color: var(--color-clear-650);
  opacity: ${({ isActive }) => (isActive ? 1 : 0.65)};
`;

export const IconWrapper = styled.div`
  flex-shrink: 0;
  padding: 3px;
  display: flex;
  align-items: center;
`;

export const ContentInnerContainer = styled.div`
  padding: 8px;
  border-top: 0.5px solid var(--color-border-clear-10-6-v2);
  display: flex;
  flex-direction: column;
  gap: 4px;
`;
