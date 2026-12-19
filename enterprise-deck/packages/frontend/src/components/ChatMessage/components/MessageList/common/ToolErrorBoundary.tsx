import { Trans } from '@lingui/react/macro';
import { ShowIcon, WarnLineIcon } from '@verdent/design/icons';
import React, { ReactNode } from 'react';
import ErrorBoundary from '@/components/ErrorBoundary';

const SolidErrorFallback: React.FC = () => {
  return (
    <div style={{ paddingBlock: 'var(--tool-row-block-padding, 4px)' }}>
      <div className='flex items-center gap-1 text-[hsl(var(--heroui-default-400))]'>
        <WarnLineIcon size={13} className='flex-none' />
        <span className='text-[11px]'>
          <Trans>Tool Call Error</Trans>
        </span>
      </div>
    </div>
  );
};

const ReadToolErrorFallback: React.FC = () => {
  return (
    <div style={{ paddingBlock: 'var(--tool-row-block-padding, 4px)' }}>
      <div className='flex items-center gap-1 text-[hsl(var(--heroui-default-400))]'>
        <ShowIcon size={13} className='flex-none' />
        <span className='text-[11px]'>
          <Trans>Read Error</Trans>
        </span>
      </div>
    </div>
  );
};

interface ToolErrorBoundaryProps {
  children: ReactNode;
  toolName: string;
  isReadTool?: boolean;
}

export const ToolErrorBoundary: React.FC<ToolErrorBoundaryProps> = ({
  children,
  toolName,
  isReadTool,
}) => {
  const fallback = isReadTool ? <ReadToolErrorFallback /> : <SolidErrorFallback />;

  return (
    <ErrorBoundary scope={`tool_${toolName}`} fallback={fallback}>
      {children}
    </ErrorBoundary>
  );
};
