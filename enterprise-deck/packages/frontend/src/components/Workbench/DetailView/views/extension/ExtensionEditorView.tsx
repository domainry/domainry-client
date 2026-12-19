import { observer } from 'mobx-react-lite';
import { type ReactNode, useEffect, useMemo, useState } from 'react';

import { appController } from '../../../../../models/AppController';
import { SUBAGENT_EDITOR_GROUP_ID } from '../../../../../services/editor/SubagentEditorInput';
import { DetailPane } from '../../../../ProjectPage/SessionLayout/DetailPane';
import { LeftPane } from '../../../../ProjectPage/SessionLayout/LeftPane';
import { SplitPanel, SplitPanelView } from '../../../../SplitPanel';
import { resolveMainRouteCatalog } from '../../../detailRouteAvailability';
import { projectRefFromMainRoute } from '../../../projectRouteRef';
import type { DetailRouteView } from '../../../types';
import { getGlobalWorkbenchModel } from '../../../WorkbenchModel';
import { ManagerCloudProjectTabs } from './ManagerCloudProjectTabs';
import { ManagerProjectTabBar } from './ManagerProjectTabBar';
import { StandaloneEditorPane } from './StandaloneEditorPane';

type PaneKey = 'editor' | 'leftPane';

interface ProjectEditorContentProps {
  project: NonNullable<ReturnType<typeof appController.getProjectByRef>>;
  workspaceId?: string;
  header?: ReactNode;
  initialLeftPanelTab?: 'explorer' | 'git' | 'search';
  initialFileTreeVisible?: boolean;
  editorGroupId?: string;
  onClose: () => void;
}

const ProjectEditorContent = observer(function ProjectEditorContent({
  project,
  workspaceId,
  header,
  initialFileTreeVisible,
  initialLeftPanelTab,
  editorGroupId,
  onClose,
}: ProjectEditorContentProps) {
  const workbenchModel = getGlobalWorkbenchModel();
  const [fileTreeVisible, setFileTreeVisible] = useState(initialFileTreeVisible ?? true);
  const [leftTab, setLeftTab] = useState<'explorer' | 'git' | 'search'>(
    initialLeftPanelTab ?? 'explorer',
  );

  useEffect(() => {
    if (initialFileTreeVisible !== undefined) {
      setFileTreeVisible(initialFileTreeVisible);
    }
  }, [initialFileTreeVisible]);

  useEffect(() => {
    if (initialLeftPanelTab !== undefined) {
      setLeftTab(initialLeftPanelTab);
    }
  }, [initialLeftPanelTab]);

  useEffect(() => {
    const showLeftPanel = (tab: 'explorer' | 'git' | 'search') => {
      if (!workbenchModel.isDetailOpen) {
        workbenchModel.toggleDetail();
      }
      setFileTreeVisible(true);
      setLeftTab(tab);
    };

    return appController.shortcut.listenCommands({
      'workbench.leftPanel.explorer.show': () => showLeftPanel('explorer'),
      'workbench.leftPanel.git.show': () => showLeftPanel('git'),
      'workbench.leftPanel.search.show': () => showLeftPanel('search'),
    });
  }, []);

  const panel = useMemo(
    () =>
      new SplitPanel<PaneKey>({
        panes: [
          { key: 'editor', unit: 'ratio', size: 1, min: 200 },
          { key: 'leftPane', unit: 'px', size: 240, min: 180, max: 480 },
        ],
      }),
    [],
  );
  const workspace =
    (workspaceId ? project.findWorkspaceById(workspaceId) : undefined) ?? project.activeWorkspace;
  if (!workspace) return null;

  panel.setVisible('leftPane', fileTreeVisible);

  const editorBody = (
    <SplitPanelView panel={panel}>
      {(key: PaneKey) => {
        if (key === 'editor') {
          return (
            <DetailPane
              key={`detail-${workspace.id}`}
              project={project}
              workspace={workspace}
              editorGroupId={editorGroupId}
              onClose={onClose}
              fileTreeVisible={fileTreeVisible}
              onToggleFileTree={() => setFileTreeVisible(value => !value)}
            />
          );
        }
        return (
          <LeftPane
            key={`left-${workspace.id}`}
            project={project}
            activeTab={leftTab}
            onTabChange={setLeftTab}
            onClose={() => setFileTreeVisible(false)}
          />
        );
      }}
    </SplitPanelView>
  );

  if (!header) return editorBody;
  return (
    <div className='flex h-full min-h-0 w-full flex-col'>
      {header}
      <div className='min-h-0 w-full flex-1'>{editorBody}</div>
    </div>
  );
});

