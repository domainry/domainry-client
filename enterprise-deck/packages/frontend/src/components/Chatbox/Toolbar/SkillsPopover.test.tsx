import type { SkillPathImporter } from '@verdent/app-shared-ui/skill-import';
import type { SkillData } from '@verdent/main/types';
import React, { act, createContext, useContext, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const mocks = vi.hoisted(() => ({
  getSkills: vi.fn<() => Promise<SkillData[]>>(),
  ipcGetSkills: vi.fn<() => Promise<SkillData[]>>(),
  getManagerSkills: vi.fn<() => Promise<SkillData[]>>(),
  openMultipleFilesDialog: vi.fn(),
  importSkills: vi.fn(),
  projectImportSkills: vi.fn(),
  importForManager: vi.fn(),
  readFileBuffer: vi.fn(),
  deleteItem: vi.fn(),
  uploadAttachment: vi.fn(),
  importSelectedSkills: vi.fn(),
  insertSkillMention: vi.fn(),
  onClose: vi.fn(),
  openSkills: vi.fn(),
  openSettings: vi.fn(),
  requestConfigure: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastWarn: vi.fn(),
}));

function formatMessage(strings: TemplateStringsArray, values: unknown[]): string {
  return strings.reduce(
    (result, part, index) => result + part + (index < values.length ? String(values[index]) : ''),
    '',
  );
}

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => formatMessage(strings, values),
}));

vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children, message, id }: { children?: React.ReactNode; message?: string; id?: string }) => (
    <>{children ?? message ?? id}</>
  ),
}));

vi.mock('@lingui/react', () => ({
  Trans: ({ children, message, id }: { children?: React.ReactNode; message?: string; id?: string }) => (
    <>{children ?? message ?? id}</>
  ),
  useLingui: () => ({}),
}));

vi.mock('@verdent/design/icons', () => ({
  ArrowRightIcon: (props: React.SVGProps<SVGSVGElement>) => <svg data-testid='arrow-icon' {...props} />,
  PlusAddIcon: (props: React.SVGProps<SVGSVGElement>) => <svg data-testid='plus-icon' {...props} />,
  SearchIcon: (props: React.SVGProps<SVGSVGElement>) => <svg data-testid='search-icon' {...props} />,
  SetUpFloatIcon: (props: React.SVGProps<SVGSVGElement>) => <svg data-testid='setup-icon' {...props} />,
  SidebarSkillsIcon: (props: React.SVGProps<SVGSVGElement>) => (
    <svg data-testid='sidebar-skills-icon' {...props} />
  ),
}));

vi.mock('@verdent/design/v2', () => {
  interface PopoverState {
    open: boolean;
    placement?: string;
    setOpen: (open: boolean) => void;
  }

  const PopoverContext = createContext<PopoverState | null>(null);

  return {
    cn: (...classes: Array<string | false | null | undefined>) => classes.filter(Boolean).join(' '),
    Tooltip: ({
      children,
      content,
      isOpen,
      classNames,
      style,
    }: {
      children?: React.ReactNode;
      content?: React.ReactNode;
      isOpen?: boolean;
      classNames?: { base?: string };
      style?: React.CSSProperties;
    }) => (
      <>
        {children}
        {isOpen ? (
          <div
            data-testid='skill-description-tooltip'
            data-base-class={classNames?.base}
            data-z-index={style?.zIndex}
          >
            {content}
          </div>
        ) : null}
      </>
    ),
    Popover: ({
      children,
      isOpen,
      onOpenChange,
      placement,
    }: {
      children?: React.ReactNode;
      isOpen?: boolean;
      onOpenChange?: (open: boolean) => void;
      placement?: string;
    }) => {
      const [internalOpen, setInternalOpen] = useState(false);
      const open = isOpen ?? internalOpen;
      return (
        <PopoverContext.Provider
          value={{
            open,
            placement,
            setOpen: nextOpen => {
              setInternalOpen(nextOpen);
              onOpenChange?.(nextOpen);
            },
          }}
        >
          {children}
        </PopoverContext.Provider>
      );
    },
    PopoverTrigger: ({ children }: { children: React.ReactElement<{ onClick?: () => void }> }) => {
      const context = useContext(PopoverContext);
      return React.cloneElement(children, {
        onClick: () => {
          children.props.onClick?.();
          context?.setOpen(!context.open);
        },
      });
    },
    PopoverContent: ({ children }: { children?: React.ReactNode }) => {
      const context = useContext(PopoverContext);
      return context?.open ? (
        <div data-testid='popover-content' data-placement={context.placement}>
          {children}
        </div>
      ) : null;
    },
  };
});

