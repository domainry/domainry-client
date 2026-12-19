/**
 * EditorService - Main service for managing editors
 *
 * Workspace-level service that coordinates editor groups, inputs, and models.
 *
 * Note: This service is NOT registered via DI container's @Injectable decorator
 * because it requires runtime parameters (workspaceId, workingDir, projectId).
 * It's manually created by WorkspaceEditorProvider.
 */

import { t } from '@lingui/core/macro';
import type { IWorkbookData } from '@univerjs/core';
import { makeAutoObservable } from 'mobx';
import {
  localModelEventSource,
  type ModelEventSource,
  type ModelTransport,
} from '../../models/modelTransport';
import type { ProjectSourceKind } from '../../models/projectSource';
import type { Event } from '../../platform/common/events';
import { Emitter } from '../../platform/common/events';
import { getRelativePath, toPosixPath } from '../../platform/common/path';
import { URI } from '../../platform/common/uri';
import { bridgeService } from '../BridgeService';
import { ipcService } from '../IPCService';
import { logTransportTrace } from '../transportDebug';
import { BrowserEditorInput } from './BrowserEditorInput';
import { ChangesEditorInput } from './ChangesEditorInput';
import { CsvEditorInput } from './CsvEditorInput';
import { DiffEditorInput } from './DiffEditorInput';
import { EditorGroup, type IEditorOpenOptions } from './EditorGroup';
import type { EditorInput } from './EditorInput';
import { EditorModelCache } from './EditorModelCache';
import { FileEditorInput } from './FileEditorInput';
import { ImageEditorInput } from './ImageEditorInput';
import { MarkdownPreviewInput } from './MarkdownPreviewInput';
import { MediaEditorInput, type MediaType } from './MediaEditorInput';
import type { MarkdownSourceContext } from './markdownSourceContext';
import { NavigationHistoryService, type NavigationEntry } from './NavigationHistoryService';
import { OfficeEditorInput, type OfficeType } from './OfficeEditorInput';
import { PdfEditorInput } from './PdfEditorInput';
import { XlsxEditorInput } from './XlsxEditorInput';

const WINDOWS_DRIVE_PATH = /^[A-Za-z]:\//;

function isAbsolutePath(input: string): boolean {
  if (!input) return false;
  return input.startsWith('/') || WINDOWS_DRIVE_PATH.test(input) || input.startsWith('//');
}

export interface IEditorServiceOptions {
  workspaceId: string;
  workingDir: string;
  projectId: number;
  transport?: ModelTransport;
  eventSource?: ModelEventSource;
  projectSource?: ProjectSourceKind;
}
export interface ISaveConflictContext {
  sourceInputId: string;
  filePath: string;
  projectId: number;
  workingDir: string;
}

export interface OpenIncrementalDiffParams {
  filePath: string;
  original: string;
  modified: string;
  label?: string;
  /** Unique identifier to distinguish different diffs of the same file */
  uniqueId?: string;
  /** Context for save conflict resolution */
  saveConflictContext?: ISaveConflictContext;
}

export class EditorService {
  private readonly _modelCache: EditorModelCache;
  private readonly _editorGroups = new Map<string, EditorGroup>();
  private readonly _navigationHistory: NavigationHistoryService;
  private _activeGroupId: string | null = null;

  readonly workspaceId: string;
  readonly workingDir: string;
  readonly projectId: number;
  readonly projectSource: ProjectSourceKind;
  private readonly transport: ModelTransport;
  private readonly eventSource: ModelEventSource;

  private async openTransportBackedPreview<TInput extends EditorInput>(
    group: EditorGroup,
    input: TInput,
    options: IEditorOpenOptions,
    isSameResource: (candidate: EditorInput) => boolean,
  ): Promise<TInput> {
    if (options.forceNewTab) {
      await group.openEditor(input, options);
      return input;
    }

    const sameResourceTabs = group.tabs.filter(tab => isSameResource(tab.input));
    const existingTab = sameResourceTabs.find(tab => tab.input.matches(input));
    if (existingTab) {
      input.dispose();
      for (let index = group.tabs.length - 1; index >= 0; index--) {
        const tab = group.tabs[index];
        if (tab !== existingTab && sameResourceTabs.includes(tab)) {
          group.closeEditor(index);
        }
      }
      await group.openEditor(existingTab.input, options);
      return existingTab.input as TInput;
    }

    const staleTab = sameResourceTabs[0];
    if (staleTab) {
      group.replaceEditor(staleTab.input, input);
      for (const duplicateTab of sameResourceTabs.slice(1)) {
        const duplicateIndex = group.tabs.indexOf(duplicateTab);
        if (duplicateIndex >= 0) {
          group.closeEditor(duplicateIndex);
        }
      }
    }

    await group.openEditor(input, options);
    return input;
  }

