import {
  isSubagentEditorPayload,
  SUBAGENT_EDITOR_DETAIL_TAB_ID,
} from '@verdent/app-shared-ui/subagent-editor';
import { comparer, makeAutoObservable, reaction, runInAction, when } from 'mobx';
import {
  appController,
  type PendingPairingRouteTarget,
  type RouterDelegate,
} from '../../models/AppController';
import type { ProjectModel } from '../../models/ProjectModel';
import { workspaceKey } from '../../models/projectSource';
import { URI } from '../../platform/common/uri';
import { recordBrowserPreviewIntent } from '../../services/editor/BrowserPreviewIntentStore';
import { ipcService } from '../../services/IPCService';
import { workspaceContainerRegistry } from '../../services/WorkspaceContainerRegistry';

import { viewportStore } from '../../utils/viewport';
import { isManagerWindow } from '../../utils/windowRuntime';
import { isConfigurableChannelType } from '../HomePage/channelSetupMeta';
import type { ResizeResult } from '../SplitPanel';
import { SplitPanel } from '../SplitPanel';
import { resolveCatalogMainRouteFallback } from './catalogMainRouteFallback';
import { STANDALONE_WORKSPACE_ID } from './DetailView/views/extension/standaloneEditorIds';
import {
  isDetailKindAvailableForMainRoute,
  isDetailPanelAvailableForMainRoute,
  resolveMainRouteCatalog,
  type SidebarCatalog,
} from './detailRouteAvailability';
import { resolveDetailRouteScopeKey } from './detailRouteScope';
import type { NewTaskProjectRuntime } from './MainView/views/newTaskProjectRuntime';
import {
  getMainTabId,
  isMainTabRoute,
  MAIN_TAB_ORIGIN_ID,
  type MainTabRoute,
} from './mainRouteTabs';
import {
  type LegacyProjectsRouteCandidate,
  loadMainSurfaceRouteState,
  type ProjectsSurfaceRoute,
  qualifyProjectsSurfaceRoute,
  saveMainSurfaceRouteState,
} from './mainSurfaceRouteState';
import {
  type ResolvedDefaultManagerMainRoute,
  type ResolvedManagerRoute,
  resolveDefaultManagerMainRouteFromState,
  resolveDefaultManagerRouteFromState,
} from './managerRouteResolution';
import { projectRefFromMainRoute } from './projectRouteRef';
import { isPendingRoute } from './projectTaskPending';
import {
  loadTerminalOpenState,
  resolveTerminalScopeKey,
  serializeTerminalOpenState,
  TERMINAL_OPEN_STORAGE_KEY,
} from './terminalScope';
import type {
  DetailRoute,
  DetailRouteKind,
  DetailRouteOf,
  ExtensionRouteKind,
  MainRoute,
  MainRouteKind,
  MainRouteOf,
} from './types';

const STORAGE_KEY = 'verdent.workbench.sizes';
const DEFAULT_SIDEBAR_WIDTH = 240;
const DEFAULT_MAIN_RATIO = 1;
const DEFAULT_DETAIL_RATIO = 0.4;
const WIDE_DETAIL_KINDS: readonly string[] =['extension-browser',
'extension-editor',
'extension-longrun-pulse'];
const FULLSCREEN_DETAIL_KINDS = new Set<DetailRouteKind>(['extension-browser',
'extension-editor']);
const WIDE_DETAIL_RATIO = 9;

function isFullscreenDetailKind(kind: DetailRouteKind | null): boolean {
  return kind !== null && FULLSCREEN_DETAIL_KINDS.has(kind);
}

type WorkbenchPaneKey = 'sidebar' | 'main' | 'detail';
type ExtensionDetailTabKind = Exclude<ExtensionRouteKind, 'extension-launcher'>;

type ExtensionDetailTab = {
  id: string;
  kind: ExtensionDetailTabKind;
  payload?: Record<string, unknown>;
};

/** Chat-like main routes — ones that host a chatbox where mentions can be inserted. */
type ChatRoute = Extract<MainRoute, { kind: 'manager-session' | 'project-task' }>;
type ProjectScopedMainRoute =
  | MainRouteOf<'project-task'>
  | (MainRouteOf<'new-task'> & { projectId: number });

type ProjectCatalogKnowledge = 'pending' | 'authoritative' | 'unavailable';

export interface LongRunPulseSessionContext {
  sessionId: string;
  title: string | null;
}

function isChatRoute(route: MainRoute): route is ChatRoute {
  return route.kind === 'manager-session' || route.kind === 'project-task';
}

function isProjectScopedMainRoute(route: MainRoute | null): route is ProjectScopedMainRoute {
  return (
    route?.kind === 'project-task' ||
    (route?.kind === 'new-task' && route.projectId !== undefined)
  );
}

function resolveLongRunPulseSessionContext(_route: MainRoute): LongRunPulseSessionContext | null {
  return null;
}

function normalizePersistedDetailRoute(
  route: DetailRoute,
  mainRoute: MainRoute | null,
  sidebarCatalog: SidebarCatalog,
): DetailRoute | null {
  if (!isDetailKindAvailableForMainRoute(route.kind, mainRoute, sidebarCatalog)) {
    return null;
  }
  if (route.kind !== 'extension-longrun-pulse') return route;

  const context = mainRoute ? resolveLongRunPulseSessionContext(mainRoute) : null;
  if (!context) return null;
  return { kind: 'extension-longrun-pulse', sessionId: context.sessionId };
}

interface PersistedSizes {
  sidebarWidth: number;
  mainRatio: number;
  detailRatio: number;
  detailVisible?: boolean;
}

function loadSizes(): PersistedSizes {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw)
      return {
        sidebarWidth: DEFAULT_SIDEBAR_WIDTH,
        mainRatio: DEFAULT_MAIN_RATIO,
        detailRatio: DEFAULT_DETAIL_RATIO,
      };
    const parsed = JSON.parse(raw) as Partial<PersistedSizes>;
    return {
      sidebarWidth: parsed.sidebarWidth ?? DEFAULT_SIDEBAR_WIDTH,
      mainRatio: parsed.mainRatio ?? DEFAULT_MAIN_RATIO,
      detailRatio: parsed.detailRatio ?? DEFAULT_DETAIL_RATIO,
      detailVisible: parsed.detailVisible,
    };
  } catch {
    return {
      sidebarWidth: DEFAULT_SIDEBAR_WIDTH,
      mainRatio: DEFAULT_MAIN_RATIO,
      detailRatio: DEFAULT_DETAIL_RATIO,
    };
  }
}

/* -------------------------------------------------------------------------
 * Detail-pane persistence (separate from sizes / activeRoute).
 *
 * Stores three things under one localStorage key:
 *   - payloadByKind: global per-kind最近 payload (URL / 文件路径 etc.), so tab
 *     toggles inside one task restore context; also reused across tasks.
 *   - perRoute: bucketed by the main route key. Each bucket records whether
 *     the detail pane was open and which detail tab was active when the user
 *     last touched this route. Switching tasks restores each task's own pane.
 *   - recentRouteKeys: LRU order for capping perRoute size.
 *
 * Why a separate key: `sizes` is pure layout; `activeRoute` is a single value.
 * Bucketing per route requires a map, so kept isolated for clean LRU + future
 * eviction policy.
 * ------------------------------------------------------------------------- */
const DETAIL_STORAGE_KEY = 'verdent.workbench.detailState';
const MAX_PER_ROUTE_ENTRIES = 50;

type RouteKey = string; // `project:{projectId}` | `project-longrun:{projectId}:{sessionId}` | `manager-session:{id}` | 'default'

interface PerRouteDetailState {
  visible: boolean;
  activeKind: DetailRouteKind | null;
  /** Extension detail tabs opened under this route (per-manager / per-project). */
  tabs?: ExtensionDetailTab[];
}

interface PersistedDetailState {
  payloadByKind: Partial<Record<DetailRouteKind, Record<string, unknown>>>;
  perRoute: Record<RouteKey, PerRouteDetailState>;
  recentRouteKeys: RouteKey[];
}

function isSubagentEditorTab(tab: ExtensionDetailTab): boolean {
  return tab.kind === 'extension-editor' && isSubagentEditorPayload(tab.payload);
}

function emptyDetailState(): PersistedDetailState {
  return { payloadByKind: {}, perRoute: {}, recentRouteKeys: [] };
}

function loadDetailState(): PersistedDetailState {
  try {
    const raw = localStorage.getItem(DETAIL_STORAGE_KEY);
    if (!raw) return emptyDetailState();
    const parsed = JSON.parse(raw) as Partial<PersistedDetailState>;
    const payloadByKind =
      parsed.payloadByKind && typeof parsed.payloadByKind === 'object' ? parsed.payloadByKind : {};
    const perRoute = parsed.perRoute && typeof parsed.perRoute === 'object' ? parsed.perRoute : {};
    const persistedEditorWasSubagent = isSubagentEditorPayload(payloadByKind['extension-editor']);
    const sanitizedPerRoute = Object.fromEntries(
      Object.entries(perRoute).map(([key, bucket]) => {
        const tabs = (bucket.tabs ?? []).filter(
          tab => isKnownDetailKind(tab.kind) && !isSubagentEditorTab(tab),
        );
        const activeEditorWasSubagent =
          bucket.activeKind === 'extension-editor' &&
          (persistedEditorWasSubagent || (bucket.tabs ?? []).some(tab => isSubagentEditorTab(tab)));
        const activeKind = isKnownDetailKind(bucket.activeKind)
          ? bucket.activeKind
          : tabs[0]?.kind ?? null;
        return [
          key,
          activeEditorWasSubagent
            ? { ...bucket, visible: false, activeKind: null, tabs }
            : { ...bucket, tabs, activeKind, visible: bucket.visible && activeKind !== null },
        ];
      }),
    );
    const sanitizedPayloadByKind = Object.fromEntries(
      Object.entries(payloadByKind).filter(([kind]) => isKnownDetailKind(kind)),
    );
    if (persistedEditorWasSubagent) {
      delete sanitizedPayloadByKind['extension-editor'];
    }
    return {
      payloadByKind: sanitizedPayloadByKind,
      perRoute: sanitizedPerRoute,
      recentRouteKeys: Array.isArray(parsed.recentRouteKeys) ? parsed.recentRouteKeys : [],
    };
  } catch {
    return emptyDetailState();
  }
}

