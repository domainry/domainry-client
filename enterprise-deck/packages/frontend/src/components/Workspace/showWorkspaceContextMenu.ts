/** Workspace deletion flows shared by sidebar and context menus. */
import { logWorkspace } from '@/components/Chatbox/logWorkspace';
import { t } from '@lingui/core/macro';
import { appController } from '../../models/AppController';
import type { ProjectModel } from '../../models/ProjectModel';
import type { WorkspaceModel } from '../../models/WorkspaceModel';
import { ipcService } from '../../services/IPCService';
import { menuService } from '../../services/MenuService';
import { isMac } from '../../utils/platform';
import { showLocalProjectDeleteConfirmation } from '../ProjectDeletion/showLocalProjectDeleteConfirmation';

export const handleWorkspaceDelete = async (workspace: WorkspaceModel, project: ProjectModel) => {
  if (workspace.type === 'base') {

    const confirmed = await showLocalProjectDeleteConfirmation(project.name);
    if (!confirmed) return;
    await project.deleteWorkspace(workspace.id, false);
    return;
  }

  if (workspace.type === 'clean') {
    const result = await ipcService.client.showDialog({
      type: 'warning',
      title: t`Delete workspace`,
      message: t`Are you sure you want to delete workspace ${workspace.name}?`,
      detail: t`This will permanently remove the workspace directory.`,
      buttons: [t`Delete`, t`Cancel`],
      cancelId: 1,
      defaultId: 1,
    });
    if (result.response === 1) return;
    await project.deleteWorkspace(workspace.id, false);
    return;
  }

  await workspace.checkPathExists();
  if (!workspace.pathAvailable) {
    await project.deleteWorkspace(workspace.id, false);
    return;
  }
  const gitStatus = await ipcService.git.getGitStatus(project.id, workspace.path);
  const hasUncommittedChanges =
    gitStatus !== null &&
    (gitStatus.staged.length > 0 ||
      gitStatus.unstaged.length > 0 ||
      gitStatus.untracked.length > 0);

  if (hasUncommittedChanges) {
    const result = await ipcService.client.showDialog({
      type: 'warning',
      title: t`Delete workspace`,
      message: t`Delete workspace ${workspace.name} and discard all uncommitted changes?`,
      detail: t`This action is irreversible and will permanently remove any unsaved work.`,
      buttons: [t`Delete workspace and discard changes`, t`Cancel`],
      cancelId: 1,
      defaultId: 1,
    });

    if (result.response === 1) return;

    await project.deleteWorkspace(workspace.id, true);
  } else {
    const result = await ipcService.client.showDialog({
      type: 'warning',
      title: t`Delete workspace`,
      message: t`Are you sure you want to delete workspace ${workspace.name}?`,
      buttons: [t`Delete workspace and branch`, t`Delete workspace only`, t`Cancel`],
      cancelId: 2,
    });

    if (result.response === 2) return;

    const deleteBranch = result.response === 0;
    await project.deleteWorkspace(workspace.id, deleteBranch);
  }
};

const checkWorkspaceHasUncommittedChanges = async (
  workspace: WorkspaceModel,
  project: ProjectModel,
): Promise<boolean> => {
  if (workspace.type !== 'worktree' || !workspace.pathAvailable) {
    return false;
  }
  const gitStatus = await ipcService.git.getGitStatus(project.id, workspace.path);
  return (
    gitStatus !== null &&
    (gitStatus.staged.length > 0 || gitStatus.unstaged.length > 0 || gitStatus.untracked.length > 0)
  );
};

