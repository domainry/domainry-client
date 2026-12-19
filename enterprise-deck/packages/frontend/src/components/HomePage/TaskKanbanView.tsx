import { ManagerTaskCard } from '@/components/ManagerTaskCard';
import type { ManagerTask } from '@/models/managerTaskUtils';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import {
  TaskIcon,
  TerminalCompleteFillingIcon,
  TerminalFailureFillingIcon,
  TimeIcon,
} from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import { appController } from '../../models/AppController';

type KanbanColumn = 'in_progress' | 'completed' | 'error';

interface StatusColumnConfig {
  column: KanbanColumn;
  label: string;
  HeaderIcon: React.FC<{ size?: number | string; className?: string }>;
  headerIconClass: string;
}

const STATUS_COLUMNS: StatusColumnConfig[] = [
  {
    column: 'in_progress',
    label: 'In progress',
    HeaderIcon: TimeIcon,
    headerIconClass: 'text-status-info-info-v2',
  },
  {
    column: 'completed',
    label: 'Done',
    HeaderIcon: TerminalCompleteFillingIcon,
    headerIconClass: 'text-status-success-success-v2',
  },
  {
    column: 'error',
    label: 'Failed',
    HeaderIcon: TerminalFailureFillingIcon,
    headerIconClass: 'text-status-error-error-v2',
  },
];

interface ColumnBatch {
  tasks: ManagerTask[];
}

function groupBatchesByColumn(
  batches: { tasks: ManagerTask[] }[],
): Record<KanbanColumn, ColumnBatch[]> {
  const groups: Record<KanbanColumn, ColumnBatch[]> = {
    in_progress: [],
    completed: [],
    error: [],
  };
  for (const batch of batches) {
    const inProgress = batch.tasks.filter(t => t.status === 'pending' || t.status === 'running');
    const completed = batch.tasks.filter(t => t.status === 'completed');
    const error = batch.tasks.filter(t => t.status === 'error');
    if (inProgress.length > 0) groups.in_progress.push({ tasks: inProgress });
    if (completed.length > 0) groups.completed.push({ tasks: completed });
    if (error.length > 0) groups.error.push({ tasks: error });
  }
  return groups;
}

function columnTaskCount(batches: ColumnBatch[]): number {
  return batches.reduce((sum, b) => sum + b.tasks.length, 0);
}

export const TaskKanbanView = observer(function TaskKanbanView() {
  useLingui();
  const allBatches = appController.managerTaskBatches;
  const allTasks = allBatches.flatMap(b => b.tasks);

  if (allTasks.length === 0) {
    return (
      <div className='h-full flex items-center justify-center'>
        <div className='flex flex-col items-center gap-2'>
          <TaskIcon size={32} className='text-black-clear-25-v2' />
          <span className='text-[13px] text-black-clear-45-v2'>
            <Trans>No tasks</Trans>
          </span>
          <span className='text-[12px] text-black-clear-25-v2 text-center max-w-[220px]'>
            <Trans>Create a task from a project to see it here.</Trans>
          </span>
        </div>
      </div>
    );
  }

  const grouped = groupBatchesByColumn(allBatches);
  const activeColumns = STATUS_COLUMNS.filter(c => grouped[c.column].length > 0);

  return (
    <div className='h-full overflow-x-auto'>
      <div className='flex gap-4 h-full min-w-min'>
        {activeColumns.map(column => (
          <TaskStatusColumn key={column.column} config={column} batches={grouped[column.column]} />
        ))}
      </div>
    </div>
  );
});

function TaskStatusColumn({
  config,
  batches,
}: {
  config: StatusColumnConfig;
  batches: ColumnBatch[];
}) {
  const { HeaderIcon, headerIconClass, label } = config;
  const count = columnTaskCount(batches);
  const countText = `${count} ${count === 1 ? 'Task' : 'Tasks'}`;

  return (
    <div className='w-[357px] shrink-0 flex flex-col gap-2 rounded-[6px] bg-background-deck-background-v2 p-3'>
      <div className='flex items-center justify-between'>
        <div className='flex items-center gap-1.5'>
          <HeaderIcon size={14} className={headerIconClass} />
          <span className='text-[14px] font-semibold text-black-clear-85-v2'>{label}</span>
        </div>
        <span className='text-xs text-black-clear-45-v2'>{countText}</span>
      </div>

      <div className='flex-1 min-h-0 overflow-y-auto flex flex-col gap-3'>
        {batches.map((batch, idx) =>
          batch.tasks.length === 1 ? (
            <SingleTaskCard key={idx} task={batch.tasks[0]} />
          ) : (
            <MultiTaskCard key={idx} tasks={batch.tasks} />
          ),
        )}
      </div>
    </div>
  );
}

function SingleTaskCard({ task }: { task: ManagerTask }) {
  return (
    <div
      className='rounded-[6px] border-[0.5px]'
      style={{
        background: 'var(--color-background-feed-AI-background-v2)',
        borderColor: 'var(--color-border-clear-10-6-v2)',
      }}
    >
      <ColumnTaskItem task={task} />
    </div>
  );
}

function MultiTaskCard({ tasks }: { tasks: ManagerTask[] }) {
  const count = tasks.length;
  const countText = `${count} Tasks`;

  return (
    <div
      className='rounded-[6px] border-[0.5px]'
      style={{
        background: 'var(--color-background-feed-AI-background-v2)',
        borderColor: 'var(--color-border-clear-10-6-v2)',
      }}
    >
      <div className='px-3 py-2 border-b border-[var(--color-black-clear-4-v2)]'>
        <p className='text-xs font-medium leading-[18px] text-[var(--color-black-clear-45-v2)]'>
          {countText}
        </p>
      </div>
      <div className='divide-y divide-[var(--color-black-clear-4-v2)]'>
        {tasks.map(task => (
          <ColumnTaskItem key={task.taskId} task={task} />
        ))}
      </div>
    </div>
  );
}

export function ColumnTaskItem({ task }: { task: ManagerTask }) {
  return (
    <ManagerTaskCard
      task={task}
      className='group flex flex-col p-[6px] cursor-pointer hover:bg-black-clear-4-v2 rounded-[4px] transition-colors'
    />
  );
}
