import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { DiffIcon, EditPencilIcon } from '@verdent/design/icons';
import { cn, IconButton } from '@verdent/design/v2';
import type { ReactElement } from 'react';
import { LeftEllipsis } from '@/components/LeftEllipsis';
import ShinyText from '@/components/ShinyText';

import { StatusIndicator } from '../../common';
import { DiffCount, type DiffResult } from './DiffCount';

export type FileActivityOperation = 'create' | 'delete' | 'edit';
export type FileActivityStatus = 'completed' | 'error' | 'running';

interface FileActivityRowProps {
  diff?: DiffResult;
  displayName: string;
  filePath: string;
  onOpen?: () => void;
  onReveal?: () => void;
  operation: FileActivityOperation;
  revealIcon?: ReactElement;
  revealLabel?: string;
  status: FileActivityStatus;
}

function getFileActivityLabel(
  operation: FileActivityOperation,
  status: FileActivityStatus,
): string {
  if (status === 'running') {
    if (operation === 'create') return t`Creating`;
    if (operation === 'delete') return t`Deleting`;
    return t`Editing`;
  }

  if (status === 'error') {
    if (operation === 'create') return t`Failed to create`;
    if (operation === 'delete') return t`Failed to delete`;
    return t`Failed to edit`;
  }

  if (operation === 'create') return t`Created`;
  if (operation === 'delete') return t`Deleted`;
  return t`Edited`;
}

export function FileActivityRow({
  diff,
  displayName,
  filePath,
  onOpen,
  onReveal,
  operation,
  revealIcon,
  revealLabel,
  status,
}: FileActivityRowProps) {
  useLingui();
  const handleReveal = (event: { stopPropagation: () => void }) => {
    event.stopPropagation();
    onReveal?.();
  };
  if (!displayName) {
    if (status !== 'running') return null;
    return (
      <div style={{ paddingBlock: 'var(--tool-row-block-padding, 4px)' }}>
        <div className='relative flex min-h-5 min-w-0 items-center gap-1 text-[14px] leading-5 text-black-clear-45-v2'>
          <EditPencilIcon
            size={14}
            className='pointer-events-none relative shrink-0 text-black-clear-45-v2'
          />
          <ShinyText className='relative min-w-0 truncate' pixelsPerSecond={140}>
            {t`Editing Files`}
          </ShinyText>
        </div>
      </div>
    );
  }

  const activityLabel = getFileActivityLabel(operation, status);
  const activityText = (
    <>
      <span className='pointer-events-none relative shrink-0'>{activityLabel}</span>
      <LeftEllipsis
        className='pointer-events-auto relative z-10 min-w-0 text-black-clear-45-v2 underline decoration-[0.5px] underline-offset-2 transition-colors hover:text-black-clear-65-v2'
        tooltip={
          <span className='flex flex-col gap-0.5'>
            <span>{filePath}</span>
            {onOpen ? (
              <span className='text-[11px] opacity-60'>
                <Trans>Click to view Diff</Trans>
              </span>
            ) : null}
          </span>
        }
        alwaysShowTooltip
        onClick={onOpen}
      >
        {displayName}
      </LeftEllipsis>
    </>
  );

  return (
    <div style={{ paddingBlock: 'var(--tool-row-block-padding, 4px)' }}>
      <div
        className={cn(
          'group/file-activity relative flex min-h-5 min-w-0 items-center gap-1 text-[14px] leading-5 text-black-clear-45-v2',
          onOpen && 'cursor-pointer',
        )}
      >
        {onOpen ? (
          <button
            type='button'
            aria-label={t`View Diff for ${displayName}`}
            className='absolute inset-0 cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-border-clear-10-6-v2'
            onClick={onOpen}
          />
        ) : null}
        <EditPencilIcon
          size={14}
          className='pointer-events-none relative shrink-0 text-black-clear-45-v2'
        />
        {status === 'running' ? (
          <ShinyText className='relative min-w-0 truncate' pixelsPerSecond={140}>
            {[activityLabel, displayName].filter(Boolean).join(' ')}
          </ShinyText>
        ) : (
          activityText
        )}
        <span className='pointer-events-none relative z-10 ml-0.5 flex shrink-0 items-center gap-0.5'>
          {status !== 'error' && diff ? (
            <span className='-mr-1 flex'>
              <DiffCount diff={diff} animate={status === 'running'} />
            </span>
          ) : null}
          {status === 'error' ? (
            <span className='pointer-events-auto -mx-1.5 flex'>
              <StatusIndicator isError />
            </span>
          ) : null}
          {onReveal ? (
            <IconButton
              className='pointer-events-auto -my-0.5 shrink-0 !text-black-clear-45-v2 data-[hover=true]:!text-black-clear-65-v2'
              tooltip={revealLabel}
              icon={revealIcon ?? <DiffIcon />}
              size={24}
              onClick={handleReveal}
            />
          ) : null}
        </span>
      </div>
    </div>
  );
}