  // Active editor change event (聚合所有 group 的事件)
  private readonly _onDidActiveEditorChange = new Emitter<{
    groupId: string;
    input: EditorInput | undefined;
  }>();
  readonly onDidActiveEditorChange: Event<{
    groupId: string;
    input: EditorInput | undefined;
  }> = this._onDidActiveEditorChange.event;

  constructor(options: IEditorServiceOptions) {
    this.workspaceId = options.workspaceId;
    this.workingDir = options.workingDir;
    this.projectId = options.projectId;
    this.projectSource = options.projectSource ?? 'local';
    this.transport = options.transport ?? ipcService;
    this.eventSource = options.eventSource ?? localModelEventSource;
    logTransportTrace('EditorService.constructor', {
      workspaceId: this.workspaceId,
      projectId: this.projectId,
      workingDir: this.workingDir,
      transport: this.transport,
    });
    this._modelCache = new EditorModelCache();
    this._navigationHistory = new NavigationHistoryService();

    makeAutoObservable<this, 'transport' | 'eventSource'>(this, {
      transport: false,
      eventSource: false,
    });
  }

  get modelCache(): EditorModelCache {
    return this._modelCache;
  }

  get navigationHistory(): NavigationHistoryService {
    return this._navigationHistory;
  }

  get modelTransport(): ModelTransport {
    return this.transport;
  }

  get modelEventSource(): ModelEventSource {
    return this.eventSource;
  }

  /**
   * Get or create an editor group.
   */
  getOrCreateGroup(groupId: string): EditorGroup {
    let group = this._editorGroups.get(groupId);
    if (!group) {
      group = new EditorGroup();
      this._editorGroups.set(groupId, group);

      // 订阅新 group 的活跃编辑器变化事件
      group.onDidActiveEditorChange(input => {
        this._onDidActiveEditorChange.fire({ groupId, input });
      });
    }
    return group;
  }

  /**
   * Get an editor group.
   */
  getGroup(groupId: string): EditorGroup | undefined {
    return this._editorGroups.get(groupId);
  }

  getGroupId(target: EditorGroup): string | undefined {
    for (const [groupId, group] of this._editorGroups) {
      if (group === target) return groupId;
    }
    return undefined;
  }

  /**
   * Get the active editor group.
   */
  get activeGroup(): EditorGroup | undefined {
    return this._activeGroupId ? this._editorGroups.get(this._activeGroupId) : undefined;
  }

  /**
   * Get all editor groups.
   */
  get editorGroups(): IterableIterator<EditorGroup> {
    return this._editorGroups.values();
  }

  /**
   * Set the active editor group.
   */
  setActiveGroup(groupId: string): void {
    if (this._editorGroups.has(groupId)) {
      this._activeGroupId = groupId;
    }
  }

  /**
   * Find an EditorInput by its ID across all groups.
   */
  findInputById(inputId: string): FileEditorInput | undefined {
    for (const group of this._editorGroups.values()) {
      for (const tab of group.tabs) {
        if (tab.input.id === inputId && tab.input instanceof FileEditorInput) {
          return tab.input;
        }
      }
    }
    return undefined;
  }

  /**
   * Open a file in an editor group.
   */
  async openFile(
    filePath: string,
    groupId = 'default',
    options: IEditorOpenOptions = {},
  ): Promise<FileEditorInput> {
    const group = this.getOrCreateGroup(groupId);

    const normalizedPath = this.normalizeWorkspacePath(filePath);

    // 去重逻辑：在创建新 input 之前，先扫描已打开的 tabs
    // 如果找到匹配项且不是强制新建标签，则复用已有输入
    if (!options.forceNewTab) {
      // 创建临时 input 用于匹配检查
      const tempInput = new FileEditorInput({
        filePath: normalizedPath,
        workingDir: this.workingDir,
        projectId: this.projectId,
        modelCache: this._modelCache,
        transport: this.transport,
      });

      // 查找已存在的匹配 tab
      const existingTab = group.tabs.find(tab => tab.input.matches(tempInput));
      if (existingTab) {
        // 复用已有输入，直接调用 openEditor 激活（它会处理 initialLineNumber 等选项）
        await group.openEditor(existingTab.input, options);
        return existingTab.input as FileEditorInput;
      }
    }

    // 未找到匹配项或 forceNewTab=true，创建新 input
    const input = new FileEditorInput({
      filePath: normalizedPath, // 使用规范化后的相对路径
      workingDir: this.workingDir,
      projectId: this.projectId,
      modelCache: this._modelCache, // 传递 modelCache 实现模型共享
      transport: this.transport,
    });

    await group.openEditor(input, options);

    return input;
  }

