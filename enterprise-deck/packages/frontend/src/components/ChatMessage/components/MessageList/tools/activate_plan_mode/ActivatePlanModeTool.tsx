import styled from '@emotion/styled';
import { Trans } from '@lingui/react/macro';
import React from 'react';

import { DocumentIcon, ExitIcon } from '@verdent/design/icons';
import { ToolWrapperProps } from '../../hooks/helpers';

const Container = styled.div`
  width: 100%;
  background-color: transparent;
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  color: var(--color-black-clear-45-v2);
  user-select: none;
`;

// Shared marker component used for both `activate_plan_mode` and `exit_plan_mode`
// tool calls. Visual layout is intentionally identical; only the icon and the
// status copy differ based on the tool name.
const ActivatePlanModeTool: React.FC<ToolWrapperProps> = React.memo(({ tool }) => {
  const isExit = tool.toolName === 'exit_plan_mode';

  return (
    <Container style={{ paddingBlock: 'var(--tool-row-block-padding, 4px)' }}>
      <Header>
        {isExit ? (
          <ExitIcon size={14} className='flex-none' />
        ) : (
          <DocumentIcon size={14} className='flex-none' />
        )}
        <span className='ml-1 text-[14px] leading-[20px]'>
          {isExit ? (
            <Trans>Verdent has exited Plan Mode and will continue executing your task.</Trans>
          ) : (
            <Trans>Verdent has switched to Plan Mode to better complete your task.</Trans>
          )}
        </span>
      </Header>
    </Container>
  );
});

export default ActivatePlanModeTool;
