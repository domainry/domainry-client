import { describe, expect, it, vi } from 'vitest';

import { ShortcutController } from '../../models/shortcuts';
import { isMac } from '../../utils/platform';
import type { WorkbenchModel } from './WorkbenchModel';
import { createWorkbenchShortcutHandlers } from './workbenchShortcuts';

function createModel(
  activeMainRoute: WorkbenchModel['activeMainRoute'],
  sidebarCatalog: WorkbenchModel['sidebarCatalog'],
) {
  return {
    activeMainRoute,
    sidebarCatalog,
    openDetail: vi.fn(),
    openMain: vi.fn(),
    toggleBottomTerminal: vi.fn(),
    toggleSidebar: vi.fn(),
    toggleDetail: vi.fn(),
  } as unknown as Pick<
    WorkbenchModel,
    | 'activeMainRoute'
    | 'sidebarCatalog'
    | 'openDetail'
    | 'openMain'
    | 'toggleBottomTerminal'
    | 'toggleSidebar'
    | 'toggleDetail'
  >;
}

function dispatchPublishedShortcut(controller: ShortcutController): KeyboardEvent {
  const mac = isMac();
  const event = new KeyboardEvent('keydown', {
    key: 'p',
    altKey: true,
    metaKey: mac,
    ctrlKey: !mac,
    bubbles: true,
    cancelable: true,
  });
  Object.defineProperty(event, 'which', { value: 'P'.charCodeAt(0) });

  document.addEventListener('keydown', controller.handleDocumentKeyDown);
  try {
    document.dispatchEvent(event);
  } finally {
    document.removeEventListener('keydown', controller.handleDocumentKeyDown);
  }

  return event;
}

function createLayoutActions(model: ReturnType<typeof createModel>) {
  return {
    toggleSidebar: model.toggleSidebar,
    toggleDetail: model.toggleDetail,
  };
}

describe('createWorkbenchShortcutHandlers', () => {
  it.each<WorkbenchModel['activeMainRoute']>([
    { kind: 'new-task' },
    { kind: 'project-task', projectId: 38, taskId: 'task-1' },
  ])('opens Published for a Project $kind route', activeMainRoute => {
    const model = createModel(activeMainRoute, 'projects');
    const handlers = createWorkbenchShortcutHandlers(model, createLayoutActions(model));

    handlers['workbench.detailPanel.newPublished']();

    expect(model.openDetail).toHaveBeenCalledWith('extension-deploy', {});
  });

  it('does not open Published for a Managers workspace', () => {
    const model = createModel({ kind: 'new-task' }, 'managers');
    const handlers = createWorkbenchShortcutHandlers(model, createLayoutActions(model));

    handlers['workbench.detailPanel.newPublished']();

    expect(model.openDetail).not.toHaveBeenCalled();
  });

  it.each([
    {
      command: 'workbench.detailPanel.newFiles' as const,
      detailKind: 'extension-editor',
    },
    {
      command: 'workbench.detailPanel.newBrowser' as const,
      detailKind: 'extension-browser',
    },
  ])('keeps $command opening $detailKind', ({ command, detailKind }) => {
    const model = createModel({ kind: 'new-task' }, 'managers');
    const handlers = createWorkbenchShortcutHandlers(model, createLayoutActions(model));

    handlers[command]();

    expect(model.openDetail).toHaveBeenCalledWith(detailKind, {});
  });

  it.each([
    {
      command: 'workbench.leftPanel.explorer.show' as const,
      leftPanelTab: 'explorer' as const,
    },
    {
      command: 'workbench.leftPanel.git.show' as const,
      leftPanelTab: 'git' as const,
    },
    {
      command: 'workbench.leftPanel.search.show' as const,
      leftPanelTab: 'search' as const,
    },
  ])('opens Files before showing $leftPanelTab', ({ command, leftPanelTab }) => {
    const model = createModel({ kind: 'new-task' }, 'projects');
    const handlers = createWorkbenchShortcutHandlers(model, createLayoutActions(model));

    handlers[command]();

    expect(model.openDetail).toHaveBeenCalledWith('extension-editor', {
      editorMode: 'files',
      fileTreeVisible: true,
      leftPanelTab,
    });
  });

  it.each([
    {
      command: 'workbench.terminal.toggle' as const,
      method: 'toggleBottomTerminal' as const,
    },
    {
      command: 'workbench.sidebar.toggle' as const,
      method: 'toggleSidebar' as const,
    },
    {
      command: 'workbench.detailPanel.toggle' as const,
      method: 'toggleDetail' as const,
    },
  ])('maps $command to $method', ({ command, method }) => {
    const model = createModel({ kind: 'new-task' }, 'projects');
    const handlers = createWorkbenchShortcutHandlers(model, createLayoutActions(model));

    handlers[command]();

    expect(model[method]).toHaveBeenCalledOnce();
  });
});

describe('extension shortcut keyboard integration', () => {
  // WorkbenchModel construction installs global MobX/appController reactions, so these cases
  // exercise both effective Project routes at the real keyboard-command boundary instead.
  it.each<WorkbenchModel['activeMainRoute']>([
    { kind: 'new-task' },
    { kind: 'project-task', projectId: 38, taskId: 'task-1' },
  ])('dispatches Published through ShortcutController for a Project $kind route', activeMainRoute => {
    const controller = new ShortcutController();
    const model = createModel(activeMainRoute, 'projects');
    const dispose = controller.listenCommands(
      createWorkbenchShortcutHandlers(model, createLayoutActions(model)),
    );

    try {
      const event = dispatchPublishedShortcut(controller);

      expect(event.defaultPrevented).toBe(true);
      expect(model.openDetail).toHaveBeenCalledWith('extension-deploy', {});
    } finally {
      dispose();
    }
  });

  it('prevents the binding but ignores Published for Managers', () => {
    const controller = new ShortcutController();
    const model = createModel({ kind: 'manager-session', id: 'manager-1' }, 'managers');
    const dispose = controller.listenCommands(
      createWorkbenchShortcutHandlers(model, createLayoutActions(model)),
    );

    try {
      const event = dispatchPublishedShortcut(controller);

      expect(event.defaultPrevented).toBe(true);
      expect(model.openDetail).not.toHaveBeenCalled();
    } finally {
      dispose();
    }
  });
});