  async openFileAtRevision(
    filePath: string,
    commitHash: string,
    groupId = 'default',
    options: IEditorOpenOptions = {},
  ): Promise<DiffEditorInput> {
    const group = this.getOrCreateGroup(groupId);
    const normalizedPath = this.normalizeWorkspacePath(filePath);

    const prev = await this.transport.git.getPreviousFileRevision(
      this.projectId,
      this.workingDir,
      commitHash,
      normalizedPath,
    );

    const originalRef = prev ? prev.sha : `${commitHash}~1`;
    const originalPath = prev ? prev.filePath : normalizedPath;

    const original = new FileEditorInput({
      filePath: originalPath,
      workingDir: this.workingDir,
      projectId: this.projectId,
      gitRef: originalRef,
      workspaceId: this.workspaceId,
      modelCache: this._modelCache,
      transport: this.transport,
    });

    const modified = new FileEditorInput({
      filePath: normalizedPath,
      workingDir: this.workingDir,
      projectId: this.projectId,
      gitRef: commitHash,
      workspaceId: this.workspaceId,
      modelCache: this._modelCache,
      transport: this.transport,
    });

    const fileName = normalizedPath.split('/').pop() || '';
    const shortSha = commitHash.substring(0, 7);
    const label = `${fileName} (${shortSha})`;

    const diffInput = new DiffEditorInput(label, undefined, original, modified);
    await group.openEditor(diffInput, options);
    return diffInput;
  }

  /**
   * Open a diff editor comparing two files.
   */
  async openDiff(
    originalPath: string,
    modifiedPath: string,
    groupId = 'default',
    options: IEditorOpenOptions = {},
  ): Promise<DiffEditorInput> {
    const group = this.getOrCreateGroup(groupId);

    // 路径规范化：将传入路径统一转换为工作区内的相对表达
    const normalizedOriginal = this.normalizeWorkspacePath(originalPath);
    const normalizedModified = this.normalizeWorkspacePath(modifiedPath);

    const original = new FileEditorInput({
      filePath: normalizedOriginal,
      workingDir: this.workingDir,
      projectId: this.projectId,
      modelCache: this._modelCache,
      transport: this.transport,
    });

    const modified = new FileEditorInput({
      filePath: normalizedModified,
      workingDir: this.workingDir,
      projectId: this.projectId,
      modelCache: this._modelCache,
      transport: this.transport,
    });

    // 生成 diff label：如果文件名相同则显示 "fileName ↔"，否则显示 "file1 ↔ file2"
    const originalFileName = normalizedOriginal.split('/').pop() || '';
    const modifiedFileName = normalizedModified.split('/').pop() || '';
    const label =
      originalFileName === modifiedFileName
        ? originalFileName
        : `${originalFileName} ↔ ${modifiedFileName}`;

    const diffInput = new DiffEditorInput(label, undefined, original, modified);

    await group.openEditor(diffInput, options);

    return diffInput;
  }

  async openPdf(
    filePath: string,
    groupId = 'default',
    options: IEditorOpenOptions = {},
  ): Promise<PdfEditorInput> {
    const group = this.getOrCreateGroup(groupId);

    // 路径规范化：将绝对路径转换为相对路径
    const normalizedPath = this.normalizeWorkspacePath(filePath);

    // 去重逻辑：在创建新 input 之前，先扫描已打开的 tabs
    if (!options.forceNewTab) {
      const tempInput = new PdfEditorInput({
        filePath: normalizedPath,
        workingDir: this.workingDir,
        projectId: this.projectId,
        modelCache: this._modelCache,
        projectSource: this.projectSource,
      });

      const existingTab = group.tabs.find(tab => tab.input.matches(tempInput));
      if (existingTab) {
        await group.openEditor(existingTab.input, options);
        return existingTab.input as PdfEditorInput;
      }
    }

    const input = new PdfEditorInput({
      filePath: normalizedPath,
      workingDir: this.workingDir,
      projectId: this.projectId,
      modelCache: this._modelCache, // 保持接口一致性
      projectSource: this.projectSource,
    });

    await group.openEditor(input, options);
    return input;
  }