const handleBatchDelete = async (project: ProjectModel) => {
  const selectedWorkspaces = project.selectedWorkspaces.filter(w => w.type !== 'base');
  if (selectedWorkspaces.length === 0) return;

  const dirtyWorkspaces: WorkspaceModel[] = [];
  for (const workspace of selectedWorkspaces) {
    if (await checkWorkspaceHasUncommittedChanges(workspace, project)) {
      dirtyWorkspaces.push(workspace);
    }
  }

  if (dirtyWorkspaces.length > 0) {
    const dirtyNames = dirtyWorkspaces.map(w => w.name).join(', ');
    const result = await ipcService.client.showDialog({
      type: 'warning',
      title: t`Delete workspaces`,
      message: t`Delete ${selectedWorkspaces.length} workspaces and discard uncommitted changes?`,
      detail: t`The following workspaces have uncommitted changes:\n${dirtyNames}\n\nThis action is irreversible and will permanently remove any unsaved work.`,
      buttons: [t`Delete workspaces and discard changes`, t`Cancel`],
      cancelId: 1,
      defaultId: 1,
    });

    if (result.response === 1) return;

    await project.deleteSelectedWorkspaces(true);
  } else {
    const result = await ipcService.client.showDialog({
      type: 'warning',
      title: t`Delete workspaces`,
      message: t`Delete ${selectedWorkspaces.length} selected workspaces?`,
      detail: t`This action is irreversible.`,
      buttons: [t`Delete selected workspaces and branches`, t`Delete selected workspaces only`, t`Cancel`],
      cancelId: 2,
      defaultId: 2,
    });

    if (result.response === 2) return;

    const deleteBranch = result.response === 0;
    await project.deleteSelectedWorkspaces(deleteBranch);
  }
};

export const showWorkspaceContextMenu = async (
  project: ProjectModel,
  workspace: WorkspaceModel,
  position?: { x: number; y: number },
) => {
  const archiveEnabled = appController.featureFlags?.archivedWorkspace;
  const isArchived = project.isWorkspaceArchived(workspace.id);
  const isSelected = project.isWorkspaceSelected(workspace.id);
  const selectedCount = project.selectedWorkspaceIds.size;
  const hasBatchSelection = selectedCount > 1 || (selectedCount === 1 && isSelected);

  const menuItems = [];

  if (workspace.type !== 'base') {
    // Reveal in Finder option (always show for single workspace)
    if ((!hasBatchSelection || !isSelected) && !false) {
      menuItems.push({
        label: isMac() ? t`Reveal in Finder` : t`Reveal in File Explorer`,
        command: 'reveal-in-finder',
        onClick: () => ipcService.fileExplorer.revealInFinder(workspace.path),
      });
    }
    // Batch operations when multiple workspaces are selected
    if (hasBatchSelection && isSelected) {
      if (archiveEnabled) {
        const allArchived = project.selectedWorkspaces.every(w =>
          project.isWorkspaceArchived(w.id),
        );
        const allUnarchived = project.selectedWorkspaces.every(
          w => !project.isWorkspaceArchived(w.id),
        );

        if (allUnarchived) {
          menuItems.push({
            label: `${t`Archive`} ${selectedCount} ${t`Workspaces`}`,
            command: 'batch-archive',
            onClick: () => project.archiveSelectedWorkspaces(),
          });
        } else if (allArchived) {
          menuItems.push({
            label: `${t`Unarchive`} ${selectedCount} ${t`Workspaces`}`,
            command: 'batch-unarchive',
            onClick: () => project.unarchiveSelectedWorkspaces(),
          });
        } else {
          menuItems.push({
            label: `${t`Archive`} ${selectedCount} ${t`Workspaces`}`,
            command: 'batch-archive',
            onClick: () => project.archiveSelectedWorkspaces(),
          });
          menuItems.push({
            label: `${t`Unarchive`} ${selectedCount} ${t`Workspaces`}`,
            command: 'batch-unarchive',
            onClick: () => project.unarchiveSelectedWorkspaces(),
          });
        }
      }

      menuItems.push({
        label: `${t`Delete`} ${selectedCount} ${t`Workspaces`}`,
        command: 'batch-delete',
        onClick: () => handleBatchDelete(project),
      });

      menuItems.push({
        label: t`Clear selection`,
        command: 'clear-selection',
        onClick: () => project.clearWorkspaceSelection(),
      });
    } else {
      // Single workspace operations
      if (archiveEnabled) {
        menuItems.push({
          label: isArchived ? t`Unarchive Workspace` : t`Archive Workspace`,
          command: 'toggle-archive',
          onClick: () => {
            if (isArchived) {
              project.unarchiveWorkspace(workspace.id);
            } else {
              project.archiveWorkspace(workspace.id);
            }
          },
        });
      }

      menuItems.push({
        label: t`Delete workspace`,
        command: 'delete',
        onClick: async () => {
          logWorkspace({ target: 'workspace_delete_left', workspace });
          await handleWorkspaceDelete(workspace, project);
        },
      });
    }
  }

  if (menuItems.length === 0) return;

  return await menuService.showMenu(`workspace-menu-${workspace.id}`, menuItems, position);
};
