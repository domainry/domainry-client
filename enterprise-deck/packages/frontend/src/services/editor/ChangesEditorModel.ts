/**
 * ChangesEditorModel - Changes 编辑器的数据模型
 *
 * 负责加载和管理多个文件的 diff 数据
 * 支持懒加载优化：先加载文件列表，按需加载文件内容
 */

import debug from 'debug';
import { action, makeObservable, observable, runInAction } from 'mobx';
import type { ModelTransport } from '../../models/modelTransport';
import type { DiffEntry } from '../../components/MonacoDiffViewer/types';
import { ipcService } from '../IPCService';
import { logTransportTrace } from '../transportDebug';
import { EditorModel } from './EditorModel';

const stepChangesLog = debug('verdent:step-changes');
type ChangesEditorTransport = {
  sessions: Pick<
    ModelTransport['sessions'],
    'getCheckpointDiffFileList' | 'getCheckpointDiffContents' | 'getSessionFullDiff'
  >;
  git: Pick<
    ModelTransport['git'],
    'getCommitFileList' | 'getCommitFileDiffBatch' | 'getCommitFileDiff'
  >;
};

export class ChangesEditorModel extends EditorModel {
  diffEntries: DiffEntry[] = [];
  isLoading = true;
  error: string | null = null;

  // 预加载状态
  preloadProgress = 0; // 预加载进度 0-100
  preloadComplete = false; // 预加载是否完成

  readonly sessionId?: string;
  readonly fromCheckpointId?: string;
  readonly toCheckpointId?: string;
  readonly commitHash?: string;
  readonly projectId?: number;
  readonly workingDir?: string;
  private readonly transport: ChangesEditorTransport;

  constructor(
    sessionId?: string,
    fromCheckpointId?: string,
    toCheckpointId?: string,
    commitHash?: string,
    projectId?: number,
    workingDir?: string,
    transport?: Partial<ChangesEditorTransport>,
  ) {
    super();
    this.sessionId = sessionId;
    this.fromCheckpointId = fromCheckpointId;
    this.toCheckpointId = toCheckpointId;
    this.commitHash = commitHash;
    this.projectId = projectId;
    this.workingDir = workingDir;
    this.transport = {
      sessions: transport?.sessions ?? ipcService.sessions,
      git: transport?.git ?? ipcService.git,
    };
    if (!transport?.sessions || !transport?.git) {
      logTransportTrace('ChangesEditorModel.transportFallback', {
        sessionId,
        projectId,
        workingDir,
        missingSessions: !transport?.sessions,
        missingGit: !transport?.git,
        transport,
      });
    }

    makeObservable(this, {
      diffEntries: observable,
      isLoading: observable,
      error: observable,
      preloadProgress: observable,
      preloadComplete: observable,
      load: action,
      loadFileContent: action,
      updatePreloadProgress: action,
    });
  }

