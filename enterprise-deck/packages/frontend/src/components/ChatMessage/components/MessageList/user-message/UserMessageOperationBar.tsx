import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { RollbackLineIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';

import { useChatMessageContext } from '@/components/ChatMessage/hooks/useChatMessageContext';
import { CopyButton } from '@/components/CopyButton';
import { IconButton } from '@verdent/design/v2';

import { MessageTimestamp } from './MessageTimestamp';

interface UserMessageOperationBarProps {
  checkpointId?: string | null;
  showRollback?: boolean;
  onRollbackClick?: () => void;
  onCopy?: () => void;
  timestamp?: number;
}

export const UserMessageOperationBar = observer(
  ({
    checkpointId,
    showRollback,
    onRollbackClick,
    onCopy,
    timestamp,
  }: UserMessageOperationBarProps) => {
    useLingui();
    const { managerMode } = useChatMessageContext();

    const rollbackButton = () => {
      const shouldShowRollback = showRollback ?? !!checkpointId;
      if (!shouldShowRollback || !onRollbackClick) return null;

      return (
        <IconButton
          tooltip={
            managerMode ? t`Rollback chat to this point` : t`Rollback code and chat to this point`
          }
          onPress={onRollbackClick}
          icon={<RollbackLineIcon />}
          size='sm'
          className='!rounded-[6px] !text-black-clear-45-v2'
        />
      );
    };

    return (
      <div className='mt-1.5 flex h-5 items-center justify-end gap-0.5'>
        {timestamp != null && (
          <MessageTimestamp
            timestamp={timestamp}
            className='mr-auto opacity-0 transition-opacity duration-150 group-hover:opacity-100 motion-reduce:transition-none'
          />
        )}
        <div className='flex h-5 items-center opacity-0 transition-opacity duration-150 group-hover:opacity-100 motion-reduce:transition-none'>
          <CopyButton
            size='sm'
            className='!rounded-[6px] !text-black-clear-45-v2'
            onCopy={onCopy}
          />
        </div>
        {rollbackButton()}
      </div>
    );
  },
);
