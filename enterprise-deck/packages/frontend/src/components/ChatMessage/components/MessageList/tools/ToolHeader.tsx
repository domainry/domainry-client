import { Chip } from '@verdent/design';
import { Trans } from '@lingui/react/macro';
import type { ToolInput, ToolUseName } from '@verdent/shared';
import React from 'react';
import { getSimplifiedToolActionText } from '../../../../../utils/tools';
import { ToolIcon } from '../../../../ToolIcon/ToolIcon';

interface ToolHeaderProps {
  toolName: ToolUseName;
  toolInput?: ToolInput<ToolUseName> | null;
  isError?: boolean;
}

export const ToolHeader: React.FC<ToolHeaderProps> = ({ toolName, toolInput, isError }) => {
  return (
    <div className='flex items-center gap-2 px-2 py-1 bg-default-50'>
      <span className='text-default-500'>
        <ToolIcon toolName={toolName} />
      </span>
      <span className='text-xs font-medium text-clear-800 flex-1'>
        {getSimplifiedToolActionText(toolName, toolInput as Record<string, unknown> | undefined)}
      </span>
      {isError && (
        <Chip size='sm' color='danger' variant='flat' className='h-4'>
          <span className='text-[10px]'>
            <Trans>Error</Trans>
          </span>
        </Chip>
      )}
    </div>
  );
};
