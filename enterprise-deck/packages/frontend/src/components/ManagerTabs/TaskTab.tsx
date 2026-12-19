import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';
import { appController } from '@/models/AppController';
import {
  TerminalCompleteFillingIcon,
  TerminalFailureFillingIcon,
  TimeIcon,
} from '@verdent/design/icons';
import { appViewModel } from '@/components/AppViewModel';
import { topicStore } from '@/models/TopicStore';
import type { SessionModel } from '@/models/SessionModel';

interface TaskTabProps {
  sessionId: string;
}

function getStatusIcon(status: SessionModel['status']) {
  switch (status) {
    case 'completed':
      return <TerminalCompleteFillingIcon size={12} className='text-green-500 shrink-0' />;
    case 'error':
      return <TerminalFailureFillingIcon size={12} className='text-red-400 shrink-0' />;
    default:
      return <TimeIcon size={12} className='text-black-clear-35-v2 shrink-0' />;
  }
}

export const TaskTab = observer(function TaskTab({ sessionId }: TaskTabProps) {
  const sessionTasks = appController.allSessions
    .filter(s => s.id !== sessionId && s.orchestratorSessionId === sessionId)
    .slice()
    .sort((a, b) => {
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      return dateB - dateA;
    });

  const selectedSessionId = appController.managerSession.embeddedSessionPane.selectedSessionId;

  const handleTaskClick = (session: SessionModel) => {
    topicStore.closeReplyPanel();
    appController.managerSession.embeddedSessionPane.openSessionRef(
      { source: session.sourceKind, projectId: session.projectId, sessionId: session.id },
      { hideTopBar: true },
    );
    appViewModel.setActiveRightPanel('embedded', { persist: false });
  };

  const firstTaskId = sessionTasks[0]?.id;
  const hasSelectedTask = sessionTasks.some(t => t.id === selectedSessionId);

  useEffect(() => {
    const firstTask = sessionTasks[0];
    if (firstTask && !hasSelectedTask) {
      // Use setTimeout to ensure the state update happens after the current render cycle
      // and doesn't get overridden by other mount effects
      const timer = setTimeout(() => {
        if (!appController.managerSession.embeddedSessionPane.selectedSessionId) {
          handleTaskClick(firstTask);
        }
      }, 0);
      return () => clearTimeout(timer);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstTaskId, hasSelectedTask]);

  if (sessionTasks.length === 0) {
    return (
      <div className='flex flex-col items-center justify-center gap-2 py-12 text-black-clear-35-v2'>
        <TimeIcon size={24} />
        <p className='text-[12px] leading-[18px]'>No tasks in this chat</p>
      </div>
    );
  }

  return (
    <div className='flex-1 overflow-y-auto'>
      <div className='flex flex-col items-center py-[12px]'>
        <div className='flex w-full flex-col gap-[2px] px-[8px]'>
          {sessionTasks.map(task => {
            const isSelected = selectedSessionId === task.id;
            const projectName = appController.getProject(task.projectId)?.name;
            return (
              <button
                key={task.id}
                type='button'
                className={`flex w-full items-center gap-[8px] p-[6px] rounded-[4px] transition-colors cursor-pointer text-left ${
                  isSelected ? 'bg-black-clear-6-v2' : 'hover:bg-black-clear-4-v2'
                }`}
                onClick={() => handleTaskClick(task)}
              >
                <div className='flex h-[32px] w-[14px] shrink-0 items-start justify-center'>
                  {getStatusIcon(task.status)}
                </div>
                <div className='flex min-w-0 flex-1 flex-col gap-[2px]'>
                  <p className='truncate text-[12px] leading-[18px] text-black-clear-85-v2'>
                    {task.name || 'Untitled task'}
                  </p>
                  <p className='truncate text-[12px] leading-[18px] text-black-clear-45-v2'>
                    {projectName}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});
