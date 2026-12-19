import type { ManagerTask } from '@/models/managerTaskUtils';
import {
  resolveManagerTaskForDisplay,
  resolveManagerTaskSnapshot,
} from '@/models/managerTaskUtils';
import styled from '@emotion/styled';
import {
  TerminalCompleteFillingIcon,
  TerminalFailureFillingIcon,
  TimeIcon,
  TodoIcon,
} from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import React, { useEffect, useState } from 'react';
import { logManagerTaskGroupDisplay } from '../../../../HomePage/logHome';
import { SolidExpandableWithHeader } from '../../MessageList/common/SolidExpandableWithHeader';
import { TaskItem } from './TaskItem';
import { getVisibleTaskCardItems } from './taskCardVisibility';
import type { TaskCardItem, TaskRunStatus } from './types';

const TaskGroupCardShell = styled(SolidExpandableWithHeader)`
  --task-group-bar-height: 44px;

  > div {
    border-radius: 12px;
  }
`;

const TaskList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 6px;
  border-top: 0.5px solid var(--color-border-clear-10-6-v2);
`;

interface TaskGroupCardProps {
  items: TaskCardItem[];
  /** When true, clicking a task card will capture the open reply panel so the
   * embedded task panel can offer a back arrow to restore it. */
  fromReplyThread?: boolean;
  logDisplay?: boolean;
  className?: string;
}

function overallStatus(tasks: ManagerTask[]): TaskRunStatus {
  if (tasks.some(t => t.status === 'running')) return 'running';
  if (tasks.some(t => t.status === 'pending')) return 'pending';
  if (tasks.some(t => t.status === 'error')) return 'error';
  if (tasks.length > 0 && tasks.every(t => t.status === 'completed')) return 'completed';
  return 'pending';
}

function StatusBadge({ status }: { status: TaskRunStatus }) {
  switch (status) {
    case 'pending':
    case 'running':
      return (
        <div className='flex items-center gap-1 shrink-0 ml-3'>
          <TimeIcon size={16} className='text-status-info-info-v2' />
          <span className='text-[14px] leading-5 text-[var(--color-black-clear-45-v2)]'>
            In progress
          </span>
        </div>
      );
    case 'completed':
      return (
        <div className='flex items-center gap-1 shrink-0 ml-3'>
          <TerminalCompleteFillingIcon size={16} className='text-status-success-success-v2' />
          <span className='text-[14px] leading-5 text-[var(--color-black-clear-45-v2)]'>
            Done
          </span>
        </div>
      );
    case 'error':
      return (
        <div className='flex items-center gap-1 shrink-0 ml-3'>
          <TerminalFailureFillingIcon size={16} className='text-status-error-error-v2' />
          <span className='text-[14px] leading-5 text-[var(--color-black-clear-45-v2)]'>
            Error
          </span>
        </div>
      );
    default:
      return null;
  }
}

export const TaskGroupCard: React.FC<TaskGroupCardProps> = observer(
  ({ items, fromReplyThread, logDisplay = true, className }) => {
    const [isExpanded, setIsExpanded] = useState(true);
    const visibleItems = getVisibleTaskCardItems(items, resolveManagerTaskSnapshot);
    const count = visibleItems.length;
    const displayTasks = visibleItems.map(item => resolveManagerTaskForDisplay(item.task));
    const status = overallStatus(displayTasks);
    const headerText = `${count} ${count === 1 ? 'Task' : 'Tasks'}`;

    useEffect(() => {
      if (logDisplay && count > 0) {
        logManagerTaskGroupDisplay(count);
      }
    }, [count, logDisplay]);

    if (count === 0) {
      return null;
    }

    return (
      <TaskGroupCardShell
        className={className}
        icon={<TodoIcon size={16} className='text-black-clear-65-v2' />}
        iconSize={16}
        headerClassName='min-h-[var(--task-group-bar-height)] !px-3 !py-1.5'
        labelClassName='!text-[14px] !font-[400] !leading-5 !text-black-clear-85-v2'
        label={headerText}
        suffix={<StatusBadge status={status} />}
        isExpanded={isExpanded}
        onExpandChange={setIsExpanded}
        animateOnMount={false}
      >
        <TaskList>
          {visibleItems.map(item => (
            <TaskItem key={item.task.taskId} task={item.task} fromReplyThread={fromReplyThread} />
          ))}
        </TaskList>
      </TaskGroupCardShell>
    );
  },
);
