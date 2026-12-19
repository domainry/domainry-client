import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { cn } from '@verdent/design';
import { GitMergeIcon } from '@verdent/design/icons';
import { isGitIdentityError } from '@verdent/shared/functions';
import { LoaderCircle, X } from 'lucide-react';
import { reaction } from 'mobx';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';

import { appController } from '../../../models/AppController';
import { MultiModelGroup, ProjectModel } from '../../../models/ProjectModel';
import { SessionModel } from '../../../models/SessionModel';
import { telemetryService } from '../../../services/TelemetryService';
import { LogEntry } from '../../../services/LogEntry';
import { getModelIcon } from '../../../utils/modelIconMapping';
import { buildBaseTelemetryExt } from '../../../utils/telemetryUtils';
import { formatDistanceToNow } from '../../../utils/timestampUtils';
import { getChatTelemetryContext } from '../../Chatbox/logChatbox';
import { appViewModel } from '../../AppViewModel';
import { ConfirmDialog } from '../../SettingsPage/ConfirmDialog';
import { toastController } from '../../Toast';
import { workbenchModel } from '../../Workbench/WorkbenchModel';

interface MultiModelCardsProps {
  project: ProjectModel;
  group: MultiModelGroup;
}

const StatusDot = ({ status }: { status: string }) => {
  if (status === 'running') {
    return <LoaderCircle className='h-3.5 w-3.5 animate-spin text-default-500 flex-shrink-0' />;
  }

  const colorClass =
    status === 'completed' ? 'bg-green-400' : status === 'error' ? 'bg-red-400' : 'bg-warning-500';

  return (
    <span className={cn('inline-block w-[6px] h-[6px] rounded-full flex-shrink-0', colorClass)} />
  );
};

const calculateRunningTime = (
  createdAt: string | Date,
  runStartedAt?: string | Date | null,
): string => {
  const startTime = runStartedAt ? new Date(runStartedAt) : new Date(createdAt);
  return formatDistanceToNow(startTime);
};