  async openImage(
    filePath: string,
    groupId = 'default',
    options: IEditorOpenOptions = {},
  ): Promise<ImageEditorInput> {
    const group = this.getOrCreateGroup(groupId);

    const normalizedPath = this.normalizeWorkspacePath(filePath);
    const input = new ImageEditorInput({
      filePath: normalizedPath,
      workingDir: this.workingDir,
      projectId: this.projectId,
      modelCache: this._modelCache, // 保持接口一致性
      transport: this.transport,
    });

    return this.openTransportBackedPreview(group, input, options, candidate => {
      return (
        candidate instanceof ImageEditorInput &&
        candidate.filePath === normalizedPath &&
        candidate.workingDir === this.workingDir &&
        candidate.projectId === this.projectId
      );
    });
  }

  async openMedia(
    filePath: string,
    mediaType: MediaType,
    groupId = 'default',
    options: IEditorOpenOptions = {},
  ): Promise<MediaEditorInput> {
    const group = this.getOrCreateGroup(groupId);

    const normalizedPath = this.normalizeWorkspacePath(filePath);

    if (!options.forceNewTab) {
      const tempInput = new MediaEditorInput({
        filePath: normalizedPath,
        workingDir: this.workingDir,
        projectId: this.projectId,
        mediaType,
        modelCache: this._modelCache,
        projectSource: this.projectSource,
      });

      const existingTab = group.tabs.find(tab => tab.input.matches(tempInput));
      if (existingTab) {
        await group.openEditor(existingTab.input, options);
        return existingTab.input as MediaEditorInput;
      }
    }

    const input = new MediaEditorInput({
      filePath: normalizedPath,
      workingDir: this.workingDir,
      projectId: this.projectId,
      mediaType,
      modelCache: this._modelCache,
      projectSource: this.projectSource,
    });

    await group.openEditor(input, options);
    return input;
  }

  async openOffice(
    filePath: string,
    officeType: OfficeType,
    groupId = 'default',
    options: IEditorOpenOptions = {},
  ): Promise<OfficeEditorInput | XlsxEditorInput> {
    const group = this.getOrCreateGroup(groupId);

    const normalizedPath = this.normalizeWorkspacePath(filePath);

    if (
      officeType === 'xlsx' &&
      this.projectSource === 'local' &&
      this.transport === ipcService
    ) {
      const input = new XlsxEditorInput({
        filePath: normalizedPath,
        workingDir: this.workingDir,
        projectId: this.projectId,
        modelCache: this._modelCache,
        transport: this.transport,
      });
      const existingTab = group.tabs.find(tab => tab.input.matches(input));
      if (existingTab && !options.forceNewTab) {
        input.dispose();
        await group.openEditor(existingTab.input, options);
        return existingTab.input as XlsxEditorInput;
      }
      await group.openEditor(input, options);
      return input;
    }
    const input = new OfficeEditorInput({
      filePath: normalizedPath,
      workingDir: this.workingDir,
      projectId: this.projectId,
      officeType,
      modelCache: this._modelCache,
      transport: this.transport,
    });

    return this.openTransportBackedPreview(group, input, options, candidate => {
      return (
        candidate instanceof OfficeEditorInput &&
        candidate.filePath === normalizedPath &&
        candidate.workingDir === this.workingDir &&
        candidate.projectId === this.projectId &&
        candidate.officeType === officeType
      );
    });
  }

  async openGeneratedXlsx(
    filePath: string,
    snapshot: IWorkbookData,
    groupId = 'default',
    options: IEditorOpenOptions = {},
  ): Promise<XlsxEditorInput> {
    const group = this.getOrCreateGroup(groupId);
    const normalizedPath = this.normalizeWorkspacePath(filePath);
    const input = new XlsxEditorInput({
      filePath: normalizedPath,
      workingDir: this.workingDir,
      projectId: this.projectId,
      modelCache: this._modelCache,
      transport: this.transport,
      initialSnapshot: snapshot,
    });
    await group.openEditor(input, options);
    return input;
  }

  async openCsv(
    filePath: string,
    groupId = 'default',
    options: IEditorOpenOptions = {},
  ): Promise<CsvEditorInput> {
    const group = this.getOrCreateGroup(groupId);

    const normalizedPath = this.normalizeWorkspacePath(filePath);
    const input = new CsvEditorInput({
      filePath: normalizedPath,
      workingDir: this.workingDir,
      projectId: this.projectId,
      modelCache: this._modelCache,
      transport: this.transport,
    });

    return this.openTransportBackedPreview(group, input, options, candidate => {
      return (
        candidate instanceof CsvEditorInput &&
        candidate.filePath === normalizedPath &&
        candidate.workingDir === this.workingDir &&
        candidate.projectId === this.projectId
      );
    });
  }

