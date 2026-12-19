import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { WarnLineIcon } from '@verdent/design/icons';
import { Button } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';

import { appController } from '../../../../models/AppController';
import { getDefaultSelection } from '../../../../utils/modelSelectionStorage';
import { useChatMessageContext } from '../../hooks/useChatMessageContext';

interface ByokApiErrorCardProps {
  error: string;
  onRetry?: () => void;
}

export const ByokApiErrorCard = observer(({ error: _error, onRetry }: ByokApiErrorCardProps) => {
  useLingui();
  const { session } = useChatMessageContext();

  const errorContent = {
    title: t`API Configuration Error`,
    description: t`We're unable to connect using your API configuration. Please verify it and try again.`,
    primaryAction: {
      text: t`Use default model`,
      onClick: () => {
        // 恢复到默认的 balance 预设，同时把 MobX 状态切过去，UI 立即反映
        const defaultSelection = getDefaultSelection();
        session.chatboxData.setSelection(defaultSelection, true);
        onRetry?.();
      },
    },
    secondaryAction: {
      text: t`Go to Settings`,
      onClick: () => appController.openSettings({ target: 'models' }),
    },
  };

  const { title, description, primaryAction, secondaryAction } = errorContent;

  return (
    <div className='w-full select-none rounded-[12px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2 p-3'>
      <div className='flex flex-wrap items-center gap-3'>
        <div className='flex min-w-0 flex-[1_1_360px] flex-col gap-[2px]'>
          <div className='flex w-full items-center gap-1.5'>
            <WarnLineIcon className='h-4 w-4 shrink-0 text-black-clear-65-v2' />
            <h3 className='min-w-0 flex-1 text-[14px] font-medium leading-5 text-black-clear-85-v2'>
              {title}
            </h3>
          </div>
          <div className='flex w-full items-center pl-[22px]'>
            <p className='min-w-0 flex-1 text-[12px] leading-[18px] text-black-clear-45-v2'>
              {description}
            </p>
          </div>
        </div>

        <div className='ml-auto flex max-w-full flex-wrap items-center justify-end gap-1.5'>
          <Button
            size={28}
            variant='outline'
            className='!font-normal [&_*]:!font-normal'
            onClick={secondaryAction.onClick}
          >
            {secondaryAction.text}
          </Button>

          <Button
            size={28}
            variant='primary'
            className='!font-normal [&_*]:!font-normal'
            onClick={primaryAction.onClick}
          >
            {primaryAction.text}
          </Button>
        </div>
      </div>
    </div>
  );
});
