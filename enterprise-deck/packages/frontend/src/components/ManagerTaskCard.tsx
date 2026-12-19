import { appViewModel } from '@/components/AppViewModel';
import { appController } from '@/models/AppController';
import type { ManagerTask } from '@/models/managerTaskUtils';
import { findManagerTaskProject, findManagerTaskWorkspace } from '@/models/managerTaskUtils';
import { ipcEvent, ipcService } from '@/services/IPCService';
import { openProjectTarget, openSessionTarget } from '@/services/WindowNavigationService';
import { DND_MIME_TYPES, type TaskDragData } from '../constants/dndPolicy';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import {
  ExpandLargeWindowIcon,
  MoreIcon,
  TerminalCompleteIcon,
  TerminalFailureIcon,
} from '@verdent/design/icons';
import { Popover, PopoverTrigger, Tooltip } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LoadingIcon } from './ChatMessage/components/MessageList/common/LoadingIcon';
import { logManagerProjectsClick } from './HomePage/logHome';
import {
  aggregateManagerTaskDiffStats,
  type TurnWithCheckpointFiles,
} from './ManagerTaskCardDiffStats';
import { MenuItem, MenuPopoverContent } from './Sidebar/MenuItem';
import { showArchiveSuccessMessage } from './showArchiveSuccessMessage';

type DiffStats = { additions: number; deletions: number };

function ManagerTaskStatusIcon({ status }: Pick<ManagerTask, 'status'>) {
  switch (status) {
    case 'pending':
    case 'running':
      return <LoadingIcon className='w-3.5 h-3.5' />;
    case 'completed':
      return <TerminalCompleteIcon size={14} className='text-black-clear-45-v2' />;
    case 'error':
      return <TerminalFailureIcon size={14} className='text-status-error-error-v2' />;
  }
}