  async load(): Promise<void> {
    this.isLoading = true;
    this.error = null;
    this.preloadProgress = 0;
    this.preloadComplete = false;

    try {
      // Session diff with checkpointIds - load file list first, then fetch contents on demand.
      if (this.sessionId && this.fromCheckpointId && this.toCheckpointId) {
        stepChangesLog('[model:file-list:start] %o', {
          sessionId: this.sessionId,
          projectId: this.projectId,
          workingDir: this.workingDir,
          fromCheckpointId: this.fromCheckpointId,
          toCheckpointId: this.toCheckpointId,
        });
        logTransportTrace('ChangesEditorModel.getCheckpointDiffFileList', {
          sessionId: this.sessionId,
          projectId: this.projectId,
          workingDir: this.workingDir,
          transport: this.transport,
        });
        const fileList = await this.transport.sessions.getCheckpointDiffFileList(
          this.sessionId,
          this.fromCheckpointId,
          this.toCheckpointId,
        );
        stepChangesLog('[model:file-list:done] %o', {
          sessionId: this.sessionId,
          projectId: this.projectId,
          workingDir: this.workingDir,
          fromCheckpointId: this.fromCheckpointId,
          toCheckpointId: this.toCheckpointId,
          fileCount: fileList.length,
          sampleFiles: fileList.slice(0, 10),
        });

        if (fileList.length === 0) {
          this.diffEntries = [];
          this.preloadProgress = 100;
          this.preloadComplete = true;
          return;
        }

        this.diffEntries = fileList.map(filePath =>
          observable({
            path: filePath,
            original: '',
            modified: '',
            contentLoaded: false,
            contentLoading: false,
          }),
        );

        this.isLoading = false;
        this.preloadProgress = 100;
        this.preloadComplete = true;
        return;
      }

      // Session full diff - keep original logic (full load)
      if (this.sessionId) {
        logTransportTrace('ChangesEditorModel.getSessionFullDiff', {
          sessionId: this.sessionId,
          projectId: this.projectId,
          workingDir: this.workingDir,
          transport: this.transport,
        });
        const diffData = await this.transport.sessions.getSessionFullDiff(this.sessionId);

        this.diffEntries = diffData.map(entry =>
          observable({
            ...entry,
            contentLoaded: true,
            contentLoading: false,
          }),
        );

        this.preloadProgress = 100;
        this.preloadComplete = true;
        return;
      }

      // Commit diff - use lazy loading
      if (this.commitHash && this.projectId && this.workingDir) {
        // 阶段1：快速加载文件列表（不含内容）
        const fileList = await this.transport.git.getCommitFileList(
          this.projectId,
          this.workingDir,
          this.commitHash,
        );

        // 初始化文件列表（内容为空），使用 observable 包装以支持属性追踪
        this.diffEntries = fileList.map(file =>
          observable({
            path: file.path,
            originalPath: file.originalPath, // 重命名文件需要此字段获取原始内容
            original: '',
            modified: '',
            language: file.language,
            additions: file.additions,
            deletions: file.deletions,
            isBinary: file.isBinary, // 基于扩展名的初步判断
            submoduleStatus: file.submoduleStatus, // Git submodule / worktree
            contentLoaded: false,
            contentLoading: false,
          }),
        );

        this.isLoading = false;

        // 阶段2：后台预加载前10个文件（不阻塞UI）
        void this.preloadInitialFiles();

        return; // 提前返回，不阻塞
      } else {
        throw new Error(
          'Missing required parameters: sessionId or (commitHash + projectId + workingDir)',
        );
      }

      return;
    } catch (error) {
      stepChangesLog('[model:load:error] %o', {
        sessionId: this.sessionId,
        projectId: this.projectId,
        workingDir: this.workingDir,
        fromCheckpointId: this.fromCheckpointId,
        toCheckpointId: this.toCheckpointId,
        commitHash: this.commitHash,
        error,
      });
      console.error('Failed to load changes:', error);
      this.error = error instanceof Error ? error.message : 'Failed to load changes';
      this.diffEntries = [];
    } finally {
      this.isLoading = false;
    }
  }

