import { Trans } from '@lingui/react/macro';
import { useLingui } from '@lingui/react';
import { cn } from '@verdent/design';
import { IncreaseIcon } from '@verdent/design/icons';
import { Button } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { type ReactNode, useState } from 'react';
import { MainRouteHeader } from '../common/MainRouteHeader';
import { AutomationsJobCard } from './AutomationsJobCard';
import type { AutomationsModel } from './AutomationsModel';
import type { AutomationTemplate } from './automationTypes';
import { getAutomationTemplates } from './templates';

type AutomationTab = 'tasklist' | 'template';

export const AutomationsJobList = observer(function AutomationsJobList({ model }: { model: AutomationsModel }) {
  const { i18n } = useLingui();
  const automationTemplates = getAutomationTemplates(i18n);
  const hasJobs = model.jobs.length > 0;
  const [activeTab, setActiveTab] = useState<AutomationTab>('tasklist');
  const visibleTab = hasJobs ? activeTab : 'template';
  const showLoading = model.loading && model.jobs.length === 0;

  return (
    <div className='mx-auto flex w-full max-w-[752px] flex-1 flex-col gap-3 overflow-hidden px-3 pt-2'>
      <MainRouteHeader
        title={<Trans>Scheduled Task</Trans>}
        description={
          <Trans>Automate the boring work of building and growing products. (Click Create, or type /schedule in any task.)</Trans>
        }
      />
      <div className='flex shrink-0 items-center justify-between'>
        {hasJobs && (
          <div className='flex items-center gap-[4px]'>
            <AutomationTabButton isActive={visibleTab === 'tasklist'} onClick={() => setActiveTab('tasklist')}>
              <Trans>Scheduled tasks</Trans>
            </AutomationTabButton>
            <AutomationTabButton isActive={visibleTab === 'template'} onClick={() => setActiveTab('template')}>
              <Trans>Templates</Trans>
            </AutomationTabButton>
          </div>
        )}
        {!hasJobs && <div />}
        <Button
          variant='primary'
          size='md'
          onPress={() => model.openCreate()}
          startContent={<IncreaseIcon />}
        >
          <Trans>Create</Trans>
        </Button>
      </div>
      <div className='-mt-1 min-h-0 flex-1 overflow-y-auto pb-6 pt-1'>
        {showLoading ? (
          <div className='grid grid-cols-2 gap-[8px]'>
            {Array.from({ length: 4 }).map((_, index) => (
              <AutomationCardSkeleton key={index} />
            ))}
          </div>
        ) : visibleTab === 'tasklist' ? (
          <div className='grid grid-cols-2 gap-[8px]'>
            {model.jobs.map(job => (
              <AutomationsJobCard key={job.job_id} model={model} job={job} />
            ))}
          </div>
        ) : (
          <div className='grid grid-cols-2 gap-[8px]'>
            {automationTemplates.map(template => (
              <TemplateCard key={template.id} template={template} onUse={() => model.openCreate(template)} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
});

function AutomationCardSkeleton() {
  return (
    <div className='flex h-[90px] flex-col rounded-[12px] border-[0.5px] border-black/[0.08] bg-black-clear-4-v2 px-[12px] pb-[12px] pt-[10px] dark:border-white/[0.06]'>
      <div className='flex min-h-0 flex-1 flex-col gap-[12px]'>
        <div className='flex flex-col gap-[6px]'>
          <div className='h-[14px] w-1/2 rounded bg-black-clear-6-v2' />
          <div className='h-[12px] w-3/4 rounded bg-black-clear-6-v2' />
        </div>
        <div className='h-[20px] w-[96px] rounded-[3px] bg-black-clear-6-v2' />
      </div>
    </div>
  );
}

function AutomationTabButton({
  isActive,
  onClick,
  children,
}: {
  isActive: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type='button'
      className={cn(
        'rounded-[24px] border-[0.5px] border-border-clear-15-10-v2 px-[12px] py-[4px] text-[12px] font-semibold leading-[16px]',
        isActive
          ? 'bg-button-solid-main-v2 text-white-clear-100-v2'
          : 'bg-background-deck-nav-background-tab-v2 text-black-clear-85-v2',
      )}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function TemplateCard({ template, onUse }: { template: AutomationTemplate; onUse: () => void }) {
  return (
    <button
      type='button'
      className='group flex h-[94px] flex-col rounded-[12px] border-[0.5px] border-black/[0.08] bg-background-feed-AI-background-v2 p-[12px] text-left transition-[box-shadow,transform] duration-150 ease-out hover:shadow-[0px_4px_16px_0px_rgba(0,0,0,0.03)] dark:border-white/[0.06] motion-safe:hover:-translate-y-0.5'
      onClick={onUse}
    >
      <div className='flex min-h-0 flex-1 flex-col gap-[12px]'>
        <div className='flex flex-col'>
          <div className='truncate text-[14px] font-semibold leading-[20px] text-black-clear-85-v2'>{template.title}</div>
          <div className='line-clamp-1 text-[12px] leading-[18px] text-black-clear-55-v2'>{template.description}</div>
        </div>
        <div className='flex items-center'>
          <span className='flex h-[20px] items-center rounded-[3px] bg-black-clear-6-v2 px-[6px] py-[1px] text-[12px] font-semibold leading-[18px] text-black-clear-85-v2'>
            <Trans>Use template</Trans>
          </span>
        </div>
      </div>
    </button>
  );
}
