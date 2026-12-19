import { plural, t } from '@lingui/core/macro';
import {
  type GitCommit,
  type GitFileChange,
  type GitStashEntry,
  type GitStatusResult,
} from '@verdent/shared';
import { isGitIdentityError } from '@verdent/shared/functions';
import { debounce } from 'lodash-es';
import { makeAutoObservable, runInAction } from 'mobx';
import { appViewModel } from '../components/AppViewModel';
import { toastController } from '../components/Toast';
import { IPCError, ipcService } from '../services/IPCService';
import { logTransportTrace } from '../services/transportDebug';
import { confirmDialog } from '../utils/dialog';
import { appController } from './AppController';
import type { ModelTransport } from './modelTransport';
import { type GitModelTransport, resolveGitModelTransport } from './resolveModelTransport';

export class GitModel {
  gitStatus: GitStatusResult | null = null;
  isGitRepo: boolean | null = null;
  statusError: string | null = null;
  loading = false;
  refreshing = false;
  commitMessage = '';
  isCommitting = false;
  isGeneratingCommitMessage = false;
  isUndoingCommit = false;
  isSyncing = false;
  isPushing = false;
  commits: GitCommit[] = [];
  loadingCommits = false;
  hasMoreCommits = true;
  showDivergedModal = false;
  stashEntries: GitStashEntry[] = [];
  isStashing = false;

  private debouncedRefresh: ReturnType<typeof debounce>;
  private refreshPromise: Promise<void> | null = null;

  constructor(
    public projectId: number,
    public workingDir: string,
    transport: GitModelTransport = ipcService,
  ) {
    this.transport = resolveGitModelTransport(transport);
    makeAutoObservable<this, 'transport'>(this, {
      transport: false,
    });

    this.debouncedRefresh = debounce(
      () => {
        this.refresh();
      },
      1000,
      { leading: false, trailing: true },
    );
  }

  private readonly transport: Pick<ModelTransport, 'git' | 'file'>;

  private getGitContext() {
    return {
      projectId: this.projectId,
      workingDir: this.workingDir,
    };
  }

  get staged(): GitFileChange[] {
    return this.gitStatus?.staged || [];
  }

  get unstaged(): GitFileChange[] {
    return this.gitStatus?.unstaged || [];
  }

  get untracked(): GitFileChange[] {
    return this.gitStatus?.untracked || [];
  }

  get conflicted(): GitFileChange[] {
    return this.gitStatus?.conflicted || [];
  }

  get allUnstaged(): GitFileChange[] {
    return [...this.unstaged, ...this.untracked];
  }

  get branch(): string {
    return this.gitStatus?.branch || 'HEAD';
  }

  get ahead(): number {
    return this.gitStatus?.ahead || 0;
  }

  get behind(): number {
    return this.gitStatus?.behind || 0;
  }

  get hasChanges(): boolean {
    return (
      this.staged.length > 0 ||
      this.unstaged.length > 0 ||
      this.untracked.length > 0 ||
      this.conflicted.length > 0
    );
  }

  get canCommit(): boolean {
    return this.staged.length > 0 && this.commitMessage.trim().length > 0 && !this.isCommitting;
  }

  get upstream(): string | null {
    return this.gitStatus?.upstream || null;
  }

  get hasRemote(): boolean {
    return this.gitStatus?.hasRemote ?? false;
  }

  get hasUpstream(): boolean {
    return !!this.upstream;
  }

  get needsSync(): boolean {
    return this.ahead > 0 || this.behind > 0;
  }

  get canSync(): boolean {
    return (
      this.hasUpstream &&
      this.needsSync &&
      !this.hasChanges &&
      !this.isCommitting &&
      !this.isSyncing &&
      !this.isGeneratingCommitMessage &&
      !this.isUndoingCommit
    );
  }

  get canPublish(): boolean {
    return (
      this.hasRemote &&
      !this.hasUpstream &&
      this.branch !== 'HEAD' &&
      !this.isCommitting &&
      !this.isPushing &&
      !this.isSyncing &&
      !this.isGeneratingCommitMessage &&
      !this.isUndoingCommit
    );
  }

  get isMergeInProgress(): boolean {
    return this.gitStatus?.isMergeInProgress ?? false;
  }

  get isRebaseInProgress(): boolean {
    return this.gitStatus?.isRebaseInProgress ?? false;
  }