  /**
   * Open a Git diff editor
   *
   * Staged diff: git:HEAD ↔ git:INDEX (both readonly)
   * Unstaged diff: git:INDEX ↔ file:// (right side editable)
   */
  async openGitDiff(
    filePath: string,
    staged: boolean,
    groupId = 'default',
    options: IEditorOpenOptions = {},
    gitWorkingDir?: string,
  ): Promise<DiffEditorInput> {
    const group = this.getOrCreateGroup(groupId);
    const effectiveWorkingDir = gitWorkingDir ?? this.workingDir;

    // 路径规范化：确保是 POSIX 格式的相对路径，兼容 Windows 和 Remote SSH
    const workingDirUri = URI.file(effectiveWorkingDir);
    const relativePath = getRelativePath(workingDirUri, URI.file(filePath));
    const normalizedPath = toPosixPath(relativePath).replace(/^\/+/, '');

    // Create FileEditorInput for original and modified
    let original: FileEditorInput;
    let modified: FileEditorInput;

    if (staged) {
      original = new FileEditorInput({
        filePath: normalizedPath,
        workingDir: effectiveWorkingDir,
        projectId: this.projectId,
        gitRef: 'HEAD',
        workspaceId: this.workspaceId,
        modelCache: this._modelCache,
        transport: this.transport,
      });

      modified = new FileEditorInput({
        filePath: normalizedPath,
        workingDir: effectiveWorkingDir,
        projectId: this.projectId,
        gitRef: 'INDEX',
        workspaceId: this.workspaceId,
        modelCache: this._modelCache,
        transport: this.transport,
      });
    } else {
      original = new FileEditorInput({
        filePath: normalizedPath,
        workingDir: effectiveWorkingDir,
        projectId: this.projectId,
        gitRef: 'INDEX',
        workspaceId: this.workspaceId,
        modelCache: this._modelCache,
        transport: this.transport,
      });

      modified = new FileEditorInput({
        filePath: normalizedPath,
        workingDir: effectiveWorkingDir,
        projectId: this.projectId,
        modelCache: this._modelCache,
        transport: this.transport,
      });
    }

    // Create DiffEditorInput with appropriate label
    const fileName = normalizedPath.split('/').pop() || '';
    const label = staged ? t`${fileName} (Index ↔ HEAD)` : t`${fileName} (Index ↔ Working Tree)`;

    const diffInput = new DiffEditorInput(label, undefined, original, modified);
    await group.openEditor(diffInput, options);

    return diffInput;
  }

  /**
   * 打开增量 diff 编辑器，显示两个内容快照之间的差异（两侧只读）
   * 用于"先 edit 一次，再 edit 一次，只显示第二次相对于第一次的 diff"场景
   */
  async openIncrementalDiff(
    params: OpenIncrementalDiffParams,
    groupId = 'default',
    options: IEditorOpenOptions = {},
  ): Promise<DiffEditorInput> {
    const group = this.getOrCreateGroup(groupId);
    const normalizedPath = this.normalizeWorkspacePath(params.filePath);

    // 左侧：原始内容快照（只读）
    const originalInput = new FileEditorInput({
      filePath: normalizedPath,
      workingDir: this.workingDir,
      projectId: this.projectId,
      content: params.original,
      readonly: true,
      uniqueId: `${params.uniqueId}:original`,
      modelCache: this._modelCache,
      transport: this.transport,
    });

    // 右侧：修改后内容快照（只读）
    const modifiedInput = new FileEditorInput({
      filePath: normalizedPath,
      workingDir: this.workingDir,
      projectId: this.projectId,
      content: params.modified,
      readonly: true,
      uniqueId: `${params.uniqueId}:modified`,
      modelCache: this._modelCache,
      transport: this.transport,
    });

    const fileName = normalizedPath.split('/').pop() || '';
    const label = params.label ?? t`${fileName} (Incremental Changes)`;

    const diffInput = new DiffEditorInput(
      label,
      undefined,
      originalInput,
      modifiedInput,
      undefined,
      params.saveConflictContext,
    );
    await group.openEditor(diffInput, options);

    return diffInput;
  }

  /**
   * Open a conflict editor for files with merge conflicts
   */
  async openConflictEditor(
    filePath: string,
    groupId = 'default',
    options: IEditorOpenOptions = {},
  ): Promise<FileEditorInput> {
    // Simply open as a normal file editor - the FileConflictEditorPane
    // will be used automatically based on file content detection
    return this.openFile(filePath, groupId, options);
  }

