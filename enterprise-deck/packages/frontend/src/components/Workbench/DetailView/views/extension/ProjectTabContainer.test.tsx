import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import * as React from 'react';
import { act, type ReactElement, type MouseEvent as ReactMouseEvent, type ReactNode, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@verdent/design/v2', async importOriginal => {
  const original = await importOriginal<typeof import('@verdent/design/v2')>();
  const PopoverContext = React.createContext({
    isOpen: false,
    onOpenChange: (_open: boolean) => undefined,
  });
  return {
    ...original,
    Popover: ({
      children,
      isOpen,
      onOpenChange,
    }: {
      children: ReactNode;
      isOpen: boolean;
      onOpenChange: (open: boolean) => void;
    }) => React.createElement(PopoverContext.Provider, { value: { isOpen, onOpenChange } }, children),
    PopoverTrigger: ({ children }: { children: ReactNode }) => {
      const context = React.useContext(PopoverContext);
      const child = children as ReactElement<{ onClick?: (event: ReactMouseEvent) => void }>;
      return React.cloneElement(child, {
        onClick: (event: ReactMouseEvent) => {
          child.props.onClick?.(event);
          context.onOpenChange(!context.isOpen);
        },
      });
    },
    PopoverContent: ({
      children,
      className,
    }: {
      children: ReactNode;
      className?: string;
    }) => {
      const context = React.useContext(PopoverContext);
      return context.isOpen
        ? React.createElement('div', { className, 'data-project-popover': 'true' }, children)
        : null;
    },
  };
});

import { ProjectTabContainer } from './ProjectTabContainer';

interface TestProject {
  id: string;
  name: string;
}

const projects: TestProject[] = [
  { id: 'one', name: 'Project One' },
  { id: 'two', name: 'Project Two' },
  { id: 'three', name: 'Project Three' },
];