  get isContinueMode(): boolean {
    return this.isMergeInProgress || this.isRebaseInProgress;
  }

  get hasUnresolvedConflicts(): boolean {
    return this.conflicted.length > 0;
  }

  /**
   * Initialize and load git status
   */
  async init() {
    await this.refresh();
  }

  async initGitRepo() {
    try {
      await this.transport.git.ensureGitRepo(this.projectId, this.workingDir);
      await this.refresh();
    } catch (error) {
      appViewModel.showErrorToast('Failed to initialize git repository', error);
      throw error;
    }
  }

  /**
   * Refresh git status from backend
   */
  async refresh() {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    const refreshPromise = (async () => {
      runInAction(() => {
        if (!this.gitStatus) {
          this.loading = true;
        } else {
          this.refreshing = true;
        }
      });

      try {
        const { projectId, workingDir } = this.getGitContext();
        logTransportTrace('GitModel.refresh.getGitStatus', {
          projectId,
          workingDir,
          transport: this.transport,
        });
        const status = await this.transport.git.getGitStatus(projectId, workingDir);

        runInAction(() => {
          this.statusError = null;
          if (status) {
            this.gitStatus = status;
            this.isGitRepo = true;
            if (status.isMergeInProgress && status.mergeMessage && !this.commitMessage) {
              this.commitMessage = status.mergeMessage;
            }
          } else {
            this.isGitRepo = false;
          }
        });

        // Also refresh commit history if it was previously loaded
        if (this.commits.length > 0) {
          await this.loadCommitHistory();
        }
      } catch (error) {
        if (
          !(
            error instanceof IPCError &&
            error.message.includes('No local port available for TRPC connection')
          )
        ) {
          console.error('[GitModel] Failed to refresh git status:', error);
        }
        runInAction(() => {
          this.statusError = error instanceof Error ? error.message : String(error);
          this.isGitRepo = null;
        });
      } finally {
        runInAction(() => {
          this.loading = false;
          this.refreshing = false;
        });
      }
    })();

    this.refreshPromise = refreshPromise;

    try {
      await refreshPromise;
    } finally {
      if (this.refreshPromise === refreshPromise) {
        this.refreshPromise = null;
      }
    }
  }

  /**
   * Stage files
   */
  async stageFiles(files: string[]) {
    try {
      const { projectId, workingDir } = this.getGitContext();
      await this.transport.git.stageFiles(projectId, workingDir, files);
      await this.refresh();
    } catch (error) {
      appViewModel.showErrorToast('Failed to stage files', error);
      throw error;
    }
  }

  /**
   * Stage all changes
   */
  async stageAll() {
    const allFiles = this.allUnstaged.map(f => f.path);
    if (allFiles.length > 0) {
      await this.stageFiles(allFiles);
    }
  }

  /**
   * Unstage files
   */
  async unstageFiles(files: string[]) {
    try {
      const { projectId, workingDir } = this.getGitContext();
      await this.transport.git.unstageFiles(projectId, workingDir, files);
      await this.refresh();
    } catch (error) {
      appViewModel.showErrorToast('Failed to unstage files', error);
      throw error;
    }
  }

  /**
   * Unstage all changes
   */
  async unstageAll() {
    if (this.staged.length > 0) {
      await this.unstageFiles(this.staged.map(f => f.path));
    }
  }

  /**
   * Discard changes for files
   */
  async discardChanges(files: string[]) {
    try {
      const { projectId, workingDir } = this.getGitContext();
      await this.transport.git.discardChanges(projectId, workingDir, files);
      await this.refresh();
    } catch (error) {
      appViewModel.showErrorToast('Failed to discard changes', error);
      throw error;
    }
  }

  /**
   * Set commit message
   */
  setCommitMessage = (message: string) => {
    this.commitMessage = message;
  };

