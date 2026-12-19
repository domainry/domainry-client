import { appViewModel } from '@/components/AppViewModel';
import { workbenchModel } from '@/components/Workbench/WorkbenchModel';
import { appController } from '@/models/AppController';
import type { ManagerTask } from '@/models/managerTaskUtils';
import {
  findManagerTaskProject,
  findManagerTaskWorkspace,
  resolveManagerTaskForDisplay,
} from '@/models/managerTaskUtils';
import { topicStore } from '@/models/TopicStore';
import { formatDistanceToNow } from '@/utils/timestampUtils';
import { ArrowRightIcon, TerminalCompleteIcon, TerminalFailureIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import { useCallback } from 'react';
import { logManagerTaskGroupClick } from '../../../../HomePage/logHome';
import { LoadingIcon } from '../../MessageList/common/LoadingIcon';

function TaskStatusIcon({ status }: Pick<ManagerTask, 'status'>) {
  switch (status) {
    case 'pending':
    case 'running':
      return <LoadingIcon className='w-4 h-4' />;
    case 'completed':
      return <TerminalCompleteIcon size={16} className='text-black-clear-45-v2' />;
    case 'error':
      return <TerminalFailureIcon size={16} className='text-status-error-error-v2' />;
  }
}

export const TaskItem = observer(function TaskItem({
  task,
  fromReplyThread,
}: {
  task: ManagerTask;
  fromReplyThread?: boolean;
}) {
  const displayTask = resolveManagerTaskForDisplay(task);
  const project = findManagerTaskProject(displayTask);
  const workspace = findManagerTaskWorkspace(displayTask);
  const projectName = project?.name ?? displayTask.projectName ?? '';
  const workspaceName = workspace?.name ?? 'Base';
  const subtitle = projectName ? `${projectName} · ${workspaceName}` : workspaceName;

  const session = workspace?.findSessionById(displayTask.taskId);
  const updatedAt = session?.updatedAt ?? session?.runStartedAt;
  const compactTime = updatedAt ? formatDistanceToNow(updatedAt) : undefined;

  const handleClick = useCallback(() => {
    const resolved = resolveManagerTaskForDisplay(task);
    logManagerTaskGroupClick(resolved.taskId);
    // Only capture the reply panel when this card is rendered inside a reply
    // thread. Other entry points (main feed, kanban, etc.) must explicitly clear
    // any stale snapshot so the embedded task panel does not show a back arrow
    // that would jump into an unrelated thread.
    if (fromReplyThread) {
      // Bind the capture to the target taskId so that subsequent opens of a
      // different task auto-invalidate the stale back-target.
      topicStore.captureReplyPanelForRestore(resolved.taskId);
    } else {
      topicStore.clearReplyPanelRestore();
    }
    appController.managerSession.embeddedSessionPane.openTask(resolved);
    appViewModel.setActiveRightPanel('embedded', { persist: false });

    // 同步切换 detail editor 的 activeService 到这条 task 的 workspace。
    // 注意：不同步 extension-terminal 的上下文 —— Manager window 下 terminal
    // 的 cwd 必须固定在 Manager base workspace（~/.verdent/workspace/<uid>），
    // 不应被 Worker task 的 worktree 路径覆盖。
    const targetWorkspace = findManagerTaskWorkspace(resolved);
    if (resolved.projectId !== undefined && targetWorkspace) {
      workbenchModel.updateDetailContext('extension-editor', {
        projectId: resolved.projectId,
        projectSource: resolved.projectSource,
        workspaceId: targetWorkspace.id,
      });
    }
  }, [task, fromReplyThread]);

  return (
    <div
      className='group/task-item flex items-center p-1.5 rounded-[8px] cursor-pointer hover:bg-[var(--color-black-clear-4-v2)] transition-colors'
      onClick={handleClick}
    >
      <div className='flex flex-1 flex-col min-w-0'>
        <div className='flex items-center gap-1 w-full'>
          <div className='shrink-0'>
            <TaskStatusIcon status={displayTask.status} />
          </div>
          <p className='flex-1 min-w-0 text-[14px] leading-5 text-black-clear-85-v2 truncate'>
            {displayTask.title}
          </p>
          <ArrowRightIcon
            size={16}
            className='shrink-0 text-black-clear-45-v2 opacity-0 group-hover/task-item:opacity-100 transition-opacity'
          />
        </div>
        <div className='flex items-center gap-1.5 pl-5 text-xs leading-[18px] text-[var(--color-black-clear-45-v2)]'>
          <p className='flex-1 min-w-0 truncate'>{subtitle}</p>
          {compactTime && (
            <p className='shrink-0 whitespace-nowrap opacity-0 group-hover/task-item:opacity-100 transition-opacity'>
              {compactTime}
            </p>
          )}
        </div>
      </div>
    </div>
  );
});
