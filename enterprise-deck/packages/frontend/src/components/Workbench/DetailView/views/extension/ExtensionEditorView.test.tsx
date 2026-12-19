import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const testProject = vi.hoisted(() => {
  const workspace = { id: 'workspace-1', path: '/cloud/1' };
  return {
    id: 1,
    key: 'cloud:project:1',
    name: 'Cloud project',
    path: workspace.path,
    activeWorkspace: workspace,
    findWorkspaceById: (id: string) => (id === workspace.id ? workspace : undefined),
  };
});

const workbenchModel = vi.hoisted(() => ({
  activeMainRoute: { kind: 'manager-session', id: 'manager-session' } as {
    kind: string;
    id?: string;
  },
  sidebarCatalog: 'managers' as 'managers' | 'projects',
  managerEditorProjectTabs: [] as number[],
  activeManagerEditorProjectId: null as number | null,
}));

const projectByIdMap = vi.hoisted(() => new Map<number, typeof testProject>());

vi.mock('../../../../../models/AppController', () => ({
  appController: {
    activeProject: null,
    getProjectByRef: vi.fn(),
    projectByIdMap,
    shortcut: { listenCommands: () => () => undefined },
  },
}));
vi.mock('../../../projectRouteRef', () => ({ projectRefFromMainRoute: () => null }));
vi.mock('../../../WorkbenchModel', () => ({ getGlobalWorkbenchModel: () => workbenchModel }));
vi.mock('../../../../ProjectPage/SessionLayout/DetailPane', () => ({
    DetailPane: ({ project }: { project: { id: number } }) =>
      <div data-code-project={project.id} />,
}));
vi.mock('../../../../ProjectPage/SessionLayout/LeftPane', () => ({ LeftPane: () => null }));
vi.mock('../../../../SplitPanel', () => ({
    SplitPanel: class {
      setVisible() {}
    },
    SplitPanelView: ({ children }: { children: (key: 'editor') => React.ReactNode }) =>
      <div>{children('editor')}</div>,
}));
vi.mock('./ManagerCloudProjectTabs', () => ({
    ManagerCloudProjectTabs: ({
      renderContent,
    }: {
      renderContent: (project: typeof testProject) => React.ReactNode;
    }) => <div data-manager-cloud-tabs='true'>{renderContent(testProject)}</div>,
}));
vi.mock('./ManagerProjectTabBar', () => ({ ManagerProjectTabBar: () => null }));
vi.mock('./StandaloneEditorPane', () => ({
  StandaloneEditorPane: () => <div data-standalone-editor='true' />,
}));

import { ExtensionEditorView } from './ExtensionEditorView';

describe('ExtensionEditorView in Manager', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    workbenchModel.activeMainRoute = { kind: 'manager-session', id: 'manager-session' };
    workbenchModel.sidebarCatalog = 'managers';
    workbenchModel.managerEditorProjectTabs = [];
    workbenchModel.activeManagerEditorProjectId = null;
    projectByIdMap.clear();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('reuses the project editor for the project selected by the Manager container', () => {
    act(() => {
      root.render(
        <ExtensionEditorView
          route={{ kind: 'extension-editor' }}
          model={workbenchModel as never}
        />,
      );
    });

    expect(container.querySelector('[data-manager-cloud-tabs="true"]')).not.toBeNull();
    expect(container.querySelector('[data-code-project="1"]')).not.toBeNull();
  });

  it('keeps the existing standalone editor route unchanged', () => {
    act(() => {
      root.render(
        <ExtensionEditorView
          route={{ kind: 'extension-editor', standalone: true }}
          model={workbenchModel as never}
        />,
      );
    });

    expect(container.querySelector('[data-standalone-editor="true"]')).not.toBeNull();
    expect(container.querySelector('[data-manager-cloud-tabs="true"]')).toBeNull();
  });

  it('uses the Manager file container for a Manager new-task route', () => {
    workbenchModel.activeMainRoute = { kind: 'new-task' };

    act(() => {
      root.render(
        <ExtensionEditorView
          route={{ kind: 'extension-editor', projectId: 99 }}
          model={workbenchModel as never}
        />,
      );
    });

    expect(container.querySelector('[data-manager-cloud-tabs="true"]')).not.toBeNull();
  });

  it('does not let stale Working Project tabs replace the Manager Code container', () => {
    workbenchModel.managerEditorProjectTabs = [testProject.id];
    workbenchModel.activeManagerEditorProjectId = testProject.id;
    projectByIdMap.set(testProject.id, testProject);

    act(() => {
      root.render(
        <ExtensionEditorView
          route={{ kind: 'extension-editor' }}
          model={workbenchModel as never}
        />,
      );
    });

    expect(container.querySelector('[data-manager-cloud-tabs="true"]')).not.toBeNull();
  });

  it('preserves an explicitly opened Working Project editor', () => {
    workbenchModel.managerEditorProjectTabs = [testProject.id];
    workbenchModel.activeManagerEditorProjectId = testProject.id;
    projectByIdMap.set(testProject.id, testProject);

    act(() => {
      root.render(
        <ExtensionEditorView
          route={{ kind: 'extension-editor', projectId: testProject.id }}
          model={workbenchModel as never}
        />,
      );
    });

    expect(container.querySelector('[data-manager-cloud-tabs="true"]')).toBeNull();
    expect(container.querySelector('[data-code-project="1"]')).not.toBeNull();
  });
});
