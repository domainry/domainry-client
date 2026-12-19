import { Trans } from '@lingui/react/macro';
import type { ChannelStatus } from '@verdent/shared';

import { ArrowRightIcon } from '../../generated/icons';
import { ChannelConnectionIcon } from './ChannelConnectionIcon';

export function ChannelFixBar({ status, onFix }: { status: ChannelStatus; onFix?: () => void }) {
  const label =
    status === 'disconnected' ? (
      <Trans>Channel disconnected.</Trans>
    ) : status === 'needs_attention' ? (
      <Trans>Channel needs attention.</Trans>
    ) : status === 'initial' ? (
      <Trans>Channel not connected.</Trans>
    ) : null;

  if (!label) {
    return null;
  }

  return (
    <div className='flex items-center gap-[6px] rounded-[6px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2 px-2 py-2'>
      <ChannelConnectionIcon
        status={status}
        className='w-4 h-4 shrink-0'
        colorClassName='text-status-error-error-v2'
      />
      <span className='min-w-0 flex-1 text-[12px] leading-[18px] text-black-clear-85-v2'>
        {label}
      </span>
      {onFix && (
        <button
          type='button'
          className='flex items-center gap-0.5 shrink-0 text-[12px] leading-[18px] text-black-clear-85-v2 cursor-pointer hover:opacity-80'
          onClick={onFix}
        >
          <Trans>Fix connection</Trans>
          <ArrowRightIcon size={14} className='text-black-clear-85-v2' />
        </button>
      )}
    </div>
  );
}
