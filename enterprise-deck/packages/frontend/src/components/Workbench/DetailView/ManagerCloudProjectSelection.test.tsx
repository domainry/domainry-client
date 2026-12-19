import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  ManagerCloudProjectSelectionProvider,
  useManagerCloudProjectSelection,
} from './ManagerCloudProjectSelection';
import { ProjectTabContainer } from './views/extension/ProjectTabContainer';

const STORAGE_KEY = 'verdent:manager-cloud-project-tabs';
const projects = [
  { id: 1, key: 'cloud:project:1', name: 'Project One' },
  { id: 2, key: 'local:project:2', name: 'Project Two' },
  { id: 3, key: 'cloud:project:3', name: 'Project Three' },
];

function ManagerProjectTabsProbe({
  projects,
}: {
  projects: Array<{ id: number; key: string; name: string }>;
}) {
  const selection = useManagerCloudProjectSelection();
  return (
    <ProjectTabContainer
      projects={projects}
      getProjectId={project => project.key}
      getProjectName={project => project.name}
      renderProjectIcon={() => null}
      renderContent={project => <div data-content-project={project.id} />}
      activeProjectId={selection?.activeProjectKey}
      openProjectIds={selection?.openProjectKeys ?? undefined}
      onActiveProjectChange={project => selection?.setActiveProjectKey(project?.key ?? null)}
      onOpenProjectIdsChange={projectIds => {
        if (projectIds.length === 0 && projects.length === 0) return;
        selection?.setOpenProjectKeys(projectIds);
      }}
    />
  );
}

describe('Manager Cloud project tabs', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    localStorage.clear();
  });

  it('restores More tabs and their active project after the project list loads', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        activeProjectKey: 'cloud:project:3',
        openProjectKeys: ['local:project:2', 'cloud:project:3', 'cloud:project:99'],
      }),
    );
    const renderManager = (availableProjects: Array<{ id: number; key: string; name: string }>) =>
      root.render(
        <I18nProvider i18n={i18n}>
          <ManagerCloudProjectSelectionProvider>
            <ManagerProjectTabsProbe projects={availableProjects} />
          </ManagerCloudProjectSelectionProvider>
        </I18nProvider>,
      );

    act(() => renderManager([]));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')).toEqual({
      activeProjectKey: 'cloud:project:3',
      openProjectKeys: ['local:project:2', 'cloud:project:3', 'cloud:project:99'],
    });

    act(() => renderManager(projects));
    expect(
      [...container.querySelectorAll('[role="tab"]')].map(tab => ({
        name: tab.textContent,
        selected: tab.getAttribute('aria-selected'),
      })),
    ).toEqual([
      { name: 'Project Two', selected: 'false' },
      { name: 'Project Three', selected: 'true' },
    ]);
    expect(container.querySelector('[data-content-project="3"]')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')).toEqual({
      activeProjectKey: 'cloud:project:3',
      openProjectKeys: ['local:project:2', 'cloud:project:3'],
    });

    act(() => renderManager(projects.filter(project => project.id !== 3)));
    expect(container.querySelector('[aria-selected="true"]')?.textContent).toBe('Project Two');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')).toEqual({
      activeProjectKey: 'local:project:2',
      openProjectKeys: ['local:project:2', 'cloud:project:1'],
    });
  });

  it('loads the old cloud-only numeric selection format', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ activeProjectId: 3, openProjectIds: [2, 3] }),
    );

    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ManagerCloudProjectSelectionProvider>
            <ManagerProjectTabsProbe projects={projects} />
          </ManagerCloudProjectSelectionProvider>
        </I18nProvider>,
      );
    });

    expect(
      [...container.querySelectorAll('[role="tab"]')].map(tab => ({
        name: tab.textContent,
        selected: tab.getAttribute('aria-selected'),
      })),
    ).toEqual([
      { name: 'Project Three', selected: 'true' },
    ]);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')).toEqual({
      activeProjectKey: 'cloud:project:3',
      openProjectKeys: ['cloud:project:3'],
    });
  });
});
