import { Trans } from '@lingui/react/macro';
import { JumpArrowIcon } from '@verdent/design/icons';
import { cn } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useEffect, useRef } from 'react';
import { formatExecutionTime, getExecutionDisplay } from './automationFormat';
import type { AutomationExecutionRecord } from './automationTypes';
import type { AutomationsModel } from './AutomationsModel';

export const ExecutionHistoryList = observer(function ExecutionHistoryList({ model }: { model: AutomationsModel }) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    const sentinel = sentinelRef.current;
    if (!root || !sentinel || !model.executionHasMore) return;

    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) void model.loadMoreExecutions();
      },
      { root, rootMargin: '80px 0px', threshold: 0.1 },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [model, model.executionHasMore, model.executionCursor]);

  if (model.executionsLoading) {
    return <div className='min-h-0 flex-1 py-[18px] text-center text-[12px] text-black-clear-45-v2'><Trans>Loading execution history…</Trans></div>;
  }

  if (model.executions.length === 0) {
    return <div className='min-h-0 flex-1 py-[18px] text-center text-[12px] text-black-clear-45-v2'><Trans>No execution history yet</Trans></div>;
  }

  return (
    <div ref={rootRef} className='min-h-0 flex-1 overflow-y-auto pr-[2px]'>
      <div className='flex flex-col gap-[6px]'>
        {model.executions.map(record => (
          <ExecutionHistoryItem
            key={record.execution_id}
            model={model}
            record={record}
          />
        ))}
        {model.executionHasMore && <div ref={sentinelRef} className='h-[1px]' />}
        {model.executionsLoadingMore && (
          <div className='py-[10px] text-center text-[12px] text-black-clear-45-v2'><Trans>Loading more…</Trans></div>
        )}
        {!model.executionHasMore && model.executions.length >= 50 && (
          <div className='py-[10px] text-center text-[12px] text-black-clear-35-v2'><Trans>All history loaded</Trans></div>
        )}
      </div>
    </div>
  );
});

function ExecutionHistoryItem({ model, record }: { model: AutomationsModel; record: AutomationExecutionRecord }) {
  const display = getExecutionDisplay(record, model.selectedJob);
  const content = (
    <>
      <span className='flex items-center gap-[8px]'>
        <span className='flex size-[14px] items-center justify-center'>
          <span className={cn('size-[4px] rounded-full', display.dotClass)} />
        </span>
        <span className='text-[12px] leading-[18px] text-black-clear-45-v2'>
          {formatExecutionTime(record.slot_at)}
        </span>
      </span>
      <span className='line-clamp-1 pl-[22px] pr-[40px] text-[12px] leading-[18px] text-black-clear-85-v2'>
        {display.text}
      </span>
      {display.canOpen && (
        <span className='absolute right-[10px] top-1/2 hidden size-[20px] -translate-y-1/2 items-center justify-center rounded-[4px] text-black-clear-45-v2 group-hover:flex'>
          <JumpArrowIcon size={14} />
        </span>
      )}
    </>
  );

  if (!display.canOpen) {
    return (
      <div className='relative flex h-[52px] flex-col justify-center gap-[4px] rounded-[6px] py-[6px] text-left'>
        {content}
      </div>
    );
  }

  return (
    <button
      type='button'
      className='group relative flex h-[52px] flex-col justify-center gap-[4px] rounded-[6px] py-[6px] text-left hover:bg-black-clear-4-v2'
      onClick={() => model.openExecutionSession(record)}
    >
      {content}
    </button>
  );
}