vi.mock('lucide-react', () => ({
  Loader2: () => <span data-testid='loader' />,
}));

vi.mock('overlayscrollbars-react', () => ({
  OverlayScrollbarsComponent: ({
    children,
    className,
  }: {
    children?: React.ReactNode;
    className?: string;
  }) => (
    <div data-testid='skills-scroll-viewport' className={className}>
      {children}
    </div>
  ),
}));

vi.mock('@verdent/shared/functions', () => ({
  levelToScope: (level?: SkillData['level']) => (level === 'manager' ? 'manager' : 'worker'),
}));

vi.mock('../../../models/AppController', () => ({
  appController: {
    managerSession: {
      session: { id: 'stale-manager-session' },
      requestConfigure: mocks.requestConfigure,
    },
    router: {
      openSkills: mocks.openSkills,
    },
    openSettings: mocks.openSettings,
  },
}));

vi.mock('@/components/Toast', () => ({
  toastController: {
    success: mocks.toastSuccess,
    error: mocks.toastError,
    warn: mocks.toastWarn,
  },
}));

vi.mock('../../../services/addToChat', () => ({
  insertSkillMentionToChatbox: mocks.insertSkillMention,
}));
vi.mock('../../../services/attachments/AttachmentUploadService', () => ({
  uploadAttachment: mocks.uploadAttachment,
}));

vi.mock('../../../services/IPCService', () => ({
  ipcService: {
    skills: {
      getSkills: mocks.ipcGetSkills,
      getManagerSkills: mocks.getManagerSkills,
      import: mocks.importSkills,
      importForManager: mocks.importForManager,
    },
    file: {
      openMultipleFilesDialog: mocks.openMultipleFilesDialog,
      readFileBuffer: mocks.readFileBuffer,
    },
  },
}));

vi.mock('@verdent/app-shared-ui/skill-import', () => ({
  importSelectedSkills: mocks.importSelectedSkills,
}));

import type { ChatboxController } from '../ChatboxController';
import { filterSkillsByQuery, SkillsPopover } from './SkillsPopover';

function createSkill(overrides: Partial<SkillData> = {}): SkillData {
  return {
    id: 'skill-id',
    name: 'skill-name',
    displayName: 'Skill Name',
    description: 'Skill description',
    path: '/skills/skill-name',
    source: 'project',
    level: 'project',
    ...overrides,
  };
}

const controller = {
  chatboxData: { agentModel: 'codex/default' },
  managerMode: false,
  workingDir: '/workspace',
  projectPath: '/workspace',
  projectName: 'verdent-xinxiliu',
  isRemoteProject: false,
  projectSource: 'local',
  projectId: 1,
  projectTransport: {
    skills: {
      getSkills: mocks.getSkills,
      import: mocks.projectImportSkills,
    },
    file: {
      deleteItem: mocks.deleteItem,
    },
  },
} as unknown as ChatboxController;