export const MultiModelCards = observer(({ project, group }: MultiModelCardsProps) => {
  const displaySessionId = project.multiModelDisplaySessionId;
  const [isMerging, setIsMerging] = useState(false);

  useEffect(() => {
    const dispose = reaction(
      () => group.items.length,
      length => {
        if (length > 0) {
          const targetSessionId = project.multiModelDisplaySessionId ?? group.items[0].sessionId;
          project.setMultiModelDisplaySession(null);
          setTimeout(() => {
            project.setMultiModelDisplaySession(targetSessionId);
          }, 0);
        }
      },
      { fireImmediately: true },
    );
    return dispose;
  }, [project, group]);

  const activeSession = displaySessionId
    ? project.sessions.find((s: SessionModel) => s.id === displaySessionId)
    : null;
  const activeSessionStatus = activeSession?.status;

  useEffect(() => {
    if (activeSession && activeSessionStatus !== 'running') {
      activeSession.markAsRead({ manual: false });
    }
  }, [activeSession, activeSessionStatus]);

  const stats = group.items.reduce(
    (acc, item) => {
      const session = project.sessions.find((s: SessionModel) => s.id === item.sessionId);
      const status = session?.status ?? 'pending';
      if (status === 'running') acc.running++;
      else if (status === 'error') acc.error++;
      else if (status === 'completed') acc.completed++;
      return acc;
    },
    { running: 0, error: 0, completed: 0 },
  );

  return (
    <div className='flex flex-col gap-2 px-[2px] py-[4px]'>
      <div className='flex items-center gap-2 text-[11px] font-medium text-foreground-500'>
        <span>{group.items.length} Models:</span>
        <div className='flex items-center gap-2'>
          <span className='flex items-center gap-1'>
            <span className='text-foreground'>{stats.running}</span>
            <span>Running</span>
          </span>
          <span className='w-px h-2.5 bg-border-clear-10-6-v2 mx-0.5' />
          <span className='flex items-center gap-1'>
            <span className='text-red-500'>{stats.error}</span>
            <span>Error</span>
          </span>
          <span className='w-px h-2.5 bg-border-clear-10-6-v2 mx-0.5' />
          <span className='flex items-center gap-1'>
            <span className='text-green-500'>{stats.completed}</span>
            <span>Completed</span>
          </span>
        </div>
      </div>

      <div className='flex gap-2 overflow-x-auto no-scrollbar pt-[2px]'>
        {group.items.map(item => {
          const session = project.sessions.find((s: SessionModel) => s.id === item.sessionId);
          const modelInfo = appController.agentModels?.find(m => m.key === item.modelKey);
          const IconComponent = modelInfo ? getModelIcon(modelInfo.icon) : null;
          const isActive = displaySessionId === item.sessionId;
          const status = session?.status ?? 'pending';
          const anchorSession = project.sessions.find(
            (s: SessionModel) => s.id === group.parentSessionId,
          );
          const isItemMerged = anchorSession?.mergedChildSessionId === item.sessionId;

          const isUnread = session?.unread ?? true;

          return (
            <div key={item.sessionId} className='relative group pt-[6px]'>
              <button
                className={cn(
                  'flex items-center gap-2 px-2 py-2 rounded-[4px] min-w-[151.5px] max-w-[220px] transition-all cursor-pointer border bg-background-deck-home-modal-hover-v2',
                  isActive ? 'border-black-clear-45-v2' : 'border-black-clear-10-v2',
                )}
                onClick={() => {
                  project.setMultiModelDisplaySession(item.sessionId);
                  const targetWorkspace = project.findWorkspaceBySessionId(item.sessionId);
                  if (targetWorkspace) {
                    const context = { projectId: project.id, workspaceId: targetWorkspace.id };
                    workbenchModel.updateDetailContext('extension-editor', context);
                    workbenchModel.updateDetailContext('extension-terminal', context);
                  }
                }}
              >
                <div className='flex flex-col items-start min-w-0 flex-1'>
                  <div className='flex items-center gap-1.5 w-full'>
                    {IconComponent && <IconComponent className='w-[14px] h-[14px] flex-shrink-0' />}
                    <span className='text-xs font-medium truncate text-foreground flex-1 text-left'>
                      {item.modelDisplayName}
                    </span>
                    {(status === 'running' || (isUnread && !isActive)) && (
                      <StatusDot status={status} />
                    )}
                  </div>
                  <span className='text-[10px] text-foreground-500 truncate ml-[18px]'>
                    {session ? calculateRunningTime(session.createdAt, session.runStartedAt) : ''}
                  </span>
                </div>
              </button>
              {isItemMerged && (
                <div className='absolute top-0 right-0 flex items-center gap-[3px] px-[3px] rounded-[3px] backdrop-blur-[5px] bg-[rgba(12,186,140,0.15)] border-[0.5px] border-[rgba(12,186,140,0.45)]'>
                  <GitMergeIcon className='w-[10px] h-[10px] text-[#0cba8c]' />
                  <span className='h-[13px] w-[0.5px] bg-[rgba(12,186,140,0.45)]' />
                  <span className='text-[9px] leading-[13px] text-[#0cba8c]'>
                    <Trans>Merged</Trans>
                  </span>
                </div>
              )}
              {group.items.length > 1 && (
                <button
                  className='absolute -top-1.5 border border-black-clear-4-v2 -right-1.5 w-4 h-4 rounded-full bg-background-deck-overlay-modal-v2 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity'
                  onClick={e => {
                    e.stopPropagation();
                    const anchorSession = project.sessions.find(
                      (s: SessionModel) => s.id === group.parentSessionId,
                    );
                    const workspace = project.activeWorkspace;
                    const { from, page } = getChatTelemetryContext(anchorSession ?? undefined);
                    buildBaseTelemetryExt({
                      session: anchorSession ?? null,
                      project,
                      workspace,
                    }).then(ext => {
                      telemetryService.log(LogEntry.multiModelTask, {
                        from,
                        page,
                        type: 'click',
                        target: 'task_delete',
                        ext: {
                          ...ext,
                          session_id: item.sessionId,
                          parent_session_id: group.parentSessionId,
                          model_set: {
                            ...ext.model_set,
                            current_model_name: item.modelDisplayName ?? item.modelKey,
                            multi_model: 1,
                          },
                        },
                      });
                    });
                    project.removeMultiModelGroupItem(group.parentSessionId, item.sessionId);
                  }}
                >
                  <X className='w-2.5 h-2.5 text-clear-600' />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <MergeBar
        project={project}
        group={group}
        displaySessionId={displaySessionId}
        isMerging={isMerging}
        setIsMerging={setIsMerging}
      />
    </div>
  );
});

const MergeBar = observer(
  ({
    project,
    group,
    displaySessionId,
    isMerging,
    setIsMerging,
  }: {
    project: ProjectModel;
    group: MultiModelGroup;
    displaySessionId: string | null;
    isMerging: boolean;
    setIsMerging: (v: boolean) => void;
  }) => {
    const currentItem = group.items.find(item => item.sessionId === displaySessionId);
    const modelInfo = currentItem
      ? appController.agentModels?.find(m => m.key === currentItem.modelKey)
      : null;
    const IconComponent = modelInfo ? getModelIcon(modelInfo.icon) : null;
    const [showConfirm, setShowConfirm] = useState(false);

    const handleMerge = async () => {
      const anchorSession = project.sessions.find(
        (s: SessionModel) => s.id === group.parentSessionId,
      );
      const workspace = project.activeWorkspace;
      const { from, page } = getChatTelemetryContext(anchorSession ?? undefined);
      buildBaseTelemetryExt({ session: anchorSession ?? null, project, workspace }).then(ext => {
        telemetryService.log(LogEntry.multiModelTask, {
          from,
          page,
          type: 'click',
          target: 'task_merge',
          ext: {
            ...ext,
            session_id: displaySessionId ?? '',
            parent_session_id: group.parentSessionId,
            model_set: {
              ...ext.model_set,
              current_model_name: currentItem?.modelDisplayName ?? currentItem?.modelKey ?? '',
              multi_model: 1,
            },
          },
        });
      });
      setIsMerging(true);
      try {
        await project.mergeCurrentChildToBase(group.parentSessionId);
        toastController.success({ title: t`Merge Successful` });
      } catch (error) {
        if (isGitIdentityError(error)) {
          appViewModel.showAddGitAuthorModal(project.id, project.path, undefined, () => {
            setIsMerging(true);
            project
              .mergeCurrentChildToBase(group.parentSessionId)
              .then(() => {
                toastController.success({ title: t`Merge Successful` });
              })
              .catch(retryError => {
                appViewModel.showErrorToast(t`Merge Failed`, retryError);
              })
              .finally(() => {
                setIsMerging(false);
              });
          });
        } else {
          appViewModel.showErrorToast(t`Merge Failed`, error);
        }
      } finally {
        setIsMerging(false);
      }
    };

    return (
      <>
        <div className='flex items-center justify-between p-2 rounded-[4px] border border-black-clear-10-v2 bg-background-deck-module-background-v2'>
          <div className='flex items-center gap-1 text-xs'>
            <span className='text-foreground-500'>{t`Current Model`}:</span>
            {IconComponent && <IconComponent className='w-[14px] h-[14px]' />}
            <span className='text-foreground'>{currentItem?.modelDisplayName ?? ''}</span>
          </div>
          <button
            className={cn(
              'flex items-center justify-center gap-1 px-3 py-[3px] rounded-[3px] min-w-[48px] text-xs font-semibold transition-colors',
              isMerging
                ? 'bg-button-solid-main-v2 text-white-clear-100-v2 cursor-wait'
                : 'bg-button-solid-main-v2 text-white-clear-100-v2 hover:bg-button-solid-main-hover-v2 active:bg-button-solid-main-active-v2 cursor-pointer',
            )}
            disabled={isMerging}
            onClick={() => setShowConfirm(true)}
          >
            {isMerging && <LoaderCircle className='w-3.5 h-3.5 animate-spin' />}
            {isMerging ? `${t`Merging`}...` : t`Merge`}
          </button>
        </div>
        <ConfirmDialog
          isOpen={showConfirm}
          onClose={() => setShowConfirm(false)}
          title={t`Confirm Merge`}
          description={t`This merge operation will overwrite any changes made after this task was created. Are you sure you want to proceed?`}
          confirmLabel={t`Confirm`}
          cancelLabel={t`Cancel`}
          confirmVariant='primary'
          isLoading={isMerging}
          closeOnConfirm={false}
          onConfirm={async () => {
            await handleMerge();
            setShowConfirm(false);
          }}
        />
      </>
    );
  },
);
