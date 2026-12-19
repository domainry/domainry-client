import { observer } from 'mobx-react-lite';
import { lazy, Suspense, useEffect, useRef, type CSSProperties } from 'react';
import { appController } from '@/models/AppController';
import type { TerminalGroupHandle } from '@/components/Terminal/TerminalGroup';
import { getGlobalWorkbenchModel } from '@/components/Workbench/WorkbenchModel';
import { projectRefFromMainRoute } from '@/components/Workbench/projectRouteRef';

const LazyTerminalGroup = lazy(() =>
  import('@/components/Terminal/TerminalGroup').then(m => ({ default: m.TerminalGroup })),
);

interface ManagerBottomTerminalProps {
  onClose: () => void;
  height: number;
  onResizeStart: (event: React.PointerEvent<HTMLDivElement>) => void;
}

export const ManagerBottomTerminal = observer(function ManagerBottomTerminal({
  onClose,
  height,
  onResizeStart,
}: ManagerBottomTerminalProps) {
  const terminalRef = useRef<TerminalGroupHandle>(null);

  const activeRoute = getGlobalWorkbenchModel().activeMainRoute;
  const isManagerSession = activeRoute.kind === 'manager-session';

  let terminalGroup;
  if (isManagerSession) {
    const managerSelectedWorkspace =
      appController.managerSession.embeddedSessionPane.resolvedWorkspace;
    terminalGroup =
      managerSelectedWorkspace?.terminalGroup ??
      appController.managerSession.workspace?.terminalGroup;
  } else {
    const projectId = 'projectId' in activeRoute ? activeRoute.projectId : undefined;
    const workspaceId = 'workspaceId' in activeRoute ? activeRoute.workspaceId : undefined;
    const activeRouteRef = projectRefFromMainRoute(activeRoute);
    const resolvedProject =
      projectId !== undefined && activeRouteRef
        ? appController.getProjectByRef({ ...activeRouteRef, projectId })
        : undefined;

    if (activeRoute.kind === 'new-task' && !resolvedProject) {
      // New Task without a selected project: run the terminal in the user's
      // home directory instead of falling back to the last active project.
      terminalGroup = appController.homeTerminalGroup;
    } else {
      const project = resolvedProject ?? appController.activeProject;
      terminalGroup =
        (workspaceId ? project?.findWorkspaceById(workspaceId) : undefined)?.terminalGroup ??
        project?.activeSessionTerminalGroup;
    }
  }

  const isEmpty = terminalGroup?.empty ?? true;

  useEffect(() => {
    requestAnimationFrame(() => terminalRef.current?.triggerResize());
  }, []);

  useEffect(() => {
    if (terminalGroup?.empty) {
      terminalGroup.createAndActiveTerminal();
    }
  }, [terminalGroup, isEmpty]);

  if (!terminalGroup) return null;

  return (
    <div
      className='relative shrink-0 border-l-[0.5px] border-l-black-clear-10-v2 border-t border-t-black-clear-4-v2 bg-background-manager-background-v2'
      style={{ height }}
    >
      <div
        className='absolute inset-x-0 top-[-4px] z-10 h-2 cursor-row-resize'
        style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
        onPointerDown={onResizeStart}
      />
      <Suspense fallback={null}>
        <LazyTerminalGroup
          ref={terminalRef}
          model={terminalGroup}
          onClose={onClose}
          className='p-[3px]'
        />
      </Suspense>
    </div>
  );
});