describe('SkillsPopover', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mocks.getSkills.mockReset();
    mocks.ipcGetSkills.mockReset();
    mocks.getManagerSkills.mockReset();
    mocks.openMultipleFilesDialog.mockReset();
    mocks.importSkills.mockReset();
    mocks.projectImportSkills.mockReset();
    mocks.importForManager.mockReset();
    mocks.readFileBuffer.mockReset();
    mocks.deleteItem.mockReset();
    mocks.uploadAttachment.mockReset();
    mocks.importSelectedSkills.mockReset();
    mocks.insertSkillMention.mockReset();
    mocks.onClose.mockReset();
    mocks.openSkills.mockReset();
    mocks.openSettings.mockReset();
    mocks.requestConfigure.mockReset();
    mocks.toastSuccess.mockReset();
    mocks.toastError.mockReset();
    mocks.toastWarn.mockReset();
    mocks.openMultipleFilesDialog.mockResolvedValue({ success: true, data: null });
    mocks.importSkills.mockResolvedValue({ total: 0, success: 0, failed: [] });
    mocks.projectImportSkills.mockResolvedValue({ total: 0, success: 0, failed: [] });
    mocks.deleteItem.mockResolvedValue(undefined);
    mocks.importForManager.mockResolvedValue({ total: 0, success: 0, failed: [] });
    mocks.importSelectedSkills.mockImplementation(async (importPaths: SkillPathImporter) => {
      const picked = await mocks.openMultipleFilesDialog();
      if (!picked.success || !picked.data?.length) return null;
      return importPaths(picked.data);
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('matches skills fuzzily across names and descriptions', () => {
    const skills = [
      createSkill({ id: 'frontend', name: 'frontend-design', displayName: 'Frontend Design' }),
      createSkill({ id: 'testing', name: 'web-testing', displayName: 'Web App Testing' }),
    ];

    expect(filterSkillsByQuery(skills, 'ftdsgn').map(skill => skill.id)).toEqual(['frontend']);
    expect(filterSkillsByQuery(skills, 'app testing').map(skill => skill.id)).toEqual(['testing']);
  });

  it('uses the default skill icon even when a skill provides a custom icon', async () => {
    mocks.getSkills.mockResolvedValue([
      createSkill({ id: 'custom', iconDark: 'custom-dark.png', iconLight: 'custom-light.png' }),
    ]);

    await act(async () => {
      root.render(<SkillsPopover controller={controller} onClose={mocks.onClose} />);
    });

    expect(container.querySelectorAll('[data-testid="sidebar-skills-icon"]')).toHaveLength(1);
    expect(container.querySelector('img')).toBeNull();
  });

  it('shows the shared Verdent badge for built-in skills', async () => {
    mocks.getSkills.mockResolvedValue([
      createSkill({ id: 'builtin', displayName: 'Built-in Skill', isBuiltin: true }),
    ]);

    await act(async () => {
      root.render(<SkillsPopover controller={controller} onClose={mocks.onClose} />);
    });

    expect(container.textContent).toContain('Verdent');
  });

  it('shows a project skill description while its row is hovered', async () => {
    mocks.getSkills.mockResolvedValue([
      createSkill({
        id: 'web-testing',
        displayName: 'Web App Testing',
        description: 'Automatically tests web apps and helps AI find and fix bugs faster.',
      }),
    ]);

    await act(async () => {
      root.render(<SkillsPopover controller={controller} onClose={mocks.onClose} />);
    });

    const row = container.querySelector('[data-testid="skills-popover-skill-web-testing"]');
    expect(row).not.toBeNull();
    expect(container.querySelector('[data-testid="skills-popover-description-web-testing"]')).toBeNull();

    act(() => {
      row?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    });

    expect(
      container.querySelector('[data-testid="skills-popover-description-web-testing"]')?.textContent,
    ).toBe('Automatically tests web apps and helps AI find and fix bugs faster.');
    expect(
      container.querySelector('[data-testid="skill-description-tooltip"]')?.getAttribute(
        'data-base-class',
      ),
    ).toContain('z-[100003]');
    expect(
      container.querySelector('[data-testid="skill-description-tooltip"]')?.getAttribute(
        'data-z-index',
      ),
    ).toBe('100003');

    act(() => {
      row?.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    });

    expect(container.querySelector('[data-testid="skills-popover-description-web-testing"]')).toBeNull();
  });

  it('shows a manager skill description while its row is hovered', async () => {
    const managerController = {
      ...controller,
      managerMode: true,
      managerSessionId: 'manager-session',
    } as ChatboxController;
    mocks.getSkills.mockResolvedValue([]);
    mocks.getManagerSkills.mockResolvedValue([
      createSkill({
        id: 'manager-testing',
        displayName: 'Manager Web Testing',
        description: 'Tests manager workflows in the browser.',
      }),
    ]);

    await act(async () => {
      root.render(<SkillsPopover controller={managerController} onClose={mocks.onClose} />);
    });

    const row = container.querySelector('[data-testid="skills-popover-skill-manager-testing"]');
    act(() => {
      row?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    });

    expect(
      container.querySelector('[data-testid="skills-popover-description-manager-testing"]')
        ?.textContent,
    ).toBe('Tests manager workflows in the browser.');
  });

  it('filters the rendered list as the user types', async () => {
    mocks.getSkills.mockResolvedValue([
      createSkill({ id: 'frontend', name: 'frontend-design', displayName: 'Frontend Design' }),
      createSkill({ id: 'testing', name: 'web-testing', displayName: 'Web App Testing' }),
    ]);

    await act(async () => {
      root.render(<SkillsPopover controller={controller} onClose={mocks.onClose} />);
    });

    const input = container.querySelector<HTMLInputElement>('input[type="search"]');
    expect(input).not.toBeNull();

    act(() => {
      if (!input) return;
      const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      valueSetter?.call(input, 'ftdsgn');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });

    expect(container.textContent).toContain('Frontend Design');
    expect(container.textContent).not.toContain('Web App Testing');
  });

  it('separates personal and project skills with section titles and a divider', async () => {
    mocks.getSkills.mockResolvedValue([
      createSkill({
        id: 'personal',
        displayName: 'Personal Skill',
        source: 'verdent',
        level: 'global',
      }),
      createSkill({
        id: 'project',
        displayName: 'Project Skill',
        source: 'project',
        level: 'project',
      }),
    ]);

    await act(async () => {
      root.render(<SkillsPopover controller={controller} onClose={mocks.onClose} />);
    });

    expect(container.querySelector('[data-testid="skills-section-personal-title"]')?.textContent).toBe(
      'User',
    );
    expect(container.querySelector('[data-testid="skills-section-project-title"]')?.textContent).toBe(
      'verdent-xinxiliu',
    );
    expect(container.querySelector('[data-testid="skills-section-project-divider"]')).not.toBeNull();
    expect(
      Array.from(container.querySelectorAll('[data-testid="skills-section-list"]')).map(section =>
        Array.from(section.querySelectorAll('button')).map(row => row.textContent),
      ),
    ).toEqual([['Personal Skill'], ['Project Skill']]);
  });

  it('renders only the current manager skills in manager mode', async () => {
    const managerController = {
      ...controller,
      managerMode: true,
      managerSessionId: 'manager-session',
    } as ChatboxController;
    mocks.getSkills.mockResolvedValue([createSkill({ id: 'task', displayName: 'Task Skill' })]);
    mocks.getManagerSkills.mockResolvedValue([
      createSkill({ id: 'manager', displayName: 'Manager Skill' }),
    ]);

    await act(async () => {
      root.render(<SkillsPopover controller={managerController} onClose={mocks.onClose} />);
    });

    expect(container.textContent).toContain('Manager Skill');
    expect(container.textContent).not.toContain('Task Skill');
    expect(mocks.getManagerSkills).toHaveBeenCalledWith('manager-session');
    expect(mocks.getSkills).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain('Manager Skills');
    expect(container.textContent).not.toContain('Task Skills');
    expect(container.querySelectorAll('[data-testid="skills-section-list"]')).toHaveLength(1);
    const scrollViewport = container.querySelector('[data-testid="skills-scroll-viewport"]');
    expect(scrollViewport?.className).toContain('overflow-hidden');
    expect(scrollViewport?.className).toContain('[contain:paint]');
    const skillRows = Array.from(
      container.querySelectorAll('[data-testid="skills-section-list"] button'),
    );
    expect(skillRows.map(row => row.textContent)).toEqual(['Manager Skill']);
    const searchLabel = container.querySelector('input[type="search"]')?.closest('label');
    expect(searchLabel?.className).not.toContain('bg-black-clear-4-v2');
    const divider = searchLabel?.parentElement?.querySelector(
      '[data-testid="skills-search-divider"]',
    );
    expect(divider?.className).toContain('-left-[6px]');
    expect(divider?.className).toContain('-right-[6px]');
  });

  it('keeps an empty manager list empty even when project skills exist', async () => {
    const managerController = {
      ...controller,
      managerMode: true,
      managerSessionId: 'empty-manager-session',
    } as ChatboxController;
    mocks.getManagerSkills.mockResolvedValue([]);
    mocks.getSkills.mockResolvedValue([
      createSkill({ id: 'project-skill', displayName: 'Project Skill' }),
    ]);

    await act(async () => {
      root.render(<SkillsPopover controller={managerController} onClose={mocks.onClose} />);
    });

    expect(mocks.getManagerSkills).toHaveBeenCalledWith('empty-manager-session');
    expect(mocks.getSkills).not.toHaveBeenCalled();
    expect(container.textContent).toContain('No skills installed');
    expect(container.textContent).not.toContain('Project Skill');
    expect(container.querySelector('[data-testid="skills-section-list"]')).toBeNull();
  });

  it('opens the add menu on the right, creates with Skill Creator, and routes task management to Skills', async () => {
    const skillCreator = createSkill({
      id: 'skill-creator',
      name: 'skill-creator',
      displayName: 'Skill Creator',
    });
    mocks.getSkills.mockResolvedValue([skillCreator]);

    await act(async () => {
      root.render(<SkillsPopover controller={controller} onClose={mocks.onClose} />);
    });

    const buttons = Array.from(container.querySelectorAll('button'));
    const addButton = buttons.find(button => button.textContent?.includes('Add Skill'));
    const manageButton = buttons.find(button => button.textContent?.includes('Manage Skills'));
    expect(addButton).toBeDefined();
    expect(manageButton).toBeDefined();

    act(() => addButton?.click());
    const addMenu = container.querySelector('[data-testid="popover-content"]');
    expect(addMenu?.getAttribute('data-placement')).toBe('right-start');
    expect(addMenu?.textContent).toContain('Add from Marketplace');
    expect(addMenu?.textContent).toContain('Import Skill');
    expect(addMenu?.textContent).not.toContain('Added from another app');
    expect(addMenu?.textContent).toContain('AI Creation');
    expect(mocks.openSettings).not.toHaveBeenCalled();
    const addMenuTitles = Array.from(addMenu?.querySelectorAll('span') ?? []).filter(span =>
      ['Add from Marketplace', 'Import Skill', 'AI Creation'].includes(span.textContent ?? ''),
    );
    expect(addMenuTitles).toHaveLength(3);
    for (const title of addMenuTitles) {
      expect(title.className).toContain('font-normal');
      expect(title.className).not.toContain('font-semibold');
    }

    const createButton = Array.from(container.querySelectorAll('button')).find(button =>
      button.textContent?.includes('AI Creation'),
    );
    await act(async () => createButton?.click());
    expect(mocks.insertSkillMention).toHaveBeenCalledWith(controller, {
      skillId: skillCreator.id,
      name: skillCreator.name,
      displayName: skillCreator.displayName,
      description: skillCreator.description,
      scope: 'worker',
    });
    expect(mocks.onClose).toHaveBeenCalledTimes(1);

    act(() => manageButton?.click());
    expect(mocks.openSettings).toHaveBeenCalledWith({
      target: 'skill',
      skillsTab: 'installed',
    });
    expect(mocks.openSkills).not.toHaveBeenCalled();
    expect(mocks.requestConfigure).not.toHaveBeenCalled();
    expect(mocks.onClose).toHaveBeenCalledTimes(2);
  });

  it('opens the project skill marketplace from the add submenu', async () => {
    mocks.getSkills.mockResolvedValue([]);

    await act(async () => {
      root.render(<SkillsPopover controller={controller} onClose={mocks.onClose} />);
    });

    const addButton = Array.from(container.querySelectorAll('button')).find(button =>
      button.textContent?.includes('Add Skill'),
    );
    act(() => addButton?.click());
    const marketplaceButton = Array.from(container.querySelectorAll('button')).find(button =>
      button.textContent?.includes('Add from Marketplace'),
    );
    act(() => marketplaceButton?.click());

    expect(mocks.openSettings).toHaveBeenCalledWith({
      target: 'skill',
      skillsTab: 'recommended',
    });
    expect(mocks.openSkills).not.toHaveBeenCalled();
    expect(mocks.onClose).toHaveBeenCalledTimes(1);
  });

  it('loads skills for the active CLI and authorized project', async () => {
    mocks.getSkills.mockResolvedValue([]);
    await act(async () => {
      root.render(<SkillsPopover controller={controller} onClose={mocks.onClose} />);
    });
    expect(mocks.getSkills).toHaveBeenCalledWith({
      cliAgent: 'codex/default', projectId: 1, workspacePath: '/workspace',
    });
  });

  it('hides skill management when no project is selected', async () => {
    const unselectedProjectController = {
      ...controller,
      workingDir: '',
      projectPath: '',
      projectName: '',
      projectId: undefined,
    } as ChatboxController;
    mocks.getSkills.mockResolvedValue([]);

    await act(async () => {
      root.render(
        <SkillsPopover controller={unselectedProjectController} onClose={mocks.onClose} />,
      );
    });

    const buttons = Array.from(container.querySelectorAll('button'));
    expect(buttons.some(button => button.textContent?.includes('Add Skill'))).toBe(true);
    expect(buttons.some(button => button.textContent?.includes('Manage Skills'))).toBe(false);
  });

  it('shows the project-style manager menu and routes its installed and marketplace actions', async () => {
    const managerController = {
      ...controller,
      managerMode: true,
      managerSessionId: 'manager-session',
    } as ChatboxController;
    mocks.getSkills.mockResolvedValue([]);
    mocks.getManagerSkills.mockResolvedValue([]);

    await act(async () => {
      root.render(<SkillsPopover controller={managerController} onClose={mocks.onClose} />);
    });

    const manageButton = Array.from(container.querySelectorAll('button')).find(button =>
      button.textContent?.includes('Manage Skills'),
    );
    expect(manageButton).toBeDefined();

    const addButton = Array.from(container.querySelectorAll('button')).find(button =>
      button.textContent?.includes('Add Skill'),
    );
    act(() => addButton?.click());
    const addMenu = container.querySelector('[data-testid="popover-content"]');
    expect(addMenu?.textContent).toContain('Add from Marketplace');
    expect(addMenu?.textContent).toContain('Import Skill');
    expect(addMenu?.textContent).toContain('AI Creation');

    const marketplaceButton = Array.from(container.querySelectorAll('button')).find(button =>
      button.textContent?.includes('Add from Marketplace'),
    );
    act(() => marketplaceButton?.click());

    expect(mocks.requestConfigure).toHaveBeenCalledWith(
      'manager-session',
      'skills',
      'recommended',
    );
    expect(mocks.onClose).toHaveBeenCalledTimes(1);

    act(() => manageButton?.click());

    expect(mocks.requestConfigure).toHaveBeenLastCalledWith(
      'manager-session',
      'skills',
      'installed',
    );
    expect(mocks.openSkills).not.toHaveBeenCalled();
    expect(mocks.openSettings).not.toHaveBeenCalled();
    expect(mocks.onClose).toHaveBeenCalledTimes(2);
  });

  it('loads Skill Creator on demand without mixing global skills into the manager list', async () => {
    const managerController = {
      ...controller,
      managerMode: true,
      managerSessionId: 'manager-session',
    } as ChatboxController;
    const managerSkill = createSkill({
      id: 'manager-only',
      displayName: 'Manager Only',
      level: 'manager',
    });
    const skillCreator = createSkill({
      id: 'skill-creator',
      name: 'skill-creator',
      displayName: 'Skill Creator',
    });
    mocks.getManagerSkills.mockResolvedValue([managerSkill]);
    mocks.ipcGetSkills.mockResolvedValue([skillCreator]);

    await act(async () => {
      root.render(<SkillsPopover controller={managerController} onClose={mocks.onClose} />);
    });

    expect(container.textContent).toContain('Manager Only');
    expect(container.textContent).not.toContain('Skill Creator');
    expect(mocks.ipcGetSkills).not.toHaveBeenCalled();

    const addButton = Array.from(container.querySelectorAll('button')).find(button =>
      button.textContent?.includes('Add Skill'),
    );
    act(() => addButton?.click());
    const createButton = Array.from(container.querySelectorAll('button')).find(button =>
      button.textContent?.includes('AI Creation'),
    );
    await act(async () => createButton?.click());

    expect(mocks.ipcGetSkills).toHaveBeenCalledTimes(1);
    expect(mocks.insertSkillMention).toHaveBeenCalledWith(managerController, {
      skillId: skillCreator.id,
      name: skillCreator.name,
      displayName: skillCreator.displayName,
      description: skillCreator.description,
      scope: 'worker',
    });
  });

  it('imports selected skill files and applies the newly added skill to the task chatbox', async () => {
    const existingSkill = createSkill({ id: 'existing-skill', name: 'existing-skill' });
    const importedSkill = createSkill({
      id: 'imported-skill',
      name: 'imported-skill',
      displayName: 'Imported Skill',
      description: 'Imported skill description',
    });
    mocks.getSkills
      .mockResolvedValueOnce([existingSkill])
      .mockResolvedValueOnce([existingSkill, importedSkill]);
    mocks.openMultipleFilesDialog.mockResolvedValue({
      success: true,
      data: ['/skills/example.skill'],
    });
    mocks.importSkills.mockResolvedValue({ total: 1, success: 1, failed: [] });

    await act(async () => {
      root.render(<SkillsPopover controller={controller} onClose={mocks.onClose} />);
    });

    const addButton = Array.from(container.querySelectorAll('button')).find(button =>
      button.textContent?.includes('Add Skill'),
    );
    act(() => addButton?.click());
    const importButton = Array.from(container.querySelectorAll('button')).find(button =>
      button.textContent?.includes('Import Skill'),
    );

    await act(async () => importButton?.click());

    expect(mocks.importSkills).toHaveBeenCalledWith(['/skills/example.skill']);
    expect(mocks.projectImportSkills).not.toHaveBeenCalled();
    expect(mocks.toastSuccess).toHaveBeenCalled();
    expect(mocks.insertSkillMention).toHaveBeenCalledWith(controller, {
      skillId: importedSkill.id,
      name: importedSkill.name,
      displayName: importedSkill.displayName,
      description: importedSkill.description,
      scope: 'worker',
    });
    expect(mocks.insertSkillMention).toHaveBeenCalledTimes(1);
    expect(mocks.onClose).toHaveBeenCalledTimes(1);
    expect(mocks.openSettings).not.toHaveBeenCalled();
  });

  it('uses the registered Cloud skill importer without opening a Desktop dialog', async () => {
    const existingSkill = createSkill({ id: 'existing-web-skill', name: 'existing-web-skill' });
    const importedSkill = createSkill({
      id: 'imported-web-skill',
      name: 'imported-web-skill',
      displayName: 'Imported Web Skill',
      level: 'global',
    });
    mocks.getSkills
      .mockResolvedValueOnce([existingSkill])
      .mockResolvedValueOnce([existingSkill, importedSkill]);
    mocks.importSelectedSkills.mockResolvedValueOnce({
      total: 1,
      success: 1,
      failed: [],
    });

    await act(async () => {
      root.render(<SkillsPopover controller={controller} onClose={mocks.onClose} />);
    });

    const addButton = Array.from(container.querySelectorAll('button')).find(button =>
      button.textContent?.includes('Add Skill'),
    );
    act(() => addButton?.click());
    const importButton = Array.from(container.querySelectorAll('button')).find(button =>
      button.textContent?.includes('Import Skill'),
    );

    await act(async () => importButton?.click());

    expect(mocks.importSelectedSkills).toHaveBeenCalledTimes(1);
    expect(mocks.openMultipleFilesDialog).not.toHaveBeenCalled();
    expect(mocks.projectImportSkills).not.toHaveBeenCalled();
    expect(mocks.insertSkillMention).toHaveBeenCalledWith(
      controller,
      expect.objectContaining({ skillId: importedSkill.id }),
    );
  });

  it('applies a newly imported manager skill with manager scope', async () => {
    const managerController = {
      ...controller,
      managerMode: true,
      managerSessionId: 'manager-session',
    } as ChatboxController;
    const importedSkill = createSkill({
      id: 'manager-imported-skill',
      name: 'manager-imported-skill',
      displayName: 'Manager Imported Skill',
      description: 'Manager imported skill description',
      level: 'manager',
    });
    mocks.getSkills.mockResolvedValue([]);
    mocks.getManagerSkills.mockResolvedValueOnce([]).mockResolvedValueOnce([importedSkill]);
    mocks.openMultipleFilesDialog.mockResolvedValue({
      success: true,
      data: ['/skills/manager-example.skill'],
    });
    mocks.importForManager.mockResolvedValue({ total: 1, success: 1, failed: [] });

    await act(async () => {
      root.render(<SkillsPopover controller={managerController} onClose={mocks.onClose} />);
    });

    const addButton = Array.from(container.querySelectorAll('button')).find(button =>
      button.textContent?.includes('Add Skill'),
    );
    act(() => addButton?.click());
    const importButton = Array.from(container.querySelectorAll('button')).find(button =>
      button.textContent?.includes('Import Skill'),
    );

    await act(async () => importButton?.click());

    expect(mocks.importForManager).toHaveBeenCalledWith(
      ['/skills/manager-example.skill'],
      'manager-session',
    );
    expect(mocks.insertSkillMention).toHaveBeenCalledWith(managerController, {
      skillId: importedSkill.id,
      name: importedSkill.name,
      displayName: importedSkill.displayName,
      description: importedSkill.description,
      scope: 'manager',
    });
    expect(mocks.onClose).toHaveBeenCalledTimes(1);
  });
});
