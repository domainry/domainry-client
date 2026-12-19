import type { ProjectModel } from '@/models/ProjectModel';
import { Trans } from '@lingui/react/macro';
import { observer } from 'mobx-react-lite';

interface ForkTooltipProps {
  originSessionId: string;
  originWorkspaceId: string | null | undefined;
  currentWorkspaceId: string;
  project: ProjectModel;
}

export const ForkTooltip = observer(
  ({ originSessionId, originWorkspaceId, currentWorkspaceId, project }: ForkTooltipProps) => {
    const originSession = project.getSession(originSessionId);
    const originWorkspace = originWorkspaceId
      ? project.findWorkspaceById(originWorkspaceId)
      : undefined;
    const isSameWorkspace = !originWorkspaceId || originWorkspaceId === currentWorkspaceId;
    const isWorkspaceDeleted = originWorkspaceId && !originWorkspace;

    return (
      <div className='flex flex-col gap-1 text-[12px] overflow-hidden w-full'>
        <div className='text-clear-600'>
          <Trans>Duplicated from</Trans>
        </div>
        <div className='flex items-center gap-2'>
          <span className='text-black-clear-45-v2'>
            <Trans>Task:</Trans>
          </span>
          {originSession ? (
            <div
              className='underline cursor-pointer hover:text-clear-700 overflow-hidden truncate text-clear-600'
              style={{ textDecorationSkipInk: 'none' }}
              onClick={e => {
                e.stopPropagation();
                if (originSession.parentSessionId) {
                  project.selectSession(originSession.parentSessionId);
                  project.setMultiModelDisplaySession(originSessionId);
                } else {
                  project.selectSession(originSessionId);
                }
              }}
            >
              {originSession.name}
            </div>
          ) : (
            <span className='text-black-clear-45-v2'>
              <Trans>Deleted Conversation</Trans>
            </span>
          )}
        </div>
        <div className='flex items-center gap-2'>
          <span className='text-black-clear-45-v2'>
            <Trans>Workspace:</Trans>
          </span>
          {isSameWorkspace ? (
            <span className='text-black-clear-45-v2'>
              <Trans>Current Workspace</Trans>
            </span>
          ) : isWorkspaceDeleted ? (
            <span className='text-black-clear-45-v2'>
              <Trans>Deleted Workspace</Trans>
            </span>
          ) : (
            <div
              className='underline cursor-pointer hover:text-clear-700 overflow-hidden truncate text-clear-600'
              style={{ textDecorationSkipInk: 'none' }}
              onClick={e => {
                e.stopPropagation();
                project.selectWorkspace(originWorkspaceId!);
                originWorkspace!.deselectSession();
              }}
            >
              {originWorkspace!.name}
            </div>
          )}
        </div>
      </div>
    );
  },
);
