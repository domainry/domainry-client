import { t } from '@lingui/core/macro';
import type {
  AttachedImage,
  ChatboxBeforeSendDecision,
  ChatboxSendData,
  ChatboxSendSnapshot,
  ChatboxSendSource,
} from '@verdent/app-shared-ui';
import type {
  FileItem,
  UserMessageBlock,
  UserMessageBody,
} from '@verdent/shared';
import { isPresetThinkLevel } from '@verdent/shared/functions';
import { PRESENTATION_EXTENSIONS } from '@verdent/shared/utils';
import { autorun, makeAutoObservable, observable, toJS, untracked } from 'mobx';
import type {
  DisabledMentionPage,
  MentionContext,
} from '@/components/RichTextEditor/MentionCommand/MentionContext';
import { openUrlInPreview } from '@/components/MobileHtmlPreview/openUrlInPreview';
import { toastController } from '@/components/Toast';
import { topicStore } from '@/models/TopicStore';
import {
  DND_LIMITS,
  DND_MESSAGES,
  DND_MIME_TYPES,
  DND_VALIDATORS,
  type ProjectDragData,
  type TaskDragData,
} from '../../constants/dndPolicy';
import type { ModelPreset } from '../../constants/modelPreset';
import { appController } from '../../models/AppController';
import { enterpriseIdentityModel } from '../../models/EnterpriseIdentityModel';
import {
  localModelEventSource,
  type ModelEventSource,
  type ModelTransport,
} from '../../models/modelTransport';
import { sortProjectsByLatestActivity } from '../../models/projectActivity';
import type { ProjectSourceKind } from '../../models/projectSource';
import { bridgeService } from '../../services/BridgeService';

import { ipcService } from '../../services/IPCService';
import {
  getExternalRestrictedMentionPages,
  isExternalAgentModelKey,
} from '../../utils/externalAgentModel';
import { detectImageFile } from '../../utils/FileTypeUtils';
import { formatShortcut } from '../../utils/formatShortcut';
import { isByokTextOnlyModel } from '../../utils/imageModelCompatibility';
import { inferIconFromModelId } from '../../utils/modelIconMapping';
import { normalizeLongRunModeForRuntime } from '../../utils/sessionCreateMode';
import { findClosestThinkLevel } from '../../utils/thinkLevel';
import { appViewModel } from '../AppViewModel';
import { EditorController } from '../RichTextEditor/EditorController';
import type { ChatboxData } from './ChatboxData';
import type { InputboxActionTelemetryContext } from './logChatbox';
import { promptHistory } from './PromptHistory';
import { TextFileDropController } from './TextFileDropController';

export interface ChatboxControllerOptions {
  onBeforeSend?: (
    data: ChatboxSendData,
    source: ChatboxSendSource,
  ) => Promise<ChatboxBeforeSendDecision> | ChatboxBeforeSendDecision;
  onSend: (data: ChatboxSendData, source: ChatboxSendSource) => Promise<boolean>;
  /**
   * Synchronously enqueue an optimistic pending turn on the target session
   * the moment the user hits Send — before any IPC/await. Returns a nonce
   * that `onSend` forwards into `SessionModel.sendMessage` so the real send
   * path does not enqueue a second time and can roll back on failure.
   *
   * Optional: callers that do not drive a SessionModel (e.g. home/draft
   * first-send paths before a session exists) may omit it; in that case
   * `ChatboxController` falls back to the legacy flow where enqueue happens
   * inside `sendMessage`.
   */
  enqueueOptimistic?: (message: UserMessageBody, timestamp: number) => string | undefined;
  chatboxData: ChatboxData;
  cacheKey: string;
  getPlaceholder?: () => string;
  getTelemetryContext?: () => InputboxActionTelemetryContext;
  getSendSnapshot?: () => ChatboxSendSnapshot | null | undefined;
}

export type {
  AttachedImage,
  ChatboxBeforeSendDecision,
  ChatboxSendData,
  ChatboxSendSnapshot,
  ChatboxSendSource,
};
export class ChatboxController {
  projectPath = '';
  projectName = '';
  workingDir = '';
  projectId: number | undefined;

  projectSource: ProjectSourceKind = 'local';
  projectTransport: Pick<
    ModelTransport,
    'file' | 'client' | 'skills' | 'integration'
  > = ipcService;
  projectEventSource: ModelEventSource = localModelEventSource;

  editorController: EditorController;
  textFileDropController: TextFileDropController;
  contentText = '';
  hasCommand = false;
  chatboxData: ChatboxData;
  getTelemetryContext?: () => InputboxActionTelemetryContext;
  getSendSnapshot?: () => ChatboxSendSnapshot | null | undefined;
  editingQueueMessageId: string | null = null;
  // 拖拽相关状态
  isDragging = false;
  private dragCounter = 0;
  // 防止重复发送
  isSending = false;
  recentFilesFn: (() => FileItem[]) | null = null;
  terminalsFn: (() => { id: string; name: string; type: string }[]) | null = null;
  managerMode = false;
  managerSessionId: string | undefined;
  modeLocked = false;
  openSkillsSettingsAction?: () => void;
  externalSendDisabled = false;
  runtimeMentionPagesDisabled = false;
  localDirectoryDropEnabled = true;
  mentionContext!: MentionContext;
  private sessionScopeKey: string;

  private get historyCursor(): number {
    return this.chatboxData.historyCursor;
  }

  private set historyCursor(value: number) {
    this.chatboxData.historyCursor = value;
  }

  private get isHistoryNavigating(): boolean {
    if (this.historyCursor === -1) return false;
    const historyItem = promptHistory.getAt(this.historyCursor);
    if (!historyItem) return false;
    const currentContent = this.editorController.getUserMessageContent();
    return JSON.stringify(currentContent) === JSON.stringify(historyItem);
  }

  get contentEmpty() {
    return (
      this.contentText.trim() === '' && this.editorController.imageAttachmentController.isEmpty
    );
  }