function saveDetailState(state: PersistedDetailState): void {
  try {
    localStorage.setItem(DETAIL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota / private mode
  }
}

/**
 * 当前合法的 detail route kind 集合。localStorage 里可能残留旧版本已下线 / 改名
 * 的 kind（例如重构掉的 'task-detail'），还原时如果不过滤，DetailView 会因为
 * `detailRouteMap[kind]` 为 undefined 静默 return null，表现为右栏整块空白。
 */
const KNOWN_DETAIL_KINDS: ReadonlySet<DetailRouteKind> = new Set<DetailRouteKind>(['extension-launcher',
'extension-longrun-pulse',
'extension-browser',
'extension-editor',
'extension-terminal',
'extension-knowledge']);

function isKnownDetailKind(kind: unknown): kind is DetailRouteKind {
  return typeof kind === 'string' && KNOWN_DETAIL_KINDS.has(kind as DetailRouteKind);
}

/**
 * `extension-browser` 的 url/nonce 是"打开 URL"一次性指令，跨 project 恢复时
 * 不能回放，否则会把上一个 project 的 URL 带到新 project。其他 kind 原样恢复。
 */
function restorePayloadForKind(
  kind: DetailRouteKind,
  payload: Record<string, unknown>,
): Record<string, unknown> {
  if (kind === 'extension-browser') {
    const { projectId, projectSource, managerSessionId } = payload;
    const restored: Record<string, unknown> = {};
    if (projectId !== undefined) restored.projectId = projectId;
    if (projectSource !== undefined) restored.projectSource = projectSource;
    if (managerSessionId !== undefined) restored.managerSessionId = managerSessionId;
    return restored;
  }
  return payload;
}

function createSplitPanel(
  sizes: PersistedSizes,
  onResizeEnd: (sizes: ResizeResult<WorkbenchPaneKey>) => void,
) {
  return new SplitPanel<WorkbenchPaneKey>({
    panes: [
      // sidebar 在 stack(窄屏) 模式下作为左侧抽屉覆盖；在 split 模式下还是常规 px 面板。
      {
        key: 'sidebar',
        unit: 'px',
        size: sizes.sidebarWidth,
        min: 240,
        max: 520,
        stackOverlay: true,
      },
      { key: 'main', unit: 'ratio', size: sizes.mainRatio, min: 376 },
      {
        key: 'detail',
        unit: 'ratio',
        size: sizes.detailRatio,
        min: 520,
        visible: sizes.detailVisible ?? true,
      },
    ],
    onResizeEnd,
  });
}

class WorkbenchModel {
  private _activeRoute: MainRoute | null = null;
  private _retainedManagerRoute: MainRouteOf<'manager-session'> | null = null;
  private _projectsCatalogRoute: ProjectsSurfaceRoute | null = null;
  private _retainedKnowledgeRoute: MainRouteOf<'knowledge-bases'> | null = null;
  private legacyProjectsRouteCandidate: LegacyProjectsRouteCandidate | null = null;
  projectsNewTaskRuntime: NewTaskProjectRuntime = 'local';
  /** Previous route; used to fall back to a chat-like route when the current one isn't one. */
  private _previousRoute: MainRoute | null = null;
  /** Closable utility surfaces hosted inside the main pane. */
  mainTabs: MainTabRoute[] = [];
  /** Chat/task surface restored after the last main utility tab closes. */
  private _mainTabReturnRoute: MainRoute | null = null;
  /** Desktop split mode only: temporarily let the detail pane occupy the full workbench. */
  private _detailFullscreen = false;
  /**
   * 用户手动收起右栏后，在显式重新打开前保持收起。
   *
   * Detail bucket 会按 manager / project 记忆各自内容；切换左侧目录时不能让目标
   * bucket 里旧的 visible=true 覆盖用户刚刚做出的关闭操作。
   */
  private _detailClosedByUser = false;
  activeDetailRoute: DetailRoute | null = { kind: 'extension-launcher' };
  extensionDetailTabs: ExtensionDetailTab[] = [];
  readonly splitPanel: SplitPanel<WorkbenchPaneKey>;
  /** Per-kind 最近一次的 detail payload；tab 切回来时恢复上下文。 */
  private detailPayloadByKind = new Map<DetailRouteKind, Record<string, unknown>>();
  /** In-memory mirror of `verdent.workbench.detailState`; persisted via `saveDetailState`. */
  private detailStateCache: PersistedDetailState = emptyDetailState();
  /** Detail bucket currently materialized in the right pane. */
  private appliedDetailRouteKey: RouteKey = 'default';
  /** Manager 上下文下已打开的项目编辑器 Tab（按打开顺序的 projectId 列表）。 */
  managerEditorProjectTabs: number[] = [];
  /** Manager 上下文下 editor tab 的统一顺序，包含 Manager standalone tab 与项目 tab。 */
  managerEditorTabOrder: Array<number | 'manager'> = [];
  /** Manager standalone editor tab 绑定的 manager session。 */
  managerStandaloneSessionId: string | null = null;
  /** 当前激活的 manager 项目编辑器 Tab。 */
  activeManagerEditorProjectId: number | null = null;
  /** 无归属路由（pending project / new-task / 空态视图）下的全局终端开关兜底值，不持久化。 */
  private _fallbackTerminalOpen = false;
  /** 按 scope（project:<id> / manager:<id>）隔离记忆的终端开关状态，持久化到 localStorage。 */
  private _terminalOpenByScope: Map<string, boolean> = loadTerminalOpenState();
  sidebarCatalog: 'managers' | 'projects' = (() => {
    const saved = localStorage.getItem('verdent:sidebar-active-tab');
    return saved === 'managers' ? ('managers' as const) : ('projects' as const);
  })();

  setSidebarCatalog(tab: 'managers' | 'projects') {
    if (tab === this.sidebarCatalog) return;

    this.retainMainSurfaceRoute(this.activeMainRoute);
    const previousKey = this.activeDetailRouteKey;
    this.persistDetailState();
    this.sidebarCatalog = tab;
    localStorage.setItem('verdent:sidebar-active-tab', tab);

    const nextKey = this.activeDetailRouteKey;
    if (previousKey !== nextKey) {
      const keepLauncherVisible =
        this.activeMainRoute.kind === 'new-task' && this.splitPanel.isVisible('detail');
      const hasTargetBucket = Boolean(this.detailStateCache.perRoute[nextKey]);
      this.applyDetailBucket(nextKey);
      if (!hasTargetBucket && keepLauncherVisible) {
        this.activeDetailRoute = { kind: 'extension-launcher' };
        this.splitPanel.setVisible('detail', true);
        this.persistDetailState();
      }
    }
  }

  navigateToCatalog(tab: SidebarCatalog): void {
    const preserveDetailVisibility = isDetailPanelAvailableForMainRoute(this.activeMainRoute);
    const wasDetailOpen = this.isDetailOpen;
    this.setSidebarCatalog(tab);

    if (tab === 'projects' && this.legacyProjectsRouteCandidate) {
      const previousKey = resolveDetailRouteScopeKey(this._activeRoute, this.sidebarCatalog);
      this._previousRoute = this._activeRoute;
      this._activeRoute = null;
      if (previousKey !== this.activeDetailRouteKey) {
        this.applySettledDetailScope();
      }
      this.focusMainPaneAfterNavigation();
    } else if (tab === 'projects') {
      const route = this.reconcileProjectsCatalogRoute();
      this._projectsCatalogRoute = route;
      if (route.kind === 'project-task') {
        const { kind: _, ...payload } = route;
        this.openProjectTaskRoute(payload);
      } else {
        const { kind: _, ...payload } = route;
        this.openMain('new-task', payload);
      }
    } else {
      const retained = this._retainedManagerRoute;
      const exists = appController.managerSession.managerSessions.some(
        session => session.id === retained?.id,
      );
      if (retained && exists) {
        const { kind: _, ...payload } = retained;
        this.openMain('manager-session', payload);
      } else {
        this._retainedManagerRoute = null;
        this.openDefaultManagerRoute();
      }
    }

    if (preserveDetailVisibility && wasDetailOpen !== this.isDetailOpen) {
      this.toggleDetail();
    }
  }

  private getProjectCatalogKnowledge(source: 'local' | 'cloud'): ProjectCatalogKnowledge {
    if (source !== 'local') return 'unavailable';
    if (appController.projectsLoadError) return 'unavailable';
    return appController.projectsLoading ? 'pending' : 'authoritative';

  }

  private focusMainPaneAfterNavigation(): void {
    if (this.splitPanel.mode !== 'stack') return;
    this.splitPanel.closeDrawer();
    this.splitPanel.setActiveStackPane('main');
  }

  private reconcileProjectsCatalogRoute(
    route: ProjectsSurfaceRoute | null = this._projectsCatalogRoute,
  ): ProjectsSurfaceRoute {
    if (!route || ('projectSource' in route && route.projectSource === 'cloud')) return { kind: 'new-task' };
    if (route.kind === 'project-task' && isPendingRoute(route)) return route;
    if (route.kind === 'new-task' && route.projectId === undefined) return route;
    const projectRef = projectRefFromMainRoute(route);
    if (!projectRef) return { kind: 'new-task' };
    const project = appController.getProjectByRef(projectRef);
    if (!project) {
      if (this.getProjectCatalogKnowledge(projectRef.source) !== 'authoritative') return route;
      return { kind: 'new-task' };
    }

    if (route.kind === 'new-task') {
      const workspaceId = route.workspaceId
        ? project.visibleWorkspaces.find(workspace => workspace.id === route.workspaceId)?.id
        : undefined;
      return {
        ...route,
        projectSource: projectRef.source,
        workspaceId,
      };
    }

    const session = project.findSessionById(route.taskId);
    if (!session || session.archived) {
      if (this.getProjectCatalogKnowledge(projectRef.source) !== 'authoritative') return route;
      const workspace = project.baseWorkspace ?? project.activeWorkspace;
      return {
        kind: 'new-task',
        projectId: project.id,
        projectSource: projectRef.source,
        ...(workspace ? { workspaceId: workspace.id } : {}),
      };
    }

    const workspace = project.findWorkspaceBySessionId(session.id);
    return {
      ...route,
      projectSource: projectRef.source,
      workspaceId: workspace?.id,
    };
  }

  private persistMainSurfaceRoutes(): void {
    saveMainSurfaceRouteState(
      {
        version: 2,
        managers: this._retainedManagerRoute,
        projects: this._projectsCatalogRoute,
      },
      this.legacyProjectsRouteCandidate !== null,
    );
  }

  private migrateLegacyProjectsRouteWhenDataReady(): void {
    const candidate = this.legacyProjectsRouteCandidate;
    if (!candidate) return;

    void when(
      () =>
        this.getProjectCatalogKnowledge('local') === 'authoritative',
      () => {
        if (this.legacyProjectsRouteCandidate !== candidate) return;
        const localProject = appController.getProjectByRef({
          source: 'local',
          projectId: candidate.projectId,
        });
        this._projectsCatalogRoute =
          localProject
            ? this.reconcileProjectsCatalogRoute(
                candidate.taskId
                  ? {
                      kind: 'project-task',
                      projectId: localProject.id,
                      projectSource: 'local',
                      taskId: candidate.taskId,
                    }
                  : {
                      kind: 'new-task',
                      projectId: localProject.id,
                      projectSource: 'local',
                    },
              )
            : { kind: 'new-task' };
        this.legacyProjectsRouteCandidate = null;
        if (this.sidebarCatalog === 'projects' && this._activeRoute === null) {
          this.navigateToCatalog('projects');
        } else {
          this.persistMainSurfaceRoutes();
        }
      },
    );
  }

  setProjectsNewTaskRuntime(runtime: NewTaskProjectRuntime): void {
    this.projectsNewTaskRuntime = runtime;
  }

  constructor() {
    const sizes = loadSizes();
    this.splitPanel = createSplitPanel(sizes, s => this.persistSizes(s));
    // Initial mode follows viewport: mobile (<768) → stack; tablet/desktop → split.
    // Stack 下 sidebar 始终保持 visible=true（抽屉常驻挂载），开/合靠 drawerOpen；
    // 否则 SidebarControls 依据 visible 判断"是否收起"，抽屉关闭后按钮会永久消失。
    if (viewportStore.isMobile) {
      this.splitPanel.setMode('stack');
      this.splitPanel.setVisible('sidebar', true);
      this.splitPanel.closeDrawer();
      this.splitPanel.setVisible('detail', false);
    }
    const persistedRoutes = loadMainSurfaceRouteState();
    this._retainedManagerRoute = persistedRoutes.state.managers;
    this.legacyProjectsRouteCandidate = persistedRoutes.legacyProjectsCandidate;
    const persistedProjectsRoute = persistedRoutes.state.projects;
    this._projectsCatalogRoute = persistedProjectsRoute;
    this._activeRoute =
      this.sidebarCatalog === 'projects'
        ? persistedProjectsRoute
        : this._retainedManagerRoute;
    this.hydrateDetailFromStorage();
    makeAutoObservable(this);
    // React to viewport breakpoint changes (window resize across the 768px line).
    reaction(
      () => viewportStore.isMobile,
      isMobile => this.applyViewportMode(isMobile),
    );
    // Drive macOS native sidebar vibrancy from the sidebar's effective visibility.
    // Vibrancy keeps the WindowServer compositing the desktop behind the window
    // every frame; toggling it off when the sidebar is collapsed noticeably
    // reduces GPU/WindowServer load. Stack mode treats the sidebar as a drawer,
    // so vibrancy follows drawerOpen instead of pane visibility there.
    // In web mode `client.setSidebarVibrancy` is gated to a no-op by
    // containerGate (`'web-noop'` policy), so this reaction stays branchless.
    reaction(
      () => this.isSidebarEffectivelyVisible,
      visible => {
        ipcService.client.setSidebarVibrancy(visible);
      },
      { fireImmediately: true },
    );
    // Detail-pane state persistence:
    //   - explicit calls in openDetail/updateDetailContext/closeDetail cover
    //     payload + active-kind mutations (Map isn't observed by default).
    //   - this reaction covers programmatic / shortcut toggles where neither
    //     openDetail nor closeDetail runs (e.g. SplitPanel hotkey).
    reaction(
      () => ({
        visible: this.splitPanel.isVisible('detail'),
        activeKind: this.activeDetailRoute?.kind ?? null,
      }),
      state => {
        if (!state.visible || !isFullscreenDetailKind(state.activeKind)) {
          this._detailFullscreen = false;
        }
        this.persistDetailState();
      },
      { equals: (a, b) => a.visible === b.visible && a.activeKind === b.activeKind },
    );
    // When the main route changes across physical route buckets, load the
    // matching detail scope. Ordinary project sessions intentionally keep a
    // project-level bucket; LongRun same-project scope switching is reconciled
    // after openMain() settles so session metadata changes don't re-enter the
    // route switch.
    reaction(
      () => resolveDetailRouteScopeKey(this._activeRoute, this.sidebarCatalog),
      (newKey, prevKey) => {
        if (newKey === prevKey) return;
        this.applyDetailBucket(this.activeDetailRouteKey);
      },
    );
    // Defer to a microtask so that `appController` (imported via a circular
    // module graph) has finished its TDZ initialization before `when()`/`reaction()`
    // synchronously evaluates its predicate.
    queueMicrotask(() => {
      this.migrateLegacyProjectsRouteWhenDataReady();
      this.bindLongRunPulseSessionContextToDetailRoute();
      this.bindActiveProjectRouteReconciliation();
      this.validatePersistedManagerRouteWhenDataReady();
      this.validatePersistedDetailRouteWhenDataReady();
      this.bindManagerSetupChannelTypeToRoute();
    });
  }

  /**
   * Cold-start hydration of detail state from localStorage.
   *
   * MUST run before `makeAutoObservable` so the restoration assignments don't
   * trigger reactions that would write the just-loaded values back out.
   */
  private hydrateDetailFromStorage(): void {
    this.detailStateCache = loadDetailState();
    for (const [kind, payload] of Object.entries(this.detailStateCache.payloadByKind)) {
      if (!isKnownDetailKind(kind)) continue;
      if (payload && typeof payload === 'object') {
        this.detailPayloadByKind.set(kind, payload);
      }
    }
    const mainRouteSnapshot =
      this._activeRoute ?? resolveCatalogMainRouteFallback(this.sidebarCatalog, null);
    const key = resolveDetailRouteScopeKey(this._activeRoute, this.sidebarCatalog);
    this.appliedDetailRouteKey = key;
    if (!isDetailPanelAvailableForMainRoute(mainRouteSnapshot)) {
      this.extensionDetailTabs = [];
      this.activeDetailRoute = null;
      this.splitPanel.setVisible('detail', false);
      return;
    }
    const bucket = this.detailStateCache.perRoute[key];
    if (!bucket) return;
    this.extensionDetailTabs = (bucket.tabs ?? []).filter(tab =>
      isDetailKindAvailableForMainRoute(tab.kind, mainRouteSnapshot, this.sidebarCatalog),
    );
    this.splitPanel.setVisible('detail', bucket.visible);
    if (bucket.activeKind && isKnownDetailKind(bucket.activeKind)) {
      const payload = this.detailPayloadByKind.get(bucket.activeKind) ?? {};
      this.activeDetailRoute = normalizePersistedDetailRoute(
        {
          kind: bucket.activeKind,
          ...restorePayloadForKind(bucket.activeKind, payload),
        } as DetailRoute,
        // Constructor-time hydration must not resolve the appController-backed
        // fallback route through the circular module graph.
        mainRouteSnapshot,
        this.sidebarCatalog,
      );
      if (this.activeDetailRoute) {
        this.ensureExtensionDetailTab(this.activeDetailRoute);
      } else {
        this.activeDetailRoute = { kind: 'extension-launcher' };
      }
    } else {
      this.activeDetailRoute = null;
    }
    if (
      this.extensionDetailTabs.length !== (bucket.tabs ?? []).length ||
      (Boolean(bucket.activeKind) && this.activeDetailRoute?.kind === 'extension-launcher')
    ) {
      this.detailStateCache.perRoute[key] = {
        visible: this.splitPanel.isVisible('detail'),
        activeKind: this.activeDetailRoute?.kind ?? null,
        tabs: this.extensionDetailTabs,
      };
      saveDetailState(this.detailStateCache);
    }
  }

  /**
   * Apply the persisted bucket for a route key. Used by the route-change
   * reaction so switching task A↔B restores each side's own detail pane.
   * Missing bucket → reset detail pane to defaults so a never-visited route
   * doesn't inherit the previous route's detail state.
   */
  private applyDetailBucket(key: RouteKey): void {
    this.appliedDetailRouteKey = key;
    if (!isDetailPanelAvailableForMainRoute(this._activeRoute)) {
      this._detailFullscreen = false;
      this.extensionDetailTabs = [];
      this.activeDetailRoute = null;
      this.splitPanel.setVisible('detail', false);
      return;
    }
    const bucket = this.detailStateCache.perRoute[key];
    if (!bucket) {
      this.extensionDetailTabs = [];
      if (!this._detailClosedByUser && this.tryOpenLongRunPulseDetail()) return;
      this.splitPanel.setVisible('detail', false);
      this.activeDetailRoute = null;
      return;
    }
    this.extensionDetailTabs = (bucket.tabs ?? []).filter(tab =>
      isDetailKindAvailableForMainRoute(tab.kind, this._activeRoute, this.sidebarCatalog),
    );
    this.splitPanel.setVisible('detail', bucket.visible && !this._detailClosedByUser);
    if (bucket.activeKind && isKnownDetailKind(bucket.activeKind)) {
      const payload = this.detailPayloadByKind.get(bucket.activeKind) ?? {};
      const route = this.normalizeDetailRouteForActiveMainRoute({
        kind: bucket.activeKind,
        ...restorePayloadForKind(bucket.activeKind, payload),
      } as DetailRoute);
      this.activeDetailRoute = route;
      if (route) {
        this.ensureExtensionDetailTab(route);
      }
      if (!route) this.activeDetailRoute = { kind: 'extension-launcher' };
    } else {
      this.activeDetailRoute = null;
    }
    if (
      this.extensionDetailTabs.length !== (bucket.tabs ?? []).length ||
      (Boolean(bucket.activeKind) && this.activeDetailRoute?.kind === 'extension-launcher')
    ) {
      this.persistDetailState();
    }
  }

  private bindActiveProjectRouteReconciliation(): void {
    reaction(
      () => {
        const current = this._activeRoute;
        if (!isProjectScopedMainRoute(current)) return null;
        if (current.kind === 'project-task' && isPendingRoute(current)) return null;
        const projectRef = projectRefFromMainRoute(current);
        if (!projectRef) return null;
        // Read readiness even when the target is present in a startup snapshot.
        this.getProjectCatalogKnowledge(projectRef.source);
        // getProjectByRef is an action-backed lookup, so explicitly observe the
        // source collection that can invalidate its result.
        void (appController.projects);
        return this.reconcileProjectsCatalogRoute(qualifyProjectsSurfaceRoute(current));
      },
      reconciled => {
        if (!reconciled || !isProjectScopedMainRoute(this._activeRoute)) return;
        runInAction(() => {
          if (
            reconciled.kind === 'project-task' &&
            (appController.activeProject?.id !== reconciled.projectId ||
              appController.activeProject?.sourceKind !== reconciled.projectSource ||
              appController.activeProject?.activeSessionId !== reconciled.taskId)
          ) {
            const selected = appController.activateSessionRef(
              {
                source: reconciled.projectSource,
                projectId: reconciled.projectId,
                sessionId: reconciled.taskId,
              },
              reconciled.workspaceId,
            );
            if (!selected) return;
          }
          this._projectsCatalogRoute = reconciled;
          this._activeRoute = reconciled;
        });
        this.persistMainSurfaceRoutes();
        this.reconcileDetailRouteAfterMainRouteSettles(reconciled);
      },
      { fireImmediately: true, equals: comparer.structural },
    );
  }

  private validatePersistedManagerRouteWhenDataReady(): void {
    if (this._activeRoute?.kind !== 'manager-session') return;
    void when(
      () => appController.managerSession.managerSessions.length > 0,
      () => {
        const current = this._activeRoute;
        if (!current || current.kind !== 'manager-session') return;
        const sessions = appController.managerSession.managerSessions;
        if (!sessions.some(s => s.id === current.id)) {
          this.clearPersistedManagerRoute();
        }
      },
    );
  }

  private clearPersistedManagerRoute(): void {
    runInAction(() => {
      this._activeRoute = null;
      this._retainedManagerRoute = null;
    });
    this.persistMainSurfaceRoutes();
  }

  private bindLongRunPulseSessionContextToDetailRoute(): void {
    reaction(
      () => this.longRunPulseSessionContext?.sessionId ?? null,
      () => {
        const route = this._activeRoute;
        if (route?.kind !== 'project-task') return;
        this.reconcileDetailRouteAfterMainRouteSettles(route);
      },
    );
  }

  private validatePersistedDetailRouteWhenDataReady(): void {
    if (this.activeDetailRoute?.kind !== 'extension-longrun-pulse') return;
    if (this.activeMainRoute.kind !== 'project-task') {
      this.closeDetail();
      return;
    }

    void when(
      () => !appController.projectsLoading,
      () => {
        if (this.activeDetailRoute?.kind !== 'extension-longrun-pulse') return;
        const normalized = this.normalizeDetailRouteForActiveMainRoute(this.activeDetailRoute);
        if (!normalized) {
          this.closeDetail();
          return;
        }
        this.activeDetailRoute = normalized;
        this.persistDetailState();
      },
    );
  }

  /**
   * 把旧 Home 路径专用字段 `appController.managerSetupChannelType` 映射到 Workbench 主区路由。
   *
   * 历史上 setup 触发链统一走 `appController.openManagerChannelSetup` → 设字段 →
   * 由 `HomePage` 监听字段并 swap 主区视图。Workbench 路径之前不监听该字段：
   *   - sidebar 只在 `ManagerSection` 兜底"挂出 Active Setup 项做高亮"（注释见 ManagerSection.tsx）；
   *   - 主区路由不会自动切到 channel-setup，导致 GatewaySection / NavigationBar 等"连接"
   *     按钮在 manager window 内点击像没反应（实际只是字段被设上但路由没动）。
   *
   * 这里在 manager window 内反向监听该字段，统一收口：所有走 `openManagerChannelSetup`
   * 的入口（Settings GatewaySection、NavigationBar/ChannelSelector、consumePendingManagerChannelSetup
   * 启动时回放的 pending）都会自动切到 `channel-setup` 主区视图。
   */
  private bindManagerSetupChannelTypeToRoute(): void {
    reaction(
      () => ({
        channelType: appController.managerSetupChannelType,
        managerSessionId: appController.managerSetupSessionId,
      }),
      ({ channelType, managerSessionId }) => {
        if (!channelType || !isConfigurableChannelType(channelType)) return;
        if (!isManagerWindow()) return;
        // 已经在该 channelType 的 setup 路由上：不重复打断（避免 reaction 触发自身或
        // 多次 setManagerSetupChannelType 时不必要的 _previousRoute 抖动）。
        const current = this._activeRoute;
        if (
          current?.kind === 'channel-setup' &&
          current.channelType === channelType &&
          current.managerSessionId === managerSessionId
        ) {
          return;
        }
        this.openMain('channel-setup', {
          channelType,
          managerSessionId: managerSessionId ?? undefined,
        });
      },
    );
  }

  private lastPreviewNonce = 0;

  createRouterDelegate(): RouterDelegate {
    return {
      onSubagentEditorsClosed: servicesKey => {
        const tab = this.extensionDetailTabs.find(tab => tab.id === SUBAGENT_EDITOR_DETAIL_TAB_ID);
        const payload = tab?.payload;
        if (!tab || typeof payload?.projectId !== 'number' || typeof payload.workspaceId !== 'string') return;
        if (workspaceKey({ source: payload.projectSource === 'cloud' ? 'cloud' : 'local',
          projectId: payload.projectId, workspaceId: payload.workspaceId }) === servicesKey) {
          this.closeExtensionDetailTab(tab.id);
        }
      },
      openPreview: request => {
        if (request.projectRef && !appController.getProjectByRef(request.projectRef)) throw new Error('Preview project is unavailable');
        const openBrowser = (url: string) => {
          this.lastPreviewNonce = Math.max(Date.now(), this.lastPreviewNonce + 1);
          this.openDetail('extension-browser', {
            url, nonce: this.lastPreviewNonce, title: request.title, routes: request.routes,
            resourceKey: request.resourceKey,
            sourceDocument: request.sourceDocument,
            ...(request.projectRef
              ? { projectId: request.projectRef.projectId, projectSource: request.projectRef.source }
              : {}),
            previewPending: request.previewPending, previewError: request.previewError,
          });
        };
        if (request.url.startsWith('file:') && request.projectRef?.source !== 'cloud') {
          const filePath = URI.parse(request.url).fsPath;
          if (request.preferSystemOpen) {
            return ipcService.file.openPath(filePath).then(() => {});
          }
          openBrowser(request.url);
          return;
        }
        openBrowser(request.url);
      },
      openEditor: request => {
        if (request.target.kind === 'standalone') {
          if (this.activeMainRoute.kind === 'manager-session') this.openManagerStandaloneEditor();
          else this.openDetail('extension-editor', { standalone: true });
        } else {
          const { ref } = request.target;
          const project = appController.getProjectByRef(ref);
          const workspace = project?.findWorkspaceById(ref.workspaceId);
          if (!workspace) throw new Error('Editor workspace is unavailable');
          workspace.layout.setDetailPanelActiveTab('editor');
          if (request.presentation === 'project' && this.activeMainRoute.kind === 'manager-session') {
            this.openManagerProjectEditor(ref.projectId, ref.workspaceId, request.fileTreeVisible);
          } else {
            this.openDetail('extension-editor', {
              projectId: ref.projectId, projectSource: ref.source, workspaceId: ref.workspaceId,
              fileTreeVisible: request.fileTreeVisible, leftPanelTab: request.leftPanelTab,
              editorMode: request.editorMode,
            });
          }
        }
        const route = this.activeMainRoute;
        const detail = this.activeDetailRoute;
        return () => this.activeMainRoute === route && this.activeDetailRoute === detail;
      },
      openTask: (projectId, sessionId, workspaceId, projectSource = 'local') => {
        if (projectSource !== 'local') throw new Error('Cloud projects are no longer supported');
        const isManagerProject =
          appController.managerSession.project?.id === projectId;
        if (isManagerProject) {
          appController.requestSidebarCatalogTab('managers');
          this.openMain('manager-session', { id: sessionId });
        } else {
          this.openProjectTaskRoute({
            projectId,
            projectSource,
            taskId: sessionId,
            workspaceId,
          });
        }
      },
      openNewTask: (projectId, workspaceId, projectSource = 'local') => {
        appController.requestSidebarCatalogTab('projects');
        this.openMain('new-task', {
          projectId,
          projectSource,
          workspaceId,
        });
      },
      openManagerSession: (sessionId, channelId) => {
        appController.requestSidebarCatalogTab('managers');
        if (channelId) {
          void appController.managerSession.switchSession(sessionId, channelId);
        } else {
          void appController.managerSession.switchSession(sessionId, null);
        }
        this.openMain('manager-session', { id: sessionId });
      },
      openPendingPairing: (channel: PendingPairingRouteTarget) => {
        appController.requestSidebarCatalogTab('managers');
        appController.managerSession.selectGatewayChannel(null);
        appController.gateway.selectPendingChannel(channel.id);
        this.openMain('pending-pairing', {
          pendingId: channel.id,
          channelType: channel.channelType,
          senderId: channel.sender.id,
          targetId: channel.target.id,
        });
      },
      openIntegration: (projectRef, catalogTab) => {
        this.openMain('integration', {
          ...(projectRef ? { projectRef } : {}),
          ...(catalogTab ? { catalogTab } : {}),
        });
      },
      openKnowledge: (deepLink, title) => {
        this.openDetail('extension-knowledge', {
          deepLink,
          title: title?.trim() || 'Knowledge',
        });
      },
      getVisibleSessionId: () => {
        const route = this.activeMainRoute;
        if (route.kind === 'project-task') {
          return route.taskId;
        }
        if (route.kind === 'manager-session') {
          return route.id;
        }
        return null;
      },
      getVisibleConversationTarget: () => {
        const route = this.activeMainRoute;
        if (route.kind === 'project-task' || route.kind === 'new-task') {
          return {
            kind: 'worker',
            projectRef: projectRefFromMainRoute(route) ?? undefined,
            ...(route.kind === 'project-task' ? { sessionId: route.taskId } : {}),
          };
        }
        return {
          kind: 'manager',
          sessionId:
            route.kind === 'manager-session'
              ? route.id
              : appController.managerSession.session?.id,
        };
      },
    };
  }

  openProjectTask(project: ProjectModel, taskId: string, workspaceId?: string): boolean {
    return this.openProjectTaskRoute({
      projectId: project.id,
      projectSource: project.sourceKind,
      taskId,
      workspaceId,
    });
  }

  openProjectTaskRoute(payload: Omit<MainRouteOf<'project-task'>, 'kind'>): boolean {
    const route: MainRouteOf<'project-task'> = { kind: 'project-task', ...payload };
    if (!isPendingRoute(route)) {
      const ref = {
        source: route.projectSource ?? 'local',
        projectId: route.projectId,
        sessionId: route.taskId,
      };
      if (!appController.activateSessionRef(ref, route.workspaceId)) return false;
      route.projectSource = ref.source;
      route.workspaceId = appController
        .getProjectByRef(ref)
        ?.findWorkspaceBySessionId(ref.sessionId)?.id;
    }
    if (isPendingRoute(route)) appController.invalidateSessionSelection();
    appController.requestSidebarCatalogTab('projects');
    this.commitMainRoute('project-task', route);
    return true;
  }

  replacePendingProjectTask(
    taskId: string,
    next: MainRouteOf<'project-task'> | MainRouteOf<'new-task'>,
  ): boolean {
    const current = this._activeRoute;
    if (current?.kind !== 'project-task' || !isPendingRoute(current) || current.taskId !== taskId) {
      return false;
    }
    if (next.kind === 'project-task') return this.openProjectTaskRoute(next);
    this.openMain('new-task', next);
    return true;
  }

  get previousMainRoute(): MainRoute | null {
    return this._previousRoute;
  }

  get retainedManagerRoute(): MainRouteOf<'manager-session'> | null {
    return this._retainedManagerRoute;
  }

  get retainedProjectRoute(): MainRouteOf<'project-task'> | null {
    return this._projectsCatalogRoute?.kind === 'project-task'
      ? this._projectsCatalogRoute
      : null;
  }

  get retainedKnowledgeRoute(): MainRouteOf<'knowledge-bases'> | null {
    return this._retainedKnowledgeRoute;
  }

  /**
   * The route explicitly set via openMain(). null means no explicit route has been set
   * (UI layer will fall back via activeMainRoute). Data-layer logic that checks
   * "is this session currently active?" should read this instead of activeMainRoute,
   * because activeMainRoute's fallback depends on the appController singleton.
   */
  get explicitActiveRoute(): MainRoute | null {
    return this._activeRoute;
  }

  /**
   * 中栏当前路由。默认态：
   *   1. 显式设置过 → 用显式值（manager-session 路由会验证 session 是否仍存在）
   *   2. 否则兜底到 manager 第一个 session
   */
  get activeMainRoute(): MainRoute {
    if (this._activeRoute) {
      if (this._activeRoute.kind === 'manager-session') {
        const { id } = this._activeRoute;
        const workspace = appController.managerSession.workspace;
        // Only invalidate when the workspace is loaded and the session is
        // genuinely absent — otherwise a cold-start race (workspace not yet
        // hydrated) would silently replace the restored route with the
        // first-session fallback.
        if (workspace && !workspace.findSessionById(id)) {
          return this.resolveDefaultManagerRoute() ?? { kind: 'new-task' };
        }
      }
      return this._activeRoute;
    }
    return resolveCatalogMainRouteFallback(this.sidebarCatalog, this.resolveDefaultManagerRoute());
  }

  get shouldRenderManagerLoading(): boolean {
    if (!isManagerWindow()) return false;
    if (this.sidebarCatalog === 'projects') return false;
    const route = this._activeRoute;
    if (!route) {
      return this.resolveDefaultManagerRoute() === null;
    }
    if (route.kind !== 'manager-session') return false;
    const workspace = appController.managerSession.workspace;
    return (
      !!workspace &&
      !workspace.findSessionById(route.id) &&
      this.resolveDefaultManagerRoute() === null
    );
  }

  resolveDefaultManagerRoute(): ResolvedManagerRoute | null {
    const workspace = appController.managerSession.workspace;
    return resolveDefaultManagerRouteFromState({
      workspaceReady: !!workspace,
      sessionIds: workspace?.managerSessions.map(session => session.id) ?? [],
      initialActiveSessionId: appController.managerSession.initialActiveSessionId,
      selectedSessionId: appController.managerSession.session?.id,
      recentSessionId: appController.managerSession.managerSessions[0]?.id,
    });
  }

  resolveDefaultManagerMainRoute(): ResolvedDefaultManagerMainRoute {
    const workspace = appController.managerSession.workspace;
    return resolveDefaultManagerMainRouteFromState({
      workspaceReady: !!workspace,
      sessionIds: workspace?.managerSessions.map(session => session.id) ?? [],
      initialActiveSessionId: appController.managerSession.initialActiveSessionId,
      selectedSessionId: appController.managerSession.session?.id,
      recentSessionId: appController.managerSession.managerSessions[0]?.id,
    });
  }

  openDefaultManagerRoute(): void {
    const route = this.resolveDefaultManagerMainRoute();
    if (route.kind === 'manager-session') {
      this.openMain('manager-session', { id: route.id });
      return;
    }
    this.openMain('new-task', {});
  }

  get longRunPulseSessionContext(): LongRunPulseSessionContext | null {
    return resolveLongRunPulseSessionContext(this.activeMainRoute);
  }

  private get activeDetailRouteKey(): RouteKey {
    const route = this._activeRoute;
    if (route?.kind === 'project-task') {
      const longRunContext = resolveLongRunPulseSessionContext(route);
      const routeProjectKey = resolveDetailRouteScopeKey(route, this.sidebarCatalog);
      if (longRunContext) {
        return `${routeProjectKey}:longrun:${longRunContext.sessionId}`;
      }
    }
    return resolveDetailRouteScopeKey(route, this.sidebarCatalog);
  }

  private retainMainSurfaceRoute(route: MainRoute): void {
    if (route.kind === 'manager-session') {
      this._retainedManagerRoute = route;
    } else if (route.kind === 'project-task') {
      this._projectsCatalogRoute = qualifyProjectsSurfaceRoute(route);
    } else if (route.kind === 'knowledge-bases') {
      this._retainedKnowledgeRoute = route;
    } else if (
      route.kind === 'new-task' &&
      resolveMainRouteCatalog(route, this.sidebarCatalog) === 'projects'
    ) {
      this._projectsCatalogRoute = qualifyProjectsSurfaceRoute(route);
    }
  }

  resetRoute(): void {
    this._activeRoute = null;
    this._previousRoute = null;
    this.mainTabs = [];
    this._mainTabReturnRoute = null;
    this._retainedManagerRoute = null;
    this._projectsCatalogRoute = null;
    this._retainedKnowledgeRoute = null;
    this.legacyProjectsRouteCandidate = null;
    this.persistMainSurfaceRoutes();
  }

  openMain<K extends Exclude<MainRouteKind, 'project-task'>>(
    kind: K,
    payload: Omit<MainRouteOf<K>, 'kind'>,
  ): void {
    appController.invalidateSessionSelection();
    this.commitMainRoute(kind, payload);
  }

  private commitMainRoute<K extends MainRouteKind>(
    kind: K,
    payload: Omit<MainRouteOf<K>, 'kind'>,
  ): void {
    this.retainMainSurfaceRoute(this.activeMainRoute);
    const prevKey = resolveDetailRouteScopeKey(this._activeRoute, this.sidebarCatalog);
    const previousRoute = this._activeRoute;
    const keepNewTaskLauncherVisible =
      previousRoute?.kind === 'new-task' &&
      kind === 'new-task' &&
      this.activeDetailRoute?.kind === 'extension-launcher' &&
      this.splitPanel.isVisible('detail');
    this._previousRoute = this._activeRoute;
    const route = { kind, ...payload } as unknown as MainRoute;
    if (isMainTabRoute(route)) {
      const previousVisibleRoute = this.activeMainRoute;
      if (!isMainTabRoute(previousVisibleRoute)) {
        this._mainTabReturnRoute = previousVisibleRoute;
      }
      const tabId = getMainTabId(route);
      const existingIndex = this.mainTabs.findIndex(tab => getMainTabId(tab) === tabId);
      if (existingIndex >= 0) {
        this.mainTabs[existingIndex] = route;
      } else {
        this.mainTabs.push(route);
      }
    }
    this._activeRoute = route;
    this.retainMainSurfaceRoute(route);
    if (!isDetailPanelAvailableForMainRoute(route)) {
      this._detailFullscreen = false;
      this.extensionDetailTabs = [];
      this.activeDetailRoute = null;
      this.splitPanel.setVisible('detail', false);
    }
    // 路由切换时先把目标 project 桶的状态加载到当前 detail pane，再做后续 payload 同步；
    // 否则 updateDetailContext 触发的 persistDetailState 会用"上一项目折叠后"的 visibility
    // 写进新项目桶，等 routeKey reaction 异步触发 applyDetailBucket 时桶已被污染。
    const newKey = resolveDetailRouteScopeKey(route, this.sidebarCatalog);
    if (prevKey !== newKey) {
      const hasTargetBucket = Boolean(this.detailStateCache.perRoute[newKey]);
      this.applySettledDetailScope();
      if (!hasTargetBucket && keepNewTaskLauncherVisible) {
        this.activeDetailRoute = { kind: 'extension-launcher' };
        this.splitPanel.setVisible('detail', true);
        this.persistDetailState();
      }
    }
    // 仅在携带 project 上下文的路由上同步 detail 上下文，避免把一些不具备这些字段的路由
    // （如 skills / integration / channel-setup / pending-pairing）带进来触发类型错误。
    const routeCatalog = resolveMainRouteCatalog(route, this.sidebarCatalog);
    if (
      route.kind === 'project-task' ||
      (route.kind === 'new-task' && routeCatalog === 'projects')
    ) {
      this.legacyProjectsRouteCandidate = null;
      const context = {
        projectId: route.projectId,
        projectSource: route.projectSource,
        workspaceId: route.workspaceId,
      };
      this.updateDetailContext('extension-editor', context);
      this.updateDetailContext('extension-terminal', context);
      // Project 路由：browser 走纯 project scope，清掉可能残留的 manager scope。
      this.updateDetailContext('extension-browser', {
        projectId: route.projectId,
        projectSource: route.projectSource,
        managerSessionId: undefined,
      });
    }
    if (route.kind === 'manager-session') {
      // 把 browser detail 上下文显式 scope 到该 manager session：projectId 取
      // 当前 managerProject，managerSessionId 取路由上的 session id（权威值，不依赖
      // activeSession 的切换时序）。ExtensionBrowserView 据此严格隔离到该 manager
      // 自己的 tab 集合，绝不回退到全局 activeProject，避免右侧仍展示 project 的浏览器。
      this.updateDetailContext('extension-browser', {
        projectId: appController.managerProject?.id,
        projectSource: appController.managerProject?.sourceKind,
        managerSessionId: route.id,
      });
    }
    this.persistMainSurfaceRoutes();
    this.reconcileDetailRouteAfterMainRouteSettles(route);
    // Stack 模式：sidebar 是覆盖在 main 上的抽屉。任何来自 sidebar 的导航
    //（点 task、Skills、Templates、Manager session 等）都应顺手关掉抽屉，
    // 把焦点切回 main，否则用户点完 sidebar 链接后还要再手动关一次抽屉。
    this.focusMainPaneAfterNavigation();
  }

  get activeMainTabId(): string | null {
    const route = this.activeMainRoute;
    if (route.kind === 'knowledge-bases' || route.kind === 'enterprise') return null;
    if (isMainTabRoute(route)) return getMainTabId(route);
    return this.mainTabOriginRoute ? MAIN_TAB_ORIGIN_ID : null;
  }

  /** Original conversation surface pinned before the closable utility tabs. */
  get mainTabOriginRoute(): MainRoute | null {
    if (this.mainTabs.length === 0) return null;
    return this._mainTabReturnRoute;
  }

  activateMainTab(tabId: string): void {
    if (tabId === MAIN_TAB_ORIGIN_ID) {
      this.openMainTabOriginRoute();
      return;
    }
    const route = this.mainTabs.find(tab => getMainTabId(tab) === tabId);
    if (!route) return;
    this.openMainTabRoute(route);
  }

  closeMainTab(tabId: string): void {
    if (tabId === MAIN_TAB_ORIGIN_ID) return;
    const index = this.mainTabs.findIndex(tab => getMainTabId(tab) === tabId);
    if (index < 0) return;
    const wasActive = this.activeMainTabId === tabId;
    this.mainTabs.splice(index, 1);
    if (!wasActive) {
      if (this.mainTabs.length === 0) this._mainTabReturnRoute = null;
      return;
    }

    const adjacentTab = this.mainTabs[index] ?? this.mainTabs[index - 1];
    if (adjacentTab) {
      this.openMainTabRoute(adjacentTab);
      return;
    }

    this.openMainTabOriginRoute();
  }

  private openMainTabOriginRoute(): void {
    const returnRoute = this._mainTabReturnRoute;
    if (!returnRoute) return;
    const preserveOrigin = this.mainTabs.length > 0;
    this._mainTabReturnRoute = null;
    if (returnRoute?.kind === 'project-task') {
      if (preserveOrigin) this._mainTabReturnRoute = returnRoute;
      this.openProjectTaskRoute({
        projectId: returnRoute.projectId,
        projectSource: returnRoute.projectSource,
        taskId: returnRoute.taskId,
        workspaceId: returnRoute.workspaceId,
        pendingMessage: returnRoute.pendingMessage,
        pendingImagesCount: returnRoute.pendingImagesCount,
      });
      return;
    }
    if (returnRoute?.kind === 'manager-session') {
      if (preserveOrigin) this._mainTabReturnRoute = returnRoute;
      this.openMain('manager-session', {
        id: returnRoute.id,
        messageId: returnRoute.messageId,
        channelId: returnRoute.channelId,
      });
      return;
    }
    if (returnRoute?.kind === 'new-task') {
      if (preserveOrigin) this._mainTabReturnRoute = returnRoute;
      this.openMain('new-task', {
        projectId: returnRoute.projectId,
        workspaceId: returnRoute.workspaceId,
        projectSource: returnRoute.projectSource,
      });
      return;
    }
    if (preserveOrigin) this._mainTabReturnRoute = returnRoute;
    this.openDefaultManagerRoute();
  }

  private openMainTabRoute(route: MainTabRoute): void {
    switch (route.kind) {
      case 'skills':
        this.openMain('skills', { catalogTab: route.catalogTab });
        return;
      case 'integration':
        this.openMain('integration', {
          projectRef: route.projectRef,
          catalogTab: route.catalogTab,
        });
        return;
    }
  }

  private reconcileDetailRouteAfterMainRouteSettles(route: MainRoute): void {
    queueMicrotask(() => {
      if (this._activeRoute !== route) return;
      runInAction(() => {
        this.applySettledDetailScope();
      });
    });
  }

  private applySettledDetailScope(): void {
    const key = this.activeDetailRouteKey;
    if (this.appliedDetailRouteKey !== key) {
      this.applyDetailBucket(key);
      return;
    }

    const currentDetailRoute = this.activeDetailRoute;
    const normalized = currentDetailRoute
      ? this.normalizeDetailRouteForActiveMainRoute(currentDetailRoute)
      : null;

    if (!normalized || normalized.kind !== currentDetailRoute?.kind) {
      this.applyDetailBucket(key);
      return;
    }

    if (
      normalized.kind === 'extension-longrun-pulse' &&
      currentDetailRoute.kind === 'extension-longrun-pulse' &&
      normalized.sessionId !== currentDetailRoute.sessionId
    ) {
      this.applyDetailBucket(key);
      return;
    }
  }

  /**
   * Resolve where "Add to chat" / skill mention should be inserted.
   * Priority:
   *   1. current route is chat-like → current
   *   2. previous route is chat-like → previous
   *   3. first manager session fallback
   *   4. null (no chat available)
   */
  resolveChatTarget(): ChatRoute | null {
    const active = this.activeMainRoute;
    if (isChatRoute(active)) return active;
    if (this._previousRoute && isChatRoute(this._previousRoute)) return this._previousRoute;
    const firstSession = appController.managerSession.managerSessions[0];
    if (firstSession) return { kind: 'manager-session', id: firstSession.id };
    return null;
  }

  /**
   * Resolve which manager session should host a schedule-creation draft.
   * Narrower than `resolveChatTarget`: project-task routes are skipped because
   * scheduled tasks always belong to a manager session.
   * Priority:
   *   1. current route is manager-session → current
   *   2. previous route is manager-session → previous
   *   3. first manager session fallback
   *   4. null (no manager session available)
   */
  resolveManagerChatTarget(): { id: string } | null {
    const active = this.activeMainRoute;
    if (active.kind === 'manager-session') return { id: active.id };
    if (this._previousRoute?.kind === 'manager-session') {
      return { id: this._previousRoute.id };
    }
    const firstSession = appController.managerSession.managerSessions[0];
    if (firstSession) return { id: firstSession.id };
    return null;
  }

  openDetail<K extends DetailRouteKind>(kind: K, payload: Omit<DetailRouteOf<K>, 'kind'>): void {
    const longRunPulseContext =
      kind === 'extension-longrun-pulse' ? this.longRunPulseSessionContext : null;
    if (kind === 'extension-longrun-pulse' && !longRunPulseContext) {
      this.closeDetail();
      return;
    }
    this._detailClosedByUser = false;

    let effectivePayload: Record<string, unknown> =
      kind === 'extension-longrun-pulse' && longRunPulseContext
        ? { sessionId: longRunPulseContext.sessionId }
        : payload;
    const effectiveHasPayload = Object.keys(effectivePayload).length > 0;

    // Browser url/nonce are one-shot open commands often issued without scope
    // (e.g. the agent's open_in_browser auto-open). Re-attach the current
    // browser scope (projectId/managerSessionId, set by openMain) so the open
    // lands in the active manager session's tab set instead of leaking to the
    // globally-active project.
    if (kind === 'extension-browser' && effectiveHasPayload) {
      const prev = this.detailPayloadByKind.get('extension-browser') ?? {};
      effectivePayload = {
        ...(prev.projectId !== undefined ? { projectId: prev.projectId } : {}),
        ...(prev.projectSource !== undefined ? { projectSource: prev.projectSource } : {}),
        ...(prev.managerSessionId !== undefined ? { managerSessionId: prev.managerSessionId } : {}),
        ...effectivePayload,
      };
      console.info(
        `[browser-new-tab] phase=workbench.open-detail project=${effectivePayload.projectSource ?? 'local'}:${effectivePayload.projectId ?? '-'} manager=${effectivePayload.managerSessionId ?? '-'} url=${effectivePayload.url ?? '-'} nonce=${effectivePayload.nonce ?? '-'} routes=${Array.isArray(effectivePayload.routes) ? effectivePayload.routes.map(route => (typeof route === 'object' && route !== null && 'path' in route ? String(route.path) : '?')).join(',') : '-'}`,
      );
    }

    // 带 payload 就记住，后续 tab 切回来能恢复；
    // 但过滤掉 transient flag（如 standalone），避免污染缓存导致普通打开路由异常。
    if (
      effectiveHasPayload &&
      !(kind === 'extension-editor' && isSubagentEditorPayload(effectivePayload))
    ) {
      const { standalone: _standalone, ...cacheable } = effectivePayload;
      if (Object.keys(cacheable).length > 0) {
        this.detailPayloadByKind.set(kind, cacheable);
      }
    }

    // 再点当前 tab 且没新 payload → 只确保 detail 展开，避免双击 tab/icon 折叠面板
    if (!effectiveHasPayload && this.activeDetailRoute?.kind === kind) {
      this.splitPanel.setVisible('detail', true);
      this.persistDetailState();
      return;
    }

    // No payload means "restore the last payload for this detail kind".
    // Browser is the exception: url/nonce are one-shot open commands, so
    // restorePayloadForKind drops them when the user simply switches tabs.
    const restored = effectiveHasPayload
      ? effectivePayload
      : restorePayloadForKind(kind, this.detailPayloadByKind.get(kind) ?? {});
    this.activeDetailRoute = this.normalizeDetailRouteForActiveMainRoute({
      kind,
      ...restored,
    } as unknown as DetailRoute);
    if (!this.activeDetailRoute) {
      this.splitPanel.setVisible('detail', false);
      this.persistDetailState();
      return;
    }
    if (
      this.activeDetailRoute.kind === 'extension-browser' &&
      this.activeDetailRoute.url &&
      this.activeDetailRoute.managerSessionId &&
      !this.activeDetailRoute.sourceDocument
    ) {
      recordBrowserPreviewIntent({
        managerSessionId: this.activeDetailRoute.managerSessionId,
        projectId: this.activeDetailRoute.projectId,
        projectSource: this.activeDetailRoute.projectSource,
        title: this.activeDetailRoute.title,
        url: this.activeDetailRoute.url,
        routes: this.activeDetailRoute.routes,
      });
    }
    this.ensureExtensionDetailTab(this.activeDetailRoute);
    const wasHidden = !this.splitPanel.isVisible('detail');
    this.splitPanel.setVisible('detail', true);
    // Stack 模式下打开 detail = 把焦点切到 detail（main 隐藏到后面），
    // 并顺手关掉 sidebar 抽屉，避免抽屉盖在新打开的 detail 上。
    if (this.splitPanel.mode === 'stack') {
      this.splitPanel.setActiveStackPane('detail');
      this.splitPanel.closeDrawer();
    }
    this.persistDetailState();
    if (WIDE_DETAIL_KINDS.includes(kind) && wasHidden) {
      const persisted = loadSizes();
      const hasUserSize = persisted.detailRatio !== DEFAULT_DETAIL_RATIO;
      if (!hasUserSize) {
        this.splitPanel.resize('detail', WIDE_DETAIL_RATIO);
      }
    }
  }

  private isExtensionDetailTabKind(kind: DetailRouteKind): kind is ExtensionDetailTabKind {
    return (
      kind === 'extension-pulse' ||
      kind === 'extension-longrun-pulse' ||
      kind === 'extension-browser' ||
      kind === 'extension-editor' ||
      kind === 'extension-terminal' ||
      kind === 'extension-knowledge'
    );
  }

  getDetailTabId(route: DetailRoute): string {
    if (route.kind === 'extension-browser' && route.sourceDocument && route.resourceKey) {
      return `source-document:${route.resourceKey}`;
    }
    if (route.kind === 'extension-editor' && route.editorMode === 'subagent') {
      return SUBAGENT_EDITOR_DETAIL_TAB_ID;
    }
    if (route.kind === 'extension-terminal') {
      const tabId =
        typeof route.tabId === 'string' && route.tabId.length > 0 ? route.tabId : route.kind;
      return tabId;
    }
    return route.kind;
  }

  private ensureExtensionDetailTab(route: DetailRoute): void {
    if (!this.isExtensionDetailTabKind(route.kind)) return;
    const id = this.getDetailTabId(route);
    const { kind, ...payload } = route as DetailRoute & Record<string, unknown>;
    if (!this.isExtensionDetailTabKind(kind)) return;
    const existingIndex = this.extensionDetailTabs.findIndex(tab => tab.id === id);
    if (existingIndex >= 0) {
      const updatesExistingPayload =
        kind === 'extension-editor' ||
        kind === 'extension-knowledge' ||
        (kind === 'extension-browser' && 'sourceDocument' in payload);
      if (!updatesExistingPayload) return;
      const existing = this.extensionDetailTabs[existingIndex];
      const nextTab: ExtensionDetailTab = {
        ...existing,
        payload: Object.keys(payload).length > 0 ? payload : undefined,
      };
      this.extensionDetailTabs = this.extensionDetailTabs.map((tab, index) =>
        index === existingIndex ? nextTab : tab,
      );
      this.persistDetailState();
      return;
    }
    const tab: ExtensionDetailTab = {
      id,
      kind,
      payload: Object.keys(payload).length > 0 ? payload : undefined,
    };
    this.extensionDetailTabs = [...this.extensionDetailTabs, tab];
    this.persistDetailState();
  }

  ensureDetailTab<K extends DetailRouteKind>(
    kind: K,
    payload: Omit<DetailRouteOf<K>, 'kind'>,
  ): void {
    const route = this.normalizeDetailRouteForActiveMainRoute({
      kind,
      ...payload,
    } as unknown as DetailRoute);
    if (!route || !this.isExtensionDetailTabKind(route.kind)) return;
    this.ensureExtensionDetailTab(route);
  }

  closeExtensionDetailTab(tabId: string): void {
    const index = this.extensionDetailTabs.findIndex(tab => tab.id === tabId);
    if (index === -1) return;
    const tab = this.extensionDetailTabs[index];
    const nextTabs = this.extensionDetailTabs.filter(item => item.id !== tabId);
    this.extensionDetailTabs = nextTabs;
    this.persistDetailState();
    if (
      this.activeDetailRoute?.kind !== tab.kind ||
      this.getDetailTabId(this.activeDetailRoute) !== tabId
    ) {
      return;
    }
    const fallback = nextTabs[Math.min(index, nextTabs.length - 1)];
    if (fallback) {
      this.openDetail(fallback.kind, fallback.payload ?? {});
      return;
    }
    this.closeDetail();
  }

  private normalizeDetailRouteForActiveMainRoute(route: DetailRoute): DetailRoute | null {
    if (!isDetailKindAvailableForMainRoute(route.kind, this.activeMainRoute, this.sidebarCatalog)) {
      return null;
    }
    if (route.kind !== 'extension-longrun-pulse') return route;

    const context = this.longRunPulseSessionContext;
    if (!context) return null;
    return { kind: 'extension-longrun-pulse', sessionId: context.sessionId };
  }

  private tryOpenLongRunPulseDetail(): boolean {
    const context = this.longRunPulseSessionContext;
    if (!context) return false;

    this._detailClosedByUser = false;
    this.activeDetailRoute = {
      kind: 'extension-longrun-pulse',
      sessionId: context.sessionId,
    };
    const wasHidden = !this.splitPanel.isVisible('detail');
    this.splitPanel.setVisible('detail', true);
    this.persistDetailState();

    if (wasHidden) {
      const persisted = loadSizes();
      const hasUserSize = persisted.detailRatio !== DEFAULT_DETAIL_RATIO;
      if (!hasUserSize) {
        this.splitPanel.resize('detail', WIDE_DETAIL_RATIO);
      }
    }
    return true;
  }

  /**
   * 更新 detail 路由的 payload 与缓存，但**不改变 detail 面板显隐**。
   * 用于"上下文变化但用户没要求打开 detail"的场景——比如切换 project/session 时，
   * 让将来打开 detail 时直接定位到新上下文。
   */
  updateDetailContext<K extends DetailRouteKind>(
    kind: K,
    payload: Omit<DetailRouteOf<K>, 'kind'>,
  ): void {
    if (Object.keys(payload).length === 0) return;
    this.detailPayloadByKind.set(kind, payload as Record<string, unknown>);
    if (this.activeDetailRoute?.kind === kind) {
      this.activeDetailRoute = { kind, ...payload } as unknown as DetailRoute;
      if (this.splitPanel.isVisible('detail')) {
        this.persistDetailState();
      } else {
        this.persistDetailPayloads();
      }
      return;
    }
    this.persistDetailPayloads();
  }

  closeDetail(): void {
    this._detailFullscreen = false;
    this._detailClosedByUser = true;
    this.activeDetailRoute = null;
    this.splitPanel.setVisible('detail', false);
    // Stack 模式：关 detail 后必须把焦点还给 main，否则 stack 会停留在空 detail 层。
    if (this.splitPanel.mode === 'stack') {
      this.splitPanel.setActiveStackPane('main');
    }
    this.persistDetailState();
  }

  /**
   * Manager 上下文下打开某个项目的编辑器：追加/激活项目 Tab，并展开 editor detail。
   * 切 Tab 即切文件树根目录由 ExtensionEditorView 按 activeManagerEditorProjectId 渲染。
   */
  openManagerProjectEditor(
    projectId: number,
    workspaceId?: string,
    fileTreeVisible?: boolean,
  ): void {
    if (!this.managerEditorProjectTabs.includes(projectId)) {
      this.managerEditorProjectTabs = [...this.managerEditorProjectTabs, projectId];
    }
    if (!this.managerEditorTabOrder.includes(projectId)) {
      this.managerEditorTabOrder = [...this.managerEditorTabOrder, projectId];
    }
    this.activeManagerEditorProjectId = projectId;
    this.openDetail('extension-editor', { projectId, workspaceId, fileTreeVisible });
  }

  /** Manager 上下文下切回 Manager 自己的 standalone editor。 */
  openManagerStandaloneEditor(sessionId?: string): void {
    if (!this.managerEditorTabOrder.includes('manager')) {
      this.managerEditorTabOrder = [...this.managerEditorTabOrder, 'manager'];
    }
    if (sessionId) {
      this.managerStandaloneSessionId = sessionId;
    }
    this.activeManagerEditorProjectId = null;
    this.openDetail('extension-editor', { standalone: true });
  }

  /** 关闭 Manager standalone tab；若当前激活则顺移到相邻 tab。 */
  closeManagerStandaloneEditor(): void {
    const index = this.managerEditorTabOrder.indexOf('manager');
    if (index === -1) return;
    const nextOrder = this.managerEditorTabOrder.filter(tab => tab !== 'manager');
    this.managerEditorTabOrder = nextOrder;
    this.managerStandaloneSessionId = null;
    workspaceContainerRegistry
      .get(STANDALONE_WORKSPACE_ID)
      ?.editorService.getOrCreateGroup('default')
      .closeAllEditors(true);
    if (this.activeManagerEditorProjectId !== null) return;
    const fallback = nextOrder[Math.min(index, nextOrder.length - 1)];
    if (typeof fallback === 'number') {
      const project = appController.projectByIdMap.get(fallback);
      this.activeManagerEditorProjectId = fallback;
      this.updateDetailContext('extension-editor', {
        projectId: fallback,
        workspaceId: project?.activeWorkspace?.id,
      });
      return;
    }
    this.activeManagerEditorProjectId = null;
    this.closeDetail();
  }

  /** 关闭 Manager editor 区域的全部 tabs，并收起右侧 detail 面板。 */
  closeAllManagerEditorTabs(): void {
    const projectIds = [...this.managerEditorProjectTabs];
    for (const projectId of projectIds) {
      const project = appController.projectByIdMap.get(projectId);
      const workspaceKey = project?.activeWorkspace?.key;
      if (!workspaceKey) continue;
      workspaceContainerRegistry
        .get(workspaceKey)
        ?.editorService.getOrCreateGroup('default')
        .closeAllEditors(true);
    }
    this.managerEditorProjectTabs = [];
    this.managerEditorTabOrder = [];
    this.managerStandaloneSessionId = null;
    this.activeManagerEditorProjectId = null;
    workspaceContainerRegistry
      .get(STANDALONE_WORKSPACE_ID)
      ?.editorService.getOrCreateGroup('default')
      .closeAllEditors(true);
    this.closeDetail();
  }

  /** 切换激活的 manager 项目 Tab，并同步 editor detail 上下文。 */
  setActiveManagerProjectTab(projectId: number, workspaceId?: string): void {
    if (!this.managerEditorProjectTabs.includes(projectId)) return;
    this.activeManagerEditorProjectId = projectId;
    this.updateDetailContext('extension-editor', { projectId, workspaceId });
  }

  /** 关闭某个 manager 项目 Tab；若关闭的是激活项则顺移到相邻 Tab，空则清空。 */
  closeManagerProjectTab(projectId: number): void {
    const index = this.managerEditorTabOrder.indexOf(projectId);
    if (index === -1 && !this.managerEditorProjectTabs.includes(projectId)) return;
    const next = this.managerEditorProjectTabs.filter(id => id !== projectId);
    this.managerEditorProjectTabs = next;
    this.managerEditorTabOrder = this.managerEditorTabOrder.filter(tab => tab !== projectId);
    if (this.activeManagerEditorProjectId !== projectId) return;
    const fallback =
      this.managerEditorTabOrder[Math.min(index, this.managerEditorTabOrder.length - 1)];
    if (fallback === 'manager') {
      this.activeManagerEditorProjectId = null;
      this.updateDetailContext('extension-editor', { standalone: true });
      return;
    }
    if (typeof fallback === 'number') {
      const project = appController.projectByIdMap.get(fallback);
      this.activeManagerEditorProjectId = fallback;
      this.updateDetailContext('extension-editor', {
        projectId: fallback,
        workspaceId: project?.activeWorkspace?.id,
      });
      return;
    }
    this.activeManagerEditorProjectId = null;
    this.closeDetail();
  }

  // True iff the sidebar pane is currently presenting content to the user.
  // - non-stack: pane visibility directly drives the layout
  // - stack: the sidebar is rendered as an overlay drawer, so it's only
  //   "visible" when the drawer is actually open
  get isSidebarEffectivelyVisible(): boolean {
    if (this.splitPanel.mode === 'stack') {
      return this.splitPanel.drawerOpen && this.splitPanel.isVisible('sidebar');
    }
    return this.splitPanel.isVisible('sidebar');
  }

  /**
   * 当前底部终端归属的 scope key（project:<id> / manager:<id>），用于按项目 / manager 隔离记忆。
   * 无归属路由（pending project / new-task / 空态视图）返回 null，走全局兜底值。
   */
  private get terminalScopeKey(): string | null {
    return resolveTerminalScopeKey(this.activeMainRoute);
  }

  public get bottomTerminalAvailable(): boolean {
    const route = this.activeMainRoute;
    return !((route.kind === 'project-task' || route.kind === 'new-task') && route.projectSource === 'cloud');
  }

  get bottomTerminalOpen(): boolean {
    if (!this.bottomTerminalAvailable) return false;
    const scopeKey = this.terminalScopeKey;
    if (scopeKey != null) {
      return this._terminalOpenByScope.get(scopeKey) ?? false;
    }
    return this._fallbackTerminalOpen;
  }

  setBottomTerminalOpen(open: boolean): void {
    if (!this.bottomTerminalAvailable) return;
    const scopeKey = this.terminalScopeKey;
    if (scopeKey != null) {
      this._terminalOpenByScope.set(scopeKey, open);
      this.persistTerminalOpenState();
      return;
    }
    this._fallbackTerminalOpen = open;
  }

  toggleBottomTerminal(): void {
    this.setBottomTerminalOpen(!this.bottomTerminalOpen);
  }

  private persistTerminalOpenState(): void {
    try {
      const data = serializeTerminalOpenState(this._terminalOpenByScope);
      localStorage.setItem(TERMINAL_OPEN_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore quota / private mode
    }
  }

  toggleSidebar(): void {
    // Stack 模式下 sidebar 是抽屉：toggle drawer 而不是改 pane 可见性，
    // 否则窄屏切换会与 viewport reaction 抢可见性导致闪烁。
    if (this.splitPanel.mode === 'stack') {
      this.splitPanel.setVisible('sidebar', true);
      this.splitPanel.toggleDrawer();
      return;
    }
    this.splitPanel.setVisible('sidebar', !this.splitPanel.isVisible('sidebar'));
  }

  toggleDetail(): void {
    if (!isDetailPanelAvailableForMainRoute(this.activeMainRoute)) {
      this._detailFullscreen = false;
      this.splitPanel.setVisible('detail', false);
      return;
    }
    if (!this.splitPanel.isVisible('detail') && !this.activeDetailRoute) {
      if (this.tryOpenLongRunPulseDetail()) return;
    }
    const next = !this.splitPanel.isVisible('detail');
    this._detailClosedByUser = !next;
    if (!next) {
      this._detailFullscreen = false;
    }
    this.splitPanel.setVisible('detail', next);
    // Stack 模式下 detail 是堆叠的另一层而非侧栏，必须同步切换焦点：
    //   - 打开 detail → 焦点切到 detail（顺手关 sidebar 抽屉避免遮挡）
    //   - 关闭 detail → 焦点退回 main，否则 stack 仍停在已隐藏的 detail 层
    if (this.splitPanel.mode === 'stack') {
      if (next) {
        this.splitPanel.setActiveStackPane('detail');
        this.splitPanel.closeDrawer();
      } else {
        this.splitPanel.setActiveStackPane('main');
      }
    }
  }

  /**
   * Switch between split (tablet/desktop) and stack (mobile viewport) layouts.
   *
   * Stack 入口：折叠 sidebar drawer + 隐藏 detail；保持 main pane 可见，
   *           并把 stack focus 放到 main 上。
   * Split 入口：恢复 sidebar 像素可见性；detail 由 per-route bucket 接管，
   *           不在这里改，避免覆盖用户在该路由上的偏好。
   */
  private applyViewportMode(isMobile: boolean): void {
    if (isMobile) {
      this._detailFullscreen = false;
      this.splitPanel.setMode('stack');
      this.splitPanel.setActiveStackPane('main');
      // 保持 sidebar pane visible=true；关闭抽屉避免遗留 open 状态。
      this.splitPanel.setVisible('sidebar', true);
      this.splitPanel.closeDrawer();
      this.splitPanel.setVisible('detail', false);
    } else {
      this.splitPanel.setMode('split');
      this.splitPanel.setVisible('sidebar', true);
      // detail 的可见性由当前 route bucket 决定，重新应用一次。
      this.applyDetailBucket(this.activeDetailRouteKey);
    }
  }

  /** Stack 模式下把主区焦点切到 detail（用于"打开右栏即全屏接管"的窄屏交互）。 */
  focusStackPane(key: WorkbenchPaneKey): void {
    if (this.splitPanel.mode !== 'stack') return;
    this.splitPanel.setActiveStackPane(key);
  }

  get isDetailOpen(): boolean {
    return this.splitPanel.isVisible('detail');
  }

  get isLayoutAnimating(): boolean {
    return this.splitPanel.animating;
  }

  get canFullscreenDetail(): boolean {
    return (
      this.splitPanel.mode === 'split' &&
      this.isDetailOpen &&
      isFullscreenDetailKind(this.activeDetailRoute?.kind ?? null)
    );
  }

  get isDetailFullscreen(): boolean {
    return this._detailFullscreen && this.canFullscreenDetail;
  }

  toggleDetailFullscreen(): void {
    if (!this.canFullscreenDetail) return;
    this._detailFullscreen = !this._detailFullscreen;
  }

  get activeProject() {
    const ref = projectRefFromMainRoute(this.activeMainRoute);
    if (ref) return appController.getProjectByRef(ref) ?? null;
    return appController.activeProject;
  }

  private persistSizes(sizes: ResizeResult<WorkbenchPaneKey>): void {
    // Stack 模式不写盘：避免窄屏的强制隐藏覆盖 desktop 的用户尺寸。
    if (this.splitPanel.mode === 'stack') return;
    const data: PersistedSizes = {
      sidebarWidth: sizes.sidebar.value,
      mainRatio: sizes.main.value,
      detailRatio: sizes.detail.value,
      detailVisible: this.splitPanel.isVisible('detail'),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore quota / private mode
    }
  }

  private persistDetailVisible(): void {
    // Stack 模式同样不动 STORAGE_KEY：detail 可见性靠 per-route bucket 兜底。
    if (this.splitPanel.mode === 'stack') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const prev = raw ? (JSON.parse(raw) as Partial<PersistedSizes>) : {};
      const data: PersistedSizes = {
        sidebarWidth: prev.sidebarWidth ?? DEFAULT_SIDEBAR_WIDTH,
        mainRatio: prev.mainRatio ?? DEFAULT_MAIN_RATIO,
        detailRatio: prev.detailRatio ?? DEFAULT_DETAIL_RATIO,
        detailVisible: this.splitPanel.isVisible('detail'),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore quota / private mode
    }
  }

  /**
   * Flush the per-route detail bucket + global per-kind payload map to
   * localStorage. Idempotent. LRU-trims `perRoute` to `MAX_PER_ROUTE_ENTRIES`.
   *
   * Also mirrors the active visibility into the sizes blob's `detailVisible`
   * so cold-start before perRoute hydration uses the latest known default.
   */
  private persistDetailState(): void {
    const key = this.activeDetailRouteKey;
    this.syncDetailPayloadCache();
    const activeSubagentEditor =
      this.activeDetailRoute?.kind === 'extension-editor' &&
      this.activeDetailRoute.editorMode === 'subagent';
    this.detailStateCache.perRoute[key] = {
      visible: activeSubagentEditor ? false : this.splitPanel.isVisible('detail'),
      activeKind: activeSubagentEditor ? null : (this.activeDetailRoute?.kind ?? null),
      tabs: this.extensionDetailTabs.filter(tab => !isSubagentEditorTab(tab)),
    };
    const recent = this.detailStateCache.recentRouteKeys.filter(k => k !== key);
    recent.push(key);
    while (recent.length > MAX_PER_ROUTE_ENTRIES) {
      const dropped = recent.shift();
      if (dropped !== undefined) {
        delete this.detailStateCache.perRoute[dropped];
      }
    }
    this.detailStateCache.recentRouteKeys = recent;
    saveDetailState(this.detailStateCache);
    this.persistDetailVisible();
  }

  private persistDetailPayloads(): void {
    this.syncDetailPayloadCache();
    saveDetailState(this.detailStateCache);
  }

  private syncDetailPayloadCache(): void {
    const payloadByKind: PersistedDetailState['payloadByKind'] = {};
    for (const [kind, payload] of this.detailPayloadByKind.entries()) {
      if (kind === 'extension-editor' && isSubagentEditorPayload(payload)) {
        continue;
      }
      payloadByKind[kind] = payload;
    }
    this.detailStateCache.payloadByKind = payloadByKind;
  }
}

/** Singleton instance used across the app (e.g. to resolve chat targets from non-Workbench code). */
export const workbenchModel = new WorkbenchModel();

/** Alias for cross-component access. Returns the singleton instance. */
function getGlobalWorkbenchModel(): WorkbenchModel {
  return workbenchModel;
}

export type { ChatRoute,WorkbenchPaneKey };
export { getGlobalWorkbenchModel,WorkbenchModel };