  async openMarkdownPreview(
    params: {
      filePath?: string;
      content?: string;
      displayName?: string;
      sourceContext?: MarkdownSourceContext;
    },
    groupId = 'default',
    options: IEditorOpenOptions = {},
  ): Promise<MarkdownPreviewInput> {
    const group = this.getOrCreateGroup(groupId);
    const sourceProjectId = params.sourceContext?.projectId ?? this.projectId;
    const sourceWorkingDir = params.sourceContext?.workingDir ?? this.workingDir;
    const sourceTransport = params.sourceContext?.transport ?? this.transport;
    const sourceId = params.sourceContext?.sourceId ?? this.workspaceId;

    // 路径规范化：如果提供了 filePath，将绝对路径转换为相对路径
    // 但如果路径不在工作目录内（如 .verdent 目录下的 plan 文件），则保留绝对路径
    let normalizedFilePath = params.filePath;
    if (params.filePath) {
      if (isAbsolutePath(params.filePath)) {
        const workingDirUri = URI.file(sourceWorkingDir);
        const fileUri = URI.file(params.filePath);
        const relative = getRelativePath(workingDirUri, fileUri);
        if (relative && !isAbsolutePath(relative)) {
          normalizedFilePath = toPosixPath(relative).replace(/^\/+/, '');
        } else {
          normalizedFilePath = params.filePath;
        }
      } else {
        normalizedFilePath = this.normalizeWorkspacePath(params.filePath);
      }
    }

    // 去重逻辑：只对有 filePath 的预览进行去重（临时预览使用 tempId 区分）
    if (!options.forceNewTab && normalizedFilePath) {
      const tempInput = new MarkdownPreviewInput({
        sourceId,
        workingDir: sourceWorkingDir,
        projectId: sourceProjectId,
        filePath: normalizedFilePath,
        content: params.content,
        displayName: params.displayName,
        transport: sourceTransport,
      });

      const existingTab = group.tabs.find(tab => tab.input.matches(tempInput));
      if (existingTab) {
        await group.openEditor(existingTab.input, options);
        return existingTab.input as MarkdownPreviewInput;
      }
    }

    const input = new MarkdownPreviewInput({
      sourceId,
      workingDir: sourceWorkingDir,
      projectId: sourceProjectId,
      filePath: normalizedFilePath,
      content: params.content,
      displayName: params.displayName,
      transport: sourceTransport,
    });

    await group.openEditor(input, options);
    return input;
  }

  /**
   * 将文件路径规范化为工作区内的相对表达，保证匹配逻辑一致
   * @throws Error 当路径为空或无法计算相对路径时抛出异常
   */
  private normalizeWorkspacePath(filePath: string): string {
    const inputPath = toPosixPath(filePath);
    if (!inputPath) {
      throw new Error(
        `[EditorService] Invalid file path: empty after normalization (original: "${filePath}")`,
      );
    }

    if (isAbsolutePath(inputPath)) {
      const workingDirUri = URI.file(this.workingDir);
      const fileUri = URI.file(inputPath);
      const relative = getRelativePath(workingDirUri, fileUri);
      if (!relative) {
        throw new Error(
          `[EditorService] Cannot compute relative path for "${filePath}" from workspace "${this.workingDir}"`,
        );
      }

      if (isAbsolutePath(relative)) {
        return toPosixPath(relative);
      }

      return toPosixPath(relative).replace(/^\/+/, '');
    }

    return inputPath.replace(/^\.\/+/, '').replace(/^\/+/, '');
  }

  /**
   * Open changes viewer for session or commit
   */
  async openAllChanges(
    sessionId?: string,
    fromCheckpointId?: string,
    toCheckpointId?: string,
    commitHash?: string,
    projectId?: number,
    groupId = 'default',
    options: IEditorOpenOptions = {},
    commitMessage?: string,
    gitWorkingDir?: string,
  ): Promise<ChangesEditorInput> {
    const group = this.getOrCreateGroup(groupId);

    const changesInput = new ChangesEditorInput(
      sessionId,
      fromCheckpointId,
      toCheckpointId,
      commitHash,
      projectId || this.projectId,
      gitWorkingDir ?? this.workingDir,
      undefined, // breadcrumbPath
      commitMessage,
      this.transport,
    );

    await group.openEditor(changesInput, options);

    return changesInput;
  }