  /**
   * Commit staged changes (智能判断：自动 stage 或生成 commit message)
   */
  async commit() {
    // 如果没有 staged changes 但有 unstaged changes，自动 stage all
    if (this.staged.length === 0 && this.allUnstaged.length > 0) {
      await this.stageAll();
      return;
    }

    // 如果有 staged changes 但没有 commit message，自动生成 commit message
    if (this.staged.length > 0 && this.commitMessage.trim().length === 0) {
      await this.generateCommitMessage();
      return;
    }

    // 检查是否可以提交
    if (!this.canCommit) return;

    runInAction(() => {
      this.isCommitting = true;
    });

    try {
      const { projectId, workingDir } = this.getGitContext();
      await this.transport.git.commitChanges(projectId, workingDir, this.commitMessage);

      runInAction(() => {
        this.commitMessage = '';
      });

      await this.refresh();
      await this.loadCommitHistory();
    } catch (error: unknown) {
      if (isGitIdentityError(error)) {
        const { projectId, workingDir } = this.getGitContext();
        const savedMessage = this.commitMessage;
        appViewModel.showAddGitAuthorModal(projectId, workingDir, savedMessage, () => {
          runInAction(() => {
            this.commitMessage = savedMessage;
          });
          this.commit();
        });
        return;
      }
      appViewModel.showErrorToast('Failed to commit changes', error);
      throw error;
    } finally {
      runInAction(() => {
        this.isCommitting = false;
      });
    }
  }

  async continueMergeOrRebase() {
    if (!this.isContinueMode) return;

    // Check for remaining conflict markers before continuing
    if (this.conflicted.length > 0) {
      const filesWithMarkers = await this.checkConflictMarkers();

      if (filesWithMarkers.length > 0) {
        const fileList = filesWithMarkers.join(', ');
        const confirmed = await confirmDialog(
          `The following files still contain conflict markers:\n${fileList}\n\nContinue anyway?`,
        );
        if (!confirmed) return;
      }

      // Auto-stage resolved conflict files
      await this.stageFiles(this.conflicted.map(f => f.path));
    }

    runInAction(() => {
      this.isCommitting = true;
    });

    try {
      const { projectId, workingDir } = this.getGitContext();

      if (this.isRebaseInProgress) {
        await this.transport.git.rebaseContinue(projectId, workingDir);
      } else {
        const message = this.commitMessage.trim() || 'Merge commit';
        await this.transport.git.commitChanges(projectId, workingDir, message);
      }

      runInAction(() => {
        this.commitMessage = '';
      });

      await this.refresh();
      await this.loadCommitHistory();
    } catch (error: unknown) {
      if (isGitIdentityError(error)) {
        const { projectId, workingDir } = this.getGitContext();
        const savedMessage = this.commitMessage;
        appViewModel.showAddGitAuthorModal(projectId, workingDir, savedMessage, () => {
          runInAction(() => {
            this.commitMessage = savedMessage;
          });
          this.continueMergeOrRebase();
        });
        return;
      }
      appViewModel.showErrorToast('Failed to continue', error);
      throw error;
    } finally {
      runInAction(() => {
        this.isCommitting = false;
      });
    }
  }

  async abortMergeOrRebase() {
    if (!this.isContinueMode) return;

    const confirmed = await confirmDialog(
      this.isRebaseInProgress
        ? 'Abort the current rebase? All progress will be lost.'
        : 'Abort the current merge? All progress will be lost.',
    );
    if (!confirmed) return;

    try {
      const { projectId, workingDir } = this.getGitContext();

      if (this.isRebaseInProgress) {
        await this.transport.git.abortRebase(projectId, workingDir);
      } else {
        await this.transport.git.abortMerge(projectId, workingDir);
      }

      runInAction(() => {
        this.commitMessage = '';
      });

      await this.refresh();
      await this.loadCommitHistory();
    } catch (error) {
      appViewModel.showErrorToast('Failed to abort', error);
      throw error;
    }
  }

  private async checkConflictMarkers(): Promise<string[]> {
    return this.checkFilesForConflictMarkers(this.conflicted.map(f => f.path));
  }

  async checkFilesForConflictMarkers(filePaths: string[]): Promise<string[]> {
    const { projectId, workingDir } = this.getGitContext();
    const conflictPattern = /^(<{7}|={7}|>{7})/m;

    const results = await Promise.all(
      filePaths.map(async filePath => {
        try {
          const fullPath = `${workingDir}/${filePath}`;
          const content = await this.transport.file.readFile(projectId, fullPath);
          return conflictPattern.test(content) ? filePath : null;
        } catch {
          return null;
        }
      }),
    );

    return results.filter((path): path is string => path !== null);
  }

