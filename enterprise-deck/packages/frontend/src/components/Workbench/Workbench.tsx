import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { appController } from '../../models/AppController';
import type { WorkspaceModel } from '../../models/WorkspaceModel';
import { ipcEvent } from '../../services/IPCService';
import { quickAccessService } from '../../services/QuickAccess/QuickAccessService';
import type { IQuickPickItem } from '../../services/QuickAccess/types';
import { isManagerWindow } from '../../utils/windowRuntime';
import { AddToChatProvider } from '../AddToChat';
import { GlobalConversationSearchWidget } from '../ConversationSearch';
import { WorkspaceEditorProvider } from '../FileEditor/workspace/WorkspaceEditorProvider';
import { getWorkbenchTourConfigs, OnboardingTourOverlay, useOnboardingQueue } from '../Onboarding';
import { QuickAccessWidget } from '../QuickAccess';
import { SplitPanelView } from '../SplitPanel';
import { TextSelectionPopover } from '../TextSelectionPopover';
import { WorkbenchTitleBarControls } from './DetailControls';
import { resolveMainRouteCatalog } from './detailRouteAvailability';
import { DetailView } from './DetailView/DetailView';
import { ManagerCloudProjectSelectionProvider } from './DetailView/ManagerCloudProjectSelection';
import {
  STANDALONE_PROJECT_ID,
  STANDALONE_WORKING_DIR,
  STANDALONE_WORKSPACE_ID,
} from './DetailView/views/extension/StandaloneEditorPane';
import { MainView } from './MainView/MainView';
import { ManagerBottomTerminal } from './MainView/views/ManagerBottomTerminal';
import { SidebarView } from './SidebarView/SidebarView';
import { useManagerOpenEditorFile } from './useManagerOpenEditorFile';
import {
  useWorkbenchLayoutTransition,
  useWorkbenchSidebarTransition,
  WorkbenchLayoutTransition,
  WorkbenchLayoutTransitionScope,
  WorkbenchSidebarTransitionScope,
} from './WorkbenchLayoutTransition';
import { type WorkbenchModel, workbenchModel } from './WorkbenchModel';
import { WorkbenchNavigationRail } from './WorkbenchNavigationRail';
import { createWorkbenchShortcutHandlers } from './workbenchShortcuts';

const DEFAULT_BOTTOM_TERMINAL_HEIGHT = 240;

function WorkbenchShortcutListener({ model }: { model: WorkbenchModel }) {
  const runDetailTransition = useWorkbenchLayoutTransition();
  const runSidebarTransition = useWorkbenchSidebarTransition();
  const bottomTerminalAvailable = model.bottomTerminalAvailable;

  useEffect(() => {
    return appController.shortcut.listenCommands(
      createWorkbenchShortcutHandlers(
        model,
        {
          toggleSidebar: () => runSidebarTransition(() => model.toggleSidebar()),
          toggleDetail: () => runDetailTransition(() => model.toggleDetail()),
        },
        bottomTerminalAvailable,
      ),
    );
  }, [bottomTerminalAvailable, model, runDetailTransition, runSidebarTransition]);

  return null;
}

const MIN_BOTTOM_TERMINAL_HEIGHT = 120;
const MAX_BOTTOM_TERMINAL_HEIGHT_RATIO = 0.75;
const BOTTOM_TERMINAL_TRANSITION = '180ms cubic-bezier(0.22, 1, 0.36, 1)';

