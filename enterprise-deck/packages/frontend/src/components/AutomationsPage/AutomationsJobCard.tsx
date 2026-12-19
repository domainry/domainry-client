import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { DeleteIcon, EditPlanWindowIcon, TimeLineIcon } from '@verdent/design/icons';
import { cn, Tooltip } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import type React from 'react';
import { useCallback, useRef, useState } from 'react';
import { type AvatarColor, PresetAvatar } from '@/components/SettingsPage/PresetAvatar';
import type { AutomationManagerSessionOption, AutomationsModel } from './AutomationsModel';
import { canRun, formatSchedule, stripPromptDecorations, visibleStatus } from './automationFormat';
import type { AutomationJob } from './automationTypes';

export const AutomationsJobCard = observer(function AutomationsJobCard({
  model,
  job,
}: {
  model: AutomationsModel;
  job: AutomationJob;
}) {
  const status = visibleStatus(job);
  const managerSession = model.getManagerSession(job.group_id);
  return (
    <div
      role='button'
      tabIndex={0}
      className='group flex h-[90px] flex-col rounded-[12px] border-[0.5px] border-black/[0.08] bg-background-feed-AI-background-v2 px-[12px] pb-[12px] pt-[10px] text-left transition-[box-shadow,transform] duration-150 ease-out hover:shadow-[0px_4px_16px_0px_rgba(0,0,0,0.03)] dark:border-white/[0.06] motion-safe:hover:-translate-y-0.5'
      onClick={() => void model.openDetail(job.job_id)}
      onKeyDown={event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        void model.openDetail(job.job_id);
      }}
    >
      <div className='flex min-h-0 flex-1 flex-col gap-[12px]'>
        <div className='flex flex-col'>
          <div className='flex items-center gap-[10px]'>
            <span className='flex-1 truncate text-[12px] font-semibold leading-[18px] text-black-clear-85-v2'>{job.description}</span>
            {status && <StatusBadge status={status} />}
          </div>
          <p className='line-clamp-1 text-[12px] leading-[18px] text-black-clear-55-v2'>{stripPromptDecorations(job.prompt)}</p>
        </div>
        <div className='flex min-w-0 items-center gap-[4px]'>
          <Tag icon={<ManagerTagAvatar session={managerSession} />}>
            {model.getManagerName(job.group_id)}
          </Tag>
          <Tag icon={<TimeLineIcon size={11} className='shrink-0 text-black-clear-45-v2' />}>
            {formatSchedule(job.schedule_config, job.human_readable)}
          </Tag>
          <div className='ml-auto flex shrink-0 items-center justify-end gap-[6px]'>
            <div className='flex items-center gap-[6px] opacity-0 transition-opacity group-hover:opacity-100'>
              <IconAction label='Edit' onClick={event => { event.stopPropagation(); model.openEdit(job); }}>
                <EditPlanWindowIcon size={14} />
              </IconAction>
              <IconAction label='Delete' onClick={event => { event.stopPropagation(); model.deleteJobId = job.job_id; }}>
                <DeleteIcon size={14} />
              </IconAction>
            </div>
            {canRun(job) && (
              <button
                type='button'
                className='h-[20px] rounded-[3px] bg-black-clear-6-v2 px-[6px] text-[12px] font-semibold leading-[18px] text-black-clear-85-v2'
                onClick={event => { event.stopPropagation(); void model.run(job.job_id); }}
              >
                <Trans>Run</Trans>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});

function StatusBadge({ status }: { status: 'done' | 'failed' | 'miss' }) {
  useLingui();
  const label = status === 'done' ? t`Done` : status === 'failed' ? t`Failed` : t`Missed`;
  return (
    <span className='flex shrink-0 items-center gap-0'>
      <span className='flex size-[14px] items-center justify-center'>
        <span className={cn('size-[4px] rounded-full', status === 'done' ? 'bg-status-success-success-v2' : 'bg-status-error-error-v2')} />
      </span>
      <span className='text-[11px] leading-[16px] text-black-clear-55-v2'>{label}</span>
    </span>
  );
}

function ManagerTagAvatar({ session }: { session?: AutomationManagerSessionOption }) {
  if (session?.avatar === 'custom' && session.customAvatar) {
    return <img src={session.customAvatar} alt='avatar' className='size-[11px] shrink-0 rounded-full object-cover' />;
  }

  return <PresetAvatar avatar={(session?.avatar || 'green') as AvatarColor} size={11} className='shrink-0 rounded-full object-cover' />;
}

// Schedule labels are localized sentences whose length varies a lot per language (Turkish and
// Portuguese cron descriptions run ~70 chars), so the label stays truncated and only reveals the
// full text on hover instead of widening the card (VER-9341).
function Tag({ icon, children }: { icon?: React.ReactNode; children: React.ReactNode }) {
  const [showTooltip, setShowTooltip] = useState(false);
  const labelRef = useRef<HTMLSpanElement>(null);

  const handleOpenChange = useCallback((open: boolean) => {
    const label = labelRef.current;
    setShowTooltip(open && !!label && label.scrollWidth > label.clientWidth);
  }, []);

  return (
    <span className='flex h-[20px] min-w-0 max-w-full shrink items-center gap-[4px] rounded-[3px] border border-black-clear-6-v2 px-[4px] py-[1px]'>
      {icon}
      <Tooltip
        content={children}
        isOpen={showTooltip}
        onOpenChange={handleOpenChange}
        placement='top'
        classNames={{ base: 'pointer-events-none' }}
        triggerClassName='inline-flex min-w-0'
      >
        <span
          ref={labelRef}
          className='min-w-0 truncate whitespace-nowrap text-[11px] leading-[18px] text-black-clear-65-v2'
        >
          {children}
        </span>
      </Tooltip>
    </span>
  );
}

function IconAction({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: React.MouseEventHandler<HTMLButtonElement>;
  children: React.ReactNode;
}) {
  return (
    <button
      aria-label={label}
      type='button'
      className='flex size-[20px] items-center justify-center rounded text-black-clear-45-v2 hover:bg-black-clear-10-v2'
      onClick={onClick}
    >
      {children}
    </button>
  );
}
