import type { ExtensionShortcutCommand, ShortcutCommand } from '../../models/shortcuts';
import { openNewTaskFromCurrentRoute } from './newTaskRoute';
import type { WorkbenchModel } from './WorkbenchModel';

type WorkbenchShortcutCommand =
  | ExtensionShortcutCommand
  | Extract<
      ShortcutCommand,
      | 'workbench.terminal.toggle'
      | 'workbench.sidebar.toggle'
      | 'workbench.detailPanel.toggle'
      | 'workbench.leftPanel.explorer.show'
      | 'workbench.leftPanel.git.show'
      | 'workbench.leftPanel.search.show'
      | 'workbench.task.new'
    >;

type WorkbenchShortcutModel = Pick<
  WorkbenchModel,
  'activeMainRoute' | 'sidebarCatalog' | 'openDetail' | 'openMain' | 'toggleBottomTerminal'
>;

interface WorkbenchLayoutShortcutActions {
  toggleSidebar: () => void;
  toggleDetail: () => void;
}

export function createWorkbenchShortcutHandlers(
  model: WorkbenchShortcutModel,
  layoutActions: WorkbenchLayoutShortcutActions,
): Record<WorkbenchShortcutCommand, () => void>;
export function createWorkbenchShortcutHandlers(
  model: WorkbenchShortcutModel,
  layoutActions: WorkbenchLayoutShortcutActions,
  bottomTerminalAvailable: boolean,
): Partial<Record<WorkbenchShortcutCommand, () => void>>;
export function createWorkbenchShortcutHandlers(
  model: WorkbenchShortcutModel,
  layoutActions: WorkbenchLayoutShortcutActions,
  bottomTerminalAvailable = true,
): Partial<Record<WorkbenchShortcutCommand, () => void>> {
  const openFilesPanel = (leftPanelTab: 'explorer' | 'git' | 'search') => {
    model.openDetail('extension-editor', {
      editorMode: 'files',
      fileTreeVisible: true,
      leftPanelTab,
    });
  };

  return {
    ...(bottomTerminalAvailable
      ? { 'workbench.terminal.toggle': () => model.toggleBottomTerminal() }
      : {}),
    'workbench.sidebar.toggle': layoutActions.toggleSidebar,
    'workbench.detailPanel.toggle': layoutActions.toggleDetail,
    'workbench.leftPanel.explorer.show': () => openFilesPanel('explorer'),
    'workbench.leftPanel.git.show': () => openFilesPanel('git'),
    'workbench.leftPanel.search.show': () => openFilesPanel('search'),
    'workbench.task.new': () => openNewTaskFromCurrentRoute(model),
    'workbench.detailPanel.newFiles': () => model.openDetail('extension-editor', {}),
    'workbench.detailPanel.newBrowser': () => model.openDetail('extension-browser', {}),
  };
}
