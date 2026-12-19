import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';

import { appController } from '../../../../models/AppController';

import { ChatPane } from '../../../ProjectPage/SessionLayout/ChatPane';
import { routeProjectSource } from '../../projectRouteRef';
import { isPendingRoute } from '../../projectTaskPending';
import type { MainRouteView } from '../../types';
import { MainTitleBar } from '../MainTitleBar';
import { TerminalToggleButton } from '../TerminalToggleButton';
import { ProjectTaskTitleContent } from './ProjectTaskTitleContent';

export const ProjectTaskView: MainRouteView<'project-task'> = observer(function ProjectTaskView({
  route,
  model,
}) {
  const { projectId, taskId } = route;
  const projectSource = routeProjectSource(route.projectSource);
  const isPending = isPendingRoute(route);

  useEffect(() => {
    return;
  }, [isPending, projectSource, projectId, taskId]);

  const project = appController.getProjectByRef({ source: projectSource, projectId });

  if (!project || project.id !== projectId) {
    return (
      <>
        <MainTitleBar model={model} />
        <div className='flex flex-1 items-center justify-center' />
      </>
    );
  }

  const isCloudProject = false;
  const terminalToggleButton = (
    <TerminalToggleButton
      open={model.bottomTerminalOpen}
      onToggle={() => model.toggleBottomTerminal()}
    />
  );

  return (
    <>
      <MainTitleBar model={model} className='w-full' trailing={terminalToggleButton}>
        <ProjectTaskTitleContent session={project.activeSession} project={project} />
      </MainTitleBar>
      <div
        className='relative flex flex-col flex-1 min-h-0 overflow-hidden'
        onMouseEnter={() => project.activeSession?.markAsRead()}
        onClick={() => project.activeSession?.markAsRead({ manual: true })}
      >
        <div className='relative min-h-0 flex-1 overflow-hidden'>
          <ChatPane project={project} onClose={() => model.openDefaultManagerRoute()} hideHeader />
        </div>
      </div>
    </>
  );
});