  /**
   * Open changes viewer for specific files in a folder
   * @param breadcrumbPath - Folder path to filter changes (e.g., "src/components")
   * @param sessionId - Session ID for session changes
   * @param fromCheckpointId - From checkpoint ID for step changes
   * @param toCheckpointId - To checkpoint ID for step changes
   * @param commitHash - Commit hash for commit diff
   * @param projectId - Project ID
   * @param groupId - Editor group ID
   * @param options - Editor open options
   * @param commitMessage - Commit message for commit diff
   */
  async openChangesForFiles(
    breadcrumbPath: string,
    sessionId?: string,
    fromCheckpointId?: string,
    toCheckpointId?: string,
    commitHash?: string,
    projectId?: number,
    groupId = 'default',
    options: IEditorOpenOptions = {},
    commitMessage?: string,
  ): Promise<ChangesEditorInput> {
    const group = this.getOrCreateGroup(groupId);

    // 路径规范化：将绝对路径转换为相对路径
    const normalizedBreadcrumbPath = this.normalizeWorkspacePath(breadcrumbPath);

    const changesInput = new ChangesEditorInput(
      sessionId,
      fromCheckpointId,
      toCheckpointId,
      commitHash,
      projectId || this.projectId,
      this.workingDir,
      normalizedBreadcrumbPath, // breadcrumbPath
      commitMessage,
      this.transport,
    );

    await group.openEditor(changesInput, options);

    return changesInput;
  }

  /**
   * 在已打开的 ChangesEditor 中定位到指定文件和行号
   * @param filePath - 文件路径（相对或绝对）
   * @param lineNumber - 起始行号（可选）
   * @param lineNumberEnd - 结束行号（可选，用于范围高亮）
   * @param groupId - 编辑器组 ID，默认 'default'
   */
  async revealInChanges(
    filePath: string,
    lineNumber?: number,
    lineNumberEnd?: number,
    groupId = 'default',
  ): Promise<void> {
    const group = this.getGroup(groupId);
    if (!group) {
      console.warn(`[EditorService] Group '${groupId}' not found`);
      return;
    }

    const activeInput = group.activeInput;
    if (!(activeInput instanceof ChangesEditorInput)) {
      console.warn(
        '[EditorService] Active editor is not a ChangesEditor, got:',
        activeInput?.typeId,
      );
      return;
    }

    // 路径规范化：将绝对路径转换为相对路径
    const normalizedPath = this.normalizeWorkspacePath(filePath);
    // 更新定位目标
    activeInput.setRevealTarget(normalizedPath, lineNumber, lineNumberEnd);
  }

  /**
   * Open an embedded browser tab with the given URL.
   */
  async openBrowser(
    url: string,
    groupId = 'default',
    options: IEditorOpenOptions = {},
  ): Promise<BrowserEditorInput> {
    const group = this.getOrCreateGroup(groupId);

    if (!options.forceNewTab) {
      const tempInput = new BrowserEditorInput({
        url,
        projectId: this.projectId,
      });

      const existingTab = group.tabs.find(tab => tab.input.matches(tempInput));
      if (existingTab) {
        await group.openEditor(existingTab.input, options);
        return existingTab.input as BrowserEditorInput;
      }
    }

    const input = new BrowserEditorInput({
      url,
      projectId: this.projectId,
    });

    await group.openEditor(input, options);
    return input;
  }

  /**
   * Close an editor.
   */
  closeEditor(input: EditorInput, groupId = 'default', force = false): boolean {
    const group = this.getGroup(groupId);
    if (!group) return false;

    const index = group.tabs.findIndex(tab => tab.input.matches(input));
    if (index < 0) return false;

    return group.closeEditor(index, force);
  }

  /**
   * Clear all editors in a group.
   */
  clearGroup(groupId: string): void {
    const group = this.getGroup(groupId);
    if (group) {
      group.clear();
    }
  }

  /**
   * Clear all editor groups.
   */
  clearAll(): void {
    for (const group of this._editorGroups.values()) {
      group.clear();
    }
    this._modelCache.clear();
  }

  /**
   * Dispose the service and clean up resources.
   */
  dispose(): void {
    this._navigationHistory.dispose();
    this.clearAll();
    this._editorGroups.clear();
    this._onDidActiveEditorChange.dispose();
  }

  /**
   * Go back to previous navigation location
   */
  async goBack(groupId = 'default'): Promise<boolean> {
    const entry = this._navigationHistory.goBack();
    if (!entry) {
      return false;
    }
    await this.navigateToEntry(entry, groupId);
    return true;
  }

  /**
   * Go forward to next navigation location
   */
  async goForward(groupId = 'default'): Promise<boolean> {
    const entry = this._navigationHistory.goForward();
    if (!entry) {
      return false;
    }
    await this.navigateToEntry(entry, groupId);
    return true;
  }