describe('ProjectTabContainer', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('translates a mouse wheel into horizontal scrolling without trapping boundary scrolls', () => {
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProjectTabContainer
            projects={projects}
            getProjectId={project => project.id}
            getProjectName={project => project.name}
            renderProjectIcon={() => null}
            renderContent={() => null}
          />
        </I18nProvider>,
      );
    });

    const viewport = container.querySelector<HTMLElement>('[data-tab-scroll-viewport="true"]');
    expect(viewport).not.toBeNull();
    Object.defineProperties(viewport, {
      clientWidth: { configurable: true, value: 100 },
      scrollWidth: { configurable: true, value: 300 },
    });

    const forwardWheel = new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      deltaY: 40,
    });
    act(() => viewport?.dispatchEvent(forwardWheel));
    expect(viewport?.scrollLeft).toBe(40);
    expect(forwardWheel.defaultPrevented).toBe(true);

    if (viewport) viewport.scrollLeft = 200;
    const boundaryWheel = new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      deltaY: 40,
    });
    act(() => viewport?.dispatchEvent(boundaryWheel));
    expect(viewport?.scrollLeft).toBe(200);
    expect(boundaryWheel.defaultPrevented).toBe(false);
  });

  it('closes project tabs, selects an adjacent tab, and keeps the final tab open', () => {
    const activeChanges: Array<TestProject | null> = [];
    const ControlledProjectTabs = () => {
      const [activeProjectId, setActiveProjectId] = useState<string | null>('one');
      return (
        <ProjectTabContainer
          projects={projects}
          getProjectId={project => project.id}
          getProjectName={project => project.name}
          renderProjectIcon={() => null}
          renderContent={project => <div data-content-project={project.id} />}
          activeProjectId={activeProjectId}
          onActiveProjectChange={project => {
            activeChanges.push(project);
            setActiveProjectId(project?.id ?? null);
          }}
        />
      );
    };
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ControlledProjectTabs />
        </I18nProvider>,
      );
    });

    const firstClose = container.querySelector<HTMLElement>('[data-project-tab-close="one"]');
    expect(firstClose?.tagName).toBe('BUTTON');
    expect(firstClose?.tabIndex).toBe(0);
    act(() => firstClose?.click());

    expect([...container.querySelectorAll('[role="tab"]')].map(tab => tab.textContent)).toEqual([
      'Project Two',
    ]);
    expect(container.querySelector('[data-content-project="two"]')).not.toBeNull();
    expect(activeChanges.at(-1)).toBe(projects[1]);
    expect(container.querySelector('[data-project-tab-close]')).toBeNull();
  });

  it('allows the final controlled project tab to close when the container can close with it', () => {
    const onAllProjectsClosed = vi.fn();
    const ControlledProjectTabs = () => {
      const [activeProjectId, setActiveProjectId] = useState<string | null>('one');
      const [openProjectIds, setOpenProjectIds] = useState<readonly string[]>(['one']);
      return (
        <ProjectTabContainer
          projects={projects}
          getProjectId={project => project.id}
          getProjectName={project => project.name}
          renderProjectIcon={() => null}
          renderContent={project => <div data-content-project={project.id} />}
          activeProjectId={activeProjectId}
          openProjectIds={openProjectIds}
          onActiveProjectChange={project => setActiveProjectId(project?.id ?? null)}
          onOpenProjectIdsChange={setOpenProjectIds}
          onAllProjectsClosed={onAllProjectsClosed}
        />
      );
    };

    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ControlledProjectTabs />
        </I18nProvider>,
      );
    });

    const finalClose = container.querySelector<HTMLElement>('[data-project-tab-close="one"]');
    expect(finalClose?.tagName).toBe('BUTTON');
    act(() => finalClose?.click());

    expect(onAllProjectsClosed).toHaveBeenCalledTimes(1);
  });

  it('adds a remaining project from the add button and selects it', () => {
    const onProjectMenuOpen = vi.fn();
    const onOpenProjectIdsChange = vi.fn();
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProjectTabContainer
            projects={projects}
            getProjectId={project => project.id}
            getProjectName={project => project.name}
            renderProjectIcon={() => null}
            renderContent={project => <div data-content-project={project.id} />}
            onProjectMenuOpen={onProjectMenuOpen}
            onOpenProjectIdsChange={onOpenProjectIdsChange}
          />
        </I18nProvider>,
      );
    });

    expect(container.textContent).not.toContain('Project Three');
    const addButton = container.querySelector<HTMLButtonElement>('button[aria-label="Add project"]');
    act(() => addButton?.click());
    expect(onProjectMenuOpen).toHaveBeenCalledTimes(1);
    const projectPopover = container.querySelector<HTMLElement>('[data-project-popover="true"]');
    expect(projectPopover?.className).toContain('popover-dropdown');
    expect(projectPopover?.className).toContain('!max-w-[200px]');
    expect(projectPopover?.firstElementChild?.className).toContain('max-h-[368px]');
    const projectThreeMenuItem = [...container.querySelectorAll('button')].find(
      button => button.textContent === 'Project Three',
    );
    act(() => projectThreeMenuItem?.click());

    expect(container.querySelectorAll('[role="tab"]')).toHaveLength(3);
    expect(container.querySelector('[data-content-project="three"]')).not.toBeNull();
    expect(onOpenProjectIdsChange).toHaveBeenLastCalledWith(['one', 'two', 'three']);
    expect(addButton?.disabled).toBe(true);
  });

  it('fills the default tabs when projects load incrementally', () => {
    const renderProjects = (nextProjects: TestProject[]) => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProjectTabContainer
            projects={nextProjects}
            getProjectId={project => project.id}
            getProjectName={project => project.name}
            renderProjectIcon={() => null}
            renderContent={project => <div data-content-project={project.id} />}
          />
        </I18nProvider>,
      );
    };

    act(() => renderProjects([]));
    expect(container.querySelectorAll('[role="tab"]')).toHaveLength(0);

    act(() => renderProjects(projects.slice(0, 1)));
    expect(container.querySelectorAll('[role="tab"]')).toHaveLength(1);
    expect(container.querySelector('button[aria-label="Add project"]')).toBeNull();

    act(() => renderProjects(projects.slice(0, 2)));
    expect(container.querySelectorAll('[role="tab"]')).toHaveLength(2);
    expect(container.querySelector('button[aria-label="Add project"]')).toBeNull();
    expect(container.querySelector('[data-project-tab-close]')).toBeNull();

    act(() => renderProjects(projects));
    expect(container.querySelectorAll('[role="tab"]')).toHaveLength(2);
    expect(container.querySelector('button[aria-label="Add project"]')).not.toBeNull();
    expect(container.querySelector('[data-content-project="one"]')).not.toBeNull();
  });

  it('atomically falls back and fills a tab when the active project is removed', () => {
    const renderProjects = (nextProjects: TestProject[]) => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProjectTabContainer
            projects={nextProjects}
            getProjectId={project => project.id}
            getProjectName={project => project.name}
            renderProjectIcon={() => null}
            renderContent={project => <div data-content-project={project.id} />}
          />
        </I18nProvider>,
      );
    };

    act(() => renderProjects(projects));
    const secondTab = container.querySelectorAll<HTMLButtonElement>('[role="tab"]')[1];
    act(() => secondTab?.click());
    expect(container.querySelector('[data-content-project="two"]')).not.toBeNull();

    act(() => renderProjects([projects[0], projects[2]]));
    expect(container.querySelector('[data-content-project="one"]')).not.toBeNull();
    expect(
      [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')].map(tab => ({
        name: tab.textContent,
        selected: tab.getAttribute('aria-selected'),
      })),
    ).toEqual([
      { name: 'Project One', selected: 'true' },
      { name: 'Project Three', selected: 'false' },
    ]);
  });

  it('opens an externally selected project once and scrolls it into view', () => {
    const onActiveProjectChange = vi.fn();
    const originalOffsetLeft = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'offsetLeft',
    );
    const originalOffsetWidth = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'offsetWidth',
    );
    Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {
      configurable: true,
      get() {
        const id = (this as HTMLElement).dataset.tabScrollItemId;
        return id === 'three' ? 240 : id === 'two' ? 120 : 0;
      },
    });
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get: () => 80,
    });

    const renderTabs = (activeProjectId: string) =>
      root.render(
        <I18nProvider i18n={i18n}>
          <ProjectTabContainer
            projects={projects}
            getProjectId={project => project.id}
            getProjectName={project => project.name}
            renderProjectIcon={() => null}
            renderContent={project => <div data-content-project={project.id} />}
            activeProjectId={activeProjectId}
            onActiveProjectChange={onActiveProjectChange}
          />
        </I18nProvider>,
      );

    try {
      act(() => renderTabs('one'));
      const viewport = container.querySelector<HTMLElement>('[data-tab-scroll-viewport="true"]');
      Object.defineProperties(viewport, {
        clientWidth: { configurable: true, value: 150 },
        scrollWidth: { configurable: true, value: 400 },
      });
      onActiveProjectChange.mockClear();

      act(() => renderTabs('three'));
      expect(container.querySelector('[data-content-project="three"]')).not.toBeNull();
      expect(container.querySelector('[data-tab-scroll-item-id="three"]')).not.toBeNull();
      expect(viewport?.scrollLeft).toBeGreaterThan(0);
      expect(onActiveProjectChange).not.toHaveBeenCalled();
    } finally {
      if (originalOffsetLeft) {
        Object.defineProperty(HTMLElement.prototype, 'offsetLeft', originalOffsetLeft);
      }
      if (originalOffsetWidth) {
        Object.defineProperty(HTMLElement.prototype, 'offsetWidth', originalOffsetWidth);
      }
    }
  });
});