  get isTextTooLong() {
    return !DND_VALIDATORS.isTextLengthValid(this.contentText);
  }

  get sendable() {
    // 如果正在发送中，不可再次发送
    if (this.isSending) {
      return false;
    }

    if (this.externalSendDisabled) {
      return false;
    }

    // Container not ready: do not block send (no-op in desktop where isReady is always true)
    // if (!getContainerStatusStore().isReady) {
    //   return false;
    // }

    // 基础条件：内容不为空
    if (this.contentEmpty) {
      return false;
    }

    // 文本长度超限不可发送
    if (this.isTextTooLong) {
      return false;
    }

    // 图片仍在后台压缩中，不允许发送（避免上传未压缩的大图）
    if (this.editorController.imageAttachmentController.compressionProgress.size > 0) {
      return false;
    }

    // 图片已压缩但仍在向 fullserver / remote tRPC 上传中：必须等 urlPath 落定，
    // 否则发送时只剩下 base64 buffer 走 IPC/tRPC，会出现"已经实现了上传通道
    // 但消息序列化又把 base64 重新塞回 mutation"的双发问题。
    if (this.editorController.imageAttachmentController.hasPendingUploads) {
      return false;
    }

    // 任意附件上传未完成（pending / uploading / error），都阻塞发送，
    // 避免 mention 中残留未替换为绝对路径的占位文本被发到 agent。
    if (this.textFileDropController.hasPendingUploads) {
      return false;
    }

    return true;
  }

  get editor() {
    return this.editorController.editor;
  }

  get imageAttachmentController() {
    return this.editorController.imageAttachmentController;
  }

  constructor(private options: ChatboxControllerOptions) {
    this.sessionScopeKey = options.cacheKey;
    this.chatboxData = options.chatboxData;
    this.getTelemetryContext = options.getTelemetryContext;
    this.getSendSnapshot = options.getSendSnapshot;
    this.editorController = new EditorController({
      readonly: false,
      placeholder: () => this.getPlaceholder(),
      onSend: () => this.send('keyboard'),
      onSteer: () => this.send(this.managerMode ? 'keyboard' : 'steer'),
      onHistoryPrev: () => this.navigateHistoryPrev(),
      onHistoryNext: () => this.navigateHistoryNext(),
      isHistoryNavigating: () => this.isHistoryNavigating,
      imageAttachmentHandler: files => this.handleImageAttachments(files),
      onOpenMessageLink: href =>
        openUrlInPreview({
          url: href,
          ...(this.projectId !== undefined
            ? {
                projectRef: {
                  source: this.projectSource,
                  projectId: this.projectId,
                },
              }
            : {}),
          ...((this.workingDir || this.projectPath)
            ? { workspacePath: this.workingDir || this.projectPath }
            : {}),
        }),
      extensions: {
        mention: {
          enable: true,
          context: this.buildMentionContext(),
        },
        slashCommand: {
          enable: true,
          getProjectCommandsDir: () => this.projectPath,
          getCliAgent: () => this.chatboxData.agentModel,
          getProjectId: () => this.projectId,
          getManagerMode: () => this.managerMode,
        },
      },
    });

    this.textFileDropController = new TextFileDropController({
      shouldUseUploadChannel: () => this.shouldUploadPickedFiles,
      getProjectId: () => this.projectId,
    });

    // Wire the same upload context into the image controller so pasted /
    // dropped images get streamed to fullserver (or the remote tRPC host)
    // alongside zip / docx attachments instead of staying in renderer memory
    // until send time.
    this.editorController.imageAttachmentController.setUploadContext({
      shouldUseUploadChannel: () => this.shouldUploadPickedFiles,
      getProjectId: () => this.projectId,
    });
    // Restore draft images into editor from ChatboxData
    if (this.chatboxData.draftImages?.length) {
      this.editorController.imageAttachmentController.setImages(this.chatboxData.draftImages);
    }
    this.updateContentText();
    makeAutoObservable(this, {
      contentText: observable,
      hasCommand: observable.ref,
      isDragging: observable.ref,
      isSending: observable.ref,
      projectPath: observable,
      workingDir: observable,
      projectId: observable,
      projectSource: observable.ref,
      projectTransport: observable.ref,
      projectEventSource: observable.ref,
      runtimeMentionPagesDisabled: observable.ref,
      localDirectoryDropEnabled: observable.ref,
      openSkillsSettingsAction: false,
      externalSendDisabled: observable,
    });
    this.listen();
    this.setupAutoSyncDraft();
  }