  /**
   * Navigate to a history entry without recording it
   */
  private async navigateToEntry(entry: NavigationEntry, groupId: string): Promise<void> {
    this._navigationHistory.setNavigating(true);
    try {
      await this.openFile(entry.uri, groupId, {
        lineNumber: entry.position.lineNumber,
      });
    } finally {
      this._navigationHistory.setNavigating(false);
    }
  }

  /**
   * 处理拖拽文件到编辑器区域，打开文件
   * 支持 FileExplorer 内部拖拽和外部文件拖拽
   * @param dataTransfer - 拖拽事件的 dataTransfer 对象
   * @param groupId - 编辑器组 ID
   * @returns 是否成功打开文件
   */
  async openFileFromDragDrop(dataTransfer: DataTransfer, groupId = 'default'): Promise<boolean> {
    // 优先处理 FileExplorer 拖拽数据
    const explorerData = dataTransfer.getData('application/x-file-explorer-path');
    if (explorerData) {
      try {
        const data = JSON.parse(explorerData) as { paths: string[]; type: string };
        if (data.paths && data.paths.length > 0 && data.type === 'file') {
          const relativePath = this.calculateRelativePath(data.paths[0]);
          if (relativePath) {
            await this.openFile(relativePath, groupId);
            return true;
          }
        }
      } catch (error) {
        console.error('Failed to parse explorer drag data:', error);
      }
      return false;
    }

    // Handle external file drag (supports both project files and external files)
    const fileList = Array.from(dataTransfer?.files || []);
    for (const file of fileList) {
      try {
        const filePath = bridgeService.getPathForFile(file);
        if (filePath && typeof filePath === 'string') {
          // Try to get relative path for project files
          const relativePath = this.calculateRelativePath(filePath);
          if (relativePath) {
            // Project file: use relative path
            await this.openFile(relativePath, groupId);
          } else {
            // External file: use absolute path with isExternalFile flag
            await this.openExternalFile(filePath, groupId);
          }
          return true; // Only open the first file
        }
      } catch (error) {
        // bridgeService.getPathForFile may throw in non-Electron environment
        console.error('Failed to get file path:', error);
      }
    }

    return false;
  }

  /**
   * Open an external file (outside of project) in an editor group.
   * External files use absolute path as filePath and have isExternalFile=true.
   */
  async openExternalFile(
    absolutePath: string,
    groupId = 'default',
    options: IEditorOpenOptions = {},
  ): Promise<FileEditorInput> {
    const group = this.getOrCreateGroup(groupId);

    // Normalize path to POSIX format
    const normalizedPath = toPosixPath(absolutePath);

    // Deduplication: check if the same external file is already open
    if (!options.forceNewTab) {
      const tempInput = new FileEditorInput({
        filePath: normalizedPath,
        workingDir: '', // External files don't have workingDir
        projectId: this.projectId,
        modelCache: this._modelCache,
        isExternalFile: true,
        transport: this.transport,
      });

      const existingTab = group.tabs.find(tab => tab.input.matches(tempInput));
      if (existingTab) {
        await group.openEditor(existingTab.input, options);
        return existingTab.input as FileEditorInput;
      }
    }

    // Create new input for external file
    const input = new FileEditorInput({
      filePath: normalizedPath,
      workingDir: '', // External files don't need workingDir
      projectId: this.projectId,
      modelCache: this._modelCache,
      isExternalFile: true,
      transport: this.transport,
    });

    await group.openEditor(input, options);

    return input;
  }

  /**
   * 从绝对路径计算相对于工作目录的路径
   * @returns 相对路径，如果不在项目内则返回 null
   */
  private calculateRelativePath(absolutePath: string): string | null {
    if (!this.workingDir) return null;

    // 标准化路径分隔符
    const normalized = absolutePath.replace(/\\/g, '/');
    const normalizedWorkingDir = this.workingDir.replace(/\\/g, '/');

    // 检查文件是否在项目内（确保路径边界正确，避免 /foo/bar2 被误判为 /foo/bar 的子路径）
    const workingDirWithSlash = normalizedWorkingDir.endsWith('/')
      ? normalizedWorkingDir
      : `${normalizedWorkingDir}/`;
    if (!normalized.startsWith(workingDirWithSlash) && normalized !== normalizedWorkingDir) {
      return null;
    }

    let relativePath = normalized.substring(normalizedWorkingDir.length);
    if (relativePath.startsWith('/')) {
      relativePath = relativePath.substring(1);
    }
    return relativePath;
  }
}
