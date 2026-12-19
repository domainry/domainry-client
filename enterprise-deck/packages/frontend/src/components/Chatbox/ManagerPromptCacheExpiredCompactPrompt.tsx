import { t } from '@lingui/core/macro';
import { Button } from '@verdent/design/v2';
import { ClockIcon } from 'lucide-react';

interface ManagerPromptCacheExpiredCompactPromptProps {
  idleMs: number;
  isCompacting: boolean;
  onCompactThenSend: () => void;
  onSendWithoutCompacting: () => void;
}

function formatDuration(ms: number): string {
  const minutes = Math.max(1, Math.floor(ms / 60_000));
  if (minutes < 60) {
    return minutes === 1 ? t`1 min` : t`${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  return hours === 1 ? t`1 hour` : t`${hours} hours`;
}

export function ManagerPromptCacheExpiredCompactPrompt({
  idleMs,
  isCompacting,
  onCompactThenSend,
  onSendWithoutCompacting,
}: ManagerPromptCacheExpiredCompactPromptProps) {
  return (
    <div className='rounded-[12px] border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 px-3 py-2 text-black-clear-85-v2 backdrop-blur-[15px]'>
      <div className='flex flex-wrap items-center gap-3'>
        <div className='min-w-[360px] flex-1'>
          <div className='flex items-center gap-1 text-[11px] leading-[16px] text-black-clear-45-v2'>
            <ClockIcon className='h-3 w-3 shrink-0' />
            <span>{t`Inactive for ${formatDuration(idleMs)}.`}</span>
          </div>
          <div className='mt-1 text-[13px] leading-[18px] text-black-clear-85-v2'>
            {t`Full history uses more credits. Resume from a summary instead.`}
          </div>
        </div>
        <div className='ml-auto flex shrink-0 items-center justify-end gap-1.5'>
          <Button
            size='sm'
            variant='secondary'
            isDisabled={isCompacting}
            onPress={onSendWithoutCompacting}
          >
            {t`Full history`}
          </Button>
          <Button
            size='sm'
            variant='primary'
            isLoading={isCompacting}
            isDisabled={isCompacting}
            onPress={onCompactThenSend}
          >
            {isCompacting ? t`Resuming…` : t`Summary`}
          </Button>
        </div>
      </div>
    </div>
  );
}