export const Workbench = observer(function Workbench() {
  const model = workbenchModel;
  const activeMainRoute = model.activeMainRoute;
  const embeddedSaaSActive =
    activeMainRoute.kind === 'knowledge-bases' || activeMainRoute.kind === 'enterprise';
  const embeddedSaaSLayoutActive =
    embeddedSaaSActive && model.splitPanel.mode !== 'stack';
  const project = model.activeProject;
  const workspaceId = project?.activeWorkspace?.id ?? `project-${project?.id ?? 'none'}`;
  const onboardingEnabled = typeof window.praxisCliModels !== 'function';
  const workbenchTourConfigs = useMemo(() => getWorkbenchTourConfigs(), []);
  const activeOnboardingConfig = useOnboardingQueue(
    workbenchTourConfigs,
    workspaceId,
    onboardingEnabled,
  );
  const managerEnsureReadyInFlightRef = useRef(false);
  const [bottomTerminalHeight, setBottomTerminalHeight] = useState(DEFAULT_BOTTOM_TERMINAL_HEIGHT);
  const [bottomTerminalResizing, setBottomTerminalResizing] = useState(false);
  const [bottomTerminalRendered, setBottomTerminalRendered] = useState(
    model.bottomTerminalOpen,
  );
  const [bottomTerminalExpanded, setBottomTerminalExpanded] = useState(false);
  useManagerOpenEditorFile();

  const managerSessionModel = appController.managerSession;
  const managerStatus = managerSessionModel.status;
  const managerWorkspace = managerSessionModel.workspace;
  const managerActiveSessionId = managerSessionModel.session?.id;
  const managerSessionCount = managerSessionModel.managerSessions.length;

  useEffect(() => {
    if (!model.bottomTerminalOpen) {
      setBottomTerminalExpanded(false);
      return;
    }

    setBottomTerminalRendered(true);
    const frame = requestAnimationFrame(() => {
      setBottomTerminalExpanded(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [model.bottomTerminalOpen]);

  useEffect(() => {
    if (!isManagerWindow()) return;
    if (managerStatus !== 'online' || !managerWorkspace || managerActiveSessionId) return;
    if (managerEnsureReadyInFlightRef.current) return;

    managerEnsureReadyInFlightRef.current = true;
    void managerSessionModel.ensureReady({ createIfMissing: true }).finally(() => {
      managerEnsureReadyInFlightRef.current = false;
    });
  }, [
    managerActiveSessionId,
    managerSessionCount,
    managerSessionModel,
    managerStatus,
    managerWorkspace,
  ]);

  // 给 activeProject.activeWorkspace 启动基础的 file/git watcher。历史上这部分由
  // ProjectPage/LeftPane 负责，但新架构下 ProjectPage 不再挂载，且 LeftPane 只会在
  // ExtensionEditorView 的文件树打开时渲染——普通的 ProjectTaskView 只渲染 ChatPane，
  // 如果 Workbench 不自己起 watcher，file:changed / git:changed / repo:tree-changed
  // 根本不会来，上面那几个 IPC 订阅也就全部变成空转。LeftPane 的 watcher 负责多模型
  // 下额外的 sub-worktree（startWatching 内部是 refcount 的，多处调用安全）。
  const activeProjectId = project?.id;
  const activeWorkspaceId = project?.activeWorkspace?.id;
  const isActiveWorkspaceReady =
    !!project &&
    (project.type !== 'remote');
  useEffect(() => {
    if (activeProjectId === undefined || !activeWorkspaceId) return;
    if (!isActiveWorkspaceReady) return;
    const pid = activeProjectId;
    const wsId = activeWorkspaceId;
    project.transport.file.startWatching(pid, wsId).catch(error => {
      console.error('Failed to start file watching for active workspace:', error);
    });
    return () => {

      project.transport.file.stopWatching(pid, wsId).catch(error => {
        console.error('Failed to stop file watching for active workspace:', error);
      });
    };
  }, [project, activeProjectId, activeWorkspaceId, isActiveWorkspaceReady]);

  const projectShortcutsActive =
    resolveMainRouteCatalog(activeMainRoute, model.sidebarCatalog) === 'projects';
  useEffect(() => {
    if (!projectShortcutsActive) {
      appController.shortcut.removeContext('projectWorkspaceActive');
      return;
    }
    appController.shortcut.addContext('projectWorkspaceActive');
    return () => appController.shortcut.removeContext('projectWorkspaceActive');
  }, [projectShortcutsActive]);

  // QuickAccess (file search) shortcut listener — only for project routes
  useEffect(() => {
    const dispose = appController.shortcut.listenCommand('workbench.action.quickOpen', () => {
      if (!project) return;
      const routeKind = model.activeMainRoute.kind;
      if (routeKind !== 'project-task' && routeKind !== 'new-task') return;
      quickAccessService.show({
        projectId: project.id,
        projectPath: project.path,
        workingDir: project.activeWorkspace?.path || project.path,
        transport: project.transport,
      });
    });
    return dispose;
  }, [project, model]);

  const handleQuickAccessSelect = useCallback(
    (item: IQuickPickItem) => {
      if (item.resource && project) {
        project.activeSessionLayout.openFileEditorTab(item.resource);
      }
      quickAccessService.hide();
    },
    [project],
  );

  const handleBottomTerminalResizeStart = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      const startY = event.clientY;
      const startHeight = bottomTerminalHeight;
      let animationFrame = 0;
      let latestHeight = startHeight;
      const maxHeight = Math.max(
        MIN_BOTTOM_TERMINAL_HEIGHT,
        Math.floor(window.innerHeight * MAX_BOTTOM_TERMINAL_HEIGHT_RATIO),
      );

      setBottomTerminalResizing(true);
      document.body.style.cursor = 'row-resize';
      document.body.style.userSelect = 'none';

      const handlePointerMove = (moveEvent: PointerEvent) => {
        latestHeight = Math.min(
          maxHeight,
          Math.max(MIN_BOTTOM_TERMINAL_HEIGHT, startHeight + startY - moveEvent.clientY),
        );
        if (animationFrame) return;
        animationFrame = requestAnimationFrame(() => {
          animationFrame = 0;
          setBottomTerminalHeight(latestHeight);
        });
      };

      const handlePointerUp = () => {
        if (animationFrame) {
          cancelAnimationFrame(animationFrame);
          animationFrame = 0;
        }
        setBottomTerminalHeight(latestHeight);
        setBottomTerminalResizing(false);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
        window.removeEventListener('pointercancel', handlePointerUp);
      };

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp, { once: true });
      window.addEventListener('pointercancel', handlePointerUp, { once: true });
    },
    [bottomTerminalHeight],
  );

  // 新架构下 ProjectPage 已不再挂载，原来在 ProjectPage 里订阅的
  // file:changed / git:changed / repo:tree-changed / session:checkpoint-updated
  // 在 Workbench（唯一根）里集中托管，负责驱动 git badge / repo tree 自动刷新。
  // 多模型模式下每个子 session 运行在独立 sub-worktree（独立 WorkspaceModel），
  // 因此刷新需要覆盖 project 下所有 workspace，而不是只看 activeWorkspace。
  useEffect(() => {
    const refreshWorkspace = (workspace: WorkspaceModel) => {
      const multiRepoModel = workspace.multiRepoModel;
      for (const node of multiRepoModel.allRepoNodes) {
        multiRepoModel.getGitModel(node.gitRepoPath).triggerDebouncedRefresh();
      }
    };
    const refreshAllProjectWorkspaces = (projectId: number | string) => {
      const target = appController.projects.find(p => p.id === projectId);
      if (!target) return;
      for (const ws of target.workspaces) {
        refreshWorkspace(ws);
      }
    };
    const refreshWorkspaceByPath = (projectId: number | string, workingPath: string) => {
      const target = appController.projects.find(p => p.id === projectId);
      if (!target) return;
      const ws = target.workspaces.find(w => w.path === workingPath);
      if (ws) refreshWorkspace(ws);
    };

    const unsubFile = ipcEvent.on('file:changed', (_, data) => {
      refreshWorkspaceByPath(data.projectId, data.workingPath);
    });

    const unsubGit = ipcEvent.on('git:changed', (_, data) => {
      refreshWorkspaceByPath(data.projectId, data.workingPath);
    });

    const unsubRepoTree = ipcEvent.on('repo:tree-changed', (_, data) => {
      const target = appController.projects.find(p => p.id === data.projectId);
      if (!target) return;
      const ws = target.workspaces.find(w => w.path === data.workingPath);
      if (!ws) return;
      ws.multiRepoModel.setRepoTree(data.tree);
    });

    // Agent（pyagent / ts-agent）通过原生 fs 写文件时，chokidar 事件可能被
    // 去重 / defer / debounce 压制导致 file:changed 丢失；以 checkpoint 兜底。
    // 事件携带 sessionId，优先按 session 精确定位到单个 workspace；仅在映射失败时
    // 退化为 project 级全量刷新，避免同项目所有 sibling worktree 无谓重刷。
    const unsubCheckpoint = ipcEvent.on(
      'session:checkpoint-updated',
      (_, _payload, projectId, sessionId) => {
        const target = appController.projects.find(p => p.id === projectId);
        if (!target) return;
        const ws = sessionId ? target.findWorkspaceBySessionId(sessionId) : undefined;
        if (ws) {
          refreshWorkspace(ws);
          return;
        }
        refreshAllProjectWorkspaces(projectId);
      },
    );

    return () => {
      unsubFile();
      unsubGit();
      unsubRepoTree();
      unsubCheckpoint();
    };
  }, []);

  // 无条件常驻 manager-standalone 的 WorkspaceEditorProvider：Workbench 是
  // Manager / Project 两类窗口的共同根，而 registry 按 workspaceId 隔离，
  // manager-standalone 与其他 workspace 互不影响；Manager 下 feed 点击
  // 文件链接时，getPreferredEditorService 能直接命中 standalone services。
  return (
    <WorkspaceEditorProvider
      workspaceId={STANDALONE_WORKSPACE_ID}
      workingDir={STANDALONE_WORKING_DIR}
      projectId={STANDALONE_PROJECT_ID}
      restoreState={false}
    >
      <AddToChatProvider workspaceId={workspaceId}>
        <ManagerCloudProjectSelectionProvider>
          <WorkbenchLayoutTransition
            controls={<WorkbenchTitleBarControls model={model} />}
            enabled={model.splitPanel.mode !== 'stack'}
            canTransition={!model.splitPanel.dragging}
          >
            <WorkbenchShortcutListener model={model} />
            <div
              className='relative flex h-full w-full overflow-hidden'
              data-detail-fullscreen={model.isDetailFullscreen || undefined}
            >
              <WorkbenchNavigationRail model={model} />
              <div
                className={
                  model.splitPanel.mode === 'stack'
                    ? 'relative min-w-0 flex-1 overflow-hidden'
                    : 'relative min-w-0 flex-1 overflow-hidden pb-2 pr-2'
                }
              >
                <div
                  className={
                    model.splitPanel.mode === 'stack'
                      ? 'relative h-full w-full overflow-hidden'
                      : 'relative h-full w-full overflow-hidden rounded-tr-[12px] rounded-br-[12px] rounded-bl-[12px]'
                  }
                >
                  <WorkbenchSidebarTransitionScope
                    className='relative h-full w-full'
                    style={{
                      ['--sidebar-width' as string]:
                        !embeddedSaaSLayoutActive && model.isSidebarEffectivelyVisible
                          ? `${model.splitPanel.cachedLayout.find(pane => pane.key === 'sidebar')?.width ?? 0}px`
                          : '0px',
                    }}
                  >
                    <SplitPanelView
                      panel={model.splitPanel}
                      paneGroup={{
                        keys: ['main', 'detail'],
                        render: children => (
                          <WorkbenchLayoutTransitionScope>
                            {children}
                          </WorkbenchLayoutTransitionScope>
                        ),
                      }}
                      getPaneStyle={key => {
                        const viewTransitionName =
                          model.splitPanel.mode === 'stack'
                            ? undefined
                            : key === 'sidebar'
                              ? 'workbench-sidebar'
                              : key === 'main'
                                ? 'workbench-main'
                                : key === 'detail'
                                  ? 'workbench-detail'
                                  : undefined;
                        if (embeddedSaaSLayoutActive) {
                          if (key === 'main') {
                            return {
                              viewTransitionName,
                              left: 0,
                              width: '100%',
                              zIndex: 50,
                            };
                          }
                          return {
                            viewTransitionName,
                            visibility: 'hidden',
                            pointerEvents: 'none',
                          };
                        }
                        if (model.isDetailFullscreen) {
                          if (key === 'detail') {
                            return {
                              viewTransitionName,
                              left: 'var(--sidebar-width)',
                              width: 'calc(100% - var(--sidebar-width))',
                              zIndex: 60,
                            };
                          }
                          if (key === 'main') {
                            return {
                              viewTransitionName,
                              visibility: 'hidden',
                              pointerEvents: 'none',
                            };
                          }
                        }
                        return key !== 'sidebar' && bottomTerminalRendered
                          ? {
                              viewTransitionName,
                              paddingBottom: bottomTerminalExpanded ? bottomTerminalHeight : 0,
                              transition: bottomTerminalResizing
                                ? 'none'
                                : `padding-bottom ${BOTTOM_TERMINAL_TRANSITION}`,
                            }
                          : viewTransitionName
                            ? { viewTransitionName }
                            : undefined;
                      }}
                    >
                      {key => {
                        switch (key) {
                          case 'sidebar':
                            return <SidebarView model={model} />;
                          case 'main':
                            return (
                              <MainView
                                model={model}
                                fillWorkspace={embeddedSaaSLayoutActive}
                              />
                            );
                          case 'detail':
                            return <DetailView model={model} />;
                        }
                      }}
                    </SplitPanelView>
                    {bottomTerminalRendered && !embeddedSaaSLayoutActive && (
                      <div
                        className='absolute right-0 bottom-0 left-[var(--sidebar-width)] z-40 overflow-hidden'
                        style={{
                          height: bottomTerminalExpanded ? bottomTerminalHeight : 0,
                          pointerEvents: bottomTerminalExpanded ? 'auto' : 'none',
                          transition: bottomTerminalResizing
                            ? 'none'
                            : `height ${BOTTOM_TERMINAL_TRANSITION}`,
                        }}
                        onTransitionEnd={event => {
                          if (
                            event.propertyName === 'height' &&
                            !model.bottomTerminalOpen &&
                            !bottomTerminalExpanded
                          ) {
                            setBottomTerminalRendered(false);
                          }
                        }}
                      >
                        <ManagerBottomTerminal
                          height={bottomTerminalHeight}
                          onClose={() => model.setBottomTerminalOpen(false)}
                          onResizeStart={handleBottomTerminalResizeStart}
                        />
                      </div>
                    )}
                    {bottomTerminalResizing && !embeddedSaaSLayoutActive && (
                      <div className='absolute inset-0 z-50 cursor-row-resize bg-transparent' />
                    )}
                  </WorkbenchSidebarTransitionScope>
                </div>
              </div>
              <TextSelectionPopover
                hideCreateNewTask={model.activeMainRoute.kind === 'manager-session'}
              />
              {activeOnboardingConfig ? (
                <OnboardingTourOverlay config={activeOnboardingConfig} />
              ) : null}
              <QuickAccessWidget
                visible={quickAccessService.visible}
                items={quickAccessService.items}
                query={quickAccessService.query}
                loading={quickAccessService.loading}
                placeholder={quickAccessService.getPlaceholder()}
                onQueryChange={(q: string) => quickAccessService.search(q)}
                onSelect={handleQuickAccessSelect}
                onClose={() => quickAccessService.hide()}
              />
              <GlobalConversationSearchWidget />
            </div>
          </WorkbenchLayoutTransition>
        </ManagerCloudProjectSelectionProvider>
      </AddToChatProvider>
    </WorkspaceEditorProvider>
  );
});