  /**
   * Generate commit message using AI based on staged changes
   */
  async generateCommitMessage() {
    if (this.staged.length === 0) {
      appViewModel.showErrorToast(
        'No staged changes',
        new Error('No staged changes to generate commit message'),
      );
      return;
    }

    runInAction(() => {
      this.isGeneratingCommitMessage = true;
    });

    try {
      const { projectId, workingDir } = this.getGitContext();
      const activeSession = appController.projectByIdMap.get(projectId)?.activeSession;
      const activeSessionModel =
        activeSession?.chatboxData?.agentModel ?? activeSession?.lastTurn?.agentModel;
      const modelOptions =
        activeSessionModel === 'codex/default' || activeSessionModel === 'claudecode/default'
          ? { model: activeSessionModel }
          : appController.user.getConfiguredModelOptions(activeSessionModel);

      const generatedMessage = await this.transport.git.generateSessionCommitMessage(
        projectId,
        workingDir,
        modelOptions,
      );

      runInAction(() => {
        this.commitMessage = generatedMessage;
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      toastController.error({
        title: 'Failed to generate commit message',
        description: errorMessage || 'Please enter the commit message manually.',
      });
    } finally {
      runInAction(() => {
        this.isGeneratingCommitMessage = false;
      });
    }
  }

  /**
   * Load commit history
   */
  async loadCommitHistory(limit = 20, replace = true) {
    runInAction(() => {
      this.loadingCommits = true;
    });

    try {
      const { projectId, workingDir } = this.getGitContext();
      const commits = await this.transport.git.getCommitHistory(projectId, workingDir, limit);

      runInAction(() => {
        if (replace) {
          this.commits = commits;
        } else {
          this.commits = [...this.commits, ...commits];
        }
        this.hasMoreCommits = commits.length === limit;
      });
    } catch (error) {
      console.info('[GitModel] Failed to load commit history:', error);
    } finally {
      runInAction(() => {
        this.loadingCommits = false;
      });
    }
  }

  /**
   * Load more commits (for infinite scroll)
   */
  async loadMoreCommits() {
    if (this.loadingCommits || !this.hasMoreCommits) return;

    const skip = this.commits.length;
    runInAction(() => {
      this.loadingCommits = true;
    });

    try {
      const { projectId, workingDir } = this.getGitContext();
      const commits = await this.transport.git.getCommitHistory(projectId, workingDir, 20, skip);

      runInAction(() => {
        this.commits = [...this.commits, ...commits];
        this.hasMoreCommits = commits.length === 20;
      });
    } catch (error) {
      console.info('[GitModel] Failed to load more commits:', error);
    } finally {
      runInAction(() => {
        this.loadingCommits = false;
      });
    }
  }

  /**
   * Get commit history (deprecated, use loadCommitHistory instead)
   */
  async getCommitHistory(limit?: number): Promise<GitCommit[]> {
    try {
      const { projectId, workingDir } = this.getGitContext();
      return await this.transport.git.getCommitHistory(projectId, workingDir, limit);
    } catch (error) {
      appViewModel.showErrorToast('Failed to load commit history', error);
      return [];
    }
  }

  /**
   * Get file diff
   */
  async getFileDiff(
    filePath: string,
    staged: boolean,
  ): Promise<{ before: string; after: string; language?: string }> {
    try {
      const { projectId, workingDir } = this.getGitContext();
      return await this.transport.git.getFileDiff(projectId, workingDir, filePath, staged);
    } catch (error) {
      appViewModel.showErrorToast('Failed to load file diff', error);
      return { before: '', after: '' };
    }
  }

  /**
   * Get content from a specific Git ref
   * @param ref Git ref (e.g., "HEAD:file.ts", ":file.ts")
   * @returns File content as string
   */
  async show(ref: string): Promise<string> {
    try {
      const { projectId, workingDir } = this.getGitContext();
      return await this.transport.git.show(projectId, workingDir, ref);
    } catch (error) {
      appViewModel.showErrorToast('Failed to load git content', error);
      return '';
    }
  }

  /**
   * Get commit diff
   * @deprecated Use ChangesEditorModel with getCommitFileList + getCommitFileDiff instead
   */
  async getCommitDiff(commitHash: string) {
    try {
      const { projectId, workingDir } = this.getGitContext();
      return await this.transport.git.getCommitDiff(projectId, workingDir, commitHash);
    } catch (error) {
      appViewModel.showErrorToast('Failed to load commit diff', error);
      return [];
    }
  }

  /**
   * Switch branch
   */
  async switchBranch(branchName: string) {
    try {
      const { projectId, workingDir } = this.getGitContext();
      await this.transport.git.checkoutBranch(projectId, workingDir, branchName);
      await this.refresh();
      await this.loadCommitHistory();
    } catch (error) {
      appViewModel.showErrorToast('Failed to switch branch', error);
      throw error;
    }
  }

  /**
   * Pull changes from remote
   */
  async pull() {
    try {
      const { projectId, workingDir } = this.getGitContext();
      await this.transport.git.gitPull(projectId, workingDir);
      await this.refresh();
      await this.loadCommitHistory();
    } catch (error) {
      appViewModel.showErrorToast('Failed to pull changes', error);
      throw error;
    }
  }

  /**
   * Push changes to remote
   */
  async push() {
    try {
      const { projectId, workingDir } = this.getGitContext();
      await this.transport.git.gitPush(projectId, workingDir);
      await this.refresh();
    } catch (error) {
      appViewModel.showErrorToast('Failed to push changes', error);
      throw error;
    }
  }

  /**
   * Publish branch to remote (first-time push with upstream setup)
   */
  async publish() {
    if (!this.canPublish) return;

    runInAction(() => {
      this.isPushing = true;
    });

    try {
      const { projectId, workingDir } = this.getGitContext();
      await this.transport.git.gitPush(projectId, workingDir);

      await this.refresh();
      await this.loadCommitHistory();
    } catch (error) {
      appViewModel.showErrorToast('Failed to publish branch', error);
      throw error;
    } finally {
      runInAction(() => {
        this.isPushing = false;
      });
    }
  }

  /**
   * Sync: pull then push
   */
  async sync() {
    try {
      await this.pull();
      if (this.ahead > 0) {
        await this.push();
      }
    } catch (error) {
      appViewModel.showErrorToast(t`Failed to sync changes`, error);
      throw error;
    }
  }

  /**
   * Sync changes with remote using smart workflow:
   * stash unstaged → fetch → pull --rebase → push → restore stash
   */
  async syncChanges() {
    if (this.isSyncing) return;

    runInAction(() => {
      this.isSyncing = true;
    });

    try {
      const { projectId, workingDir } = this.getGitContext();
      await this.transport.git.syncChanges(projectId, workingDir);

      await this.refresh();
      await this.loadCommitHistory();
    } catch (error) {
      if (error instanceof IPCError && error.errorCode === 'gitDiverged') {
        runInAction(() => {
          this.showDivergedModal = true;
        });
        return;
      }
      appViewModel.showErrorToast(t`Failed to sync changes`, error);
      throw error;
    } finally {
      runInAction(() => {
        this.isSyncing = false;
      });
    }
  }

  setShowDivergedModal(show: boolean) {
    this.showDivergedModal = show;
  }

  async resolveDiverged(
    strategy: 'rebase' | 'merge' | 'force-push' | 'discard-local',
  ): Promise<void> {
    try {
      const { projectId, workingDir } = this.getGitContext();
      await this.transport.git.resolveDiverged(projectId, workingDir, strategy);

      await this.refresh();
      await this.loadCommitHistory();

      if (strategy === 'rebase' || strategy === 'merge') {
        const strategyLabel = strategy === 'merge' ? t`Merge` : t`Rebase`;
        if (this.ahead > 0) {
          const upstreamText = this.upstream ? ` (${this.upstream})` : '';
          toastController.createToast('action', {
            title: t`Push required`,
            description: t`${strategyLabel} completed. Local branch is ahead by ${plural(this.ahead, { one: '# commit', other: '# commits' })}${upstreamText}. Click to push now.`,
            onClick: close => {
              close();
              void this.push();
            },
          });
        } else {
          toastController.success({
            title: t`Branches updated`,
            description: t`Divergence resolved.`,
          });
        }
      }
    } catch (error) {
      appViewModel.showErrorToast(t`Failed to resolve diverged branches`, error);
      throw error;
    }
  }

  /**
   * Undo last commit (soft reset HEAD~)
   * This will unstage the last commit but keep the changes
   */
  async undoLastCommit() {
    // Prevent concurrent executions
    if (this.isUndoingCommit) return;

    runInAction(() => {
      this.isUndoingCommit = true;
    });

    try {
      const { projectId, workingDir } = this.getGitContext();
      const result = await this.transport.git.undoLastCommit(projectId, workingDir);

      // Set the commit message from the undone commit
      runInAction(() => {
        this.commitMessage = result.message;
      });

      await this.refresh();
      await this.loadCommitHistory();
    } catch (error) {
      // Check if it's a "no commits" error
      const errorMessage =
        error instanceof Error && error.message.includes('No commits')
          ? 'No commits to undo'
          : 'Failed to undo commit';
      appViewModel.showErrorToast(errorMessage, error);
      throw error;
    } finally {
      runInAction(() => {
        this.isUndoingCommit = false;
      });
    }
  }

  /**
   * Commit and push
   */
  async commitAndPush() {
    await this.commit();
    await this.push();
  }

  /**
   * Trigger debounced refresh (for file watching)
   */
  triggerDebouncedRefresh() {
    this.debouncedRefresh();
  }

  async loadStashList() {
    try {
      const { projectId, workingDir } = this.getGitContext();
      const entries = await this.transport.git.stashList(projectId, workingDir);
      runInAction(() => {
        this.stashEntries = entries;
      });
    } catch (error) {
      console.error('[GitModel] Failed to load stash list:', error);
    }
  }

  async stash(message?: string) {
    runInAction(() => {
      this.isStashing = true;
    });
    try {
      const { projectId, workingDir } = this.getGitContext();
      await this.transport.git.stash(projectId, workingDir, message);
      await this.refresh();
      await this.loadStashList();
    } catch (error) {
      appViewModel.showErrorToast('Failed to stash changes', error);
      throw error;
    } finally {
      runInAction(() => {
        this.isStashing = false;
      });
    }
  }

  async stashIncludeUntracked(message?: string) {
    runInAction(() => {
      this.isStashing = true;
    });
    try {
      const { projectId, workingDir } = this.getGitContext();
      await this.transport.git.stashIncludeUntracked(projectId, workingDir, message);
      await this.refresh();
      await this.loadStashList();
    } catch (error) {
      appViewModel.showErrorToast('Failed to stash changes', error);
      throw error;
    } finally {
      runInAction(() => {
        this.isStashing = false;
      });
    }
  }

  async stashStaged(message?: string) {
    runInAction(() => {
      this.isStashing = true;
    });
    try {
      const { projectId, workingDir } = this.getGitContext();
      await this.transport.git.stashStaged(projectId, workingDir, message);
      await this.refresh();
      await this.loadStashList();
    } catch (error) {
      appViewModel.showErrorToast('Failed to stash staged changes', error);
      throw error;
    } finally {
      runInAction(() => {
        this.isStashing = false;
      });
    }
  }

  async stashApply(index: number) {
    try {
      const { projectId, workingDir } = this.getGitContext();
      await this.transport.git.stashApply(projectId, workingDir, index);
      await this.refresh();
    } catch (error) {
      appViewModel.showErrorToast('Failed to apply stash', error);
      throw error;
    }
  }

  async stashPop(index: number) {
    try {
      const { projectId, workingDir } = this.getGitContext();
      await this.transport.git.stashPop(projectId, workingDir, index);
      await this.refresh();
      await this.loadStashList();
    } catch (error) {
      appViewModel.showErrorToast('Failed to pop stash', error);
      throw error;
    }
  }

  async stashDrop(index: number) {
    const confirmed = await confirmDialog(t`Drop this stash entry? This cannot be undone.`);
    if (!confirmed) return;
    try {
      const { projectId, workingDir } = this.getGitContext();
      await this.transport.git.stashDrop(projectId, workingDir, index);
      await this.loadStashList();
    } catch (error) {
      appViewModel.showErrorToast('Failed to drop stash', error);
      throw error;
    }
  }

  async stashDropAll() {
    const confirmed = await confirmDialog(t`Drop all stash entries? This cannot be undone.`);
    if (!confirmed) return;
    try {
      const { projectId, workingDir } = this.getGitContext();
      await this.transport.git.stashDropAll(projectId, workingDir);
      runInAction(() => {
        this.stashEntries = [];
      });
    } catch (error) {
      appViewModel.showErrorToast('Failed to clear stashes', error);
      throw error;
    }
  }

  /**
   * Cleanup
   */
  destroy() {
    if (this.debouncedRefresh && typeof this.debouncedRefresh.cancel === 'function') {
      this.debouncedRefresh.cancel();
    }
  }
}
