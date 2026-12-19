import { observer } from 'mobx-react-lite';
import { lazy, Suspense, useEffect, useRef } from 'react';

import { appController } from '../../../../../models/AppController';
import type { TerminalGroupHandle } from '../../../../Terminal/TerminalGroup';
import { resolveMainRouteCatalog } from '../../../detailRouteAvailability';
import { projectRefFromMainRoute } from '../../../projectRouteRef';
import type { DetailRouteView } from '../../../types';

// Lazy-load the terminal stack (xterm core + addons, ~300KB+) so it only
// enters the bundle when the user actually opens a terminal panel.
const LazyTerminalGroup = lazy(() =>
  import('../../../../Terminal/TerminalGroup').then(m => ({ default: m.TerminalGroup })),
);

export const ExtensionTerminalView: DetailRouteView<'extension-terminal'> = observer(
  ({ route, model }) => {
    const { projectId, projectSource } = route;

    const terminalRef = useRef<TerminalGroupHandle>(null);

    useEffect(() => {
      requestAnimationFrame(() => terminalRef.current?.triggerResize());
    }, []);

    const { workspaceId } = route;

    const activeMainRoute = model.activeMainRoute;
    const isManagerContext =
      resolveMainRouteCatalog(activeMainRoute, model.sidebarCatalog) === 'managers';
    const activeRouteRef = isManagerContext ? null : projectRefFromMainRoute(activeMainRoute);
    const detailRouteSource = projectSource ?? activeRouteRef?.source ?? 'local';

    const project =
      (projectId !== undefined
        ? appController.getProjectByRef({ source: detailRouteSource, projectId })
        : undefined) ??
      appController.activeProject;

    // Manager window: when a Worker task is selected in the embedded pane,
    // follow that task's workspace (so terminal cwd matches the editor).
    // When no task is selected, fall back to the Manager base workspace.
    // Normal window: respect route.workspaceId (e.g. multi-model card click),
    // otherwise use the project's active session terminal group.
    const managerSelectedWorkspace =
      appController.managerSession.embeddedSessionPane.resolvedWorkspace;
    const terminalGroup = isManagerContext
      ? managerSelectedWorkspace?.terminalGroup ??
        appController.managerSession.workspace?.terminalGroup
      : (workspaceId ? project?.findWorkspaceById(workspaceId) : undefined)?.terminalGroup ??
        project?.activeSessionTerminalGroup;

    // Auto-create a terminal when the panel opens with an empty group, so the
    // user never sees a blank Terminal view. initTerminals() tolerates this
    // local draft (see TerminalGroupModel.initTerminals + hasBackendRecord).
    // Depend on `empty` as well: the DetailView is only hidden (width:0), not
    // unmounted, so when the user kills the last terminal the group flips to
    // empty while this component stays mounted. Observing `empty` ensures the
    // effect re-runs and a fresh terminal is created.
    const isEmpty = terminalGroup?.empty ?? true;
    useEffect(() => {
      if (terminalGroup?.empty) {
        terminalGroup.createAndActiveTerminal();
      }
    }, [terminalGroup, isEmpty]);

    if (!terminalGroup) return null;

    return (
      <div className='flex-1 min-h-0 min-w-0 overflow-hidden bg-background-manager-background-v2'>
        <Suspense fallback={null}>
          <LazyTerminalGroup
            ref={terminalRef}
            model={terminalGroup}
            onClose={() => model.closeDetail()}
            className='p-[3px]'
          />
        </Suspense>
      </div>
    );
  },
);
