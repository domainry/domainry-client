import { action, observable } from 'mobx';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { appController } from '../../models/AppController';
import { MAIN_TAB_ORIGIN_ID } from './mainRouteTabs';
import { WorkbenchModel } from './WorkbenchModel';

const testState = vi.hoisted(() => ({
  managerWorkspaceReads: 0,
  openPath: vi.fn(),
  getProjectByRef: vi.fn(),
  setCloudProjectsStatus: (_status: string) => {},
  setProjectsLoadError: (_error: unknown) => {},
}));

vi.mock('../../models/AppController', () => {
  const cloudProjectsStatus = observable.box('ready');
  const projectsLoadError = observable.box<unknown>(null);
  testState.setProjectsLoadError = action(error => projectsLoadError.set(error));
  testState.setCloudProjectsStatus = action(status => cloudProjectsStatus.set(status));
  const managerSession = {
    initialActiveSessionId: null,
    managerSessions: [],
    session: null,
  };
  Object.defineProperty(managerSession, 'workspace', {
    get: () => {
      testState.managerWorkspaceReads += 1;
      return undefined;
    },
  });

  return {
    appController: {
      get cloudProjectsStatus() {
        return cloudProjectsStatus.get();
      },
      activateSessionRef: vi.fn(() => true),
      invalidateSessionSelection: vi.fn(),
      requestSidebarCatalogTab: vi.fn(),
      managerSession,
      managerSetupChannelType: null,
      managerSetupSessionId: null,
      projectsLoading: false,
      get projectsLoadError() { return projectsLoadError.get(); },
      getProjectByRef: testState.getProjectByRef,
    },
  };
});

vi.mock('../../services/IPCService', () => ({
  ipcService: {
    client: { setSidebarVibrancy: vi.fn() },
    file: { openPath: testState.openPath },
  },
}));

function persistProjectsRoute(projects: Record<string, unknown>): void {
  localStorage.setItem('verdent:sidebar-active-tab', 'projects');
  localStorage.setItem(
    'verdent.workbench.mainSurfaceRouteState',
    JSON.stringify({ version: 2, managers: null, projects }),
  );
}

