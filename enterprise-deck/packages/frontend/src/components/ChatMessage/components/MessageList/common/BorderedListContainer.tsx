import styled from '@emotion/styled';

export const BorderLeftContainer = styled.div`
  border-left: 1px solid var(--color-border-clear-10-6-v2);
  padding-left: 11px;
  margin-left: 6px;
  margin-top: 8px;
`;

export const BorderedListContainer = styled(BorderLeftContainer)`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;