export const ManagerTaskCard = observer(function ManagerTaskCard({
  task,
  className,
  jumpIcon,
  cardClickBehavior = 'navigate',
}: {
  task: ManagerTask;
  className: string;
  jumpIcon?: React.ReactNode;
  cardClickBehavior?: 'openTask' | 'navigate';
}) {
  useLingui();
  const workspace = findManagerTaskWorkspace(task);
  const workspaceName = workspace?.name ?? '-';

  const session = workspace?.findSessionById(task.taskId);
  const chatTurns = session?.chatTurns;
  const [diffStats, setDiffStats] = useState<DiffStats | null>(null);

  useEffect(() => {
    let disposed = false;
    setDiffStats(null);
    const applyStats = (turns: TurnWithCheckpointFiles[]) => {
      if (disposed) return;
      setDiffStats(aggregateManagerTaskDiffStats(turns));
    };

    if (chatTurns?.length) {
      applyStats(chatTurns);
    } else if (task.taskId && !task.taskId.startsWith('pending-')) {
      ipcService.sessions
        .getHistoryWindow(task.taskId, { limit: 200 })
        .then(snapshot => applyStats(snapshot.turns))
        .catch(() => {});
    }

    return () => {
      disposed = true;
    };
  }, [chatTurns, chatTurns?.length, task.taskId, task.status]);

  useEffect(() => {
    if (!task.taskId || task.taskId.startsWith('pending-')) return;
    const unsubscribe = ipcEvent.on(
      'session:status-message-updated',
      (_event, payload, _projectId, sessionId) => {
        if (sessionId !== task.taskId) return;
        if (chatTurns?.length) {
          setDiffStats(aggregateManagerTaskDiffStats(chatTurns));
          return;
        }
        if (!payload.metadata?.checkpoint?.files?.length) return;
        ipcService.sessions
          .getHistoryWindow(task.taskId, { limit: 200 })
          .then(snapshot => setDiffStats(aggregateManagerTaskDiffStats(snapshot.turns)))
          .catch(() => {});
      },
    );
    return unsubscribe;
  }, [chatTurns, chatTurns?.length, task.taskId]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const renameInputRef = useRef<HTMLInputElement>(null);

  const handleArchive = useCallback(() => {
    const project = findManagerTaskProject(task);
    if (!project) return;
    void project
      .archiveSession(task.taskId)
      .then(() => showArchiveSuccessMessage('task'))
      .catch(error => appViewModel.showErrorToast(t`Failed to archive task`, error));
  }, [task]);

  const handleDelete = useCallback(() => {
    const project = findManagerTaskProject(task);
    if (!project) return;
    void project.deleteSession(task.taskId);
  }, [task]);

  const handleStartRename = () => {
    setRenameValue(task.title);
    setIsRenaming(true);
  };

  useEffect(() => {
    if (isRenaming && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [isRenaming]);

  const handleCommitRename = () => {
    const trimmed = renameValue.trim();
    if (trimmed && trimmed !== task.title) {
      // Update the ManagerTask title directly so the UI reflects the change immediately
      task.title = trimmed;
      const session = findManagerTaskWorkspace(task)?.findSessionById(task.taskId);
      if (session) {
        void session.updateName(trimmed);
      }
    }
    setIsRenaming(false);
  };

  const handleRenameKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleCommitRename();
    } else if (e.key === 'Escape') {
      setIsRenaming(false);
      setRenameValue(task.title);
    }
  };

  const openProjectContext = useCallback(() => {
    const project = findManagerTaskProject(task);
    if (!project) return;

    if (task.taskId && !task.taskId.startsWith('pending-')) {
      void openSessionTarget({
        source: project.sourceKind,
        projectId: project.id,
        sessionId: task.taskId,
      });
      return;
    }

    void openProjectTarget(project.id);
  }, [task]);

  const handleCardClick = useCallback(() => {
    logManagerProjectsClick({
      project_name: task.projectName ?? '',
      session_id: task.taskId,
      session_status: task.status,
      channels: appController.managerSession.selectedGatewayChannel?.channelType || 'manager',
    });

    if (cardClickBehavior === 'openTask') {
      appController.managerSession.embeddedSessionPane.openTask(task);
      appViewModel.setActiveRightPanel('embedded', { persist: false });
      return;
    }

    openProjectContext();
  }, [cardClickBehavior, openProjectContext, task]);

  const handleJumpToProject = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      openProjectContext();
    },
    [openProjectContext],
  );

  // TODO: drag-task-disabled — task card drag-to-chatbox is temporarily disabled; re-enable by restoring `draggable` and `onDragStart={handleTaskDragStart}` on the div below
  const handleTaskDragStart = useCallback(
    (e: React.DragEvent) => {
      const dragData: TaskDragData = {
        taskId: task.taskId,
        name: task.title,
        projectId: task.projectId ?? 0,
        projectName: task.projectName,
      };
      e.dataTransfer.setData(DND_MIME_TYPES.TASK, JSON.stringify(dragData));
      e.dataTransfer.effectAllowed = 'copy';
    },
    [task],
  );

  return (
    <div className={className} onClick={handleCardClick}>
      <div className='flex items-center gap-2'>
        <div className='shrink-0'>
          <ManagerTaskStatusIcon status={task.status} />
        </div>
        {isRenaming ? (
          <input
            ref={renameInputRef}
            className='flex-1 min-w-0 h-[20px] py-0 text-xs leading-[18px] text-black-clear-85-v2 bg-transparent border border-black-clear-6-v2 rounded px-[3px] outline-none'
            value={renameValue}
            onChange={e => setRenameValue(e.target.value)}
            onBlur={handleCommitRename}
            onKeyDown={handleRenameKeyDown}
            onClick={e => e.stopPropagation()}
          />
        ) : (
          <p className='flex-1 min-w-0 text-xs leading-[18px] text-black-clear-85-v2 truncate'>
            <Tooltip content={task.title} placement='top' delay={300}>
              {task.title}
            </Tooltip>
          </p>
        )}
        <div
          className='shrink-0 opacity-0 group-hover:opacity-100 transition-opacity'
          onClick={event => event.stopPropagation()}
        >
          <Popover isOpen={menuOpen} onOpenChange={setMenuOpen} placement='bottom-end'>
            <PopoverTrigger>
              <button>
                <MoreIcon size={14} className='text-black-clear-45-v2' />
              </button>
            </PopoverTrigger>
            <MenuPopoverContent>
              <MenuItem
                label={t`Rename`}
                onClick={() => {
                  setMenuOpen(false);
                  handleStartRename();
                }}
              />
              <MenuItem
                label={t`Archive`}
                onClick={() => {
                  setMenuOpen(false);
                  handleArchive();
                }}
              />
              <MenuItem
                label={t`Delete`}
                onClick={() => {
                  setMenuOpen(false);
                  handleDelete();
                }}
              />
            </MenuPopoverContent>
          </Popover>
        </div>
        {jumpIcon ? (
          <span className='shrink-0'>{jumpIcon}</span>
        ) : (
          <ExpandLargeWindowIcon
            size={12}
            className='shrink-0 text-black-clear-45-v2 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer'
            onClick={handleJumpToProject}
          />
        )}
      </div>

      <div className='flex items-center gap-2 pl-[22px]'>
        <Tooltip content={`${t`Workspace`}: ${workspaceName}`} placement='top' delay={300}>
          <span
            className='text-xs leading-[18px] text-black-clear-45-v2 truncate max-w-[120px] cursor-pointer'
            onClick={handleJumpToProject}
          >
            {workspaceName}
          </span>
        </Tooltip>
        {diffStats && (
          <Tooltip content={t`Diff`} placement='top' delay={300}>
            <span className='text-[11px] leading-[16px] ml-0.5'>
              {diffStats.additions > 0 && (
                <span className='text-colored-background-green1-v2'>+{diffStats.additions}</span>
              )}
              {diffStats.additions > 0 && diffStats.deletions > 0 && <span> </span>}
              {diffStats.deletions > 0 && (
                <span className='text-base-text-red-v2'>-{diffStats.deletions}</span>
              )}
            </span>
          </Tooltip>
        )}
      </div>
    </div>
  );
});
