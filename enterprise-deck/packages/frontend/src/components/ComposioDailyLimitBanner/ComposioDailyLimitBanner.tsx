import { Trans } from '@lingui/react/macro';
import { WarnLineIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import { appController } from '@/models/AppController';
import {
  composioDailyLimitBannerController,
  type ComposioDailyLimitTurn,
} from './ComposioDailyLimitBannerController';

export {
  ComposioDailyLimitBannerController,
  findComposioDailyLimitToolCallId,
} from './ComposioDailyLimitBannerController';

interface ComposioDailyLimitBannerProps {
  sessionId: string;
  turn?: ComposioDailyLimitTurn;
}

export const ComposioDailyLimitBanner = observer(function ComposioDailyLimitBanner({
  sessionId,
  turn,
}: ComposioDailyLimitBannerProps) {
  const occurrenceId = composioDailyLimitBannerController.getVisibleOccurrenceId(
    sessionId,
    turn,
    false,
  );

  if (!occurrenceId) return null;

  return (
    <div
      data-testid='composio-daily-limit-banner'
      aria-live='polite'
      className='mb-[6px] flex min-w-0 flex-wrap items-center gap-x-4 gap-y-3 rounded-[12px] border-[0.5px] border-border-clear-10-6-v2 bg-background-deck-overlay-modal-v2 px-4 py-3 shadow-[0_2px_6px_rgba(13,13,13,0.06)]'
    >
      <div className='flex min-w-[220px] flex-1 items-start gap-3'>
        <WarnLineIcon className='mt-[2px] h-5 w-5 shrink-0 text-black-clear-85-v2' />
        <div className='min-w-0'>
          <p className='text-[14px] font-semibold leading-5 text-black-clear-85-v2'>
            <Trans>Connector Limit Reached</Trans>
          </p>
          <p className='mt-1 text-[13px] leading-5 text-black-clear-65-v2'>
            <Trans>Connector usage has reached the daily limit of 1k.</Trans>
          </p>
        </div>
      </div>
      <div className='ml-auto flex shrink-0 items-center gap-2'>


      </div>
    </div>
  );
});
