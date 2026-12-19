import { logWorkspace } from '@/components/Chatbox/logWorkspace';
import { toastController } from '@/components/Toast';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import {
  ArrowDownAIcon,
  GitMergeIcon,
  GitPullRequestCreateIcon,
  GitPullRequestIcon,
  RefreshCwIcon,
} from '@verdent/design/icons';
import { cn, Popover, PopoverContent, PopoverTrigger, Tooltip } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import React, { useState } from 'react';
import { WorkspaceModel } from '../../../models/WorkspaceModel';
import { ipcService } from '../../../services/IPCService';
import { motionVariants } from '../../../utils/motionVariants';
import type { GitDataState } from '../hooks/useGitData';

interface GitControlButtonProps {
  workspace: WorkspaceModel;
  gitData: GitDataState;
  onSessionUpdate?: () => void;
  onRefreshGitData: () => Promise<void>;
  onOpenConflictFile?: (filePath: string) => void;
}

export const GitControlButton: React.FC<GitControlButtonProps> = observer(
  ({ workspace, gitData, onSessionUpdate, onRefreshGitData, onOpenConflictFile }) => {
    useLingui();
    const { gitCommands, hasChangesToRebase, willRebaseConflict, hasRemote, remoteInfo } = gitData;

    const [isGitOperating, setIsGitOperating] = useState(false);
    const [isWorktreeMenuOpen, setIsWorktreeMenuOpen] = useState(false);
    const [isLoadingToOpen, setIsLoadingToOpen] = useState(false);

    const isDisabled = isGitOperating;
    // Use MobX observable for real-time conflict detection
    const hasUnresolvedConflicts = workspace.multiRepoModel.activeGitModel.hasUnresolvedConflicts;
    // Block rebase if there are existing conflicts OR if rebase would cause conflicts
    const shouldBlockRebase = hasUnresolvedConflicts || willRebaseConflict;

    const projectId = workspace.projectId;
    const workingDir = workspace.path;
    const canShowWorktree = workspace.type === 'worktree';
    const handleMergeToMain = async () => {
      try {
        const hasUncommittedChanges = await ipcService.git.hasUncommittedChanges(
          projectId,
          workingDir,
        );

        if (hasUncommittedChanges) {
          toastController.error({
            title: t`Rebase blocked by uncommitted changes.`,
            description: t`Please commit or discard your local changes before retrying the rebase.`,
          });
          return;
        } else {
          await performMergeToMain();
        }
      } catch (error) {
        console.error('[GitControlButton] Failed to check uncommitted changes:', error);
        toastController.error({
          title: t`Failed to check git status`,
          error: error instanceof Error ? error : new Error('Failed to check git status'),
        });
      }
    };

    const performMergeToMain = async () => {
      setIsGitOperating(true);

      try {
        await ipcService.git.mergeWorktreeToMain(projectId, workingDir, {
          mode: 'rebase',
          autoStash: false,
          deleteBranch: false,
          removeWorktree: false,
          noFF: true,
        });

        toastController.success({
          title: t`Rebase Successful`,
          description: `${t`Branch rebased to`} ${gitCommands?.mainBranch || 'main'} ${t`successfully`}`,
        });
        await onRefreshGitData();
        await workspace.multiRepoModel.activeGitModel.refresh();
        onSessionUpdate?.();
      } catch (error) {
        console.error('[GitControlButton] Failed to rebase to main:', error);
        const errorCode = (error as { errorCode?: string })?.errorCode;
        if (errorCode === 'gitConflict') {
          await workspace.multiRepoModel.activeGitModel.refresh();
          await onRefreshGitData();
          workspace.layout.setLeftSidebarActiveTab('git');
          const firstConflictFile = workspace.multiRepoModel.activeGitModel.conflicted[0];
          if (firstConflictFile && onOpenConflictFile) {
            onOpenConflictFile(firstConflictFile.path);
          }
          toastController.info({
            title: t`Merge conflicts detected`,
            description: t`Please resolve the conflicts in the Git panel.`,
          });
        } else if (errorCode === 'gitUncommittedChanges') {
          toastController.error({
            title: t`Rebase blocked by uncommitted changes.`,
            description: t`Please commit or discard your local changes before retrying the rebase.`,
          });
        } else {
          toastController.error({
            title: t`Failed to rebase`,
            error: error instanceof Error ? error : new Error('Failed to rebase'),
          });
        }
      } finally {
        setIsGitOperating(false);
      }
    };

    const handleRebaseMainIntoWorktree = async () => {
      setIsGitOperating(true);
      try {
        await ipcService.git.rebaseMainIntoWorktree(projectId, workingDir);

        toastController.success({
          title: t`Sync Successful`,
          description: `${t`Synced from`} ${gitCommands?.mainBranch || 'main'}`,
        });
        await onRefreshGitData();
        await workspace.multiRepoModel.activeGitModel.refresh();
        onSessionUpdate?.();
      } catch (error) {
        console.error('[GitControlButton] Failed to rebase main into worktree:', error);
        const errorCode = (error as { errorCode?: string })?.errorCode;
        if (errorCode === 'gitConflict') {
          await workspace.multiRepoModel.activeGitModel.refresh();
          await onRefreshGitData();
          workspace.layout.setLeftSidebarActiveTab('git');
          const firstConflictFile = workspace.multiRepoModel.activeGitModel.conflicted[0];
          if (firstConflictFile && onOpenConflictFile) {
            onOpenConflictFile(firstConflictFile.path);
          }
          toastController.info({
            title: t`Merge conflicts detected`,
            description: t`Please resolve the conflicts in the Git panel.`,
          });
        } else if (errorCode === 'gitUncommittedChanges') {
          toastController.error({
            title: t`Sync blocked by uncommitted changes.`,
            description: t`Please commit or discard your local changes before retrying the sync.`,
          });
        } else {
          toastController.error({
            title: t`Failed to sync`,
            description: error instanceof Error ? error?.message : t`Failed to sync`,
          });
        }
      } finally {
        setIsGitOperating(false);
      }
    };

    const renderWorktreeMenu = () => {
      if (workspace.type !== 'worktree') {
        return null;
      }

      const items: React.ReactNode[] = [
        renderActionButton({
          key: 'merge-to-main',
          icon: <GitMergeIcon className='w-4 h-4' />,
          label: `${t`Rebase to`} ${gitCommands?.mainBranch || 'main'}`,
          tooltip: shouldBlockRebase ? t`Sync from main first to resolve conflicts` : undefined,
          onAction: () => {
            setIsWorktreeMenuOpen(false);
            if (isDisabled || shouldBlockRebase) {
              return;
            }
            logWorkspace({
              target: 'workspace_action',
              workspace,
              workspaceActionName: 'rebase_to',
            });
            handleMergeToMain();
          },
          disabled: isDisabled || shouldBlockRebase,
        }),
        renderActionButton({
          key: 'sync-from-main',
          icon: <RefreshCwIcon className='w-4 h-4' />,
          label: !hasChangesToRebase
            ? `${t`Up to date with`} ${gitCommands?.mainBranch || 'main'}`
            : `${t`Sync from`} ${gitCommands?.mainBranch || 'main'}`,
          onAction: () => {
            setIsWorktreeMenuOpen(false);
            logWorkspace({
              target: 'workspace_action',
              workspace,
              workspaceActionName: 'up_to_date_with',
            });
            handleRebaseMainIntoWorktree();
          },
          disabled: isDisabled || !hasChangesToRebase,
        }),
      ];

      if (hasRemote && remoteInfo) {
        items.push(
          renderActionButton({
            key: 'create-pr',
            icon: <GitPullRequestCreateIcon className='w-4 h-4' />,
            label: t`Create PR`,
            onAction: async () => {
              setIsWorktreeMenuOpen(false);
              if (isDisabled) return;
              logWorkspace({
                target: 'workspace_action',
                workspace,
                workspaceActionName: 'create_pr',
              });

              try {
                setIsGitOperating(true);
                const createPRResult = await ipcService.git.createPR(projectId, workingDir);

                if (createPRResult.prUrl) {
                  await ipcService.file.openExternal(createPRResult.prUrl);
                  toastController.success({
                    title: t`PR Ready`,
                    description: t`Successfully pushed changes. Opening PR creation page…`,
                  });
                } else {
                  toastController.success({
                    title: t`Push Successful`,
                    description: t`Pushed changes to the remote repository`,
                  });
                }
                await workspace.multiRepoModel.activeGitModel.refresh();
                onSessionUpdate?.();
              } catch (error) {
                console.error('[GitControlButton] Failed to create PR:', error);
                toastController.error({
                  title: t`Failed to push for PR creation`,
                  error: new Error('Failed to push for PR creation'),
                });
              } finally {
                setIsGitOperating(false);
              }
            },
            disabled: isDisabled,
          }),
        );
      }

      return <div className='w-full flex flex-col pb-1'>{items}</div>;
    };

    const renderActionButton = ({
      key,
      icon,
      label,
      onAction,
      disabled,
      tooltip,
    }: {
      key: string;
      icon: React.ReactNode;
      label: string;
      onAction: () => void | Promise<void>;
      disabled?: boolean;
      tooltip?: string;
    }) => {
      const button = (
        <button
          key={key}
          type='button'
          className={cn(
            'popover-dropdown-item',
            disabled && 'cursor-not-allowed text-black-clear-40-v2 opacity-60',
          )}
          onClick={disabled ? undefined : onAction}
          disabled={disabled}
        >
          <span className='flex h-3 w-3 items-center justify-center'>{icon}</span>
          <span className='truncate'>{label}</span>
        </button>
      );

      if (tooltip && disabled) {
        return (
          <Tooltip key={key} content={tooltip} placement='right'>
            {button}
          </Tooltip>
        );
      }

      return button;
    };

    if (!gitCommands?.currentBranch) {
      return null;
    }

    const handleMenuOpenChange = async (isOpen: boolean) => {
      if (!isOpen) {
        setIsWorktreeMenuOpen(false);
        return;
      }
      if (isLoadingToOpen) {
        return;
      }
      setIsLoadingToOpen(true);
      try {
        await onRefreshGitData();
      } finally {
        setIsLoadingToOpen(false);
        setIsWorktreeMenuOpen(true);
      }
    };

    return (
      <>
        <div className='flex items-center gap-2'>
          {canShowWorktree && (
            <Popover
              isOpen={isWorktreeMenuOpen}
              onOpenChange={handleMenuOpenChange}
              placement='bottom-start'
              triggerScaleOnOpen={false}
              motionProps={{
                variants: motionVariants.springScale,
              }}
            >
              <PopoverTrigger>
                <div className='h-6 text-xs rounded text-black-clear-65-v2 flex items-center gap-1 hover:text-black-clear-85-v2 cursor-pointer whitespace-nowrap flex-shrink-0'>
                  <GitPullRequestIcon className='w-3.5 h-3.5' />
                  {t`Workspace Actions`}
                  <ArrowDownAIcon className='w-3 h-3' />
                </div>
              </PopoverTrigger>
              <PopoverContent className='popover-dropdown'>{renderWorktreeMenu()}</PopoverContent>
            </Popover>
          )}
        </div>
      </>
    );
  },
);