  private buildMentionContext(): MentionContext {
    const ctx: MentionContext = {
      getCliAgent: () => this.chatboxData.agentModel,
      getWorkingDir: () => this.workingDir,
      getProjectId: () => this.projectId,
      getRecentFiles: () => this.recentFilesFn?.() ?? [],
      getTerminals: () => this.terminalsFn?.() ?? [],
      getTransport: () => this.projectTransport,
      getProjectSource: () => this.projectSource,
      onPickFiles: () => this.pickFiles(),
      onOpenProject: async () => {
        const created = await appController.addProject();
        const project = Array.isArray(created) ? created[0] : created;
        if (!project || !('visibleWorkspaces' in project)) return undefined;
        return {
          id: project.id,
          source: project.sourceKind,
          name: project.name,
          path: project.path,
          workspaces: project.visibleWorkspaces.map(w => ({
            id: w.id,
            name: w.name,
            type: w.type,
            path: w.path,
            branch: w.currentBranch?.name,
          })),
        };
      },
      getProjects: () => {
        const result = sortProjectsByLatestActivity([
          ...appController.projects,
        ]).map(p => ({
          id: p.id,
          source: p.sourceKind,
          name: p.name,
          path: p.path,
          workspaces: p.visibleWorkspaces.map(w => ({
            id: w.id,
            name: w.name,
            type: w.type,
            path: w.path,
            branch: w.currentBranch?.name,
          })),
        }));
        return result;
      },
      isManagerMode: () => this.managerMode,
      isKnowledgeScopeEnabled: () => enterpriseIdentityModel.signedIn,
      planMode: () => this.chatboxData.planMode,
      onTogglePlanMode: () => {
        this.chatboxData.setUserConfiged();
        this.chatboxData.setPlanMode(!this.chatboxData.planMode);
      },
      onOpenSkillsSettings: () => {
        if (this.openSkillsSettingsAction) {
          this.openSkillsSettingsAction();
          return;
        }
        appController.openSettings('skill');
      },
      getTelemetryContext: () => this.getTelemetryContext?.() ?? {},
      getDisabledMentionPages: () => {
        const disabledPages = new Map<DisabledMentionPage['page'], DisabledMentionPage>();
        const addDisabledPage = (
          page: DisabledMentionPage['page'],
          options: { reason?: string; hidden?: boolean } = {},
        ): void => {
          const existing = disabledPages.get(page);
          disabledPages.set(page, {
            page,
            reason: options.reason ?? existing?.reason,
            hidden: options.hidden ?? existing?.hidden,
          });
        };

        if (this.projectId === undefined) {
          addDisabledPage('fs', { hidden: true });
        }

        const localCli = ['codex/default', 'claudecode/default'].includes(this.chatboxData.agentModel ?? '') &&
          !window.praxisCloudCodex?.();
        if (this.runtimeMentionPagesDisabled) {
          addDisabledPage('subagent', { hidden: true });
          addDisabledPage('terminal', { hidden: true });
        }

        if (isExternalAgentModelKey(this.chatboxData.agentModel)) {
          const canReferenceFiles = ['codex/default', 'claudecode/default'].includes(
            this.chatboxData.agentModel ?? '',
          );
          getExternalRestrictedMentionPages().forEach(page => {
            if (page === 'fs' && canReferenceFiles) return;
            if (localCli && (page === 'subagent' || page === 'skill')) return;
            addDisabledPage(page, { hidden: canReferenceFiles });
          });
        }

        if (!localCli && inferIconFromModelId(this.chatboxData.agentModel) === 'openai') {
          addDisabledPage('subagent', {
            reason: t`For optimal performance, GPT-series models do not currently support subagents.`,
          });
        }

        return Array.from(disabledPages.values());
      },
    };
    this.mentionContext = ctx;
    return ctx;
  }

  saveCache = () => {
    // Skip draft cache while sending to prevent the in-flight text from being
    // resurrected by a newly-created controller after a cacheKey switch
    // (e.g. Home -> Session navigation during `await onSend`).
    if (this.isSending) return;
    const currentBlocks = this.editorController.getUserMessageContent();
    const imageController = this.editorController.imageAttachmentController;
    // Tag images that are still being compressed so the next controller can
    // re-seed `compressionProgress` and resume compression on restore.
    // Without this, sendable would flip to true with the uncompressed
    // original still attached.
    const currentImages = imageController
      .getAttachedImages()
      .map(img =>
        imageController.isCompressing(img.id) ? { ...img, pendingCompression: true } : img,
      );
    this.chatboxData.cacheDraft(currentBlocks, currentImages);
  };

  private disposeAutoSyncDraft: (() => void) | undefined;

  private setupAutoSyncDraft() {
    this.disposeAutoSyncDraft = autorun(() => {
      // Only `draftContent` should be a tracked dependency of this reaction.
      // Any editor / image-attachment reads must stay untracked, otherwise an
      // unrelated observable change (e.g. attaching a pasted image mutates
      // `imageAttachmentController`) re-runs this reaction and used to wipe the
      // text the user was typing via the `else` branch below.
      const draftContent = this.chatboxData.draftContent;
      if (!draftContent?.length) {
        // An empty draft must NOT mirror-clear the editor here. Every real
        // clear path (send / clearContent) already calls
        // `editor.commands.clearContent()` explicitly, so doing it again from a
        // reaction only creates a race that discards in-progress input.
        return;
      }
      untracked(() => {
        const currentContent = this.editorController.getUserMessageContent();
        if (JSON.stringify(currentContent) === JSON.stringify(draftContent)) {
          return;
        }
        if (this.contentEmpty) {
          this.editorController.setUserMessage(draftContent);
        } else {
          const doc = this.editorController.userMessageBodyToDoc(draftContent);
          const inlineNodes = (doc.content ?? []).flatMap(p => p.content ?? []);
          this.editorController.editor.chain().focus().insertContent(inlineNodes).run();
        }
      });
    });
  }

  private isFileLikeDrag(event: React.DragEvent): boolean {
    const { dataTransfer } = event;
    if (!dataTransfer) {
      return false;
    }

    const types = dataTransfer.types ? Array.from(dataTransfer.types) : [];
    if (
      types.includes('application/x-file-explorer-path') ||
      types.includes(DND_MIME_TYPES.PROJECT) ||
      types.includes(DND_MIME_TYPES.TASK) ||
      types.includes('Files')
    ) {
      return true;
    }

    if (dataTransfer.items && Array.from(dataTransfer.items).some(item => item.kind === 'file')) {
      return true;
    }

    return dataTransfer.files?.length ? dataTransfer.files.length > 0 : false;
  }

  handleImageAttachments = async (files: File[]): Promise<void> => {
    if (files.length === 0) return;
    if (!this.validateImageAttachmentCompatibility()) return;
    await this.editorController.imageAttachmentController.handleFilesSelected(files);
  };

  validateImageAttachmentCompatibility = (): boolean => {
    if (!isByokTextOnlyModel(this.chatboxData.agentModel, appController.agentModels)) {
      return true;
    }
    toastController.error({
      title: t`Model does not support images`,
      description: t`Switch to a vision-enabled model before attaching images.`,
    });
    return false;
  };