describe('WorkbenchModel cold-start detail restore', () => {
  beforeEach(() => {
    localStorage.clear();
    testState.setCloudProjectsStatus('ready');
    testState.setProjectsLoadError(null);
    testState.managerWorkspaceReads = 0;
    testState.getProjectByRef.mockReset();

    testState.openPath.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('starts on Projects instead of the removed Manager catalog', () => {
    const model = new WorkbenchModel();

    expect(model.sidebarCatalog).toBe('projects');
    expect(model.activeMainRoute).toEqual({ kind: 'new-task' });
  });

  it('preserves the Cloud project identity through the integration router delegate', () => {
    const model = new WorkbenchModel();

    model.createRouterDelegate().openIntegration?.({
      source: 'cloud',
      projectId: 42,
    }, 'installed');

    expect(model.explicitActiveRoute).toEqual({
      kind: 'integration',
      projectRef: { source: 'cloud', projectId: 42 },
      catalogTab: 'installed',
    });
  });

  it('opens a Knowledge mention deep link in the right-side reader without leaving chat', () => {
    const model = new WorkbenchModel();
    const deepLink = 'https://knowledge.example.test/?page=one&block=block-1';
    model.openMain('new-task', {});

    model.createRouterDelegate().openKnowledge?.(deepLink, 'Runbook');

    expect(model.explicitActiveRoute).toEqual({ kind: 'new-task' });
    expect(model.activeDetailRoute).toEqual({
      kind: 'extension-knowledge',
      deepLink,
      title: 'Runbook',
    });
    expect(model.extensionDetailTabs).toContainEqual({
      id: 'extension-knowledge',
      kind: 'extension-knowledge',
      payload: { deepLink, title: 'Runbook' },
    });
  });

  it('deduplicates main utility tabs and restores the prior task surface after closing them', () => {
    const model = new WorkbenchModel();
    model.openMain('new-task', {});

    model.openMain('skills', { catalogTab: 'installed' });
    model.openMain('integration', {});
    model.openMain('integration', { catalogTab: 'installed' });

    expect(model.mainTabs.map(tab => tab.kind)).toEqual(['skills', 'integration']);
    expect(model.mainTabOriginRoute).toEqual({ kind: 'new-task' });

    model.activateMainTab(MAIN_TAB_ORIGIN_ID);
    expect(model.explicitActiveRoute).toEqual({ kind: 'new-task' });
    expect(model.activeMainTabId).toBe(MAIN_TAB_ORIGIN_ID);
    model.closeMainTab(MAIN_TAB_ORIGIN_ID);
    expect(model.mainTabs.map(tab => tab.kind)).toEqual(['skills', 'integration']);

    model.activateMainTab('integration');
    model.closeMainTab('integration');
    expect(model.explicitActiveRoute?.kind).toBe('skills');

    model.closeMainTab('skills');
    expect(model.explicitActiveRoute).toEqual({ kind: 'new-task' });
  });

  it.each(['extension-deploy', 'extension-database', 'extension-analytics'])(
    'discards the retired %s tab while retaining local editor state', retiredKind => {
      localStorage.setItem('verdent:sidebar-active-tab', 'managers');
      localStorage.setItem('verdent.workbench.detailState', JSON.stringify({
        payloadByKind: { [retiredKind]: {}, 'extension-editor': { editorMode: 'files' } },
        perRoute: { 'default:managers': {
          visible: true, activeKind: retiredKind,
          tabs: [
            { id: retiredKind, kind: retiredKind },
            { id: 'extension-editor', kind: 'extension-editor', payload: { editorMode: 'files' } },
          ],
        } }, recentRouteKeys: ['default:managers'],
      }));
      const model = new WorkbenchModel();
      expect(model.extensionDetailTabs.map(tab => tab.kind)).toEqual(['extension-editor']);
      expect(model.activeDetailRoute?.kind).not.toBe(retiredKind);
      expect(testState.managerWorkspaceReads).toBe(0);
    },
  );

  it('restores the persisted editor without resolving the appController-backed fallback route', () => {
    localStorage.setItem('verdent:sidebar-active-tab', 'managers');
    localStorage.setItem(
      'verdent.workbench.detailState',
      JSON.stringify({
        payloadByKind: {
          'extension-editor': {
            projectId: 44,
            workspaceId: 'workspace-1',
          },
        },
        perRoute: {
          'default:managers': {
            visible: true,
            activeKind: 'extension-editor',
            tabs: [
              {
                id: 'extension-editor',
                kind: 'extension-editor',
                payload: { projectId: 44, workspaceId: 'workspace-1' },
              },
            ],
          },
        },
        recentRouteKeys: ['default:managers'],
      }),
    );

    const model = new WorkbenchModel();

    expect(testState.managerWorkspaceReads).toBe(0);
    expect(model.activeDetailRoute).toMatchObject({
      kind: 'extension-editor',
      projectId: 44,
      workspaceId: 'workspace-1',
    });
    expect(model.isDetailOpen).toBe(true);
  });

  it('drops a persisted Subagent editor instead of restoring an empty detail pane', () => {
    localStorage.setItem('verdent:sidebar-active-tab', 'managers');
    localStorage.setItem(
      'verdent.workbench.detailState',
      JSON.stringify({
        payloadByKind: {
          'extension-editor': {
            editorMode: 'subagent',
            workspaceId: 'workspace-1',
          },
        },
        perRoute: {
          'default:managers': {
            visible: true,
            activeKind: 'extension-editor',
            tabs: [
              {
                id: 'extension-editor',
                kind: 'extension-editor',
                payload: {
                  editorMode: 'subagent',
                  workspaceId: 'workspace-1',
                },
              },
            ],
          },
        },
        recentRouteKeys: ['default:managers'],
      }),
    );

    const model = new WorkbenchModel();

    expect(model.activeDetailRoute).toBeNull();
    expect(model.extensionDetailTabs).toEqual([]);
    expect(model.isDetailOpen).toBe(false);
  });

  it('keeps Files and Subagent as separate first-level detail tabs', () => {
    const model = new WorkbenchModel();

    model.openDetail('extension-editor', {
      workspaceId: 'workspace-1',
      editorMode: 'subagent',
    });
    model.openDetail('extension-editor', {
      workspaceId: 'workspace-1',
      editorMode: 'files',
    });

    expect(model.extensionDetailTabs).toEqual([
      {
        id: 'extension-editor:subagent',
        kind: 'extension-editor',
        payload: {
          workspaceId: 'workspace-1',
          editorMode: 'subagent',
        },
      },
      {
        id: 'extension-editor',
        kind: 'extension-editor',
        payload: {
          workspaceId: 'workspace-1',
          editorMode: 'files',
        },
      },
    ]);
    expect(
      model.activeDetailRoute
        ? model.getDetailTabId(model.activeDetailRoute)
        : null,
    ).toBe('extension-editor');
  });

  it('keeps source documents as separate first-level detail tabs', () => {
    const model = new WorkbenchModel();

    model.openDetail('extension-browser', {
      url: 'filez://ent/first.pdf',
      title: 'first.pdf',
      resourceKey: 'first',
      sourceDocument: { href: 'filez://ent/first.pdf', page: 2, landscape: false },
    });
    model.openDetail('extension-browser', {
      url: 'filez://ent/second.xlsx',
      title: 'second.xlsx',
      resourceKey: 'second',
      sourceDocument: { href: 'filez://ent/second.xlsx', landscape: true },
    });

    expect(model.extensionDetailTabs.map(tab => tab.id)).toEqual([
      'source-document:first',
      'source-document:second',
    ]);
    expect(model.activeDetailRoute && model.getDetailTabId(model.activeDetailRoute)).toBe(
      'source-document:second',
    );
  });

  it('reuses one right-side Knowledge reader tab for the latest selected page', () => {
    const model = new WorkbenchModel();

    model.openDetail('extension-knowledge', {
      deepLink: 'https://knowledge.example.test/?knowledge_page=kpage_one',
      title: 'First page',
    });
    model.openDetail('extension-knowledge', {
      deepLink: 'https://knowledge.example.test/?knowledge_page=kpage_two',
      title: 'Second page',
    });

    expect(model.extensionDetailTabs).toEqual([
      {
        id: 'extension-knowledge',
        kind: 'extension-knowledge',
        payload: {
          deepLink: 'https://knowledge.example.test/?knowledge_page=kpage_two',
          title: 'Second page',
        },
      },
    ]);
    expect(model.activeDetailRoute).toEqual({
      kind: 'extension-knowledge',
      deepLink: 'https://knowledge.example.test/?knowledge_page=kpage_two',
      title: 'Second page',
    });
  });

  it('keeps the Projects New Task runtime and source-qualified selection across catalog switches', () => {
    const model = new WorkbenchModel();
    model.setSidebarCatalog('projects');
    model.openMain('new-task', {
      projectId: 7,
      projectSource: 'local',
      workspaceId: 'workspace-7',
    });
    model.setProjectsNewTaskRuntime('local');
    model.setSidebarCatalog('managers');
    testState.getProjectByRef.mockReturnValue({
      visibleWorkspaces: [{ id: 'workspace-7' }],
    });

    model.navigateToCatalog('projects');

    expect(model.explicitActiveRoute).toEqual({
      kind: 'new-task',
      projectId: 7,
      projectSource: 'local',
      workspaceId: 'workspace-7',
    });
    expect(model.projectsNewTaskRuntime).toBe('local');
  });

  it('temporarily hides detail on utility pages and restores the Project detail state', () => {
    testState.getProjectByRef.mockReturnValue({
      visibleWorkspaces: [],
      findSessionById: () => ({ id: 'task-7', archived: false }),
      findWorkspaceBySessionId: () => undefined,
    });
    const model = new WorkbenchModel();
    model.setSidebarCatalog('projects');
    model.openProjectTaskRoute({
      projectId: 7,
      projectSource: 'local',
      taskId: 'task-7',
    });
    model.openDetail('extension-editor', { editorMode: 'files' });

    expect(model.isDetailOpen).toBe(true);

    model.openMain('artifacts', {});

    expect(model.isDetailOpen).toBe(false);
    expect(model.activeDetailRoute).toBeNull();

    model.setSidebarCatalog('managers');
    model.openMain('automations', {});
    model.navigateToCatalog('projects');

    expect(model.explicitActiveRoute).toEqual({
      kind: 'project-task',
      projectId: 7,
      projectSource: 'local',
      workspaceId: undefined,
      taskId: 'task-7',
    });
    expect(model.activeDetailRoute).toMatchObject({
      kind: 'extension-editor',
    });
    expect(model.isDetailOpen).toBe(true);
  });

  it('does not create a Projects New Task restore route from a Manager runtime change', () => {
    const model = new WorkbenchModel();
    model.setSidebarCatalog('managers');
    model.openMain('new-task', {});
    model.setProjectsNewTaskRuntime('local');

    model.navigateToCatalog('projects');

    expect(model.explicitActiveRoute).toEqual({ kind: 'new-task' });
  });

  it('clears a cached Projects New Task when its source-qualified project no longer exists', () => {
    const model = new WorkbenchModel();
    model.setSidebarCatalog('projects');
    model.openMain('new-task', {
      projectId: 7,
      projectSource: 'cloud',
      workspaceId: 'workspace-7',
    });

    model.setSidebarCatalog('managers');
    model.navigateToCatalog('projects');

    expect(model.explicitActiveRoute).toEqual({ kind: 'new-task' });
  });

  it('drops a cached workspace that no longer belongs to its project', () => {
    const model = new WorkbenchModel();
    model.setSidebarCatalog('projects');
    model.openMain('new-task', {
      projectId: 7,
      projectSource: 'local',
      workspaceId: 'workspace-removed',
    });
    testState.getProjectByRef.mockReturnValue({
      visibleWorkspaces: [{ id: 'workspace-current' }],
    });

    model.setSidebarCatalog('managers');
    model.navigateToCatalog('projects');

    expect(model.explicitActiveRoute).toEqual({
      kind: 'new-task',
      projectId: 7,
      projectSource: 'local',
      workspaceId: undefined,
    });
  });

  it('does not restore a stale New Task after opening a Project Task', () => {
    const model = new WorkbenchModel();
    model.setSidebarCatalog('projects');
    model.openMain('new-task', {
      projectId: 7,
      projectSource: 'local',
      workspaceId: 'workspace-7',
    });
    model.openProjectTaskRoute({
      projectId: 7,
      projectSource: 'local',
      workspaceId: 'workspace-7',
      taskId: 'task-7',
    });
    model.setSidebarCatalog('managers');
    testState.getProjectByRef.mockReturnValue({
      findSessionById: () => ({ id: 'task-7', archived: false }),
      findWorkspaceBySessionId: () => ({ id: 'workspace-7' }),
    });

    model.navigateToCatalog('projects');

    expect(model.explicitActiveRoute).toEqual({
      kind: 'project-task',
      projectId: 7,
      projectSource: 'local',
      workspaceId: 'workspace-7',
      taskId: 'task-7',
    });
  });

  it('finishes legacy Projects migration after an unrelated Manager navigation', async () => {
    localStorage.setItem('verdent:last-opened-project-id', '7');
    testState.getProjectByRef.mockImplementation(ref =>
      ref.source === 'local' ? { id: 7 } : undefined,
    );
    const model = new WorkbenchModel();

    model.openMain('manager-session', { id: 'manager-1' });

    await vi.waitFor(() => {
      const persisted = JSON.parse(
        localStorage.getItem('verdent.workbench.mainSurfaceRouteState') ?? '{}',
      ) as { projects?: unknown };
      expect(persisted.projects).toEqual({
        kind: 'new-task',
        projectId: 7,
        projectSource: 'local',
      });
    });
    expect(model.explicitActiveRoute).toEqual({
      kind: 'manager-session',
      id: 'manager-1',
    });
    expect(localStorage.getItem('verdent:last-opened-project-id')).toBeNull();
  });

  it('keeps a pending legacy Projects migration across an early catalog switch', async () => {
    localStorage.setItem('verdent:last-opened-project-id', '7');
    testState.setCloudProjectsStatus('loading');
    testState.getProjectByRef.mockImplementation(ref =>
      ref.source === 'local' ? { id: 7 } : undefined,
    );
    const model = new WorkbenchModel();

    model.navigateToCatalog('projects');

    expect(model.explicitActiveRoute).toBeNull();
    expect(model.activeMainRoute).toEqual({ kind: 'new-task' });
    expect(localStorage.getItem('verdent:last-opened-project-id')).toBe('7');

    testState.setCloudProjectsStatus('ready');
    testState.setProjectsLoadError(null);

    await vi.waitFor(() => {
      expect(model.explicitActiveRoute).toEqual({
        kind: 'new-task',
        projectId: 7,
        projectSource: 'local',
      });
    });
    expect(localStorage.getItem('verdent:last-opened-project-id')).toBeNull();
  });

  it('uses the same project-scoped New Task fallback during cold-start reconciliation', async () => {
    persistProjectsRoute({
      kind: 'project-task',
      projectId: 7,
      projectSource: 'local',
      taskId: 'removed-task',
    });
    testState.getProjectByRef.mockReturnValue({
      id: 7,
      baseWorkspace: { id: 'workspace-7' },
      visibleWorkspaces: [{ id: 'workspace-7' }],
      findSessionById: () => undefined,
    });

    const model = new WorkbenchModel();

    await vi.waitFor(() => {
      expect(model.explicitActiveRoute).toEqual({
        kind: 'new-task',
        projectId: 7,
        projectSource: 'local',
        workspaceId: 'workspace-7',
      });
    });
  });

  it('reconciles a project-scoped New Task during cold start', async () => {
    persistProjectsRoute({
      kind: 'new-task',
      projectId: 7,
      projectSource: 'local',
      workspaceId: 'removed-workspace',
    });
    testState.getProjectByRef.mockReturnValue({
      visibleWorkspaces: [{ id: 'current-workspace' }],
    });

    const model = new WorkbenchModel();

    await vi.waitFor(() => {
      expect(model.explicitActiveRoute).toEqual({
        kind: 'new-task',
        projectId: 7,
        projectSource: 'local',
        workspaceId: undefined,
      });
    });
  });
  it.each(['raw', 'vibe'])('switches the target layout from %s to editor on direct navigation', initialTab => {
    const layout = {
      detailPanelActiveTab: initialTab,
      setDetailPanelActiveTab(tab: string) { this.detailPanelActiveTab = tab; },
    };
    testState.getProjectByRef.mockReturnValue({ findWorkspaceById: () => ({ layout }) });
    const model = new WorkbenchModel();
    model.createRouterDelegate().openEditor({ presentation: 'detail',
      target: { kind: 'workspace', ref: { source: 'cloud', projectId: 7, workspaceId: 'w' } },
    });
    expect(layout.detailPanelActiveTab).toBe('editor');
    expect(model.activeDetailRoute).toMatchObject({ kind: 'extension-editor', projectId: 7, workspaceId: 'w' });
  });

  it('preserves browser scope for URL-only navigation and honors an explicit project', () => {
    const model = new WorkbenchModel();
    model.updateDetailContext('extension-browser', { projectId: 7, projectSource: 'cloud' });
    const router = model.createRouterDelegate();
    router.openPreview({ url: 'https://example.com/docs' });
    expect(model.activeDetailRoute).toMatchObject({
      kind: 'extension-browser', url: 'https://example.com/docs',
      projectId: 7, projectSource: 'cloud',
    });
    testState.getProjectByRef.mockReturnValue({ id: 7 });
    router.openPreview({ url: 'https://example.com/local', projectRef: { source: 'local', projectId: 7 } });
    expect(model.activeDetailRoute).toMatchObject({ projectId: 7, projectSource: 'local' });
  });

  it('opens local system files through the OS and keeps Cloud files out of SSH lookup', async () => {
    testState.getProjectByRef.mockReturnValue({ id: 7 });

    const model = new WorkbenchModel();
    const router = model.createRouterDelegate();
    await router.openPreview({ url: 'file:///work/a.zip', projectRef: { source: 'local', projectId: 7 }, preferSystemOpen: true });
    expect(testState.openPath).toHaveBeenCalledWith('/work/a.zip');

    testState.openPath.mockClear();
    router.openPreview({ url: 'file:///work/a.mp4', projectRef: { source: 'cloud', projectId: 7 } });

    expect(testState.openPath).not.toHaveBeenCalled();
  });

  it('closes only its matching subagent extension after an explicit close notification', async () => {
    const ref = { source: 'cloud' as const, projectId: 7, workspaceId: 'w' };
    const workspace = { id: 'w', key: 'cloud:project:7:workspace:w', path: '/w', layout: { setDetailPanelActiveTab: vi.fn() } };
    persistProjectsRoute({ kind: 'project-task', projectSource: 'cloud', projectId: 7, taskId: 's', workspaceId: 'w' });
    testState.getProjectByRef.mockReturnValue({
      id: 7, ref, sourceKind: 'cloud', visibleWorkspaces: [workspace], workspaces: [workspace], activeWorkspace: workspace,
      findWorkspaceById: (id: string) => id === 'w' ? workspace : undefined,
      findSessionById: () => ({ id: 's', workspaceId: 'w' }),
      findWorkspaceBySessionId: () => workspace,
    });
    const model = new WorkbenchModel();
    await Promise.resolve();
    model.createRouterDelegate().openEditor({ presentation: 'detail', target: { kind: 'workspace', ref }, editorMode: 'subagent' });
    model.createRouterDelegate().onSubagentEditorsClosed('local:project:7:workspace:w');
    expect(model.extensionDetailTabs.some(tab => tab.id === 'extension-editor:subagent')).toBe(true);
    model.createRouterDelegate().onSubagentEditorsClosed(workspace.key);
    expect(model.extensionDetailTabs.some(tab => tab.id === 'extension-editor:subagent')).toBe(false);
  });

  it('keeps detail navigation separate from Manager project-tab navigation', () => {
    const workspace = { id: 'w', layout: { setDetailPanelActiveTab: vi.fn() } };
    testState.getProjectByRef.mockReturnValue({ findWorkspaceById: () => workspace });
    const model = new WorkbenchModel();
    model.openMain('manager-session', { id: 'manager-1' });
    model.openManagerProjectEditor(8, 'previous');
    const before = {
      tabs: [...model.managerEditorProjectTabs],
      order: [...model.managerEditorTabOrder],
      active: model.activeManagerEditorProjectId,
    };
    const target = { kind: 'workspace' as const, ref: { source: 'local' as const, projectId: 7, workspaceId: 'w' } };
    const router = model.createRouterDelegate();
    router.openEditor({ presentation: 'detail', target, leftPanelTab: 'git', editorMode: 'subagent' });
    expect(model.managerEditorProjectTabs).toEqual(before.tabs);
    expect(model.managerEditorTabOrder).toEqual(before.order);
    expect(model.activeManagerEditorProjectId).toBe(before.active);
    expect(model.activeDetailRoute).toMatchObject({
      kind: 'extension-editor', projectId: 7, projectSource: 'local', workspaceId: 'w',
      leftPanelTab: 'git', editorMode: 'subagent',
    });
    router.openEditor({ presentation: 'project', target });
    expect(model.managerEditorProjectTabs).toEqual([8, 7]);
    expect(model.activeManagerEditorProjectId).toBe(7);
    expect(model.activeDetailRoute).toMatchObject({ kind: 'extension-editor', projectId: 7, workspaceId: 'w' });
  });

  it('keeps route, detail and persisted state untouched when a task cannot be selected', () => {
    const model = new WorkbenchModel();
    model.openMain('websites', {});
    const before = model.explicitActiveRoute;
    const persisted = localStorage.getItem('verdent.workbench.mainSurfaceRouteState');
    vi.mocked(appController.activateSessionRef).mockReturnValueOnce(false);
    expect(model.openProjectTaskRoute({ projectId: 404, projectSource: 'local', taskId: 'missing' })).toBe(false);
    expect(model.explicitActiveRoute).toBe(before);
    expect(localStorage.getItem('verdent.workbench.mainSurfaceRouteState')).toBe(persisted);
  });

  it('keeps an in-flight task creation out of missing-task reconciliation', async () => {
    const model = new WorkbenchModel();
    model.openProjectTaskRoute({ projectId: -1, taskId: 'pending:creation' });
    await Promise.resolve();
    expect(model.explicitActiveRoute).toMatchObject({ kind: 'project-task', taskId: 'pending:creation' });
  });

  it('allows only the active pending creation to replace the task route', () => {
    const model = new WorkbenchModel();
    model.openProjectTaskRoute({ projectId: -1, taskId: 'pending:first' });
    model.openMain('websites', {});
    const before = model.explicitActiveRoute;
    expect(model.replacePendingProjectTask('pending:first', { kind: 'new-task' })).toBe(false);
    expect(model.explicitActiveRoute).toBe(before);
    model.openProjectTaskRoute({ projectId: -1, taskId: 'pending:second' });
    expect(model.replacePendingProjectTask('pending:first', { kind: 'new-task' })).toBe(false);
    expect(model.replacePendingProjectTask('pending:second', { kind: 'new-task' })).toBe(true);
    expect(model.explicitActiveRoute).toEqual({ kind: 'new-task' });
  });

  it('does not interpret a failed primary catalog request as a deleted task', async () => {
    persistProjectsRoute({ kind: 'project-task', projectId: 7, projectSource: 'local', taskId: 'task-7' });
    testState.setProjectsLoadError(new Error('network unavailable'));
    const model = new WorkbenchModel();
    await Promise.resolve();
    expect(model.explicitActiveRoute).toMatchObject({ kind: 'project-task', taskId: 'task-7' });
  });
});
