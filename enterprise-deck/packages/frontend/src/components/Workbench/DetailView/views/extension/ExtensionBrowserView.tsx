import { PreviewLoadingState } from '@verdent/app-shared-ui';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import { appController } from '../../../../../models/AppController';
import { projectKey } from '../../../../../models/projectSource';
import { BrowserEditorInput } from '../../../../../services/editor/BrowserEditorInput';
import { BrowserEditorPane } from '../../../../FileEditor/workspace/BrowserEditorPane';
import { logBrowserPanelDisplay } from '../../../../HomePage/logBrowser';
import { KnowledgeCitationOriginalPreview } from '../../../../KnowledgeCitationOriginalPreview';
import { resolveMainRouteCatalog } from '../../../detailRouteAvailability';
import { projectRefFromMainRoute } from '../../../projectRouteRef';
import type { DetailRouteView } from '../../../types';

const BrowserRouteView: DetailRouteView<'extension-browser'> = observer(({ route, model }) => {
  const handleClose = useCallback(
    () => model.closeExtensionDetailTab('extension-browser'),
    [model],
  );
  const previewError = route.previewError;
  const loadingOverlay = useMemo(
    () => (
      <PreviewLoadingState
        state={previewError ? 'error' : 'loading'}
        message={previewError}
      />
    ),
    [previewError],
  );
  const routeManagerSessionId = route.managerSessionId;
  const managerProject = appController.managerProject;
  const isManagerContext =
    resolveMainRouteCatalog(model.activeMainRoute, model.sidebarCatalog) === 'managers';
  const activeRouteRef = isManagerContext
    ? null
    : projectRefFromMainRoute(model.activeMainRoute);
  const routeProjectSource =
    route.projectSource ??
    (isManagerContext && managerProject?.id === route.projectId
      ? managerProject?.sourceKind
      : activeRouteRef?.source) ??
    'local';
  const routeProject =
    route.projectId !== undefined
      ? isManagerContext
        ? managerProject?.id === route.projectId && managerProject.sourceKind === routeProjectSource
          ? managerProject
          : undefined
        : appController.getProjectByRef({
            source: routeProjectSource,
            projectId: route.projectId,
          })
      : undefined;

  // The browser scope is route-driven. `openMain` sets projectId +
  // managerSessionId on the detail route for manager-session routes, and
  // projectId only (managerSessionId cleared) for project routes.
  //
  // Manager-scoped browser: stay strictly within the manager's project and
  // session. Never fall back to the globally-active project, otherwise the
  // panel would show the project's browser instead of this manager's tabs.
  // Pure project scope: prefer the route's projectId so browser state follows
  // the active project even before the source-aware active project ref updates.
  const fallbackProject = isManagerContext ? managerProject : appController.activeProject;
  const project = route.projectId !== undefined ? routeProject : fallbackProject;
  const managerSessionId = isManagerContext ? routeManagerSessionId : undefined;
  const projectId = route.projectId ?? project?.id;
  const projectSource = route.projectId !== undefined ? routeProjectSource : project?.sourceKind;
  const projectScopeKey =
    projectId !== undefined && projectSource
      ? projectKey({ source: projectSource, projectId })
      : undefined;
  useEffect(() => {
    logBrowserPanelDisplay();
  }, []);

  const activeScopeKey =
    projectId !== undefined && projectScopeKey
      ? managerSessionId
        ? `${projectScopeKey}::${managerSessionId}`
        : projectScopeKey
      : null;

  // Keep one BrowserEditorPane mounted per scope ever shown in this view, so
  // switching managers (within the same project, where this component stays
  // mounted via the DetailView `extension-browser-${projectId}` key) toggles
  // visibility instead of unmounting — the embedded <webview> stays alive and
  // does not reload the page on switch-in.
  const inputsRef = useRef(new Map<string, BrowserEditorInput>());
  if (
    activeScopeKey &&
    projectId !== undefined &&
    projectSource &&
    !inputsRef.current.has(activeScopeKey)
  ) {
    inputsRef.current.set(
      activeScopeKey,
      new BrowserEditorInput({
        url: 'about:blank',
        projectId,
        projectSource,
        managerSessionId,
      }),
    );
  }

  // Without a route or fallback project there is no safe browser scope.
  if (!activeScopeKey || projectId === undefined) {
    return <div className='relative flex flex-1 h-full min-h-0 min-w-0 overflow-hidden' />;
  }

  const entries = Array.from(inputsRef.current.entries());

  return (
    <div className='relative flex flex-1 h-full min-h-0 min-w-0 overflow-hidden'>
      {entries.map(([scopeKey, input]) => {
        const isActive = scopeKey === activeScopeKey;
        return (
          <div
            key={scopeKey}
            className='absolute inset-0 flex min-h-0 min-w-0 overflow-hidden'
            style={{ display: isActive ? 'flex' : 'none' }}
          >
            <BrowserEditorPane
              input={input}
              onClose={handleClose}
              externalUrl={isActive ? route.url : undefined}
              externalResourceKey={isActive ? route.resourceKey : undefined}
              externalNonce={isActive ? route.nonce : undefined}
              externalRoutes={isActive ? route.routes : undefined}
              loadingOverlay={isActive ? loadingOverlay : undefined}
              forceLoadingOverlay={
                isActive && (route.previewPending === true || !!route.previewError)
              }
              externalUrlStartsLoading={false}
              // Keep the preview target menu implementation in place, but hide
              // the manager + New Tab hover dropdown for now.
              showPreviewTargetMenu={false}
            />
          </div>
        );
      })}
    </div>
  );
});

export const ExtensionBrowserView: DetailRouteView<'extension-browser'> = observer(props => {
  const { route } = props;
  if (!route.sourceDocument) return <BrowserRouteView {...props} />;

  return (
    <div className='relative flex flex-1 h-full min-h-0 min-w-0 overflow-hidden bg-white'>
      <KnowledgeCitationOriginalPreview
        href={route.sourceDocument.href}
        title={route.title ?? route.sourceDocument.href}
        page={route.sourceDocument.page}
        landscape={route.sourceDocument.landscape}
        context={route.sourceDocument.context}
        fill
      />
    </div>
  );
});