export const ExtensionEditorView: DetailRouteView<'extension-editor'> = observer(({ route, model }) => {
  const { projectId, projectSource, workspaceId, standalone, editorMode } = route;

  const workbenchModel = model;
  const editorGroupId =
    editorMode === 'subagent' ? SUBAGENT_EDITOR_GROUP_ID : undefined;
  const closeEditorDetail = () =>
    workbenchModel.closeExtensionDetailTab(workbenchModel.getDetailTabId(route));
  const renderCloudProjectCode = (
    cloudProject: NonNullable<ReturnType<typeof appController.getProjectByRef>>,
  ) => (
    <ProjectEditorContent
      key={cloudProject.key}
      project={cloudProject}
      initialLeftPanelTab={route.leftPanelTab}
      editorGroupId={editorGroupId}
      onClose={() => {}}
    />
  );
  const isManagerContext =
    resolveMainRouteCatalog(model.activeMainRoute, model.sidebarCatalog) === 'managers';
  // Manager 上下文下点击 Working Projects 打开的项目 Tab：激活的 Tab 决定文件树根目录。
  const managerTabProjectId =
    isManagerContext && workbenchModel.managerEditorProjectTabs.length > 0
      ? workbenchModel.activeManagerEditorProjectId
      : null;
  const managerTabProject =
    managerTabProjectId !== null
      ? appController.projectByIdMap.get(managerTabProjectId)
      : undefined;

  const activeRouteRef = isManagerContext
    ? null
    : projectRefFromMainRoute(workbenchModel.activeMainRoute);
  const detailRouteSource = projectSource ?? activeRouteRef?.source ?? 'local';
  const detailRouteProject =
    projectId !== undefined
      ? appController.getProjectByRef({ source: detailRouteSource, projectId })
      : undefined;
  const project =
    managerTabProject ??
    detailRouteProject ??
    (activeRouteRef ? appController.getProjectByRef(activeRouteRef) : undefined) ??
    appController.activeProject;

  // Standalone editor: no projectId from route or updateDetailContext, and no active task
  const mainRouteKind = workbenchModel.activeMainRoute.kind;
  // Skills / Plugin / My Creations / Agent Factory / Integrations 路由没有代码上下文，直接渲染空态（"No file open"），
  // 避免残留上一个路由的文件树和代码。
  const isCodelessRoute =
    mainRouteKind === 'skills' ||
    mainRouteKind === 'integration' ||
    mainRouteKind === 'artifacts' ||
    mainRouteKind === 'agent-factory' ||
    mainRouteKind === 'saas-integrations';

  // Manager / codeless 路由渲染 StandaloneEditorPane 时，所依赖的
  // WorkspaceEditorProvider('manager-standalone') 已在 Workbench 顶层常挂，
  // 这里不再重复包裹，直接渲染内层。
  //
  // Manager 场景下进入 standalone 的两种情况：
  //  (1) 没有 active task —— 天然 standalone
  //  (2) route.standalone === true —— Manager 自己触发的 openDetail
  //      （feed 点文件链接时 openPanelByType 会带上 { standalone: true } sentinel），
  //      即便 Task 已经打开，也必须强制切到 standalone pane，否则 openFile
  //      落在 manager-standalone editorGroup、UI 却仍显示 Task 的 DetailPane，
  //      造成点击无反应。
  // Manager 上下文下有激活的项目 Tab 时，优先渲染该项目的文件树 + 编辑器，
  // 而非 standalone 空壳。
  const hasManagerProjectTab = isManagerContext && managerTabProject != null;
  const hasExplicitManagerProjectTab = hasManagerProjectTab && projectId !== undefined;
  if (!hasExplicitManagerProjectTab && (isCodelessRoute || standalone)) {
    return <StandaloneEditorPane />;
  }

  if (isManagerContext && !hasExplicitManagerProjectTab) {
    return <ManagerCloudProjectTabs renderContent={renderCloudProjectCode} onClose={closeEditorDetail} />;
  }

  if (!project) return null;

  if (hasExplicitManagerProjectTab) {
    return (
      <ProjectEditorContent
        project={project}
        workspaceId={workspaceId}
        editorGroupId={editorGroupId}
        initialLeftPanelTab={route.leftPanelTab}
        initialFileTreeVisible={route.fileTreeVisible}
        header={<ManagerProjectTabBar model={workbenchModel} />}
        onClose={closeEditorDetail}
      />
    );
  }

  return (
    <ProjectEditorContent
      project={project}
      workspaceId={workspaceId}
      editorGroupId={editorGroupId}
      initialLeftPanelTab={route.leftPanelTab}
      initialFileTreeVisible={route.fileTreeVisible}
      onClose={closeEditorDetail}
    />
  );
});
