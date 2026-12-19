import { observer } from 'mobx-react-lite';
import { t } from '@lingui/core/macro';
import type { SessionModel } from '@/models/SessionModel';
import type { ProjectModel } from '@/models/ProjectModel';
import type { WorkspaceModel } from '@/models/WorkspaceModel';
import { useEffect, useMemo } from 'react';
import { collectSessionArtifacts, getArtifactFileName, resolveArtifactFilePath } from './artifactUtils';
import type { ArtifactItem } from './artifactUtils';
import { FileIcon } from '@/components/FileIcon';
import { appController } from '@/models/AppController';

interface ArtifactsHoverDropdownProps {
  sessionId: string;
  session?: SessionModel;
  project?: ProjectModel;
  workspace?: WorkspaceModel;
  onMore: () => void;
  onClose: () => void;
}

export const ArtifactsHoverDropdown = observer(function ArtifactsHoverDropdown({
  sessionId,
  session,
  project,
  workspace,
  onMore,
}: ArtifactsHoverDropdownProps) {
  const taskSessions = useMemo(() => {
    return appController.allSessions
      .filter(s => s.id !== sessionId && s.orchestratorSessionId === sessionId)
      .map(s => ({
        session: s,
        projectName: appController.getProject(s.projectId)?.name ?? '',
      }));
  }, [sessionId]);

  useEffect(() => {
    for (const { session: s } of taskSessions) {
      void s.reloadHistoryIfNeeded();
    }
  }, [taskSessions.map(t => t.session.id).join(',')]);

  const artifacts = useMemo(() => {
    if (!session) return [];
    return collectSessionArtifacts(session, project?.name ?? '', taskSessions)
      .filter(item => !item.isDirectory)
      .slice(0, 5);
  }, [session, project, taskSessions]);

  const handleFileClick = (item: ArtifactItem) => {
    const fullPath = resolveArtifactFilePath(item);
    const taskProject = item.taskSessionId
      ? appController.projects.find(p => p.findSessionById(item.taskSessionId))
      : undefined;
    const taskWorkspace = taskProject?.findWorkspaceBySessionId(item.taskSessionId);
    if (taskWorkspace) {
      void taskWorkspace.layout.openFileEditorTab(fullPath);
      return;
    }
    workspace?.layout.openFileEditorTab(fullPath);
  };

  return (
    <div className='absolute left-0 top-full z-50 w-[280px] pt-[4px]'>
      <div className='flex flex-col items-start gap-[6px] rounded-[6px] border border-border-clear-6-4-v2 bg-background-deck-overlay-modal-v2 p-[6px] shadow-[0px_4px_5px_rgba(0,0,0,0.1)] backdrop-blur-[15px]'>
        <div className='flex w-full flex-col gap-[2px] max-h-[145px] overflow-hidden'>
          <div className='flex h-[24px] w-full items-center px-[6px] py-[4px]'>
            <p className='text-[11px] leading-[16px] text-black-clear-45-v2'>{t`Artifacts`}</p>
          </div>

          {artifacts.length === 0 ? (
            <div className='flex h-[24px] items-center px-[6px] py-[3px]'>
              <p className='text-[12px] leading-[18px] text-black-clear-45-v2'>{t`No artifacts yet`}</p>
            </div>
          ) : (
            artifacts.map(item => (
              <button
                key={`${item.taskSessionId}::${item.filePath}`}
                type='button'
                className='flex h-[24px] w-full items-center gap-1 rounded-[4px] px-[6px] py-[3px] hover:bg-black-clear-4-v2 transition-colors cursor-pointer'
                onClick={() => handleFileClick(item)}
              >
                <div className='flex min-w-0 flex-1 items-center gap-[3px]'>
                  <div className='flex shrink-0 items-center gap-1'>
                    <div className='flex size-[14px] shrink-0 items-center justify-center'>
                      <FileIcon path={item.filePath} isDirectory={false} size={12} />
                    </div>
                    <p className='w-[150px] truncate text-[12px] leading-[18px] text-black-clear-85-v2 text-left'>
                      {getArtifactFileName(item.filePath)}
                    </p>
                  </div>
                  {item.projectName && (
                    <p className='truncate text-[12px] leading-[18px] text-black-clear-45-v2'>
                      {item.projectName}
                    </p>
                  )}
                </div>
              </button>
            ))
          )}
        </div>

        {artifacts.length > 0 && (
          <>
            <div className='h-px w-full bg-border-clear-6-4-v2' />

            <button
              type='button'
              className='flex h-[24px] w-full min-w-[48px] items-center justify-center rounded-[3px] bg-black-clear-4-v2 px-3 py-[3px] text-[12px] font-semibold leading-[18px] text-black-clear-85-v2 hover:bg-black-clear-6-v2 transition-colors cursor-pointer'
              onClick={onMore}
            >
              {t`More`}
            </button>
          </>
        )}
      </div>
    </div>
  );
});
