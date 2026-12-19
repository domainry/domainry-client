import { useLingui } from '@lingui/react';
import styled from '@emotion/styled';
import React from 'react';

import { t } from '@lingui/core/macro';
import { Tooltip } from '@verdent/design';

const Dot = styled.div<{ status: 'success' | 'error' }>`
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;

  &::after {
    content: '';
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background-color: ${props =>
      props.status === 'success' ? 'rgb(34, 197, 94)' : 'rgb(239, 68, 68)'};

    @media (prefers-color-scheme: dark) {
      background-color: ${props =>
        props.status === 'success' ? 'rgb(74, 222, 128)' : 'rgb(248, 113, 113)'};
    }
  }
`;

interface StatusIndicatorProps {
  isError?: boolean;
  successText?: string;
  errorText?: string;
}

export const StatusIndicator: React.FC<StatusIndicatorProps> = ({
  isError = false,
  successText,
  errorText,
}) => {
  useLingui();
  const defaultSuccessText = t`Completed`;
  const defaultErrorText = t`Failed`;
  return (
    <Tooltip
      content={isError ? (errorText ?? defaultErrorText) : (successText ?? defaultSuccessText)}
      placement='bottom'
    >
      <Dot status={isError ? 'error' : 'success'} />
    </Tooltip>
  );
};
