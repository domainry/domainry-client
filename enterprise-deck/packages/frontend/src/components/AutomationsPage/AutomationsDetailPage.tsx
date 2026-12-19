import { Trans } from '@lingui/react/macro';
import { BackIcon } from '@verdent/design/icons';
import { cn } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { formatSchedule, stripPromptDecorations } from './automationFormat';
import type { AutomationsModel } from './AutomationsModel';
import { ExecutionHistoryList } from './ExecutionHistoryList';

export const AutomationsDetailPage = observer(function AutomationsDetailPage({ model }: { model: AutomationsModel }) {
  const job = model.selectedJob;
  if (!job) return <div className='mx-auto w-full max-w-[752px] px-3 pt-2 text-black-clear-55-v2'>Loading…</div>;

  const taskDescription = stripPromptDecorations(job.prompt);

  return (
    <div className='h-full min-h-0 w-full overflow-hidden'>
      <div className='mx-auto flex h-full min-h-0 w-full max-w-[752px] flex-col gap-[16px] px-3 pb-6 pt-2'>
        <AutomationDetailHeader title={job.description} onBack={() => model.backToList()} />

        <section className='flex shrink-0 flex-col gap-[10px]'>
          <div className='flex min-h-0 flex-col gap-[12px] rounded-[6px] bg-black-clear-4-v2 p-[12px]'>
            <div className='flex flex-col gap-[4px]'>
              <span className='text-[12px] leading-[18px] text-black-clear-45-v2'><Trans>Repeats</Trans>:</span>
              <span className='text-[12px] leading-[18px] text-black-clear-85-v2'>{formatSchedule(job.schedule_config, job.human_readable)}</span>
            </div>
            <div className='flex min-h-0 flex-col gap-[4px]'>
              <span className='text-[12px] leading-[18px] text-black-clear-45-v2'><Trans>Manager</Trans>:</span>
              <span className='text-[12px] leading-[18px] text-black-clear-85-v2'>{model.getManagerName(job.group_id)}</span>
            </div>
            <div className='flex min-h-0 flex-col gap-[4px]'>
              <span className='text-[12px] leading-[18px] text-black-clear-45-v2'><Trans>Task description</Trans>:</span>
              <ExpandableTaskDescription text={taskDescription} />
            </div>
          </div>
        </section>

        <section className='flex min-h-0 flex-1 flex-col gap-[12px]'>
          <h2 className='shrink-0 text-[12px] font-semibold leading-[18px] text-black-clear-85-v2'><Trans>History</Trans></h2>
          <ExecutionHistoryList model={model} />
        </section>
      </div>
    </div>
  );
});

function AutomationDetailHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className='flex h-[28px] shrink-0 items-center gap-[10px]'>
      <button
        type='button'
        aria-label='Back to automations'
        className='flex size-[20px] shrink-0 items-center justify-center rounded-[6px] bg-black-clear-10-v2 text-black-clear-85-v2 hover:bg-black-clear-15-v2'
        onClick={onBack}
      >
        <BackIcon size={16} />
      </button>
      <h1 className='min-w-0 flex-1 truncate text-[18px] font-medium leading-[28px] text-black-clear-85-v2'>{title}</h1>
    </div>
  );
}

function ExpandableTaskDescription({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const canToggle = text.length > 220 || text.split('\n').length > 4;

  return (
    <div className='flex min-h-0 flex-col gap-[6px]'>
      <div
        className={cn(
          'whitespace-pre-wrap break-words text-[13px] leading-[20px] text-black-clear-85-v2',
          expanded ? 'max-h-[220px] overflow-y-auto pr-[4px]' : 'max-h-[80px] overflow-hidden',
        )}
      >
        {text}
      </div>
      {canToggle && (
        <button
          type='button'
          className='w-fit text-[11px] leading-[16px] text-black-clear-45-v2 hover:text-black-clear-65-v2'
          onClick={() => setExpanded(value => !value)}
        >
          {expanded ? <Trans>Show less</Trans> : <Trans>Show more</Trans>}
        </button>
      )}
    </div>
  );
}
