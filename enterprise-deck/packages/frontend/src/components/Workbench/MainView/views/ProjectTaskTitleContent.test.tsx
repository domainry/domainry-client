import type { ReactNode } from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ProjectModel } from '../../../../models/ProjectModel';
import type { SessionModel } from '../../../../models/SessionModel';

vi.mock('mobx-react-lite', () => ({
  observer: <T,>(component: T) => component,
}));

vi.mock('@lingui/react', () => ({
  useLingui: () => ({}),
}));

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce(
      (result, part, index) =>
        result + part + (index < values.length ? String(values[index]) : ''),
      '',
    ),
}));

vi.mock('@verdent/design', () => ({
  Tooltip: ({ children }: { children?: ReactNode }) => <>{children}</>,
}));

vi.mock('@verdent/design/icons', () => ({
  CloudIcon: () => <span data-runtime-icon='cloud' />,
  DiffIcon: () => null,
  Folder2Icon: () => <span data-runtime-icon='local' />,
  MoreIcon: () => null,
  RepositoryIcon: () => <span data-runtime-icon='ssh' />,
}));

vi.mock('@verdent/design/v2', async () => {
  const { forwardRef } = await vi.importActual<typeof import('react')>('react');

  return {
    IconButton: forwardRef<HTMLButtonElement>(function MockIconButton(_props, ref) {
      return <button ref={ref} type='button' aria-label='More' />;
    }),
  };
});

vi.mock('lucide-react', () => ({
  Code: () => null,
  Sparkles: () => null,
}));

vi.mock('../../../../models/AppController', () => ({
  appController: { featureFlags: {} },
}));

vi.mock('../../../../utils/createTabContext', () => ({
  createTabContextFromProject: vi.fn(),
}));

vi.mock('../../../../utils/viewport', () => ({
  viewportStore: { isMobile: false },
}));

vi.mock('../../../DevTool', () => ({
  DevTool: () => null,
}));

vi.mock('../../../Git/GitDivergedModal', () => ({
  GitDivergedModal: () => null,
}));

vi.mock('../../../MonacoDiffViewer/logEditorPanel', () => ({
  logEditorPanelClick: vi.fn(),
}));

vi.mock('../../../NavigationBar/components/GitControlButton', () => ({
  GitControlButton: () => null,
}));

vi.mock('../../../NavigationBar/hooks/useGitData', () => ({
  useGitData: () => ({ refreshGitData: vi.fn() }),
}));

vi.mock('../../../ProjectPage/ContextUsageIndicator', () => ({
  ContextUsageIndicator: () => null,
}));

vi.mock('../../../Sidebar/SidebarItemDropdown', () => ({
  SidebarItemDropdown: () => null,
}));

vi.mock('../../WorkbenchModel', () => ({
  workbenchModel: {
    isDetailOpen: false,
    toggleDetail: vi.fn(),
  },
}));

import { ProjectTaskTitleContent } from './ProjectTaskTitleContent';

interface WorkspaceFixture {
  name: string;
  type: 'base' | 'worktree';
  updateBranches: ReturnType<typeof vi.fn>;
  startBranchWatching: ReturnType<typeof vi.fn>;
  stopBranchWatching: ReturnType<typeof vi.fn>;
  multiRepoModel: {
    activeGitModel: {
      showDivergedModal: boolean;
      setShowDivergedModal: ReturnType<typeof vi.fn>;
    };
  };
}

function createWorkspace(name: string, type: WorkspaceFixture['type']): WorkspaceFixture {
  return {
    name,
    type,
    updateBranches: vi.fn(),
    startBranchWatching: vi.fn(),
    stopBranchWatching: vi.fn(),
    multiRepoModel: {
      activeGitModel: {
        showDivergedModal: false,
        setShowDivergedModal: vi.fn(),
      },
    },
  };
}

function createProject({
  sourceKind = 'local',
  type = 'local',
  workspace,
}: {
  sourceKind?: 'cloud' | 'local';
  type?: 'local' | 'remote';
  workspace?: WorkspaceFixture;
} = {}): ProjectModel {
  return {
    name: 'Verdent',
    sourceKind,
    type,
    displayWorkspace: workspace,
    activeSessionLayout: {
      detailPanelActiveTab: 'editor',
      openChangesInEditor: vi.fn(),
      openPanelByType: vi.fn(),
      setDetailPanelActiveTab: vi.fn(),
      toggleDetailPanelActiveByType: vi.fn(),
    },
    archiveSession: vi.fn(),
    deleteSession: vi.fn(),
  } as unknown as ProjectModel;
}

function createSession(): SessionModel {
  return {
    id: 'session-1',
    name: 'Review publish page',
    updateName: vi.fn(),
    lastUsage: undefined,
    chatboxData: { modelRequestOptions: {} },
  } as unknown as SessionModel;
}

describe('ProjectTaskTitleContent', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  async function renderTitle(project: ProjectModel) {
    await act(async () => {
      root.render(<ProjectTaskTitleContent session={createSession()} project={project} />);
    });
  }

  it('renders only the session title for a base workspace without workspace suffix', async () => {
    await renderTitle(createProject({ workspace: createWorkspace('Base', 'base') }));

    expect(container.textContent).toContain('Review publish page');
    expect(container.textContent).not.toContain('· Base');
  });

  it('renders only the session title for a worktree without the branch name', async () => {
    await renderTitle(
      createProject({ workspace: createWorkspace('feature/publish', 'worktree') }),
    );

    expect(container.textContent).toContain('Review publish page');
    expect(container.textContent).not.toContain('feature/publish');
  });

  it.each([
    ['Local', 'local', createProject({ workspace: createWorkspace('Base', 'base') })],
  ])('labels the runtime icon as %s', async (runtimeLabel, runtimeLocation, project) => {
    await renderTitle(project);

    expect(
      container.querySelector(`[role="img"][aria-label="${runtimeLabel}"]`),
    ).not.toBeNull();
    expect(container.querySelector(`[data-runtime-icon="${runtimeLocation}"]`)).not.toBeNull();
  });

});