  private pickFiles() {
    // Pick browser files and use the same upload pipeline as drag-and-drop.

    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/gif',
      'image/webp',
      '.js',
      '.ts',
      '.jsx',
      '.tsx',
      '.mjs',
      '.cjs',
      '.py',
      '.java',
      '.cpp',
      '.c',
      '.h',
      '.hpp',
      '.cs',
      '.css',
      '.scss',
      '.html',
      '.vue',
      '.md',
      '.markdown',
      '.txt',
      '.json',
      '.xml',
      '.yaml',
      '.yml',
      '.toml',
      '.ini',
      '.env',
      '.sh',
      '.bash',
      '.bat',
      '.ps1',
      '.swift',
      '.kt',
      '.dart',
      '.go',
      '.rs',
      '.php',
      '.rb',
      '.sql',
      '.doc',
      '.docx',
      '.xls',
      '.xlsx',
      '.csv',
      ...PRESENTATION_EXTENSIONS.map(extension => `.${extension}`),
      '.pdf',
      '.log',
    ].join(',');
    const localCli = ['codex/default', 'claudecode/default'].includes(this.chatboxData.agentModel);
    // Keep the picker attached while WebKit displays the native file dialog.
    input.hidden = true;
    document.body.appendChild(input);
    input.oncancel = () => input.remove();
    input.onchange = async () => {
      const files = Array.from(input.files ?? []);
      input.remove();
      const imageFiles: File[] = [];
      const textFiles: File[] = [];
      for (const file of files) {
        if (await detectImageFile(file)) imageFiles.push(file);
        else textFiles.push(file);
      }
      const tasks: Promise<void>[] = [];
      if (imageFiles.length > 0) {
        tasks.push(this.handleImageAttachments(imageFiles));
      }
      if (localCli && textFiles.length) {
        // The Tauri webview does not expose an absolute file path. Insert visible
        // plain text instead of passing a bare name that may point at a different file.
        await Promise.all(tasks);
        if (textFiles.reduce((size, file) => size + file.size, 0) > 24 * 1024) {
          toastController.warn({ title: '文本附件合计不能超过 24 KB，请通过「文件和文件夹」引用工作区文件' });
          return;
        }
        try {
          const blocks = await Promise.all(textFiles.map(async file => {
            const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
            if (text.includes('\0') || file.type.startsWith('image/')) throw Error('binary');
            return [file.name, ...text.split(/\r?\n/)];
          }));
          this.editor.chain().focus().insertContent(blocks.flat().map(text => ({
            type: 'paragraph', content: text ? [{ type: 'text', text }] : [],
          }))).run();
        } catch {
          toastController.warn({ title: '请选择 UTF-8 文本文件' });
        }
        return;
      }
      if (textFiles.length > 0) {
        tasks.push(this.textFileDropController.handleFilesSelected(textFiles, this.editor));
      }
      await Promise.all(tasks);
    };
    input.click();
  }

  // 拖拽事件处理方法
  handleDragOver = (e: React.DragEvent) => {
    if (!this.isFileLikeDrag(e)) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  handleDragEnter = (e: React.DragEvent) => {
    if (!this.isFileLikeDrag(e)) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();

    this.dragCounter++;
    this.isDragging = true;
  };

  handleDragLeave = (e: React.DragEvent) => {
    if (!this.isFileLikeDrag(e)) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();

    this.dragCounter = Math.max(this.dragCounter - 1, 0);
    if (this.dragCounter === 0) {
      this.isDragging = false;
    }
  };

  handleDropCapture = (e: React.DragEvent) => {
    if (!this.isFileLikeDrag(e)) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    void this.processDropEvent(e);
  };

  handleDrop = (e: React.DragEvent) => {
    if (!this.isFileLikeDrag(e)) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    void this.processDropEvent(e);
  };

  destroy() {
    this.disposeAutoSyncDraft?.();
    this.editorController.destroy();
  }

  private async processDropEvent(e: React.DragEvent) {
    if (!this.isFileLikeDrag(e)) {
      return;
    }
    this.isDragging = false;
    this.dragCounter = 0;

    // 获取拖拽的数据
    const dataTransfer = e.dataTransfer;

    // 优先检查是否为 Project 拖拽
    if (dataTransfer.types.includes(DND_MIME_TYPES.PROJECT)) {
      try {
        const raw = dataTransfer.getData(DND_MIME_TYPES.PROJECT);
        if (raw) {
          const data = JSON.parse(raw) as ProjectDragData;
          this.insertProjectMention(data);
        }
      } catch (error) {
        console.error('Failed to parse project drag data:', error);
      }
      return;
    }

    // 检查是否为 Task 拖拽
    if (dataTransfer.types.includes(DND_MIME_TYPES.TASK)) {
      try {
        const raw = dataTransfer.getData(DND_MIME_TYPES.TASK);
        if (raw) {
          const data = JSON.parse(raw) as TaskDragData;
          this.insertTaskMention(data);
        }
      } catch (error) {
        console.error('Failed to parse task drag data:', error);
      }
      return;
    }

    // 优先检查是否来自 FileExplorer 的自定义数据
    if (dataTransfer.types.includes('application/x-file-explorer-path')) {
      try {
        const filePathData = dataTransfer.getData('application/x-file-explorer-path');
        if (filePathData) {
          const dragData = JSON.parse(filePathData) as
            | { paths: Array<{ path: string; isDirectory: boolean }> }
            | { paths: string[]; type: 'file' | 'directory'; isDirectory?: boolean }
            | string[];

          // 处理新格式（每个路径带有独立的 isDirectory 信息）
          if (
            typeof dragData === 'object' &&
            'paths' in dragData &&
            Array.isArray(dragData.paths) &&
            dragData.paths.length > 0
          ) {
            // 检查是否为新格式（每个路径是对象）
            if (typeof dragData.paths[0] === 'object' && 'path' in dragData.paths[0]) {
              const pathsWithMeta = dragData.paths as Array<{ path: string; isDirectory: boolean }>;
              await this.textFileDropController.handleFilePathsSelected(pathsWithMeta, this.editor);
              return;
            }

            // 兼容旧格式（路径是字符串数组，包含 type 和 isDirectory）
            if (typeof dragData.paths[0] === 'string' && 'type' in dragData) {
              const pathsWithMeta = (dragData.paths as string[]).map(path => ({
                path,
                isDirectory: dragData.isDirectory ?? dragData.type === 'directory',
              }));
              await this.textFileDropController.handleFilePathsSelected(pathsWithMeta, this.editor);
              return;
            }
          }

          // 兼容最旧格式（纯字符串数组，默认为文件）
          if (Array.isArray(dragData) && dragData.length > 0) {
            const pathsWithMeta = dragData.map(path => ({ path, isDirectory: false }));
            await this.textFileDropController.handleFilePathsSelected(pathsWithMeta, this.editor);
            return;
          }
        }
        return;
      } catch (error) {
        console.error('Failed to parse file explorer path data:', error);
        // 继续处理，fallback 到普通的文件拖拽逻辑
      }
    }

    // 获取拖拽的文件
    const files = Array.from(dataTransfer.files);

    // 检查是否包含文件夹并提取文件夹路径,同时获取文件夹对应的 File 对象用于排除。
    // Web/Cloud 与 Remote SSH 都没有"本地目录绝对路径"语义可用：浏览器上传的
    // 目录在 fullserver 上不可见，desktop 上拿到的本机目录路径对远端 ts-agent
    // 也不可达。这里直接跳过目录解析并提示用户走 Remote File Browser，
    // 而不是把无效路径塞进 mention。
    const supportsLocalDirectoryDrop = this.localDirectoryDropEnabled && !this.shouldUploadPickedFiles;
    const { directoryPaths, directoryFiles } = supportsLocalDirectoryDrop
      ? await this.extractDirectoryPaths(dataTransfer)
      : {
          directoryPaths: [] as Array<{ path: string; isDirectory: boolean }>,
          directoryFiles: new Set<File>(),
        };

    if (!supportsLocalDirectoryDrop) {
      // Detect any directory entries to surface a helpful warning even though
      // we skip the actual extraction.
      let hasDirectory = false;
      const items = Array.from(dataTransfer.items ?? []);
      for (const item of items) {
        if (item.kind !== 'file') continue;
        const entry = item.webkitGetAsEntry?.();
        if (entry?.isDirectory) {
          hasDirectory = true;
          break;
        }
      }
      if (hasDirectory) {
        toastController.warn({
          title: t`Cannot drop folders here`,
          description: t`Use the remote file browser to attach folders in this mode.`,
        });
      }
    }

    // 单次拖拽总数限制（排除目录对应的 File 对象，避免双重计数）
    const actualFileCount = files.length - directoryFiles.size;
    const totalItems = actualFileCount + directoryPaths.length;
    if (!DND_VALIDATORS.isDropTotalValid(totalItems)) {
      toastController.warn(DND_MESSAGES.tooManyFilesInDrop(DND_LIMITS.MAX_DROP_TOTAL));
      return;
    }

    if (files.length === 0 && directoryPaths.length === 0) {
      return;
    }

    // 分类文件(排除文件夹对应的 File 对象)
    // 图片走图片附件管线；其余（文本/代码/zip/二进制）统一走 mention 上传管线，
    // 以路径形式注入。Agent 读取侧另有 binary/大文件防护，输入框层不再按类型拒收。
    const imageFiles: File[] = [];
    const mentionFiles: File[] = [];

    for (const file of files) {
      // 跳过文件夹对应的 File 对象
      if (directoryFiles.has(file)) {
        continue;
      }

      if (await detectImageFile(file)) {
        imageFiles.push(file);
      } else {
        mentionFiles.push(file);
      }
    }

    // 并发处理图片、mention 上传文件和文件夹
    const tasks: Promise<void>[] = [];

    if (imageFiles.length > 0) {
      tasks.push(
        this.handleImageAttachments(imageFiles).catch(error => {
          console.error('Failed to process dropped images:', error);
        }),
      );
    }

    if (mentionFiles.length > 0) {
      tasks.push(
        this.textFileDropController.handleFilesSelected(mentionFiles, this.editor).catch(error => {
          console.error('Failed to process dropped mention files:', error);
        }),
      );
    }

    if (directoryPaths.length > 0) {
      tasks.push(
        this.textFileDropController
          .handleFilePathsSelected(directoryPaths, this.editor)
          .catch(error => {
            console.error('Failed to process dropped directories:', error);
          }),
      );
    }

    await Promise.all(tasks);
  }

  private insertProjectMention(data: ProjectDragData) {
    const workspaceLabel = data.workspaceType === 'base' ? 'Base' : data.workspaceName;
    const title = workspaceLabel ? `${data.name} ${workspaceLabel}` : data.name;
    this.editor
      .chain()
      .focus()
      .insertContent([
        {
          type: 'mention',
          attrs: {
            title,
            text: data.name,
            projectId: String(data.projectId),
            projectPath: data.path,
            workspaceId: data.workspaceId,
            workspaceName: data.workspaceName,
            branch: data.branch,
            type: 'project',
          },
        },
        { type: 'text', text: ' ' },
      ])
      .run();
  }

  private insertTaskMention(data: TaskDragData) {
    this.editor
      .chain()
      .focus()
      .insertContent([
        {
          type: 'mention',
          attrs: {
            title: data.name,
            text: data.name,
            sessionId: data.taskId,
            type: 'task',
          },
        },
        { type: 'text', text: ' ' },
      ])
      .run();
  }

  /**
   * 提取拖拽数据中的文件夹路径
   */
  private async extractDirectoryPaths(dataTransfer: DataTransfer): Promise<{
    directoryPaths: Array<{ path: string; isDirectory: boolean }>;
    directoryFiles: Set<File>;
  }> {
    const directoryPaths: Array<{ path: string; isDirectory: boolean }> = [];
    const directoryFiles = new Set<File>();

    // 尝试通过 DataTransferItemList 检查目录
    if (dataTransfer.items) {
      for (let i = 0; i < dataTransfer.items.length; i++) {
        const item = dataTransfer.items[i];
        if (item.kind === 'file') {
          const entry = item.webkitGetAsEntry?.();
          if (entry?.isDirectory) {
            // 获取 File 对象(即使是文件夹,也能通过 getAsFile 获取)
            const file = item.getAsFile();
            if (file) {
              directoryFiles.add(file);
              try {
                // 使用 bridgeService 获取文件夹的绝对路径
                const absolutePath = bridgeService.getPathForFile(file);
                if (absolutePath) {
                  directoryPaths.push({
                    path: absolutePath,
                    isDirectory: true,
                  });
                }
              } catch (error) {
                console.warn('Failed to get directory path:', error);
              }
            }
          }
        }
      }
    }

    return { directoryPaths, directoryFiles };
  }

  async send(
    source: ChatboxSendSource,
    overrideContent?: UserMessageBlock[],
    overrideAttachedImages?: AttachedImage[],
  ) {
    // Prevent multiple simultaneous sends
    if (this.isSending) return;


    if (this.isTextTooLong && !overrideContent) {
      toastController.warn(
        DND_MESSAGES.textTooLong(this.contentText.length, DND_LIMITS.MAX_TEXT_TOKENS),
      );
      return;
    }

    if (!this.sendable && !overrideContent) return;

    this.isSending = true;

    let restoreOnFailure = false;
    let snapshotBlocks: UserMessageBlock[] | null = null;
    let snapshotImages: AttachedImage[] | null = null;
    try {
      const sendSnapshot = this.getSendSnapshot?.();
      const turnMetadata = sendSnapshot?.metadata;
      const chatData = await this.getChatData(overrideContent);
      const displayMessage = chatData.message;
      if (overrideAttachedImages) {
        chatData.attachedImages = overrideAttachedImages;
      }

      const baseMessage = await this.addCustomCommandContent(chatData.message.content);

      const userMessage: UserMessageBody = {
        ...chatData.message,
        content: baseMessage,
        ...(sendSnapshot?.replyTo && !chatData.message.reply_to
          ? { reply_to: sendSnapshot.replyTo }
          : {}),
      };

      // Run pre-send policy hook BEFORE clearing the composer so a 'blocked'
      // decision leaves the user's draft intact.
      if (!overrideContent) {
        const beforeSendDecision = await this.options.onBeforeSend?.(
          {
            message: userMessage,
            attachedImages: chatData.attachedImages,
            planRules: chatData.planRules,
            metadata: turnMetadata,
          },
          source,
        );
        if (beforeSendDecision === 'blocked') {
          this.isSending = false;
          return;
        }
      }

      // Snapshot + synchronously clear the composer before any further await.
      // This guarantees the input is visually empty the moment the user clicks
      // Send and avoids a race where reactions, cacheKey switches, or remote
      // session sendMessage resolution windows could leave the prior text
      // behind. On failure we restore what was captured.
      snapshotBlocks = overrideContent ? null : this.editorController.getUserMessageContent();
      snapshotImages = overrideContent
        ? null
        : this.editorController.imageAttachmentController.getAttachedImages();
      if (!overrideContent) {
        this.chatboxData.clearCache();
        topicStore.clearQuotedMessage();
        this.editor.commands.clearContent();
        this.editorController.imageAttachmentController.clearImages();
      }

      // Optimistic enqueue BEFORE any further await. This makes the pending
      // bubble appear in the same frame the user presses Enter and also
      // synchronously suppresses the previous turn's NextActions panel. All
      // remaining work (image encoding, real IPC send) happens in the
      // background.
      const timestamp = Date.now();
      let nonce: string | undefined;
      if (this.options.enqueueOptimistic) {
        // Include attached images as img paragraphs in the optimistic message
        // so the pending bubble renders them immediately.
        const imageContent: UserMessageBlock[] =
          chatData.attachedImages.length > 0
            ? [
                {
                  type: 'paragraph' as const,
                  content: chatData.attachedImages.map(img => ({
                    type: 'img' as const,
                    path: img.file ? URL.createObjectURL(img.file) : (img.urlPath ?? ''),
                    alt: img.name,
                    mimeType: img.type,
                    size: img.size,
                  })),
                },
              ]
            : [];
        const optimisticMessage: UserMessageBody = {
          ...displayMessage,
          content: [...displayMessage.content, ...imageContent],
        };
        nonce = this.options.enqueueOptimistic(optimisticMessage, timestamp);
      }

      const success = await this.options.onSend(
        {
          message: userMessage,
          attachedImages: chatData.attachedImages,
          planRules: chatData.planRules,
          nonce,
          timestamp,
          metadata: turnMetadata,
          sendSnapshot: sendSnapshot
            ? {
                ...sendSnapshot,
                metadata: turnMetadata,
              }
            : sendSnapshot,
        },
        source,
      );
      if (!success) {
        restoreOnFailure = !overrideContent;
        this.isSending = false;
        return;
      }
    } catch (error) {
      restoreOnFailure = !overrideContent;
      throw error;
    } finally {
      // Always reset the sending flag
      this.isSending = false;
      if (restoreOnFailure && snapshotBlocks) {
        this.editorController.setUserMessage(snapshotBlocks);
        if (snapshotImages?.length) {
          this.editorController.imageAttachmentController.setImages(snapshotImages);
        }
      }
    }

    if (!overrideContent && snapshotBlocks) {
      promptHistory.push(snapshotBlocks);
    }
  }

  sendCaptured = async (data: ChatboxSendData, source: ChatboxSendSource) => {
    if (this.isSending) return;


    this.isSending = true;
    this.chatboxData.clearCache();
    topicStore.clearQuotedMessage();
    this.editor.commands.clearContent();
    this.editorController.imageAttachmentController.clearImages();

    const timestamp = Date.now();
    let nonce: string | undefined;
    if (this.options.enqueueOptimistic) {
      const imageContent: UserMessageBlock[] =
        data.attachedImages.length > 0
          ? [
              {
                type: 'paragraph',
                content: data.attachedImages.map(img => ({
                  type: 'img' as const,
                  path: img.file ? URL.createObjectURL(img.file) : (img.urlPath ?? ''),
                  alt: img.name,
                  mimeType: img.type,
                  size: img.size,
                })),
              },
            ]
          : [];
      nonce = this.options.enqueueOptimistic(
        {
          ...data.message,
          content: [...data.message.content, ...imageContent],
        },
        timestamp,
      );
    }

    let restoreOnFailure = false;
    try {
      const success = await this.options.onSend(
        {
          ...data,
          nonce,
          timestamp,
        },
        source,
      );
      if (!success) {
        restoreOnFailure = true;
      }
    } catch (error) {
      restoreOnFailure = true;
      throw error;
    } finally {
      this.isSending = false;
      if (restoreOnFailure) {
        this.editorController.setUserMessage(data.message.content);
        if (data.attachedImages.length > 0) {
          this.editorController.imageAttachmentController.setImages(data.attachedImages);
        }
      }
    }

    if (!restoreOnFailure) {
      promptHistory.push(data.message.content);
    }
  };

  async getChatData(overrideContent?: UserMessageBlock[]): Promise<ChatboxSendData> {
    const messageContent = overrideContent ?? this.editorController.getUserMessageContent();
    const selection = this.chatboxData.executionSelection;
    const planRules = this.chatboxData.planMode
      ? toJS(this.chatboxData.selectedPlanRules)
      : undefined;

    // Goal mode is disabled from the unlocked chatbox path, so stale longrun
    // state is normalized before sending. Desktop managed sessions can still
    // keep their explicit mode lock.
    const rawMode = this.modeLocked ? 'longrun' : this.chatboxData.mode;
    const effectiveMode = this.modeLocked ? rawMode : normalizeLongRunModeForRuntime(rawMode);

    const base = {
      content: messageContent,
      mode: effectiveMode,
      agentModel: this.chatboxData.agentModel,
      cliOptions: this.chatboxData.cliOptions,
      planModel: this.chatboxData.planModel,
      reviewModel: this.chatboxData.reviewModel,
      ...this.chatboxData.modelRequestFields,
      // Compatibility placeholder when mode is manager. Manager think level is ignored
      // by callers and normalized at the backend send boundary.
      thinkLevel: this.chatboxData.thinkLevel,
      planRules,
    };

    const message: UserMessageBody =
      selection.type === 'preset'
        ? {
            ...base,
            presetId: selection.id,
            multiModelEnabled: base.planModel.split(',').filter(Boolean).length > 1,
          }
        : base;

    const quotedMsg = topicStore.quotedMessage;
    if (quotedMsg) {
      message.reply_to = {
        message_id: quotedMsg.messageId,
        author: quotedMsg.author,
        text: quotedMsg.text,
      };
    }

    return {
      message,
      attachedImages: this.editorController.imageAttachmentController.getAttachedImages(),
      planRules,
    };
  }

  private addCustomCommandContent = async (blocks: UserMessageBlock[]) => {
    if (!blocks.some(block => block.type === 'paragraph' &&
      block.content.some(item => item.type === 'command'))) return blocks;

    const result = await ipcService.slashCommands.loadCustomCommands({
      cliAgent: this.chatboxData.agentModel,
      projectId: this.projectId,
      projectPath: this.projectPath || undefined,
      managerMode: this.managerMode,
    });
    const commands = result.commands;
    return blocks.map(block => {
      if (block.type !== 'paragraph') return block;
      const content = block.content.map(content => {
        if (content.type === 'command') {
          const matchedCommand = commands.find(command => command.title === content.command);
          return {
            ...content,
            content:
              content.command === 'schedule'
                ? content.content || ''
                : matchedCommand?.content || '',
          };
        }
        return content;
      });
      return { ...block, content };
    });
  };

  private updateContentText = () => {
    this.contentText = this.editor.getText() || '';
    let hasCommand = false;
    this.editor.state.doc.descendants(node => {
      if (node.type.name === 'command') {
        hasCommand = true;
        return false;
      }
      return true;
    });
    this.hasCommand = hasCommand;
  };

  /**
   * 回滚使用，仅 restore 消息状态
   */
  async restoreUserMessage(message: UserMessageBody, images?: AttachedImage[]) {
    const displayMessage = message;
    // Honor session-level mode lock: never overwrite the lock with the
    // historical mode of a restored message (e.g. editing a queued
    // 'normal' message inside a Goal mode managed session).
    if (message.mode && !this.modeLocked) {
      this.chatboxData.setMode(message.mode);
    }

    // Try to restore preset selection if message has presetId and preset still exists
    if (isPresetThinkLevel(message)) {
      const preset = appController.presetModel.findPreset(message.presetId);
      if (preset) {
        this.restorePresetSelection(message, preset);
        if (images) {
          this.editorController.setUserMessage(displayMessage.content);
          this.editorController.imageAttachmentController.clearImages();
          this.editorController.imageAttachmentController.setImages(images);
        } else {
          await this.editorController.restoreFromUserMessage(displayMessage, this.projectId);
        }
        return;
      }
      // Preset was deleted, fall through to single model fallback
    }

    // Fallback: restore as single model selection
    if (message.agentModel) {
      this.chatboxData.setAgentModel(message.agentModel);
    }
    const model = appController.agentModels?.find(m => m.key === message.agentModel);
    const normalizedThinkLevel = findClosestThinkLevel(model, message.thinkLevel ?? 0);
    this.chatboxData.setThinkLevel(normalizedThinkLevel);
    if (images) {
      this.editorController.setUserMessage(displayMessage.content);
      this.editorController.imageAttachmentController.clearImages();
      this.editorController.imageAttachmentController.setImages(images);
    } else {
      await this.editorController.restoreFromUserMessage(displayMessage, this.projectId);
    }
  }

  private restorePresetSelection(
    message: UserMessageBody & { presetId: string },
    preset: ModelPreset,
  ) {
    const agentModel = appController.agentModels?.find(m => m.key === preset.agentModel);
    const primaryPlanModelKey = preset.planModel?.split(',')[0];
    const planModel = appController.agentModels?.find(m => m.key === primaryPlanModelKey);

    const currentThinkLevel = this.chatboxData.selection.thinkLevel;
    const currentPlanThinkLevel =
      this.chatboxData.selection.type === 'preset'
        ? this.chatboxData.selection.planThinkLevel
        : currentThinkLevel;

    const isPlanMode = message.mode === 'plan';
    const messageThinkLevel = message.thinkLevel ?? 0;
    this.chatboxData.setSelection({
      type: 'preset',
      id: message.presetId,
      thinkLevel: isPlanMode
        ? findClosestThinkLevel(agentModel, currentThinkLevel)
        : findClosestThinkLevel(agentModel, messageThinkLevel),
      planThinkLevel: isPlanMode
        ? findClosestThinkLevel(planModel, messageThinkLevel)
        : findClosestThinkLevel(planModel, currentPlanThinkLevel),
    });
  }

  setProjectPath = (path: string) => {
    this.projectPath = path;
  };

  setProjectName = (name: string) => {
    this.projectName = name;
  };

  setWorkingDir = (path: string) => {
    this.workingDir = path;
  };

  setManagerSessionId = (managerSessionId: string | undefined) => {
    this.managerSessionId = managerSessionId;
  };

  setProjectId = (id: number | undefined) => {
    this.projectId = id;
  };

  setSessionScopeKey = (key: string) => {
    if (this.sessionScopeKey !== key) {
      this.sessionScopeKey = key;
    }
  };

  setProjectSource = (source: ProjectSourceKind) => {
    this.projectSource = source;
  };

  setProjectTransport = (
    transport: Pick<
      ModelTransport,
      'file' | 'client' | 'skills' | 'integration'
    > | undefined,
  ) => {
    this.projectTransport = transport ?? ipcService;
  };

  setProjectEventSource = (eventSource: ModelEventSource | undefined) => {
    this.projectEventSource = eventSource ?? localModelEventSource;
  };

  setRuntimeMentionPagesDisabled = (disabled: boolean) => {
    this.runtimeMentionPagesDisabled = disabled;
  };

  setLocalDirectoryDropEnabled = (enabled: boolean) => {
    this.localDirectoryDropEnabled = enabled;
  };

  get shouldUploadPickedFiles(): boolean {
    return false;
  }

  getPlaceholder(): string {
    const customPlaceholder = this.options.getPlaceholder?.();
    if (customPlaceholder) return customPlaceholder;
    const enterKey = formatShortcut('enter');
    return t`Use / for commands, @ to search files (${enterKey} to send)`;
  }

  focus() {
    this.editor.commands.focus();
  }

  listen() {
    this.editor.on('update', () => {
      const hadVisibleContent = this.contentText.trim().length > 0;
      this.updateContentText();
      let hasDisplayLabel = false;
      this.editor.state.doc.descendants(node => {
        if (node.type.name === 'displayLabel') {
          hasDisplayLabel = true;
          return false;
        }
        return true;
      });
      // Inline nodes append a spacer, so deleting only the node can leave the
      // editor visually empty but structurally non-empty and hide its placeholder.
      if (
        hadVisibleContent &&
        this.contentText.trim().length === 0 &&
        !this.editor.isEmpty &&
        !hasDisplayLabel
      ) {
        this.editor.commands.clearContent();
      }
    });
  }

  private async navigateHistoryPrev() {
    await promptHistory.ensureLoaded();
    const length = promptHistory.getLength();
    if (length === 0) return;
    if (this.historyCursor < length - 1) {
      this.historyCursor++;
      const prev = promptHistory.getAt(this.historyCursor);
      if (prev) {
        this.editorController.setUserMessage(prev);
      }
    }
  }

  private async navigateHistoryNext() {
    await promptHistory.ensureLoaded();
    if (this.historyCursor > 0) {
      this.historyCursor--;
      const next = promptHistory.getAt(this.historyCursor);
      if (next) {
        this.editorController.setUserMessage(next);
      }
    } else if (this.historyCursor === 0) {
      this.historyCursor = -1;
      this.editorController.setUserMessage([]);
    }
  }

  /**
   * Set text content in the editor (for suggestion clicks)
   */
  setText = (text: string) => {
    this.editor.commands.clearContent();

    // 检查是否是 /init 命令
    if (text === '/init') {
      // 使用 setUserMessage 设置命令节点
      this.editorController.setUserMessage([
        {
          type: 'paragraph',
          content: [
            { type: 'command', command: 'init' },
            { type: 'text', text: ' ' },
          ],
        },
      ]);
    } else {
      // 普通文本直接插入
      this.editor.commands.insertContent(text);
    }

    this.focus();
  };

  setMessage = (message: UserMessageBody) => {
    this.chatboxData.setThinkLevel(message.thinkLevel);
    if (message.mode && !this.modeLocked) {
      this.chatboxData.setMode(message.mode);
    }
    if (message.agentModel) {
      this.chatboxData.setAgentModel(message.agentModel);
    }
    this.editorController.setUserMessage(message.content);
    this.focus();
  };

  clearContent = () => {
    this.chatboxData.clearCache();
    topicStore.clearQuotedMessage();
    this.editor.commands.clearContent();
    this.editorController.imageAttachmentController.clearImages();
    this.focus();
  };
}
