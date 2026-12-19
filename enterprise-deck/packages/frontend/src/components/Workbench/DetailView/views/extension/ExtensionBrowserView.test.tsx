import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface TestProject {
  id: number;
  key: string;
  sourceKind: 'local' | 'cloud';
}

const testState = vi.hoisted(() => {
  const localProject = {
    id: 1,
    key: 'local:project:1',
    sourceKind: 'local' as const,
  };
  const cloudProject = {
    id: 2,
    key: 'cloud:project:2',
    sourceKind: 'cloud' as const,
  };
  return {
    activeProject: localProject as TestProject | null,
    managerProject: localProject as TestProject | null,
    localProject,
    cloudProject,
    projectsByRef: new Map<string, TestProject>(),
  };
});

vi.mock('@verdent/app-shared-ui', () => ({
  PreviewLoadingState: ({ state }: { state?: string }) => (
    <div data-preview-loading-state={state ?? 'loading'} />
  ),
}));

vi.mock('../../../../../models/AppController', () => ({
  appController: {
    get activeProject() {
      return testState.activeProject;
    },
    get managerProject() {
      return testState.managerProject;
    },
    getProjectByRef: ({ source, projectId }: { source: string; projectId: number }) =>
      testState.projectsByRef.get(`${source}:${projectId}`),
  },
}));

vi.mock('../../../../../services/editor/BrowserEditorInput', () => ({
  BrowserEditorInput: class {
    constructor(
      readonly options: {
        projectId: number;
        projectSource: string;
        managerSessionId?: string;
      },
    ) {}
  },
}));

vi.mock('../../../../FileEditor/workspace/BrowserEditorPane', () => ({
  BrowserEditorPane: ({
    input,
    onClose,
    loadingOverlay,
    forceLoadingOverlay,
  }: {
    input: { options: { projectId: number; projectSource: string; managerSessionId?: string } };
    onClose?: () => void;
    loadingOverlay?: ReactNode;
    forceLoadingOverlay?: boolean;
  }) => (
    <div
      data-browser-project={`${input.options.projectSource}:${input.options.projectId}`}
      data-browser-manager={input.options.managerSessionId}
      data-force-loading={forceLoadingOverlay ? 'true' : 'false'}
    >
      {forceLoadingOverlay ? loadingOverlay : null}
      <button type='button' data-close-browser onClick={onClose} />
    </div>
  ),
}));

vi.mock('../../../../HomePage/logBrowser', () => ({ logBrowserPanelDisplay: vi.fn() }));

vi.mock('../../../../KnowledgeCitationOriginalPreview', () => ({
  KnowledgeCitationOriginalPreview: ({ href, title, fill }: { href: string; title: string; fill?: boolean }) => (
    <div data-source-document={href} data-source-title={title} data-source-fill={fill ? 'true' : 'false'} />
  ),
}));

import { ExtensionBrowserView } from './ExtensionBrowserView';

function createModel(
  activeMainRoute: Record<string, unknown> = {
    kind: 'project-task',
    projectId: 1,
    projectSource: 'local',
  },
  sidebarCatalog: 'managers' | 'projects' = 'projects',
) {
  return {
    activeMainRoute,
    sidebarCatalog,
    closeExtensionDetailTab: vi.fn(),
  };
}

describe('ExtensionBrowserView', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    testState.activeProject = testState.localProject;
    testState.managerProject = testState.localProject;
    testState.projectsByRef.clear();
    testState.projectsByRef.set('local:1', testState.localProject);
    testState.projectsByRef.set('cloud:2', testState.cloudProject);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('closes the outer browser tab when the browser pane closes', () => {
    const model = createModel();

    act(() => {
      root.render(
        <ExtensionBrowserView
          route={{ kind: 'extension-browser', projectId: 1, projectSource: 'local' }}
          model={model as never}
        />,
      );
    });

    act(() => {
      (container.querySelector('[data-close-browser]') as HTMLButtonElement).click();
    });

    expect(model.closeExtensionDetailTab).toHaveBeenCalledTimes(1);
    expect(model.closeExtensionDetailTab).toHaveBeenCalledWith('extension-browser');
  });

  it('renders a source document directly without mounting the nested browser', () => {
    const model = createModel();

    act(() => {
      root.render(
        <ExtensionBrowserView
          route={{
            kind: 'extension-browser',
            title: 'source.xlsx',
            sourceDocument: {
              href: 'filez://ent/source.xlsx?neid=1&nsid=1',
              landscape: true,
            },
          }}
          model={model as never}
        />,
      );
    });

    expect(container.querySelector('[data-source-document="filez://ent/source.xlsx?neid=1&nsid=1"]')).not.toBeNull();
    expect(container.querySelector('[data-source-title="source.xlsx"]')).not.toBeNull();
    expect(container.querySelector('[data-source-fill="true"]')).not.toBeNull();
    expect(container.querySelector('[data-browser-project]')).toBeNull();
  });

  it('keeps an unhydrated route project isolated from the active project', () => {
    testState.projectsByRef.delete('cloud:2');
    const model = createModel({
      kind: 'project-task',
      projectId: 2,
      projectSource: 'cloud',
    });

    act(() => {
      root.render(
        <ExtensionBrowserView
          route={{ kind: 'extension-browser', projectId: 2, projectSource: 'cloud' }}
          model={model as never}
        />,
      );
    });

    expect(container.querySelector('[data-browser-project="cloud:2"]')).not.toBeNull();
  });

  it('uses the active project fallback only when the route has no project ID', () => {
    const model = createModel();

    act(() => {
      root.render(
        <ExtensionBrowserView route={{ kind: 'extension-browser' }} model={model as never} />,
      );
    });

    expect(container.querySelector('[data-browser-project="local:1"]')).not.toBeNull();
  });

  it('uses the manager project fallback for an unscoped manager preview', () => {
    const model = createModel({ kind: 'manager-session', id: 'manager-1' }, 'managers');

    act(() => {
      root.render(
        <ExtensionBrowserView
          route={{ kind: 'extension-browser', managerSessionId: 'manager-1' }}
          model={model as never}
        />,
      );
    });

    expect(container.querySelector('[data-browser-project="local:1"]')).not.toBeNull();
    expect(container.querySelector('[data-browser-manager="manager-1"]')).not.toBeNull();
  });

  it('infers a cloud manager source when the route omits projectSource', () => {
    testState.managerProject = testState.cloudProject;
    const model = createModel({ kind: 'manager-session', id: 'manager-cloud' }, 'managers');

    act(() => {
      root.render(
        <ExtensionBrowserView
          route={{
            kind: 'extension-browser',
            projectId: 2,
            managerSessionId: 'manager-cloud',
          }}
          model={model as never}
        />,
      );
    });

    expect(container.querySelector('[data-browser-project="cloud:2"]')).not.toBeNull();
    expect(container.querySelector('[data-browser-manager="manager-cloud"]')).not.toBeNull();
  });

  it('shows the preview loading state while a cloud preview is recovering', () => {
    const model = createModel({
      kind: 'project-task',
      projectId: 2,
      projectSource: 'cloud',
    });

    act(() => {
      root.render(
        <ExtensionBrowserView
          route={{
            kind: 'extension-browser',
            projectId: 2,
            projectSource: 'cloud',
            url: 'http://127.0.0.1:8999/dist/',
            nonce: 1,
            previewPending: true,
          }}
          model={model as never}
        />,
      );
    });

    expect(container.querySelector('[data-force-loading="true"]')).not.toBeNull();
    expect(container.querySelector('[data-preview-loading-state="loading"]')).not.toBeNull();
  });
});