  /**
   * 后台预加载前N个文件（不阻塞UI）
   */
  private async preloadInitialFiles() {
    const PRELOAD_COUNT = 10;
    const filesToPreload = this.diffEntries.slice(0, PRELOAD_COUNT);
    // 构建文件对象数组（包含 path、originalPath 和 submoduleStatus），用于批量加载
    const files = filesToPreload.map(f => ({
      path: f.path,
      originalPath: f.originalPath,
      submoduleStatus: f.submoduleStatus,
    }));

    if (files.length === 0) {
      runInAction(() => {
        this.preloadComplete = true;
      });
      return;
    }

    // 先标记为加载中，防止重复触发加载
    runInAction(() => {
      filesToPreload.forEach(entry => {
        entry.contentLoading = true;
        entry.loadError = undefined;
      });
    });

    try {
      // 使用批量加载接口（并发限制5）
      const contents = await this.transport.git.getCommitFileDiffBatch(
        this.projectId!,
        this.workingDir!,
        this.commitHash!,
        files,
        5, // 并发限制
      );

      // 更新已加载的文件内容
      runInAction(() => {
        contents.forEach(content => {
          const entry = this.diffEntries.find(e => e.path === content.path);

          if (entry) {
            entry.original = content.original;
            entry.modified = content.modified;
            entry.language = content.language;
            entry.isBinary = content.isBinary; // 更新为内容检测结果
            entry.submoduleStatus = content.submoduleStatus; // 更新 submodule 状态
            entry.contentLoaded = true;
            entry.contentLoading = false;
          }
        });

        this.preloadProgress = 100;
        this.preloadComplete = true;
      });
    } catch (error) {
      console.error('Preload failed:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to preload';
      runInAction(() => {
        // 重置加载状态，允许用户重试
        filesToPreload.forEach(entry => {
          entry.contentLoading = false;
          entry.loadError = errorMessage;
        });
        this.preloadComplete = true; // 即使失败也标记完成，避免阻塞
      });
    }
  }

  /**
   * 按需加载单个文件内容
   */
  async loadFileContent(filePath: string): Promise<void> {
    const entry = this.diffEntries.find(e => e.path === filePath);
    if (!entry || entry.contentLoaded || entry.contentLoading) {
      return;
    }

    if (this.sessionId && this.fromCheckpointId && this.toCheckpointId) {
      await this.loadSessionFileContent(entry);
      return;
    }

    if (this.commitHash && this.projectId && this.workingDir) {
      await this.loadCommitFileContent(entry);
      return;
    }
  }

  private async loadSessionFileContent(entry: DiffEntry): Promise<void> {
    const sessionId = this.sessionId;
    const fromCheckpointId = this.fromCheckpointId;
    const toCheckpointId = this.toCheckpointId;
    if (!sessionId || !fromCheckpointId || !toCheckpointId) {
      return;
    }

    runInAction(() => {
      entry.contentLoading = true;
      entry.loadError = undefined;
    });

    try {
      stepChangesLog('[model:file-content:start] %o', {
        sessionId,
        fromCheckpointId,
        toCheckpointId,
        filePath: entry.path,
      });
      logTransportTrace('ChangesEditorModel.getCheckpointDiffContents', {
        sessionId,
        filePath: entry.path,
        transport: this.transport,
      });
      const contents = await this.transport.sessions.getCheckpointDiffContents(
        sessionId,
        fromCheckpointId,
        toCheckpointId,
        [entry.path],
      );
      const content = contents.find(item => item.path === entry.path);
      if (!content) {
        throw new Error('Diff content not found');
      }
      stepChangesLog('[model:file-content:done] %o', {
        sessionId,
        fromCheckpointId,
        toCheckpointId,
        filePath: entry.path,
        contentCount: contents.length,
        additions: content.additions,
        deletions: content.deletions,
        isBinary: content.isBinary,
      });

      runInAction(() => {
        entry.original = content.original;
        entry.modified = content.modified;
        entry.language = content.language;
        entry.additions = content.additions;
        entry.deletions = content.deletions;
        entry.isBinary = content.isBinary;
        entry.contentLoaded = true;
        entry.contentLoading = false;
      });
    } catch (error) {
      stepChangesLog('[model:file-content:error] %o', {
        sessionId,
        fromCheckpointId,
        toCheckpointId,
        filePath: entry.path,
        error,
      });
      console.error(`Failed to load file content: ${entry.path}`, error);
      runInAction(() => {
        entry.contentLoading = false;
        entry.loadError = error instanceof Error ? error.message : 'Failed to load content';
      });
    }
  }

  private async loadCommitFileContent(entry: DiffEntry): Promise<void> {
    const commitHash = this.commitHash;
    const projectId = this.projectId;
    const workingDir = this.workingDir;
    if (!commitHash || !projectId || !workingDir) {
      return;
    }

    runInAction(() => {
      entry.contentLoading = true;
      entry.loadError = undefined;
    });

    try {
      const content = await this.transport.git.getCommitFileDiff(
        projectId,
        workingDir,
        commitHash,
        entry.path,
        entry.originalPath,
        entry.submoduleStatus,
      );

      runInAction(() => {
        entry.original = content.original;
        entry.modified = content.modified;
        entry.language = content.language;
        entry.isBinary = content.isBinary; // 更新为内容检测结果
        entry.submoduleStatus = content.submoduleStatus; // 更新 submodule 状态
        entry.contentLoaded = true;
        entry.contentLoading = false;
      });
    } catch (error) {
      console.error(`Failed to load file content: ${entry.path}`, error);
      runInAction(() => {
        entry.contentLoading = false;
        entry.loadError = error instanceof Error ? error.message : 'Failed to load content';
      });
    }
  }

  /**
   * 更新预加载进度
   */
  updatePreloadProgress(progress: number) {
    this.preloadProgress = Math.min(100, Math.max(0, progress));
  }

  override dispose(): void {
    super.dispose();
    this.diffEntries = [];
  }
}
