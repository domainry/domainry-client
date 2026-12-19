import { ForkTooltip } from '@/components/ProjectPage/ForkTooltip';
import { appController } from '@/models/AppController';
import type { SessionModel } from '@/models/SessionModel';
import type { WorkspaceModel } from '@/models/WorkspaceModel';
import { Trans } from '@lingui/react/macro';
import { Tooltip } from '@verdent/design';
import { observer } from 'mobx-react-lite';

interface ForkBoundaryProps {
  session: SessionModel;
  workspace: WorkspaceModel;
}

export const ForkBoundary = observer(({ session, workspace }: ForkBoundaryProps) => {
  const project = appController.getProjectByRef({
    source: workspace.runtime.source,
    projectId: workspace.projectId,
  });
  const parentSessionId = session.parentSessionId;
  const parentSession = parentSessionId ? project?.getSession(parentSessionId) : undefined;

  if (!parentSessionId || !project) return null;

  return (
    <div className='flex items-center gap-2 mt-4 text-[12px] text-clear-600'>
      <div className='flex-1 h-px bg-clear-200' />
      <div className='flex items-center gap-1.5 px-4 whitespace-nowrap overflow-hidden'>
        <Trans>Duplicated from</Trans>{' '}
        <Tooltip
          placement='bottom'
          closeDelay={500}
          delay={200}
          content={
            <ForkTooltip
              originSessionId={parentSessionId}
              originWorkspaceId={session.forkSourceWorkspaceId}
              currentWorkspaceId={workspace.id}
              project={project}
            />
          }
        >
          {parentSession ? (
            <div
              className='underline cursor-pointer hover:text-clear-700 overflow-hidden truncate'
              style={{ textDecorationSkipInk: 'none' }}
              onClick={() => project?.selectSession(parentSession.id)}
            >
              {parentSession.name}
            </div>
          ) : (
            <span className='cursor-default'>
              <Trans>a Deleted Conversation</Trans>
            </span>
          )}
        </Tooltip>
      </div>
      <div className='flex-1 h-px bg-clear-200' />
    </div>
  );
});
