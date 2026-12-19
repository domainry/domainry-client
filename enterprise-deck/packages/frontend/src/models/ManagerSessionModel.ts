import { appViewModel } from '@/components/AppViewModel';
import { ChatboxData } from '@/components/Chatbox/ChatboxData';
import { parseAllTaskCreates } from '@/components/ChatMessage/components/cards/TaskGroupCard/parseManagerCommand';
import { isNotificationMessage } from '@/components/ChatMessage/components/cards/TaskGroupCard/parseNotification';
import { extractNotificationImagePaths } from '@/components/ChatMessage/components/cards/TaskGroupCard/parseTaskSummary';
import { classifyManagerFailure, logManagerFailure } from '@/components/HomePage/logHome';
import {
  MANAGER_BASE_MODEL_KEY,
  normalizeManagerModelsConfig,
} from '@/components/HomePage/managerModelOptions';
import {
  logManagerStartupStage,
  measureManagerStartupStage,
} from '@/components/HomePage/managerStartupTelemetry';
import { getGlobalWorkbenchModel } from '@/components/Workbench/WorkbenchModel';
import {
  type GatewayChannelInfo,
  getGatewayConversationAccountId,
  getGatewayConversationId,
  parseGatewayHeader,
} from '@/utils/parseGatewayHeader';
import { t } from '@lingui/core/macro';
import type { AttachedImage } from '@verdent/app-shared-ui';
import type { AgentModel, AppConfig } from '@verdent/main/types';
import type {
  ChannelSessionType,
  ChatTurnData,
  ConversationMessageMetadata,
  GatewayConversationBinding,
  TurnBoundaryId,
  UserMessageBlock,
  UserMessageBody,
} from '@verdent/shared';
import { messageSerializer } from '@verdent/shared/functions';
import debug from 'debug';
import { makeAutoObservable, observable, reaction, runInAction } from 'mobx';
import { ipcService } from '../services/IPCService';
import { logger } from '../utils/logger';
import { normalizeGatewayChannelConversationId } from './gatewayChannelConversationId';
import { isGatewayChannelUnread } from './gatewayChannelUnread';
import type { GatewayModel } from './GatewayModel';
import {
  ManagerFeedLocateCoordinator,
  type ManagerFeedLocateCoordinatorHost,
  type ManagerFeedLocateFailureReason,
  type ManagerFeedLocateTransaction,
  type ManagerFeedLocateTransactionInput,
  type ViewSliceFetchOptions,
  type ViewSliceFetchResult,
} from './ManagerFeedLocateCoordinator';
import {
  applyViewHistorySnapshot,
  createViewSliceBoundary,
  type ViewHistoryState,
} from './managerHistoryWindowUtils';
import type { ManagerTask } from './managerTaskUtils';
import {
  getTurnChannelId,
  mergeSnapshotWithLive,
  mergeSorted,
  projectLiveTailTurns,
} from './managerViewUtils';
import { ProjectModel } from './ProjectModel';
import type { ProjectRef, ProjectSourceKind, SessionRef } from './projectSource';
import type { SessionModel } from './SessionModel';
import { getTurnVisiblePreview } from './sessionVisiblePreview';
import { type ManagerChatTab, type QuotedMessage, topicStore } from './TopicStore';
import { projectVisibleWindow, type VisibleTurnWindow } from './visibleTurnWindow';
import type { WorkspaceModel } from './WorkspaceModel';

export { planCurrentViewSliceFetch } from './ManagerFeedLocateCoordinator';
export type {
  ManagerFeedLocateFailureReason,
  ManagerFeedLocateHistoryStrategy,
  ManagerFeedLocateSurface,
  ManagerFeedLocateSurfaceHint,
  ManagerFeedLocateTransaction,
  ManagerFeedLocateTransactionHighlight,
  ManagerFeedLocateTransactionInput,
  ManagerFeedLocateTransactionPhase,
  ManagerFeedLocateTransactionSearchMatch,
  ViewSliceFetchOptions,
  ViewSliceFetchResult,
} from './ManagerFeedLocateCoordinator';

const log = debug('verdent:manager-session');
const RUNNING_GATEWAY_BINDING_STARTED_GRACE_MS = 10_000;
const RUNNING_GATEWAY_BINDING_WINDOW_MS = 120_000;
const RUNNING_GATEWAY_TRANSIENT_ATTRIBUTION_MS = 120_000;

type GatewayChannelReadStateSnapshot = {
  channels?: readonly {
    channelId: string;
    readMessageId: number;
  }[];
};

export type ManagerStatus = 'offline' | 'connecting' | 'online';

export interface TaskBatch {
  tasks: ManagerTask[];
  startIndex: number;
  anchorUserMessageId: TurnBoundaryId | null;
}

interface TaskBatchSegment {
  startIndex: number;
  endIndex: number;
}

export interface ManagerSidebarSessionItem {
  session: SessionModel;
  activityTimestamp: number;
}

export interface ManagerSidebarManagerSessionItem extends ManagerSidebarSessionItem {
  kind: 'manager-session';
}

export interface ManagerSidebarIMSessionItem extends ManagerSidebarSessionItem {
  kind: 'imchannel-session';
  channel: GatewayChannelInfo;
}

export type ManagerSidebarCombinedItem =
  | ManagerSidebarManagerSessionItem
  | ManagerSidebarIMSessionItem;

interface EnsureManagerReadyOptions {
  createIfMissing?: boolean;
}

interface ChannelSummaryData {
  channelId: string;
  messageCount: number;
  lastTimestampMs: number;
  lastMessageId?: number;
  metadata: ConversationMessageMetadata | null;
  userMessageBody: UserMessageBody | null;
}

interface ProjectCollection {
  projects: ProjectModel[];

  managerProject?: ProjectModel | null;
  gateway?: GatewayModel;
  settings?: AppConfig;
  agentModels?: AgentModel[];
  user?: {
    canUseByok: boolean;
  };
}

export class ManagerEmbeddedSessionPaneModel {
  visible = false;
  selectedSessionRef: SessionRef | null = null;
  hideTopBar = false;
  private pendingLoadRafId: number | null = null;

  private disposeSessionReadyReaction: (() => void) | null = null;

  constructor(
    private readonly projectCollection: ProjectCollection,
    private readonly startFeedLocateTransaction: (
      input: Omit<ManagerFeedLocateTransactionInput, 'key'>,
    ) => ManagerFeedLocateTransaction,
  ) {
    makeAutoObservable(this, {
      // @ts-expect-error mobx private access is not supported
      pendingLoadRafId: false,
      disposeSessionReadyReaction: false,
    });

    this.disposeSessionReadyReaction = reaction(
      () => this.resolvedSession,
      (session, prevSession) => {
        if (session && !prevSession && this.selectedSessionId) {
          log(
            'resolvedSession became available after openSession, triggering loadHistory for %s',
            this.selectedSessionId,
          );
          this.cancelPendingLoad();
          this.pendingLoadRafId = requestAnimationFrame(() => {
            this.pendingLoadRafId = null;
            void session.loadHistory();
            void session.messageQueue.load();
          });
          session.resumeStream();
          void session.markAsRead({ manual: true });

          const workbench = getGlobalWorkbenchModel();
          if (workbench && this.selectedSessionRef) {
            const workspaceId = this.resolvedWorkspace?.id;
            const context = {
              projectId: this.selectedSessionRef.projectId,
              projectSource: this.selectedSessionRef.source,
              workspaceId,
            };
            workbench.updateDetailContext('extension-editor', context);
            workbench.updateDetailContext('extension-terminal', context);
          }
        }
      },
    );
  }

  dispose(): void {
    this.disposeSessionReadyReaction?.();
    this.disposeSessionReadyReaction = null;
    this.cancelPendingLoad();
  }

  get selectedProjectId(): number | null {
    return this.selectedSessionRef?.projectId ?? null;
  }

  get selectedProjectSource(): ProjectSourceKind {
    return this.selectedSessionRef?.source ?? 'local';
  }

  get selectedSessionId(): string | null {
    return this.selectedSessionRef?.sessionId || null;
  }

  get resolvedProject(): ProjectModel | undefined {
    const ref = this.selectedProjectRef;
    if (!ref) return undefined;
    return this.findProjectByRef(ref);
  }

  get resolvedWorkspace(): WorkspaceModel | undefined {
    const project = this.resolvedProject;
    if (!project || !this.selectedSessionId) return undefined;
    return project.workspaces.find(workspace =>
      workspace.findSessionById(this.selectedSessionId ?? undefined),
    );
  }

  get resolvedSession(): SessionModel | undefined {
    return this.resolvedWorkspace?.findSessionById(this.selectedSessionRef?.sessionId);
  }

  openTask(task: ManagerTask): void {
    if (!task.taskId || task.taskId.startsWith('pending-')) return;

    let project = this.resolveProject(task);

    // Fallback: resolveProject relies on projectId/projectPath/projectName which
    // may all be empty for pyagent-pushed tasks. In that case, look up the
    // session directly by taskId across all projects to avoid leaving
    // selectedProjectId pointing at a stale project.
    if (!project) {
      for (const p of this.projectsForSource(task.projectSource)) {
        if (p.findSessionById(task.taskId)) {
          project = p;
          break;
        }
      }
    }

    if (!project) return;

    this.openSessionRef({
      source: project.sourceKind,
      projectId: project.id,
      sessionId: task.taskId,
    });
  }

  openSessionRef(
    ref: SessionRef,
    options?: {
      hideTopBar?: boolean;
      locateMessageId?: number;
    },
  ): void {
    // Invalidate any captured reply-panel restore target that points at a
    // different task; prevents stale "back to reply thread" after switching
    // tasks via artifacts / task card / chat tabs / etc.
    topicStore.validateReplyPanelRestoreForSession(ref.sessionId);

    const previousSession = this.resolvedSession;
    if (previousSession?.id !== ref.sessionId) {
      previousSession?.pauseStream();
    }

    const prevProjectRef = this.selectedProjectRef;
    this.selectedSessionRef = { ...ref };
    this.visible = true;
    this.hideTopBar = options?.hideTopBar ?? false;
    if (options?.locateMessageId !== undefined) {
      this.startFeedLocateTransaction({
        surface: 'embedded',
        sessionId: ref.sessionId,
        channelId: null,
        targetMessageId: options.locateMessageId,
        historyStrategy: 'around-message',
      });
    }

    // 切换嵌入会话所属项目时，触发对应项目的 LSP 初始化
    if (
      (!prevProjectRef ||
        ref.projectId !== prevProjectRef.projectId ||
        ref.source !== prevProjectRef.source)
    ) {
      ipcService.projects.onProjectOpened(ref.projectId).catch(() => {});
    }

    const nextSession = this.resolvedSession;
    if (!nextSession) return;

    // Sync the Workbench detail context so LeftPane file-explorer switches to the task's project
    const workbench = getGlobalWorkbenchModel();
    if (workbench) {
      const workspaceId = this.resolvedWorkspace?.id;
      const context = {
        projectId: ref.projectId,
        projectSource: ref.source,
        workspaceId,
      };
      workbench.updateDetailContext('extension-editor', context);
      workbench.updateDetailContext('extension-terminal', context);
    }

    nextSession.resumeStream();
    void nextSession.markAsRead({ manual: true });
    this.cancelPendingLoad();
    this.pendingLoadRafId = requestAnimationFrame(() => {
      this.pendingLoadRafId = null;
      void nextSession.loadHistory();
      void nextSession.messageQueue.load();
    });
  }

  private cancelPendingLoad(): void {
    if (this.pendingLoadRafId !== null) {
      cancelAnimationFrame(this.pendingLoadRafId);
      this.pendingLoadRafId = null;
    }
  }

  close(): void {
    this.cancelPendingLoad();
    this.resolvedSession?.pauseStream();
    this.visible = false;
    this.selectedSessionRef = null;
    this.hideTopBar = false;
  }

  private resolveProject(task: ManagerTask): ProjectModel | undefined {
    if (task.projectId !== undefined) {
      const byId = task.projectSource
        ? this.findProjectByRef({ source: task.projectSource, projectId: task.projectId })
        : this.projectsForSource().find(project => project.id === task.projectId);
      if (byId) return byId;
    }

    if (task.projectPath) {
      const byPath = this.projectsForSource(task.projectSource).find(
        project => project.path === task.projectPath,
      );
      if (byPath) return byPath;
    }

    if (task.projectName) {
      return this.projectsForSource(task.projectSource).find(
        project => project.name === task.projectName,
      );
    }

    return undefined;
  }

  private findProjectByRef(ref: ProjectRef): ProjectModel | undefined {
    const project = this.projectsForSource(ref.source).find(project => project.id === ref.projectId);
    if (project) return project;
    const managerProject = this.projectCollection.managerProject;
    return managerProject?.sourceKind === ref.source && managerProject.id === ref.projectId
      ? managerProject
      : undefined;
  }

  private get selectedProjectRef(): ProjectRef | null {
    return this.selectedSessionRef
      ? {
          source: this.selectedSessionRef.source,
          projectId: this.selectedSessionRef.projectId,
        }
      : null;
  }

  private projectsForSource(source?: ProjectSourceKind): ProjectModel[] {
    const projects = [
      ...this.projectCollection.projects,

    ];
    return source ? projects.filter(project => project.sourceKind === source) : projects;
  }
}

const MANAGER_CHATBOX_SYNC_KEY = 'manager-chatbox';

interface ManagerSessionOpenState {
  embedded: {
    projectId: number;
    projectSource: ProjectSourceKind;
    sessionId: string;
    hideTopBar: boolean;
  } | null;
  channelId: string | null;
  taskPanelOpen: boolean;
  /** 选中的会话 tab（chat / artifacts / topic / task）。 */
  activeTab: ManagerChatTab;
  /** 打开的话题回复面板（reply thread）。 */
  replyPanelMessage: QuotedMessage | null;
  replyPanelFocusKey: string | null;
}

export class ManagerSessionModel {
  project: ProjectModel | null = null;
  status: ManagerStatus = 'offline';
  defaultChatboxData = new ChatboxData();
  chatboxDataBySession = new Map<string, ChatboxData>();
  chatboxData: ChatboxData = this.defaultChatboxData;
  embeddedSessionPane: ManagerEmbeddedSessionPaneModel;
  composerHasText = false;
  selectedGatewayChannelId: string | null = null;
  channelHistoryMap = observable.map<string, ViewHistoryState>();
  mainHistoryState: ViewHistoryState = {
    turns: [],
    hasMore: false,
    hasMoreAfter: false,
    isLoading: false,
    hasLoaded: false,
    totalTurnCount: 0,
    loadedStartIndex: 0,
  };
  mainHistorySessionId: string | null = null;
  dbChannelSummariesBySession = observable.map<string, ChannelSummaryData[]>();
  mainReadMessageId: TurnBoundaryId | undefined = undefined;
  channelReadMessageIds = observable.map<string, number>();
  /**
   * Tracks manager sessions that the user has manually marked as unread
   * via the right-click context menu. Kept separate from session.unread
   * to avoid cross-contamination with gateway channel unread state on the
   * shared gateway source session.
   */
  manualUnreadSessionIds = observable.set<string>();
  /** init 完成后写入；启动时自动打开的 session id */
  initialActiveSessionId: string | null = null;
  private channelReadBaselinesInitializedSessions = new Set<string>();
  feedLocateTransaction: ManagerFeedLocateTransaction | null = null;
  private readonly feedLocateCoordinator: ManagerFeedLocateCoordinator;
  private initialized = false;
  private mainHistoryLoadGeneration = 0;
  private channelHistoryEpoch = 0;
  private channelSummariesLoadGeneration = new Map<string, number>();
  private switchSessionGeneration = 0;
  private feedLocateTransactionKey = 0;
  private disposeFeedLocateTransactionReaction: (() => void) | null = null;
  private pendingCurrentViewFetchAbort: AbortController | null = null;
  private lastRunningBindingAttributionLogKey: string | null = null;
  private runningGatewayChannelBySessionId = observable.map<
    string,
    { channelId: string; expiresAt: number; source: string }
  >();
  private runningGatewayAttributionTimers = new Map<string, ReturnType<typeof setTimeout>>();
  /**
   * Pending request to open the Manager Configure modal for a specific
   * session on a specific tab. Set by external triggers (e.g., the toolbar
   * Plugins button in Chatbox, which cannot import Workbench internals due
   * to the Desktop Workbench import boundary). Consumed by ManagerSection,
   * which owns the ManagerConfigureModal instances.
   */
  pendingConfigureRequest: {
    sessionId: string;
    initialTab: string;
    initialView?: 'installed' | 'recommended';
  } | null = null;
  /** 记忆每个 manager session 的「打开状态」（右侧 Task 面板 + 选中话题/频道）。
   * 仅本次运行期间有效（内存，不持久化、不可观察）。
   */
  openStateBySession = new Map<string, ManagerSessionOpenState>();
  /**
   * 按面板种类（task / topic / embedded / default）记忆右侧面板的分栏宽度
   * （Allotment sizes），用于在 project ↔ manager 切换导致面板重挂后恢复宽度。
   * 不同种类各自记忆，互不覆盖。仅本次运行期间有效（内存，不持久化、不可观察）。
   */
  rightPanelSizesByKind = new Map<string, number[]>();
  /**
   * 记忆话题回复面板是否处于「放大」状态，用于面板重挂后恢复。
   * Manager Task 面板不支持放大。
   */
  topicPanelEnlargedByKind = new Map<string, boolean>();

  get workspace(): WorkspaceModel | undefined {
    return this.project?.baseWorkspace;
  }

  get gateway(): GatewayModel | undefined {
    return (this.projectCollection as ProjectCollection & { gateway?: GatewayModel }).gateway;
  }

  get session(): SessionModel | undefined {
    return this.workspace?.activeSession;
  }

  /**
   * Ask the Workbench to open the Manager Configure modal for a specific
   * session with an initial tab. Called from surfaces outside Workbench
   * (e.g., Chatbox toolbar) that cannot mount the modal directly.
   */
  requestConfigure(
    sessionId: string,
    initialTab = 'identity',
    initialView?: 'installed' | 'recommended',
  ): void {
    this.pendingConfigureRequest = { sessionId, initialTab, initialView };
  }

  /** Clear the pending configure request after Workbench has consumed it. */
  clearConfigureRequest(): void {
    this.pendingConfigureRequest = null;
  }

  /** 当前激活的 session 是否为独立 channel session */
  get isChannelSession(): boolean {
    return !!this.session?.gatewayChannelId;
  }

  /** 所有未归档的非 channel manager session，按近期排序 */
  get managerSessions(): SessionModel[] {
    return this.workspace?.managerSessions ?? [];
  }

  get gatewayChannelBySessionIdMap(): Map<string, GatewayChannelInfo> {
    return new Map(
      this.gatewayChannels
        .filter(
          (channel): channel is GatewayChannelInfo & { sessionId: string } => !!channel.sessionId,
        )
        .map(channel => [channel.sessionId, channel]),
    );
  }

  get managerSidebarSessions(): ManagerSidebarManagerSessionItem[] {
    const workspace = this.workspace;
    if (!workspace) return [];
    return this.managerSessions.map(session => ({
      kind: 'manager-session' as const,
      session,
      activityTimestamp: this.getManagerSessionActivityTimestamp(session),
    }));
  }

  get imChannelSidebarSessions(): ManagerSidebarIMSessionItem[] {
    return [];
  }

  get sidebarSessionItems(): ManagerSidebarCombinedItem[] {
    return [...this.managerSidebarSessions, ...this.imChannelSidebarSessions].sort(
      compareSidebarSessionItems,
    );
  }

  get sidebarManagerSessionCount(): number {
    return this.managerSidebarSessions.length;
  }

  get placeholderGatewayChannels(): GatewayChannelInfo[] {
    return this.gatewayChannels;

  }

  get projectId(): number | undefined {
    return this.project?.id;
  }

  /**
   * 派生 channel 列表：以 active conversation binding 为入口，live turns 只覆盖运行态展示。
   */
  get gatewayChannels(): GatewayChannelInfo[] {
    type ChannelMapValue = {
      channelId?: string;
      bindingId?: string;
      sessionId?: string;
      channelType: string;
      accountId?: string;
      conversationId: string;
      isCanonicalSession?: boolean;
      handle?: GatewayChannelInfo['handle'];
      sender: string;
      target: string;
      lastMsg: string;
      lastMsgIsFromAgent: boolean;
      count: number;
      ts?: number;
      lastMsgId?: number;
      needsPairing?: boolean;
      isPlaceholder?: boolean;
      isLoading?: boolean;
      unread?: boolean;
      mergeByConversationId?: boolean;
    };
    const channelMap = new Map<string, ChannelMapValue>();
    const putChannel = (channelId: string, value: ChannelMapValue) => {
      const existing = channelMap.get(channelId);
      const existingTs = existing?.ts ?? 0;
      const incomingTs = value.ts ?? 0;

      // If a different key already holds the same conversationId (e.g. legacy
      // channel_chat_id used target.id while the current format uses sender.id
      // for bot_dm), merge them: remove the stale key and let the canonical
      // entry take over under the current channelId.
      if (!existing && value.conversationId && value.mergeByConversationId !== false) {
        const normalizedIncoming = normalizeGatewayChannelConversationId(value.conversationId);
        for (const [existingKey, existingEntry] of channelMap) {
          if (
            existingKey !== channelId &&
            existingEntry.mergeByConversationId !== false &&
            existingEntry.conversationId &&
            normalizeGatewayChannelConversationId(existingEntry.conversationId) ===
              normalizedIncoming
          ) {
            // Merge: keep the richer / more-recent entry under the new key.
            const existingEntryTs = existingEntry.ts ?? 0;
            const merged =
              incomingTs >= existingEntryTs
                ? { ...existingEntry, ...value }
                : { ...value, ...existingEntry };
            channelMap.delete(existingKey);
            channelMap.set(channelId, merged);
            return;
          }
        }
      }

      if (!existing || value.isLoading || existing.count <= 0 || incomingTs >= existingTs) {
        channelMap.set(channelId, value);
      }
    };

    // 预先按 conversationId / channelId 索引 gateway runtime 的配对会话标题，
    // 用于 channel session 没有 chatTurns（未加载历史 / 新会话）时仍能展示真实名称。
    const pairedTitleByConversationId = new Map<string, string>();
    const pairedTitleByChannelId = new Map<string, string>();
    const runtimeDisplayNameByChannelAccount = new Map<string, string>();
    const getRuntimeDisplayNameKey = (channelType: string, accountId: string) =>
      `${channelType}:${accountId || 'default'}`;
    const pairedConversationIds = new Set<string>();
    for (const runtimeState of this.gateway?.channels ?? []) {
      const runtimeDisplayName = runtimeState.botName?.trim() || runtimeState.displayName?.trim();
      if (runtimeDisplayName) {
        runtimeDisplayNameByChannelAccount.set(
          getRuntimeDisplayNameKey(runtimeState.type, runtimeState.accountId?.trim() || 'default'),
          runtimeDisplayName,
        );
      }
      for (const pairedConversation of runtimeState.pairedConversations ?? []) {
        pairedConversationIds.add(
          normalizeGatewayChannelConversationId(pairedConversation.conversationId),
        );
        if (pairedConversation.channelId) {
          pairedConversationIds.add(pairedConversation.channelId);
        }
        if (pairedConversation.title) {
          pairedTitleByConversationId.set(
            pairedConversation.conversationId,
            pairedConversation.title,
          );
          pairedTitleByChannelId.set(pairedConversation.channelId, pairedConversation.title);
        }
      }
    }
    const activeBindings = this.gateway?.bindingsConfig.conversationBindings.filter(
      binding => binding.status === 'active',
    );
    const activeBindingByConversationId = new Map(
      (activeBindings ?? []).map(binding => [
        normalizeGatewayChannelConversationId(binding.conversationId),
        binding,
      ]),
    );
    const activeBindingByChannelId = new Map(
      (activeBindings ?? []).map(binding => {
        const conversationId = normalizeGatewayChannelConversationId(binding.conversationId);
        return [extractBindingChannelId(binding, conversationId), binding] as const;
      }),
    );
    const botBindingById = new Map(
      (this.gateway?.bindingsConfig.managerBots ?? []).map(binding => [binding.id, binding]),
    );
    const getActiveBindingForGatewayChannel = (
      conversationId: string,
      channelId?: string,
    ): GatewayConversationBinding | undefined =>
      activeBindingByConversationId.get(normalizeGatewayChannelConversationId(conversationId)) ??
      (channelId ? activeBindingByChannelId.get(channelId) : undefined);
    const getBindingRuntimeDisplayName = (
      channelType: string,
      accountId: string,
      conversationId: string,
    ): string | undefined => {
      const runtimeDisplayName = runtimeDisplayNameByChannelAccount.get(
        getRuntimeDisplayNameKey(channelType, accountId),
      );
      if (runtimeDisplayName) return runtimeDisplayName;
      const binding = activeBindingByConversationId.get(
        normalizeGatewayChannelConversationId(conversationId),
      );
      return binding ? botBindingById.get(binding.botBindingId)?.displayName?.trim() : undefined;
    };
    const activeConversationIds = new Set(
      (activeBindings ?? []).map(binding =>
        normalizeGatewayChannelConversationId(binding.conversationId),
      ),
    );
    const activeBotBindingByChannelAccount = new Map(
      (this.gateway?.bindingsConfig.managerBots ?? [])
        .filter(binding => binding.status === 'active')
        .map(binding => [
          getRuntimeDisplayNameKey(binding.channelType, binding.accountId?.trim() || 'default'),
          binding,
        ]),
    );
    const shouldShowGatewayConversation = (conversationId: string, channelId?: string) => {
      const normalizedConversationId = normalizeGatewayChannelConversationId(conversationId);
      return (
        activeConversationIds.has(normalizedConversationId) ||
        pairedConversationIds.has(normalizedConversationId) ||
        (channelId
          ? activeConversationIds.has(channelId) || pairedConversationIds.has(channelId)
          : false)
      );
    };
    const getBindingChannelTarget = (
      binding: GatewayConversationBinding,
      conversationId: string,
      channelId: string,
    ) => {
      const botBinding = botBindingById.get(binding.botBindingId);
      const runtimeState = this.gateway?.channels.find(
        channel =>
          channel.type === binding.channelType &&
          (channel.accountId?.trim() || 'default') === (binding.accountId?.trim() || 'default'),
      );
      const managerSession = this.workspace?.findSessionById(binding.managerSessionId);
      const bindingTitle = binding.title?.trim();
      const pairedRuntimeTitle =
        pairedTitleByConversationId.get(conversationId) || pairedTitleByChannelId.get(channelId);
      const runtimeDisplayName =
        runtimeState?.botName?.trim() ||
        botBinding?.displayName?.trim() ||
        runtimeState?.displayName?.trim() ||
        managerSession?.name;
      return resolveGatewayChannelTarget({
        channelId,
        channelType: binding.channelType,
        conversationId,
        sessionType: binding.sessionType,
        pairedTitle:
          binding.sessionType === 'bot_dm'
            ? pairedRuntimeTitle || (runtimeDisplayName ? undefined : bindingTitle)
            : bindingTitle || pairedRuntimeTitle,
        runtimeDisplayName,
      });
    };

    // Phase 1: restore channel rows from DB summaries across manager sessions.
    const activeChannelTypes = new Set<string>(this.gateway?.channels?.map(c => c.type) ?? []);
    for (const managerSession of this.managerSessions) {
      const ownerSessionId = managerSession.id;
      const summaries = this.dbChannelSummariesBySession.get(ownerSessionId);
      if (!summaries) continue;
      for (const summary of summaries) {
        const metadata = summary.metadata ?? undefined;
        const handle = metadata?.gateway?.handle;
        const userMessageText = summary.userMessageBody
          ? messageSerializer.userMessageToText(summary.userMessageBody)
          : '';
        const header = parseGatewayHeader(userMessageText);
        const conversationId = normalizeGatewayChannelConversationId(
          metadata?.gateway?.conversationId ??
            (header ? getGatewayConversationId(header) : summary.channelId),
        );
        const channelId = summary.channelId;
        const channelType =
          handle?.channelType ?? header?.channelType ?? conversationId.split(':')[0] ?? '';
        const accountId = handle?.accountId ?? getGatewayConversationAccountId(conversationId);
        if (channelType && activeChannelTypes.size > 0 && !activeChannelTypes.has(channelType)) {
          continue;
        }
        if (!shouldShowGatewayConversation(conversationId, channelId)) continue;
        const activeBinding = getActiveBindingForGatewayChannel(conversationId, channelId);
        const bindingConversationId = activeBinding
          ? normalizeGatewayChannelConversationId(activeBinding.conversationId)
          : conversationId;
        const bindingChannelId = activeBinding
          ? extractBindingChannelId(activeBinding, bindingConversationId)
          : channelId;
        const target = activeBinding
          ? getBindingChannelTarget(activeBinding, bindingConversationId, bindingChannelId)
          : resolveGatewayChannelTarget({
              channelId,
              channelType,
              conversationId,
              handle,
              header,
              pairedTitle:
                pairedTitleByConversationId.get(conversationId) ??
                pairedTitleByChannelId.get(channelId),
              runtimeDisplayName: getBindingRuntimeDisplayName(
                channelType,
                accountId,
                conversationId,
              ),
            });

        putChannel(channelId, {
          channelType: activeBinding?.channelType ?? channelType,
          accountId: handle?.accountId ?? activeBinding?.accountId ?? accountId,
          conversationId: bindingConversationId,
          handle,
          bindingId: activeBinding?.id,
          sender:
            handle?.sender?.displayName ||
            handle?.sender?.username ||
            handle?.sender?.id ||
            header?.sender ||
            '',
          target,
          lastMsg: (header?.bodyText || userMessageText).slice(0, 80),
          lastMsgIsFromAgent: false,
          count: summary.messageCount,
          ts: summary.lastTimestampMs,
          lastMsgId: summary.lastMessageId,
          sessionId: ownerSessionId,
        });
      }
    }

    // Phase 2: merge live turns across manager sessions.
    // Active conversation bindings own sidebar IM visibility; live turns only
    // provide in-flight loading and preview state.
    // Iterate every manager session so switching the active session does not
    // make IM previews flicker.
    for (const managerSession of this.managerSessions) {
      for (const turn of managerSession?.chatTurns ?? []) {
        const entry = buildGatewayChannelEntryFromTurn(
          turn,
          pairedTitleByConversationId,
          pairedTitleByChannelId,
          getBindingRuntimeDisplayName,
        );
        if (!entry) continue;
        const activeBinding = getActiveBindingForGatewayChannel(
          entry.conversationId,
          entry.channelId,
        );
        if (!activeBinding) {
          if (!shouldShowGatewayConversation(entry.conversationId, entry.channelId)) continue;
          const existing = channelMap.get(entry.channelId);
          putChannel(entry.channelId, {
            channelType: entry.channelType,
            accountId: entry.handle?.accountId ?? entry.accountId,
            conversationId: entry.conversationId,
            handle: entry.handle,
            sender: entry.sender,
            target: entry.target,
            lastMsg: entry.lastMessage,
            lastMsgIsFromAgent: entry.lastMessageIsFromAgent ?? false,
            count: Math.max(existing?.count ?? 0, 1),
            ts: entry.lastTimestamp,
            lastMsgId: entry.lastMessageId,
            isLoading: entry.isLoading,
            sessionId: managerSession.id,
          });
          continue;
        }
        const existing = channelMap.get(entry.channelId);
        const bindingConversationId = normalizeGatewayChannelConversationId(
          activeBinding.conversationId,
        );
        const bindingChannelId = extractBindingChannelId(activeBinding, bindingConversationId);
        const bindingTarget = getBindingChannelTarget(
          activeBinding,
          bindingConversationId,
          bindingChannelId,
        );
        const entryTarget = activeBinding.sessionType === 'bot_dm' ? '' : entry.target.trim();
        putChannel(entry.channelId, {
          channelType: activeBinding.channelType,
          accountId: entry.handle?.accountId ?? activeBinding.accountId ?? entry.accountId,
          conversationId: bindingConversationId,
          handle: entry.handle,
          // Binding config is the source of truth for sidebar channel identity.
          // Live turns only provide recent-message and loading state.
          bindingId: activeBinding.id,
          sender: entry.sender,
          target: entryTarget && entryTarget !== entry.channelId ? entryTarget : bindingTarget,
          lastMsg: entry.lastMessage,
          lastMsgIsFromAgent: entry.lastMessageIsFromAgent ?? false,
          count: Math.max(existing?.count ?? 0, 1),
          ts: entry.lastTimestamp,
          lastMsgId: entry.lastMessageId,
          isLoading: entry.isLoading,
          // live turns 来自 managerSession（主 manager），归属即为它。
          sessionId: managerSession.id,
        });
      }
    }

    // Phase 3: add active conversation bindings that have no live turn yet.
    for (const binding of activeBindings ?? []) {
      const conversationId = normalizeGatewayChannelConversationId(binding.conversationId);
      const channelId = extractBindingChannelId(binding, conversationId);
      const channelKey = `binding:${binding.id}`;
      if (
        channelMap.has(channelKey) ||
        Array.from(channelMap.values()).some(
          channel =>
            channel.sessionId === binding.managerSessionId &&
            normalizeGatewayChannelConversationId(channel.conversationId) === conversationId,
        )
      ) {
        continue;
      }
      putChannel(channelKey, {
        sessionId: binding.managerSessionId,
        channelType: binding.channelType,
        accountId: binding.accountId,
        conversationId,
        sender: '',
        target: getBindingChannelTarget(binding, conversationId, channelId),
        lastMsg: '',
        lastMsgIsFromAgent: false,
        count: 0,
        ts: binding.lastMessageAt ?? binding.updatedAt,
        channelId,
        bindingId: binding.id,
        isPlaceholder: true,
        unread: (binding.unreadCount ?? 0) > 0,
        mergeByConversationId: false,
      });
    }

    // Phase 4: add paired runtime conversations that do not have messages yet.
    for (const runtimeState of this.gateway?.channels ?? []) {
      for (const pairedConversation of runtimeState.pairedConversations ?? []) {
        const conversationId = normalizeGatewayChannelConversationId(
          pairedConversation.conversationId,
        );
        const channelId = pairedConversation.channelId || extractChannelChatId(conversationId);
        if (
          channelMap.has(channelId) ||
          Array.from(channelMap.values()).some(
            channel =>
              normalizeGatewayChannelConversationId(channel.conversationId) === conversationId,
          )
        ) {
          continue;
        }
        channelMap.set(channelId, {
          sessionId: activeBotBindingByChannelAccount.get(
            getRuntimeDisplayNameKey(
              runtimeState.type,
              runtimeState.accountId?.trim() || 'default',
            ),
          )?.managerSessionId,
          channelType: runtimeState.type,
          accountId: runtimeState.accountId,
          conversationId,
          sender: '',
          target: resolveGatewayChannelTarget({
            channelId,
            channelType: runtimeState.type,
            conversationId,
            pairedTitle: pairedConversation.title,
            runtimeDisplayName: runtimeState.botName?.trim() || runtimeState.displayName,
          }),
          lastMsg: '',
          lastMsgIsFromAgent: false,
          count: 0,
        });
      }
    }

    return Array.from(channelMap.entries())
      .map(([channelKey, v]) => {
        const channelId = v.channelId ?? channelKey;
        const isRunningSelectedChannel =
          v.sessionId != null &&
          this.getRunningGatewayChannelIdForSession(v.sessionId) === channelId;
        return {
          sessionId: v.sessionId,
          channelId,
          conversationId: v.conversationId,
          accountId:
            v.accountId ?? v.handle?.accountId ?? getGatewayConversationAccountId(v.conversationId),
          bindingId: v.bindingId,
          channelType: v.channelType,
          handle: v.handle,
          sender: v.sender,
          target: v.target,
          lastMessage: v.lastMsg,
          lastMessageIsFromAgent: v.lastMsgIsFromAgent,
          messageCount: v.count,
          lastTimestamp: v.ts,
          lastMessageId: v.lastMsgId,
          isLoading: v.isLoading || isRunningSelectedChannel,
          unread: isGatewayChannelUnread({
            lastMessageId: v.lastMsgId,
            readMessageId: this.channelReadMessageIds.get(channelId),
            selected: this.selectedGatewayChannelId === channelId,
            legacyUnread: v.unread,
          }),
        };
      })
      .sort((a, b) => (b.lastTimestamp ?? 0) - (a.lastTimestamp ?? 0));
  }

  /**
   * 当前激活的 session 是否对应某个 channel；用于 UI 派生信号（例如展示 channel header）。
   */
  get selectedGatewayChannel(): GatewayChannelInfo | undefined {
    const selectedId = this.selectedGatewayChannelId;
    if (!selectedId) return undefined;
    return (
      this.gatewayChannels.find(
        ch => ch.channelId === selectedId && (!ch.sessionId || ch.sessionId === this.session?.id),
      ) ?? this.gatewayChannels.find(ch => ch.channelId === selectedId)
    );
  }

  getGatewayChannelBySessionId(sessionId: string): GatewayChannelInfo | undefined {
    const session = this.workspace?.findSessionById(sessionId);
    if (!session?.gatewayChannelId) return undefined;
    const conversationId = normalizeGatewayChannelConversationId(session.gatewayChannelId);
    const channelId = extractChannelChatId(conversationId);
    return this.gatewayChannels.find(ch => ch.channelId === channelId);
  }

  /**
   * Resolve the IM conversation name for a session, including archived sessions
   * that are excluded from `gatewayChannels`. Falls back to recovering the name
   * from the session's own persisted gateway turns when no active channel entry
   * exists, so the IM name keeps showing after archive / unarchive.
   */
  getGatewayTargetForSession(sessionId: string): string | undefined {
    const activeTarget = this.getGatewayChannelBySessionId(sessionId)?.target;
    if (activeTarget) return activeTarget;
    const session = this.workspace?.findSessionById(sessionId);
    if (!session?.gatewayChannelId) return undefined;
    const conversationId = normalizeGatewayChannelConversationId(session.gatewayChannelId);
    const channelId = extractChannelChatId(conversationId);
    const channelType = conversationId.split(':')[0] ?? 'unknown';
    // Prefer the eagerly-preloaded sidebar gateway handle so the IM name is
    // available without loading the session's chat turns.
    const sidebarHandle = session.sidebarGatewayHandle;
    if (sidebarHandle) {
      const resolved = resolveGatewayChannelTarget({
        channelId,
        channelType,
        conversationId,
        handle: sidebarHandle,
      });
      if (resolved && resolved !== channelId) return resolved;
    }
    for (const turn of session.chatTurns ?? []) {
      const entry = buildGatewayChannelEntryFromTurn(turn, new Map(), new Map());
      if (entry && entry.conversationId === conversationId && entry.target !== channelId) {
        return entry.target;
      }
    }
    return undefined;
  }

  get currentViewSession(): SessionModel | undefined {
    const independentSession = this.getSelectedChannelIndependentSession();
    if (independentSession) return independentSession;
    return this.getGatewaySourceSession();
  }

  private getSelectedChannelIndependentSession(): SessionModel | undefined {
    const channelId = this.selectedGatewayChannelId;
    if (!channelId) return undefined;
    // Search all sessions (including archived) so opening an archived IM channel
    // session still resolves its own feed instead of falling back to the empty
    // manager main thread.
    return this.findIndependentChannelSession(channelId, this.workspace?.sessions ?? []);
  }

  private findIndependentChannelSession(
    channelId: string,
    sessions: readonly SessionModel[],
  ): SessionModel | undefined {
    return sessions.find(session => {
      if (!session.gatewayChannelId) return false;
      const conversationId = normalizeGatewayChannelConversationId(session.gatewayChannelId);
      // LINE uses the Manager feed. Retained legacy history must not shadow new deliveries.
      if (conversationId.startsWith('line:')) return false;
      return extractChannelChatId(conversationId) === channelId;
    });
  }

  get filteredChatTurns(): ChatTurnData[] {
    const channelId = this.selectedGatewayChannelId;
    if (!channelId) return [];

    const independentSession = this.getSelectedChannelIndependentSession();
    if (independentSession) {
      return independentSession.chatTurns;
    }

    const state = this.channelHistoryMap.get(channelId);
    const snapshotTurns = state?.turns ?? [];
    const mergedTurns = mergeSnapshotWithLive(
      snapshotTurns,
      this.getGatewaySourceSession()?.chatTurns ?? [],
      turn => getTurnChannelId(turn) === channelId,
    );
    const tailTurns = this.filteredLiveTailTurns;
    return tailTurns.length > 0 ? [...mergedTurns, ...tailTurns] : mergedTurns;
  }

  get filteredLiveTailTurns(): ChatTurnData[] {
    const channelId = this.selectedGatewayChannelId;
    if (!channelId) return [];

    const independentSession = this.getSelectedChannelIndependentSession();
    if (independentSession) {
      return [];
    }

    const state = this.channelHistoryMap.get(channelId);
    return projectLiveTailTurns({
      snapshotTurns: state?.turns ?? [],
      hasLoaded: state?.hasLoaded ?? false,
      hasMoreAfter: state?.hasMoreAfter ?? true,
      liveTurns: this.getGatewaySourceSession()?.chatTurns ?? [],
      channelFilter: turn => getTurnChannelId(turn) === channelId,
    });
  }

  get mainChatTurns(): ChatTurnData[] {
    const session = this.getGatewaySourceSession();
    if (!session || this.mainHistorySessionId !== session.id) {
      return [];
    }
    return this.projectMainChatTurnsFromState(this.mainHistoryState, session);
  }

  private projectMainChatTurnsFromState(
    state: ViewHistoryState,
    session: SessionModel,
  ): ChatTurnData[] {
    const mergedTurns = mergeSnapshotWithLive(
      state.turns,
      session?.chatTurns ?? [],
      turn => !getTurnChannelId(turn),
    );
    const tailTurns = projectLiveTailTurns({
      snapshotTurns: state.turns,
      hasLoaded: state.hasLoaded,
      hasMoreAfter: state.hasMoreAfter,
      liveTurns: session.chatTurns ?? [],
      channelFilter: turn => !getTurnChannelId(turn),
    });
    const result = tailTurns.length > 0 ? [...mergedTurns, ...tailTurns] : mergedTurns;
    const leakedGatewayTurns = result.filter(turn => getTurnChannelId(turn));
    if (leakedGatewayTurns.length > 0) {
      log(
        '[mainChatTurns] filtering leaked gateway turns from main view sessionId=%s count=%d leaked=%o',
        session.id,
        leakedGatewayTurns.length,
        leakedGatewayTurns.map(turn => ({
          userMessageId: turn.userMessageId,
          channelChatId: turn.metadata?.channel_chat_id,
          gatewayConversationId: turn.metadata?.gateway?.conversationId,
        })),
      );
      return result.filter(turn => !getTurnChannelId(turn));
    }
    return result;
  }

  get mainLiveTailTurns(): ChatTurnData[] {
    const session = this.getGatewaySourceSession();
    if (!session || this.mainHistorySessionId !== session.id) {
      return [];
    }
    return projectLiveTailTurns({
      snapshotTurns: this.mainHistoryState.turns,
      hasLoaded: this.mainHistoryState.hasLoaded,
      hasMoreAfter: this.mainHistoryState.hasMoreAfter,
      liveTurns: session.chatTurns ?? [],
      channelFilter: turn => !getTurnChannelId(turn),
    });
  }

  get mainSessionUnread(): boolean {
    // Do not report unread while history is still loading to avoid spurious
    // green-dot flicker on other manager sessions during a session switch.
    if (!this.mainHistoryState.hasLoaded) return false;
    const lastMessageId = getLastTurnBoundaryId(this.mainChatTurns);
    if (lastMessageId === undefined) return false;
    return lastMessageId !== this.mainReadMessageId;
  }

  get currentViewChatTurns(): ChatTurnData[] {
    return this.selectedGatewayChannelId ? this.filteredChatTurns : this.mainChatTurns;
  }

  get currentViewId(): string {
    const channelId = this.selectedGatewayChannelId;
    if (channelId) {
      const independentSession = this.getSelectedChannelIndependentSession();
      if (independentSession) {
        return `${independentSession.id}:manager-channel:${channelId}`;
      }
    }
    const sessionId = this.getGatewaySourceSession()?.id ?? this.session?.id ?? 'manager';
    return channelId ? `${sessionId}:manager-channel:${channelId}` : `${sessionId}:manager-main`;
  }

  get channelHasMore(): boolean {
    const channelId = this.selectedGatewayChannelId;
    if (!channelId && !this.currentMainHistoryOwnerMatches()) return false;
    if (channelId) {
      const independentSession = this.getSelectedChannelIndependentSession();
      if (independentSession) return independentSession.hasMoreHistory;
      return this.channelHistoryMap.get(channelId)?.hasMore ?? false;
    }
    return this.mainHistoryState.hasMore;
  }

  get channelHasMoreAfter(): boolean {
    const channelId = this.selectedGatewayChannelId;
    if (!channelId && !this.currentMainHistoryOwnerMatches()) return false;
    if (channelId) {
      const independentSession = this.getSelectedChannelIndependentSession();
      if (independentSession) return false;
      return this.channelHistoryMap.get(channelId)?.hasMoreAfter ?? false;
    }
    return this.mainHistoryState.hasMoreAfter;
  }

  get channelIsLoading(): boolean {
    const channelId = this.selectedGatewayChannelId;
    if (!channelId && !this.currentMainHistoryOwnerMatches()) return false;
    if (channelId) {
      const independentSession = this.getSelectedChannelIndependentSession();
      if (independentSession) return independentSession.isLoadingHistory;
      return this.channelHistoryMap.get(channelId)?.isLoading ?? false;
    }
    return this.mainHistoryState.isLoading;
  }

  get currentViewHasLoaded(): boolean {
    const channelId = this.selectedGatewayChannelId;
    if (!channelId && !this.currentMainHistoryOwnerMatches()) return false;
    if (channelId) {
      const independentSession = this.getSelectedChannelIndependentSession();
      if (independentSession) return independentSession.hasLoadedHistoryOnce;
      return this.channelHistoryMap.get(channelId)?.hasLoaded ?? false;
    }
    return this.mainHistoryState.hasLoaded;
  }

  get currentViewTotalTurnCount(): number {
    const channelId = this.selectedGatewayChannelId;
    if (!channelId && !this.currentMainHistoryOwnerMatches()) return 0;
    if (channelId) {
      const independentSession = this.getSelectedChannelIndependentSession();
      if (independentSession) {
        return Math.max(independentSession.totalTurnCount, independentSession.chatTurns.length);
      }
      const baseTotal = this.channelHistoryMap.get(channelId)?.totalTurnCount ?? 0;
      return Math.max(
        baseTotal,
        this.currentViewLoadedStartIndex + this.currentViewChatTurns.length,
      );
    }
    const baseTotal = this.mainHistoryState.totalTurnCount;
    return Math.max(baseTotal, this.currentViewLoadedStartIndex + this.currentViewChatTurns.length);
  }

  get currentViewLoadedStartIndex(): number {
    const channelId = this.selectedGatewayChannelId;
    if (!channelId && !this.currentMainHistoryOwnerMatches()) return 0;
    if (channelId) {
      const independentSession = this.getSelectedChannelIndependentSession();
      if (independentSession) return independentSession.loadedStartIndex;
      return this.channelHistoryMap.get(channelId)?.loadedStartIndex ?? 0;
    }
    return this.mainHistoryState.loadedStartIndex;
  }

  get currentViewVisibleWindow(): VisibleTurnWindow {
    const raw = {
      turns: this.currentViewChatTurns,
      loadedStartIndex: this.currentViewLoadedStartIndex,
      totalTurnCount: this.currentViewTotalTurnCount,
    };
    const result = projectVisibleWindow(raw, turn => this.shouldHideCurrentViewTurn(turn));
    return result;
  }

  private shouldHideCurrentViewTurn(turn: ChatTurnData): boolean {
    return (
      this.shouldHideNotificationTurn(turn) ||
      (turn.metadata?.parentMsgId != null && !turn.metadata?.showInMainFeed)
    );
  }

  private currentMainHistoryOwnerMatches(): boolean {
    const session = this.getGatewaySourceSession();
    return !!session && this.mainHistorySessionId === session.id;
  }

  private getSessionActivityTimestamp(session: SessionModel): number {
    return session.lastActivityAt?.getTime() ?? 0;
  }

  private getManagerSessionActivityTimestamp(session: SessionModel): number {
    const ownTimestamp = this.getSessionActivityTimestamp(session);
    if (session !== this.getMainManagerSession()) return ownTimestamp;
    const followedChannelTimestamp =
      this.workspace?.orderedSessions
        .filter(channelSession => channelSession.gatewayChannelId && !channelSession.archived)
        .reduce((latestTimestamp, channelSession) => {
          return Math.max(latestTimestamp, this.getSessionActivityTimestamp(channelSession));
        }, 0) ?? 0;
    return Math.max(ownTimestamp, followedChannelTimestamp);
  }

  private getMainManagerSession(): SessionModel | undefined {
    const activeSession = this.workspace?.activeSession;
    if (activeSession && !activeSession.gatewayChannelId) return activeSession;
    return this.managerSessions[0];
  }

  shouldShowGeneratingForTurn(turn: ChatTurnData): boolean {
    if (!turn.wip) return false;
    if (this.shouldHideNotificationTurn(turn)) return false;
    if (this.isNewCommandTurn(turn)) return false;
    return true;
  }

  shouldHideNotificationTurn(turn: ChatTurnData): boolean {
    if (!turn.userMessage) return false;
    if (!isNotificationMessage(turn.userMessage)) return false;
    const text = messageSerializer.userMessageToText(turn.userMessage);
    if (extractNotificationImagePaths(text) && turn.userMessage.initiatedByManager) return false;
    return !this.hasVisibleAssistantContent(turn);
  }

  isNewCommandTurn(turn: ChatTurnData): boolean {
    if (!turn.userMessage) return false;
    return turn.userMessage.content.some(block =>
      block.content.some(node => node.type === 'command' && node.command === 'new'),
    );
  }

  isCurrentViewGenerating(): boolean {
    const turns = this.currentViewChatTurns;
    // Walk backwards from the tail and ignore reply-thread turns
    // (metadata.parentMsgId set without showInMainFeed) so that streaming
    // inside a Reply Thread panel does not flip the main feed into a
    // "generating" state and trigger its auto-scroll-to-bottom.
    for (let i = turns.length - 1; i >= 0; i--) {
      const turn = turns[i];
      if (turn.metadata?.parentMsgId != null && !turn.metadata?.showInMainFeed) {
        continue;
      }
      return this.shouldShowGeneratingForTurn(turn);
    }
    return false;
  }

  isRunningChannelTurn(sessionId: string): boolean {
    return this.getRunningGatewayChannelIdForSession(sessionId) !== null;
  }

  shouldSuppressManagerSessionRunning(sessionId: string): boolean {
    return this.isRunningChannelTurn(sessionId);
  }

  private getRunningGatewayChannelIdForSession(sessionId: string): string | null {
    const session = this.workspace?.findSessionById(sessionId);
    if (!session) {
      return null;
    }

    if (session.status !== 'running') {
      this.clearRunningGatewayChannelAttribution(sessionId);
      return null;
    }

    const transientChannelId = this.getTransientRunningGatewayChannelIdForSession(sessionId);
    if (transientChannelId) {
      return transientChannelId;
    }

    const activeTurn = session.activeTurn;
    if (!activeTurn || !this.shouldShowGeneratingForTurn(activeTurn)) {
      return this.getRecentRunningBindingChannelIdForSession(session);
    }

    const turnChannelId = getTurnChannelId(activeTurn);
    if (turnChannelId) {
      return turnChannelId;
    }

    const recentBindingChannelId = this.getRecentRunningBindingChannelIdForSession(session);
    if (recentBindingChannelId) {
      return recentBindingChannelId;
    }

    return null;
  }

  recordRunningGatewayChannelAttribution(
    sessionId: string,
    conversationIdOrChannelId: string | null | undefined,
    options?: { source?: string; now?: number },
  ): void {
    const raw = conversationIdOrChannelId?.trim();
    if (!sessionId || !raw) return;

    const normalized = raw.includes(':') ? normalizeGatewayChannelConversationId(raw) : raw;
    const channelId = raw.includes(':') ? extractChannelChatId(normalized) : normalized;
    if (!channelId) return;

    const now = options?.now ?? Date.now();
    const expiresAt = now + RUNNING_GATEWAY_TRANSIENT_ATTRIBUTION_MS;
    const source = options?.source ?? 'unknown';

    runInAction(() => {
      this.runningGatewayChannelBySessionId.set(sessionId, {
        channelId,
        expiresAt,
        source,
      });
    });

    const existingTimer = this.runningGatewayAttributionTimers.get(sessionId);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }
    const timer = setTimeout(() => {
      runInAction(() => {
        const current = this.runningGatewayChannelBySessionId.get(sessionId);
        if (current?.expiresAt === expiresAt) {
          this.runningGatewayChannelBySessionId.delete(sessionId);
        }
      });
      this.runningGatewayAttributionTimers.delete(sessionId);
    }, RUNNING_GATEWAY_TRANSIENT_ATTRIBUTION_MS);
    if (typeof timer === 'object' && 'unref' in timer && typeof timer.unref === 'function') {
      timer.unref();
    }
    this.runningGatewayAttributionTimers.set(sessionId, timer);

    this.logManagerSessionDebug('im-loading-attribution-transient', {
      ownerSessionId: sessionId,
      channelId,
      conversationId: normalized,
      source,
      expiresAt,
      activeSessionId: this.workspace?.activeSessionId,
      selectedGatewayChannelId: this.selectedGatewayChannelId,
    });
  }

  private getTransientRunningGatewayChannelIdForSession(sessionId: string): string | null {
    const attribution = this.runningGatewayChannelBySessionId.get(sessionId);
    if (!attribution) return null;
    if (attribution.expiresAt <= Date.now()) {
      this.clearRunningGatewayChannelAttribution(sessionId);
      return null;
    }
    return attribution.channelId;
  }

  private clearRunningGatewayChannelAttribution(sessionId: string): void {
    const timer = this.runningGatewayAttributionTimers.get(sessionId);
    if (timer) {
      clearTimeout(timer);
      this.runningGatewayAttributionTimers.delete(sessionId);
    }
    if (this.runningGatewayChannelBySessionId.has(sessionId)) {
      runInAction(() => {
        this.runningGatewayChannelBySessionId.delete(sessionId);
      });
    }
  }

  private getRecentRunningBindingChannelIdForSession(session: SessionModel): string | null {
    const runStartedAtMs = toTimestampMs(session.runStartedAt);
    if (runStartedAtMs == null) {
      return null;
    }

    let latest: {
      binding: GatewayConversationBinding;
      conversationId: string;
      channelId: string;
      lastMessageAt: number;
    } | null = null;

    for (const binding of this.gateway?.bindingsConfig.conversationBindings ?? []) {
      if (binding.status !== 'active' || binding.managerSessionId !== session.id) {
        continue;
      }
      const lastMessageAt = binding.lastMessageAt;
      if (typeof lastMessageAt !== 'number' || !Number.isFinite(lastMessageAt)) {
        continue;
      }
      if (lastMessageAt < runStartedAtMs - RUNNING_GATEWAY_BINDING_STARTED_GRACE_MS) {
        continue;
      }
      if (lastMessageAt > runStartedAtMs + RUNNING_GATEWAY_BINDING_WINDOW_MS) {
        continue;
      }

      const conversationId = normalizeGatewayChannelConversationId(binding.conversationId);
      const channelId = extractBindingChannelId(binding, conversationId);
      if (!latest || lastMessageAt > latest.lastMessageAt) {
        latest = { binding, conversationId, channelId, lastMessageAt };
      }
    }

    if (!latest) {
      return null;
    }

    const logDetails = {
      ownerSessionId: session.id,
      channelId: latest.channelId,
      conversationId: latest.conversationId,
      bindingId: latest.binding.id,
      runStartedAt: runStartedAtMs,
      lastMessageAt: latest.lastMessageAt,
      activeSessionId: this.workspace?.activeSessionId,
      selectedGatewayChannelId: this.selectedGatewayChannelId,
    };
    const logKey = JSON.stringify(logDetails);
    if (this.lastRunningBindingAttributionLogKey !== logKey) {
      this.lastRunningBindingAttributionLogKey = logKey;
      this.logManagerSessionDebug('im-loading-attribution-binding', logDetails);
    }
    return latest.channelId;
  }

  private logManagerSessionDebug(message: string, meta?: Record<string, unknown>): void {
    logger.debug(`[ManagerSessionModel] ${message}`, {
      namespace: 'verdent:manager-session',
      ...meta,
    });
  }

  setComposerHasText(value: boolean): void {
    this.composerHasText = value;
  }

  findGatewayChannelByPairingId(
    channelType: string,
    pairingId: string,
    options?: { accountId?: string },
  ): GatewayChannelInfo | undefined {
    const normalizedPairingId = pairingId.trim();
    if (!normalizedPairingId) return undefined;
    const accountId = options?.accountId?.trim();

    return this.gatewayChannels.find(channel => {
      if (channel.channelType !== channelType) return false;
      if (accountId && (channel.accountId ?? 'default') !== accountId) return false;
      const normalizedConversationId = normalizeGatewayChannelConversationId(
        channel.conversationId,
      );
      return (
        channel.channelId === normalizedPairingId ||
        normalizedConversationId === normalizedPairingId ||
        normalizedConversationId === `${channelType}:${normalizedPairingId}` ||
        normalizedConversationId.startsWith(`${channelType}:${normalizedPairingId}:`) ||
        normalizedConversationId.endsWith(`:${normalizedPairingId}`) ||
        normalizedConversationId.includes(`:${normalizedPairingId}:`)
      );
    });
  }

  findChannelSessionByPairingId(
    channelType: string,
    pairingId: string,
    options?: { accountId?: string },
  ): SessionModel | undefined {
    const id = pairingId.trim();
    if (!id) return undefined;
    const accountId = options?.accountId?.trim();
    const sessions = this.workspace?.sessions ?? [];
    return sessions.find(s => {
      const gid = s.gatewayChannelId;
      if (!gid) return false;
      const normalizedGatewayChannelId = normalizeGatewayChannelConversationId(gid);
      if (!normalizedGatewayChannelId.startsWith(`${channelType}:`)) return false;
      if (normalizedGatewayChannelId === id) return true;
      if (accountId && getGatewayConversationAccountId(normalizedGatewayChannelId) !== accountId) {
        return false;
      }
      const parts = normalizedGatewayChannelId.split(':');
      return parts.includes(id);
    });
  }

  private resolveManagerRouteSessionIdForChannelSession(session: SessionModel): string {
    const ownerSessionId = session.orchestratorSessionId?.trim();
    if (ownerSessionId && this.workspace?.findSessionById(ownerSessionId)) {
      return ownerSessionId;
    }

    const conversationId = session.gatewayChannelId
      ? normalizeGatewayChannelConversationId(session.gatewayChannelId)
      : null;
    if (conversationId) {
      const binding = this.gateway?.bindingsConfig.conversationBindings.find(
        item =>
          item.status === 'active' &&
          normalizeGatewayChannelConversationId(item.conversationId) === conversationId &&
          this.workspace?.findSessionById(item.managerSessionId),
      );
      if (binding) {
        return binding.managerSessionId;
      }
    }

    return session.id;
  }

  private getChannelIdForSession(session: SessionModel): string | null {
    return session.gatewayChannelId
      ? extractChannelChatId(normalizeGatewayChannelConversationId(session.gatewayChannelId))
      : null;
  }

  async waitAndOpenGatewayChannelByPairingId(
    channelType: string,
    pairingId: string,
    options: {
      attempts?: number;
      intervalMs?: number;
      sessionId?: string;
      requireSession?: boolean;
      accountId?: string;
    } = {},
  ): Promise<boolean> {
    const attempts = options.attempts ?? 10;
    const intervalMs = options.intervalMs ?? 120;
    const normalizedPairingId = pairingId.trim();
    const targetSessionId = options.sessionId?.trim();
    if (!normalizedPairingId && !targetSessionId) return false;

    for (let attempt = 0; attempt < attempts; attempt += 1) {
      // Prefer the session id returned by the backend pairing flow — it points
      // straight at the freshly created IM manager session, no fuzzy matching.
      if (targetSessionId && this.workspace?.findSessionById(targetSessionId)) {
        const targetSession = this.workspace.findSessionById(targetSessionId);
        if (!targetSession) return false;
        const matchedChannel = normalizedPairingId
          ? this.findGatewayChannelByPairingId(channelType, normalizedPairingId, {
              accountId: options.accountId,
            })
          : undefined;
        const routeSessionId = targetSession.gatewayChannelId
          ? this.resolveManagerRouteSessionIdForChannelSession(targetSession)
          : targetSessionId;
        const initialChannelId =
          matchedChannel?.channelId ?? this.getChannelIdForSession(targetSession);
        log(
          '[im-route-open] target-session routeSessionId=%s targetSessionId=%s initialChannelId=%s matchedChannelId=%s gatewayChannelId=%s',
          routeSessionId,
          targetSessionId,
          initialChannelId,
          matchedChannel?.channelId,
          targetSession.gatewayChannelId,
        );
        this.logManagerSessionDebug('im-route-open target-session', {
          routeSessionId,
          targetSessionId,
          initialChannelId,
          matchedChannelId: matchedChannel?.channelId,
          gatewayChannelId: targetSession.gatewayChannelId,
        });
        const switchPromise = this.switchSession(
          routeSessionId,
          routeSessionId !== targetSessionId ? initialChannelId : undefined,
        );
        if (matchedChannel) {
          this.selectGatewayChannel(matchedChannel.channelId);
        }
        getGlobalWorkbenchModel()?.openMain('manager-session', { id: routeSessionId });
        await switchPromise;
        return true;
      }

      const matchedSession = normalizedPairingId
        ? this.findChannelSessionByPairingId(channelType, normalizedPairingId, {
            accountId: options.accountId,
          })
        : undefined;
      if (matchedSession && this.workspace?.findSessionById(matchedSession.id)) {
        const routeSessionId = matchedSession.gatewayChannelId
          ? this.resolveManagerRouteSessionIdForChannelSession(matchedSession)
          : matchedSession.id;
        const initialChannelId =
          routeSessionId !== matchedSession.id
            ? this.getChannelIdForSession(matchedSession)
            : undefined;
        log(
          '[im-route-open] matched-session routeSessionId=%s matchedSessionId=%s initialChannelId=%s gatewayChannelId=%s',
          routeSessionId,
          matchedSession.id,
          initialChannelId,
          matchedSession.gatewayChannelId,
        );
        this.logManagerSessionDebug('im-route-open matched-session', {
          routeSessionId,
          matchedSessionId: matchedSession.id,
          initialChannelId,
          gatewayChannelId: matchedSession.gatewayChannelId,
        });
        const switchPromise = this.switchSession(routeSessionId, initialChannelId);
        getGlobalWorkbenchModel()?.openMain('manager-session', { id: routeSessionId });
        await switchPromise;
        return true;
      }

      if (options.requireSession) {
        await new Promise(resolve => window.setTimeout(resolve, intervalMs));
        continue;
      }

      const matchedChannel = normalizedPairingId
        ? this.findGatewayChannelByPairingId(channelType, normalizedPairingId, {
            accountId: options.accountId,
          })
        : undefined;
      const managerSession = this.managerSessions[0];
      if (matchedChannel && managerSession && this.workspace?.findSessionById(managerSession.id)) {
        this.workspace.selectSession(managerSession.id);
        this.selectGatewayChannel(matchedChannel.channelId);
        return true;
      }
      await new Promise(resolve => window.setTimeout(resolve, intervalMs));
    }

    return false;
  }

  private hasVisibleAssistantContent(turn: ChatTurnData): boolean {
    return getTurnVisiblePreview(turn)?.isFromAgent === true;
  }

  /** 当前 session 视图下计算的任务批次 */
  get allBatches(): TaskBatch[] {
    return this.computeBatchesForTurns(this.currentViewChatTurns);
  }

  private computeBatchesForTurns(turns: readonly ChatTurnData[]): TaskBatch[] {
    if (!turns || turns.length === 0) return [];

    const segments: TaskBatchSegment[] = [];
    for (let i = 0; i < turns.length; i++) {
      const um = turns[i].userMessage;
      if (um && !isNotificationMessage(um)) {
        segments.push({ startIndex: i, endIndex: turns.length });
      }
    }
    for (let s = 0; s < segments.length - 1; s++) {
      segments[s].endIndex = segments[s + 1].startIndex;
    }

    const batches: TaskBatch[] = [];

    for (const seg of segments) {
      const tasksMap = new Map<string, ManagerTask>();
      const activity = {
        explicitTaskIds: new Set<string>(),
      };

      for (let i = seg.startIndex; i < seg.endIndex; i++) {
        const turn = turns[i];
        const tree = turn.agentWorkingTree;
        if (tree) {
          this.collectTaskSignals(tree.messages, activity);
        }
      }

      for (const taskId of activity.explicitTaskIds) {
        const resolvedTask = this.resolveManagerTask(taskId);
        if (resolvedTask && !tasksMap.has(resolvedTask.taskId)) {
          tasksMap.set(resolvedTask.taskId, resolvedTask);
        } else if (!resolvedTask) {
          log(
            '[computeBatchesForTurns] orphan task skipped taskId=%s startIndex=%d',
            taskId,
            seg.startIndex,
          );
        }
      }

      if (tasksMap.size > 0) {
        batches.push({
          tasks: Array.from(tasksMap.values()),
          startIndex: seg.startIndex,
          anchorUserMessageId: turns[seg.startIndex]?.userMessageId ?? null,
        });
      }
    }

    return batches;
  }

  private collectTaskSignals(
    messages: readonly unknown[],
    activity: { explicitTaskIds: Set<string> },
  ): void {
    for (const message of messages) {
      if (!isManagerToolCallMessage(message)) continue;

      if (message.childTree?.messages) {
        this.collectTaskSignals(message.childTree.messages, activity);
      }

      const command = getCommandFromTool(message);
      if (!command) continue;

      for (const parsedTask of parseAllTaskCreates(command, message.toolResult)) {
        activity.explicitTaskIds.add(parsedTask.taskId);
      }
    }
  }

  private resolveManagerTask(taskId: string): ManagerTask | null {
    const resolved = this.findSessionRefById(taskId);
    if (!resolved) return null;

    const { project, session } = resolved;
    return {
      taskId: session.id,
      title: session.name,
      projectName: project.name,
      projectPath: project.path,
      projectId: session.projectId,
      status: session.status,
    };
  }

  private findSessionRefById(
    taskId: string,
  ): { project: ProjectModel; session: SessionModel } | null {
    for (const project of this.projectCollection.projects) {
      const session = project.findSessionById(taskId);
      if (session) {
        return { project, session };
      }
    }
    return null;
  }

  constructor(private readonly projectCollection: ProjectCollection) {
    this.embeddedSessionPane = new ManagerEmbeddedSessionPaneModel(projectCollection, input =>
      this.startFeedLocateTransaction(input),
    );
    this.feedLocateCoordinator = new ManagerFeedLocateCoordinator(
      this.createFeedLocateCoordinatorHost(),
    );
    makeAutoObservable(this, {
      project: observable.ref,
      status: observable.ref,
      chatboxData: observable.ref,
      defaultChatboxData: false,
      chatboxDataBySession: false,
      openStateBySession: false,
      rightPanelSizesByKind: false,
      topicPanelEnlargedByKind: false,
      embeddedSessionPane: observable.ref,
      composerHasText: observable.ref,
      selectedGatewayChannelId: observable.ref,
      mainHistoryState: observable.ref,
      mainHistorySessionId: observable.ref,
      dbChannelSummariesBySession: false,
      mainReadMessageId: observable.ref,
      initialActiveSessionId: observable.ref,
      feedLocateTransaction: observable.ref,
      // @ts-expect-error mobx private access is not supported
      feedLocateCoordinator: false,
      disposeFeedLocateTransactionReaction: false,
    });
    this.defaultChatboxData.setMode('manager');
    this.defaultChatboxData.enableSync(MANAGER_CHATBOX_SYNC_KEY);
    // Isolate the manager input draft per session while keeping the model
    // selection / design mode shared across all manager sessions via sync.
    reaction(
      () => this.session?.id,
      sessionId => {
        runInAction(() => {
          this.chatboxData = this.getChatboxDataForSession(sessionId);
        });
      },
    );
    this.disposeFeedLocateTransactionReaction = reaction(
      () => {
        const transaction = this.feedLocateTransaction;
        return {
          key: transaction?.key ?? null,
          phase: transaction?.phase ?? null,
          surface: transaction?.surface ?? null,
          sessionId: transaction?.sessionId ?? null,
          channelId: transaction?.channelId ?? null,
          activeSessionId: this.session?.id ?? null,
          activeChannelId: this.selectedGatewayChannelId ?? null,
          embeddedSessionId: this.embeddedSessionPane.resolvedSession?.id ?? null,
        };
      },
      snapshot => {
        if (snapshot.key === null || snapshot.phase !== 'requested') {
          return;
        }
        if (
          snapshot.surface === 'main' &&
          snapshot.sessionId === snapshot.activeSessionId &&
          snapshot.channelId === snapshot.activeChannelId
        ) {
          void this.resolveRequestedMainFeedLocateTransaction(snapshot.key);
          return;
        }
        if (snapshot.surface === 'embedded' && snapshot.sessionId === snapshot.embeddedSessionId) {
          void this.resolveRequestedEmbeddedFeedLocateTransaction(snapshot.key);
        }
      },
    );
  }

  private createFeedLocateCoordinatorHost(): ManagerFeedLocateCoordinatorHost {
    return {
      getFeedLocateTransaction: () => this.feedLocateTransaction,
      setFeedLocateTransaction: transaction => {
        runInAction(() => {
          this.feedLocateTransaction = transaction;
        });
      },
      createFeedLocateTransactionKey: () => {
        this.feedLocateTransactionKey += 1;
        return this.feedLocateTransactionKey;
      },
      getActiveMainLocateContext: () => ({
        sessionId: this.session?.id,
        channelId: this.selectedGatewayChannelId ?? null,
      }),
      getEmbeddedLocateSession: () => this.embeddedSessionPane.resolvedSession,
      getGatewaySourceSession: () => this.getGatewaySourceSession(),
      getSelectedGatewayChannelId: () => this.selectedGatewayChannelId,
      getSelectedChannelIndependentSession: () => this.getSelectedChannelIndependentSession(),
      getCurrentViewVisibleWindow: () => this.currentViewVisibleWindow,
      getCurrentViewHistoryState: channelId =>
        channelId ? this.channelHistoryMap.get(channelId) : this.mainHistoryState,
      setCurrentViewHistoryState: (channelId, state) => {
        if (channelId) {
          this.channelHistoryMap.set(channelId, state);
        } else {
          this.mainHistoryState = state;
        }
      },
      setCurrentViewLoading: (channelId, isLoading) =>
        this.setCurrentViewLoading(channelId, isLoading),
      shouldHideCurrentViewTurn: turn => this.shouldHideCurrentViewTurn(turn),
      projectMainChatTurnsFromState: (state, session) =>
        this.projectMainChatTurnsFromState(state, session),
      getMainHistorySessionId: () => this.mainHistorySessionId,
      incrementMainHistoryLoadGeneration: () => {
        this.mainHistoryLoadGeneration += 1;
        return this.mainHistoryLoadGeneration;
      },
      getMainHistoryLoadGeneration: () => this.mainHistoryLoadGeneration,
      abortPendingCurrentViewFetch: () => {
        this.pendingCurrentViewFetchAbort?.abort();
        this.pendingCurrentViewFetchAbort = null;
      },
      beginPendingCurrentViewFetch: controller => {
        this.pendingCurrentViewFetchAbort = controller;
      },
      isPendingCurrentViewFetch: controller => this.pendingCurrentViewFetchAbort === controller,
      clearPendingCurrentViewFetch: controller => {
        if (this.pendingCurrentViewFetchAbort === controller) {
          this.pendingCurrentViewFetchAbort = null;
        }
      },
    };
  }

  getChatboxDataForSession(sessionId: string | undefined): ChatboxData {
    if (!sessionId) return this.defaultChatboxData;
    let data = this.chatboxDataBySession.get(sessionId);
    if (!data) {
      data = new ChatboxData();
      data.setMode('manager');
      data.setSelection({ ...this.chatboxData.selection });
      data.enableSync(MANAGER_CHATBOX_SYNC_KEY);
      this.chatboxDataBySession.set(sessionId, data);
    }
    return data;
  }

  sendMessageToSession(sessionId: string, content: UserMessageBlock[]): void {
    this.getChatboxDataForSession(sessionId).whenChatboxReady(controller => {
      void controller.send('button', content, []).catch(error => {
        appViewModel.showErrorToast(t`Failed to send request to Manager`, error);
      });
    });
  }

  cacheDraftForSession(
    sessionId: string,
    content: UserMessageBlock[],
    images: AttachedImage[],
  ): void {
    this.getChatboxDataForSession(sessionId).cacheDraft(content, images);
  }

  startFeedLocateTransaction(
    input: Omit<ManagerFeedLocateTransactionInput, 'key'>,
  ): ManagerFeedLocateTransaction {
    return this.feedLocateCoordinator.startTransaction(input);
  }

  commitFeedLocateTransaction(
    input: ManagerFeedLocateTransactionInput & { index: number },
  ): ManagerFeedLocateTransaction {
    return this.feedLocateCoordinator.commitTransaction(input);
  }

  completeFeedLocateTransaction(key: number): void {
    this.feedLocateCoordinator.completeTransaction(key);
  }

  failFeedLocateTransaction(
    key: number,
    reason: ManagerFeedLocateFailureReason = 'target-not-loaded',
  ): void {
    this.feedLocateCoordinator.failTransaction(key, reason);
  }

  private releaseCurrentViewLocateOwner(): void {
    this.feedLocateCoordinator.releaseCurrentViewLocateOwner();
  }

  private resolveRequestedMainFeedLocateTransaction(
    key: number,
    context?: { sessionId: string; channelId: string | null },
  ): Promise<void> {
    return this.feedLocateCoordinator.resolveRequestedMainTransaction(key, context);
  }

  private resolveRequestedEmbeddedFeedLocateTransaction(key: number): Promise<void> {
    return this.feedLocateCoordinator.resolveRequestedEmbeddedTransaction(key);
  }

  async init(userId: string) {
    if (this.initialized) return;
    this.initialized = true;

    try {
      runInAction(() => {
        this.status = 'connecting';
      });

      const projectData = await measureManagerStartupStage('manager_project_load', () =>
        ipcService.projects.getOrCreateManager(userId),
      );
      if (!projectData) {
        logManagerFailure({
          stage: 'init',
          reason: 'empty_result',
          retryAttempt: this.initRetryAttempt,
        });
        runInAction(() => {
          this.status = 'offline';
          this.initialized = false;
        });
        this.scheduleInitRetry(userId);
        return;
      }
      const projectModel = new ProjectModel(projectData, { source: 'local' });
      logManagerStartupStage('manager_project_ready', 'mark', {
        project_id: projectData.id,
        workspace_count: projectData.workspaces.length,
        session_count: projectData.workspaces.reduce(
          (count, workspace) => count + workspace.sessions.length,
          0,
        ),
      });
      const baseWs = projectModel.baseWorkspace;

      runInAction(() => {
        const currentSelection = this.chatboxData.selection;
        const managerModels = normalizeManagerModelsConfig(
          this.projectCollection.settings?.managerModels,
          this.projectCollection.agentModels ?? [],
          this.projectCollection.user?.canUseByok ?? true,
        );
        const nextModelKey = managerModels.primaryModel || MANAGER_BASE_MODEL_KEY;
        const nextThinkLevel =
          currentSelection.type === 'single' && currentSelection.id === nextModelKey
            ? currentSelection.thinkLevel
            : 1;

        this.project = projectModel;
        this.status = 'online';
        this.chatboxData.loadSelection();
        this.chatboxData.setSelection({
          type: 'single',
          id: nextModelKey,
          thinkLevel: nextThinkLevel,
        });
      });

      // 触发 manager 项目的 LSP 初始化
      ipcService.projects.onProjectOpened(projectData.id).catch(() => {});

      this.initRetryAttempt = 0;

      // 解析启动时自动打开的 session id
      const activeId = await measureManagerStartupStage('manager_active_session_read', () =>
        ipcService.projects.getManagerActiveSessionId(),
      );
      const workspace = projectModel.baseWorkspace;
      const activeSession = activeId ? workspace?.findSessionById(activeId) : undefined;
      const fallbackSession = workspace?.managerSessions[0];

      if (activeId && activeSession && workspace) {
        runInAction(() => {
          this.initialActiveSessionId = activeId;
          workspace.selectSession(activeId, { loadHistory: false });
        });
        await measureManagerStartupStage(
          'manager_active_session_write',
          () => ipcService.projects.setManagerActiveSession(activeId),
          { active_session_source: 'stored' },
        );
      } else if (fallbackSession && workspace) {
        runInAction(() => {
          this.initialActiveSessionId = fallbackSession.id;
          workspace.selectSession(fallbackSession.id, { loadHistory: false });
        });
        await measureManagerStartupStage(
          'manager_active_session_write',
          () => ipcService.projects.setManagerActiveSession(fallbackSession.id),
          { active_session_source: 'fallback' },
        );
      }

      logManagerStartupStage('manager_session_ready', 'mark', {
        has_active_session: Boolean(this.session),
        manager_session_count: this.managerSessions.length,
        base_session_count: baseWs?.sessions.length ?? 0,
      });

      void this.preloadChannelSidebarSummaries(baseWs?.sessions ?? []);
      void this.loadChannelSummaries();
    } catch (error) {
      logManagerFailure({
        stage: 'init',
        reason: classifyManagerFailure(error),
        retryAttempt: this.initRetryAttempt,
        errorName: error instanceof Error ? error.name : undefined,
        errorMessage: error instanceof Error ? error.message : String(error),
      });
      runInAction(() => {
        this.status = 'offline';
        this.initialized = false;
      });
      // IPC 偶发抖动时自动按指数退避重试，避免 manager 永久空白
      this.scheduleInitRetry(userId);
    }
  }

  private initRetryAttempt = 0;
  private initRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private static readonly INIT_MAX_RETRIES = 5;

  private scheduleInitRetry(userId: string) {
    if (this.initRetryTimer) return;
    if (this.initRetryAttempt >= ManagerSessionModel.INIT_MAX_RETRIES) {
      return;
    }
    const delayMs = Math.min(1000 * 2 ** this.initRetryAttempt, 10_000);
    this.initRetryAttempt += 1;
    this.initRetryTimer = setTimeout(() => {
      this.initRetryTimer = null;
      if (this.initialized) return;
      void this.init(userId);
    }, delayMs);
  }

  async ensureReady(options: EnsureManagerReadyOptions = {}): Promise<SessionModel | undefined> {
    const { createIfMissing = false } = options;

    const workspace = this.workspace;
    if (!workspace) {
      return undefined;
    }

    if (workspace.activeSession && !workspace.activeSession.gatewayChannelId) {
      return this.prepareSession(workspace.activeSession);
    }

    const latestSession = this.managerSessions[0];
    if (latestSession) {
      workspace.selectSession(latestSession.id);
      return this.prepareSession(latestSession);
    }

    if (!createIfMissing) {
      return undefined;
    }

    try {
      // Manager 空 session 没有 agent run 会驱动 status 结束，必须显式以 completed 创建，
      // 否则后端默认 status='running' 会让 sidebar 的 loading spinner 永久旋转。
      const session = await workspace.createSession({ initialStatus: 'completed' });
      if (session) {
        workspace.selectSession(session.id);
      } else {
        logManagerFailure({
          stage: 'create_session',
          reason: 'empty_result',
        });
      }
      return session ? await this.prepareSession(session) : undefined;
    } catch (error) {
      logManagerFailure({
        stage: 'create_session',
        reason: classifyManagerFailure(error),
        errorName: error instanceof Error ? error.name : undefined,
        errorMessage: error instanceof Error ? error.message : String(error),
      });
      return undefined;
    }
  }

  async ensureSession(): Promise<SessionModel | undefined> {
    return this.ensureReady({ createIfMissing: true });
  }

  getGatewaySourceSession(): SessionModel | undefined {
    const activeSessionId = this.workspace?.activeSessionId;
    const activeSession = activeSessionId
      ? this.workspace?.findSessionById(activeSessionId)
      : this.session;
    if (activeSession?.gatewayChannelId) return undefined;
    return activeSession ?? this.managerSessions[0];
  }

  async loadCurrentViewHistory(): Promise<void> {
    const channelId = this.selectedGatewayChannelId;
    if (channelId) {
      const independentSession = this.getSelectedChannelIndependentSession();
      if (independentSession) {
        await independentSession.loadHistory();
        return;
      }
      await this.loadChannelHistory(channelId);
    } else {
      await this.loadMainHistory();
    }
  }

  async refreshCurrentViewHistory(): Promise<boolean> {
    const channelId = this.selectedGatewayChannelId;
    if (channelId) {
      return this.refreshChannelHistory(channelId);
    }
    return this.refreshMainHistory();
  }

  async loadMoreCurrentViewHistory(): Promise<void> {
    const channelId = this.selectedGatewayChannelId;
    if (channelId) {
      const independentSession = this.getSelectedChannelIndependentSession();
      if (independentSession) {
        await independentSession.loadMoreHistory();
        return;
      }
      await this.loadMoreChannelHistory(channelId);
    } else {
      await this.loadMoreMainHistory();
    }
  }

  async loadMoreAfterCurrentViewHistory(): Promise<void> {
    const session = this.getGatewaySourceSession();
    if (!session) return;
    const channelId = this.selectedGatewayChannelId;
    if (!channelId) {
      await session.loadMoreAfterHistory();
    }
  }

  async loadMainHistory(options?: { force?: boolean; sessionId?: string }): Promise<boolean> {
    const session = options?.sessionId
      ? this.workspace?.findSessionById(options.sessionId)
      : this.getGatewaySourceSession();
    if (!session) return false;
    const sameOwner = this.mainHistorySessionId === session.id;
    if (sameOwner && this.mainHistoryState.isLoading && !options?.force) return false;
    if (sameOwner && this.mainHistoryState.hasLoaded && !options?.force) return false;
    this.releaseCurrentViewLocateOwner();
    const loadGeneration = ++this.mainHistoryLoadGeneration;
    let applied = false;
    runInAction(() => {
      this.mainHistoryState = sameOwner
        ? { ...this.mainHistoryState, isLoading: true }
        : {
            turns: [],
            hasMore: false,
            hasMoreAfter: false,
            isLoading: true,
            hasLoaded: false,
            totalTurnCount: 0,
            loadedStartIndex: 0,
          };
      this.mainHistorySessionId = session.id;
    });
    try {
      const snapshot = await ipcService.sessions.getHistoryWindow(session.id, {
        limit: 80,
        excludeChannels: true,
      });
      if (
        loadGeneration !== this.mainHistoryLoadGeneration ||
        this.mainHistorySessionId !== session.id
      ) {
        return false;
      }
      runInAction(() => {
        this.mainHistoryState = {
          turns: snapshot.turns,
          hasMore: snapshot.hasMoreBefore,
          hasMoreAfter: snapshot.hasMoreAfter,
          isLoading: false,
          hasLoaded: true,
          totalTurnCount: snapshot.totalTurnCount ?? snapshot.turns.length,
          loadedStartIndex: snapshot.loadedStartIndex ?? 0,
        };
        this.mainHistorySessionId = session.id;
        if (!this.selectedGatewayChannelId) {
          this.markMainSessionRead();
        }
        applied = true;
      });
      // Populate persisted reply-thread titles for this session so the Reply
      // Thread header / summary list show them. The manager feed loads via its
      // own history window path and never runs SessionModel.restoreTopicSessions.
      if (typeof session.hydrateThreadTitles === 'function') {
        void session.hydrateThreadTitles();
      }
    } catch (error) {
      if (
        loadGeneration !== this.mainHistoryLoadGeneration ||
        this.mainHistorySessionId !== session.id
      ) {
        return false;
      }
      runInAction(() => {
        this.mainHistoryState = { ...this.mainHistoryState, isLoading: false };
      });
    }
    return applied;
  }

  private async refreshMainHistory(): Promise<boolean> {
    const session = this.getGatewaySourceSession();
    if (!session) return false;
    const sameOwner = this.mainHistorySessionId === session.id;
    if (sameOwner && this.mainHistoryState.isLoading) return false;

    return this.loadMainHistory({ force: true });
  }

  async loadMoreMainHistory(): Promise<void> {
    const session = this.getGatewaySourceSession();
    if (!session) return;
    const requestSessionId = session.id;
    if (this.mainHistorySessionId !== requestSessionId) return;
    const oldestTurn = this.mainHistoryState.turns[0];
    if (!oldestTurn?.userMessageId || !this.mainHistoryState.hasMore) return;
    const loadGeneration = ++this.mainHistoryLoadGeneration;
    runInAction(() => {
      this.mainHistoryState = { ...this.mainHistoryState, isLoading: true };
    });
    try {
      const snapshot = await ipcService.sessions.getHistoryWindow(requestSessionId, {
        cursor: { type: 'before', userMessageId: oldestTurn.userMessageId },
        limit: 50,
        excludeChannels: true,
      });
      if (
        loadGeneration !== this.mainHistoryLoadGeneration ||
        this.mainHistorySessionId !== requestSessionId ||
        this.getGatewaySourceSession()?.id !== requestSessionId
      ) {
        return;
      }
      runInAction(() => {
        this.mainHistoryState = {
          turns: mergeSorted(snapshot.turns, this.mainHistoryState.turns),
          hasMore: snapshot.hasMoreBefore,
          hasMoreAfter: this.mainHistoryState.hasMoreAfter,
          isLoading: false,
          hasLoaded: true,
          totalTurnCount: this.mainHistoryState.totalTurnCount,
          loadedStartIndex: Math.max(
            0,
            this.mainHistoryState.loadedStartIndex - snapshot.turns.length,
          ),
        };
      });
    } catch (error) {
      if (
        loadGeneration !== this.mainHistoryLoadGeneration ||
        this.mainHistorySessionId !== requestSessionId ||
        this.getGatewaySourceSession()?.id !== requestSessionId
      ) {
        return;
      }
      runInAction(() => {
        this.mainHistoryState = { ...this.mainHistoryState, isLoading: false };
      });
    }
  }

  private resolveChannelSessionId(channelId: string): string | undefined {
    const session = this.findIndependentChannelSession(
      channelId, this.workspace?.orderedSessions ?? [],
    );
    if (session) return session.id;
    return this.getGatewaySourceSession()?.id;
  }

  private isIndependentChannelSession(channelId: string): boolean {
    return !!this.findIndependentChannelSession(
      channelId, this.workspace?.orderedSessions ?? [],
    );
  }

  async loadChannelHistory(channelId: string): Promise<void> {
    // Independent IM conversations keep their history on the channel session
    // itself. Loading the manager/channel snapshot below would populate
    // channelHistoryMap, but filteredChatTurns intentionally reads
    // independentSession.chatTurns instead, leaving the feed blank even though
    // getHistoryWindow returned messages.
    const independentSession = this.getSelectedChannelIndependentSession();
    if (
      independentSession &&
      extractChannelChatId(
        normalizeGatewayChannelConversationId(independentSession.gatewayChannelId ?? ''),
      ) === channelId
    ) {
      if (!independentSession.hasLoadedHistoryOnce) {
        await independentSession.loadHistory();
      }
      return;
    }

    const sessionId = this.resolveChannelSessionId(channelId);
    if (!sessionId) return;
    const current = this.channelHistoryMap.get(channelId);
    if (current?.isLoading) return;
    if (current?.hasLoaded) return;
    await this.fetchLatestChannelHistory(channelId, sessionId, current);
  }

  private async refreshChannelHistory(channelId: string): Promise<boolean> {
    const sessionId = this.resolveChannelSessionId(channelId);
    if (!sessionId) return false;
    const current = this.channelHistoryMap.get(channelId);
    if (current?.isLoading) return false;
    return this.fetchLatestChannelHistory(channelId, sessionId, current);
  }

  private async fetchLatestChannelHistory(
    channelId: string,
    sessionId: string,
    current: ViewHistoryState | undefined,
  ): Promise<boolean> {
    const requestEpoch = this.channelHistoryEpoch;
    const createdPlaceholder = !current;
    runInAction(() => {
      if (current) {
        current.isLoading = true;
        return;
      }
      this.channelHistoryMap.set(channelId, {
        turns: [],
        hasMore: false,
        hasMoreAfter: false,
        isLoading: true,
        hasLoaded: false,
        totalTurnCount: 0,
        loadedStartIndex: 0,
      });
    });
    try {
      const isIndependent = this.isIndependentChannelSession(channelId);
      const snapshot = await ipcService.sessions.getHistoryWindow(sessionId, {
        limit: 80,
        channelId: isIndependent ? undefined : channelId,
      });
      if (requestEpoch !== this.channelHistoryEpoch) return false;
      const currentSessionId = this.resolveChannelSessionId(channelId);
      if (currentSessionId !== sessionId) {
        if (createdPlaceholder) {
          runInAction(() => {
            this.channelHistoryMap.delete(channelId);
          });
        }
        return false;
      }
      runInAction(() => {
        this.channelHistoryMap.set(channelId, {
          turns: snapshot.turns,
          hasMore: snapshot.hasMoreBefore,
          hasMoreAfter: snapshot.hasMoreAfter,
          isLoading: false,
          hasLoaded: true,
          totalTurnCount: snapshot.totalTurnCount ?? snapshot.turns.length,
          loadedStartIndex: snapshot.loadedStartIndex ?? 0,
        });
      });
    } catch (error) {
      if (requestEpoch !== this.channelHistoryEpoch) return false;
      if (this.resolveChannelSessionId(channelId) !== sessionId) {
        if (createdPlaceholder) {
          runInAction(() => {
            this.channelHistoryMap.delete(channelId);
          });
        }
        return false;
      }
      runInAction(() => {
        const state = this.channelHistoryMap.get(channelId);
        if (state) state.isLoading = false;
      });
      return false;
    }
    return true;
  }

  async loadMoreChannelHistory(channelId: string): Promise<void> {
    const session = this.getGatewaySourceSession();
    const state = this.channelHistoryMap.get(channelId);
    const oldestTurn = state?.turns[0];
    if (!session || !state?.hasMore || state.isLoading || !oldestTurn?.userMessageId) return;
    const requestSessionId = session.id;
    const boundary = createViewSliceBoundary(state);
    runInAction(() => {
      state.isLoading = true;
    });
    try {
      const snapshot = await ipcService.sessions.getHistoryWindow(session.id, {
        cursor: { type: 'before', userMessageId: oldestTurn.userMessageId },
        limit: 50,
        channelId,
      });
      if (this.getGatewaySourceSession()?.id !== requestSessionId) {
        return;
      }
      runInAction(() => {
        const current = this.channelHistoryMap.get(channelId);
        if (!current) return;
        const nextState = applyViewHistorySnapshot(current, boundary, snapshot, 'prepend');
        if (!nextState) {
          current.isLoading = false;
          return;
        }
        this.channelHistoryMap.set(channelId, nextState);
      });
    } catch (error) {
      if (this.getGatewaySourceSession()?.id !== requestSessionId) {
        return;
      }
      runInAction(() => {
        const current = this.channelHistoryMap.get(channelId);
        if (current) current.isLoading = false;
      });
    }
  }

  async fetchCurrentViewSlice(
    from: number,
    to: number,
    options?: ViewSliceFetchOptions,
  ): Promise<ViewSliceFetchResult> {
    return this.feedLocateCoordinator.fetchCurrentViewSlice(from, to, options);
  }

  private setCurrentViewLoading(channelId: string | null, isLoading: boolean): void {
    runInAction(() => {
      if (channelId) {
        const state = this.channelHistoryMap.get(channelId);
        if (state) state.isLoading = isLoading;
        return;
      }
      this.mainHistoryState = { ...this.mainHistoryState, isLoading };
    });
  }

  async loadHistoryAroundCurrentViewMessage(
    messageId: number,
    options?: { locateTransaction?: ManagerFeedLocateTransactionInput },
  ) {
    return this.feedLocateCoordinator.loadHistoryAroundCurrentViewMessage(messageId, options);
  }

  async loadChannelSummaries(options?: { sessionId?: string }): Promise<void> {
    const sessions: SessionModel[] = options?.sessionId
      ? ([this.workspace?.findSessionById(options.sessionId)].filter(Boolean) as SessionModel[])
      : this.managerSessions;
    if (sessions.length <= 1) {
      await Promise.all(sessions.map(session => this.loadChannelSummariesForSession(session.id)));
      return;
    }

    const generations = new Map(
      sessions.map(session => {
        const loadGeneration = (this.channelSummariesLoadGeneration.get(session.id) ?? 0) + 1;
        this.channelSummariesLoadGeneration.set(session.id, loadGeneration);
        return [session.id, loadGeneration] as const;
      }),
    );
    try {
      const results = await ipcService.sessions.getChannelSummaryBatch(
        sessions.map(session => session.id),
      );
      runInAction(() => {
        for (const result of results) {
          if (
            this.channelSummariesLoadGeneration.get(result.sessionId) !==
            generations.get(result.sessionId)
          ) {
            continue;
          }
          this.applyChannelSummaryState(result.sessionId, result.summaries, result.readState);
        }
      });
    } catch {}
  }

  private async loadChannelSummariesForSession(sessionId: string): Promise<void> {
    const prevGen = this.channelSummariesLoadGeneration.get(sessionId) ?? 0;
    const loadGeneration = prevGen + 1;
    this.channelSummariesLoadGeneration.set(sessionId, loadGeneration);
    try {
      const [summaries, readState] = await Promise.all([
        ipcService.sessions.getChannelSummaries(sessionId),
        ipcService.sessions
          .getGatewayChannelReadState(sessionId)
          .catch((): GatewayChannelReadStateSnapshot | null => null),
      ]);
      if (this.channelSummariesLoadGeneration.get(sessionId) !== loadGeneration) {
        return;
      }
      runInAction(() => {
        this.applyChannelSummaryState(sessionId, summaries, readState);
      });
    } catch {}
  }

  private applyChannelSummaryState(
    sessionId: string,
    summaries: Awaited<ReturnType<typeof ipcService.sessions.getChannelSummaries>>,
    readState: GatewayChannelReadStateSnapshot | null,
  ): void {
    this.dbChannelSummariesBySession.set(sessionId, summaries);
    if (!this.channelReadBaselinesInitializedSessions.has(sessionId)) {
      this.initializeChannelReadBaselines(summaries);
      this.channelReadBaselinesInitializedSessions.add(sessionId);
    }
    if (readState) {
      this.applyGatewayChannelReadState(readState);
    }
  }

  async deleteChannelMessages(channelId: string, ownerSessionId?: string): Promise<void> {
    // Resolve the session that actually owns the channel's DB records.
    // Priority: explicit ownerSessionId > resolveChannelSessionId > getGatewaySourceSession.
    const resolvedId =
      ownerSessionId ??
      this.resolveChannelSessionId(channelId) ??
      this.getGatewaySourceSession()?.id;
    if (!resolvedId) return;
    const ownerSession =
      this.workspace?.findSessionById(resolvedId) ?? this.getGatewaySourceSession();
    if (!ownerSession) return;
    await ipcService.sessions.deleteChannelMessages(ownerSession.id, channelId);
    ownerSession.removeChannelTurns(channelId);
    runInAction(() => {
      this.channelHistoryMap.delete(channelId);
      this.channelReadMessageIds.delete(channelId);
      // Only clear summaries for the owning session, not all sessions.
      const ownerSummaries = this.dbChannelSummariesBySession.get(ownerSession.id);
      if (ownerSummaries) {
        const filtered = ownerSummaries.filter(
          (summary: ChannelSummaryData) => summary.channelId !== channelId,
        );
        if (filtered.length !== ownerSummaries.length) {
          this.dbChannelSummariesBySession.set(ownerSession.id, filtered);
        }
      }
      if (this.selectedGatewayChannelId === channelId) {
        this.selectedGatewayChannelId = null;
      }
    });
    await this.loadMainHistory({ force: true });
    await this.loadChannelSummaries({ sessionId: ownerSession.id });
  }

  private initializeChannelReadBaselines(summaries: readonly ChannelSummaryData[]): void {
    for (const summary of summaries) {
      if (summary.lastMessageId === undefined) continue;
      if (this.channelReadMessageIds.has(summary.channelId)) continue;
      this.channelReadMessageIds.set(summary.channelId, summary.lastMessageId);
    }
  }

  private applyGatewayChannelReadState(state: GatewayChannelReadStateSnapshot): void {
    for (const entry of state.channels ?? []) {
      if (!entry.channelId) continue;
      if (typeof entry.readMessageId !== 'number') continue;
      this.channelReadMessageIds.set(entry.channelId, entry.readMessageId);
    }
  }

  private resolveGatewayChannelReadOwnerSessionId(channelId: string): string | undefined {
    const channel = this.gatewayChannels.find(item => item.channelId === channelId);
    return channel?.sessionId ?? this.session?.id ?? this.managerSessions[0]?.id;
  }

  private markGatewayChannelRead(channelId: string): void {
    const lastMessageId = this.gatewayChannels.find(
      channel => channel.channelId === channelId,
    )?.lastMessageId;
    if (typeof lastMessageId !== 'number') return;
    const previous = this.channelReadMessageIds.get(channelId) ?? 0;
    if (lastMessageId > previous) {
      this.channelReadMessageIds.set(channelId, lastMessageId);
      const ownerSessionId = this.resolveGatewayChannelReadOwnerSessionId(channelId);
      if (ownerSessionId) {
        void ipcService.sessions
          .markGatewayChannelRead(ownerSessionId, channelId, lastMessageId)
          .catch(() => {});
      }
    }
  }

  markGatewayChannelAsRead(channelId: string): void {
    this.markGatewayChannelRead(channelId);
  }

  markGatewayChannelAsUnread(channelId: string): void {
    this.channelReadMessageIds.delete(channelId);
  }

  setManagerManualUnread(sessionId: string, unread: boolean): void {
    if (unread) {
      this.manualUnreadSessionIds.add(sessionId);
    } else {
      this.manualUnreadSessionIds.delete(sessionId);
    }
  }

  isManagerManualUnread(sessionId: string): boolean {
    return this.manualUnreadSessionIds.has(sessionId);
  }

  markMainAsRead(): void {
    const lastMessageId = getLastTurnBoundaryId(this.mainChatTurns);
    if (lastMessageId === undefined) return;
    this.mainReadMessageId = lastMessageId;
  }

  markMainAsUnread(): void {
    this.mainReadMessageId = undefined;
  }

  private markMainSessionRead(): void {
    this.markMainAsRead();
  }

  selectGatewayChannel(channelId: string | null): void {
    if (this.selectedGatewayChannelId) {
      this.markGatewayChannelRead(this.selectedGatewayChannelId);
    }
    this.releaseCurrentViewLocateOwner();
    this.selectedGatewayChannelId = channelId;
    if (channelId) {
      this.markGatewayChannelRead(channelId);
    } else {
      this.markMainSessionRead();
    }
    if (channelId && !this.channelHistoryMap.get(channelId)?.hasLoaded) {
      void this.loadChannelHistory(channelId);
    }
    if (
      !channelId &&
      (!this.mainHistoryState.hasLoaded || !this.currentMainHistoryOwnerMatches())
    ) {
      void this.loadMainHistory();
    }
  }

  preloadChannelSidebarSummaries = async (sessions: readonly SessionModel[]) => {
    const activeSessionId = this.session?.id;
    const eligibleSessions = sessions.filter(
      session => session.id !== activeSessionId && !session.orchestratorSessionId,
    );
    await Promise.all(eligibleSessions.map(session => session.preloadSidebarSummary()));
  };

  private async prepareSession(session: SessionModel): Promise<SessionModel> {
    await session.reloadHistoryIfNeeded();
    void session.messageQueue.load();
    return session;
  }

  async refreshAfterHistoryReset(sessionId: string): Promise<boolean> {
    const currentSession = this.session;
    const embeddedSession = this.embeddedSessionPane.resolvedSession;
    let handled = false;

    if (embeddedSession?.id === sessionId) {
      embeddedSession.invalidatePersistentHistory();
      await embeddedSession.loadHistory({ forceApply: true });
      void embeddedSession.messageQueue.load();
      handled = true;
    }

    if (!currentSession || currentSession.id !== sessionId) return handled;

    currentSession.invalidatePersistentHistory();
    await currentSession.loadHistory({ forceApply: true });
    // Only reload main history when the reset session is a regular manager session,
    // not a gateway channel session (which has its own independent history).
    if (!currentSession.gatewayChannelId) {
      const selectedChannelId = this.selectedGatewayChannelId;
      runInAction(() => {
        this.channelHistoryEpoch += 1;
        this.channelHistoryMap.clear();
      });
      await Promise.all([
        this.loadMainHistory({ force: true }),
        selectedChannelId ? this.loadChannelHistory(selectedChannelId) : Promise.resolve(),
      ]);
    }
    return true;
  }

  /**
   * 切换激活的 manager session：委托 WorkspaceModel.selectSession 处理 stream
   * 暂停/恢复，以及历史重新载入。
   */
  async switchSession(sessionId: string, initialChannelId?: string | null): Promise<void> {
    const workspace = this.workspace;
    if (!workspace) return;

    const session = workspace.findSessionById(sessionId);
    if (!session) return;
    const switchGeneration = ++this.switchSessionGeneration;
    this.pendingCurrentViewFetchAbort?.abort();

    // 记忆离开的 session 的打开状态，便于切回时恢复。
    const leavingSessionId = this.session?.id;
    if (leavingSessionId && leavingSessionId !== sessionId) {
      this.captureOpenState(leavingSessionId);
    }

    workspace.selectSession(sessionId, {
      loadHistory: false,
      loadQueue: false,
    });

    // When no channel is explicitly requested but the target session is itself
    // an IM channel session, derive its channel id so the feed renders the IM
    // conversation instead of the empty manager main thread (e.g. opening an
    // archived IM session, which only carries the session id).
    const hasExplicitChannel = initialChannelId !== undefined;
    const derivedChannelId = hasExplicitChannel
      ? initialChannelId
      : session.gatewayChannelId
        ? extractChannelChatId(normalizeGatewayChannelConversationId(session.gatewayChannelId))
        : null;

    // 切换 manager 后，main 历史的归属 session（getGatewaySourceSession）会立即指向
    // 新 manager，但 mainHistorySessionId 仍停留在上一个 manager，直到 loadMainHistory
    // 真正写入。这段窗口里 currentMainHistoryOwnerMatches() 为 false，导致 mainChatTurns
    // 返回空数组、currentViewHasLoaded 为 false，feed 在历史尚未加载时短暂渲染为空（IM
    // channel 视图下连引导态都不展示，表现为整页空白）。
    // 这里在清场的同一个 action 内，把 main 历史归属同步切到新 manager 并置为 loading，
    // 让 feed 直接进入"正确归属的加载态"，消除"切到旧归属空态"的中间帧。
    const nextMainOwner = session.gatewayChannelId ? this.getGatewaySourceSession() : session;
    runInAction(() => {
      this.embeddedSessionPane.close();
      this.composerHasText = false;
      this.selectedGatewayChannelId = derivedChannelId;
      this.channelHistoryEpoch += 1;
      this.channelHistoryMap.clear();
      // Do NOT clear channelReadMessageIds or channelReadBaselinesInitializedSessions here.
      // Gateway channel read state is shared across all manager sessions; clearing it causes
      // a window where every channel appears unread (green dot flicker) until the async
      // loadChannelSummaries re-initialises the baselines. These maps are only cleared on
      // a full disconnect/reset (see the reset() method below).
      if (nextMainOwner && this.mainHistorySessionId !== nextMainOwner.id) {
        this.mainHistorySessionId = nextMainOwner.id;
        this.mainHistoryState = {
          turns: [],
          hasMore: false,
          hasMoreAfter: false,
          isLoading: true,
          hasLoaded: false,
          totalTurnCount: 0,
          loadedStartIndex: 0,
        };
      }
    });

    await this.prepareSession(session);
    if (!this.isActiveSwitchTarget(workspace, sessionId, switchGeneration)) {
      return;
    }
    if (session.gatewayChannelId) {
      runInAction(() => {
        this.mainHistoryState = {
          turns: [],
          hasMore: false,
          hasMoreAfter: false,
          isLoading: false,
          hasLoaded: true,
          totalTurnCount: 0,
          loadedStartIndex: 0,
        };
        this.mainHistorySessionId = null;
      });
    } else {
      await this.loadInitialMainHistoryForSwitch({
        sessionId,
        switchGeneration,
        locateTransactionKey: this.getInitialMainLocateTransactionKey(sessionId, derivedChannelId),
      });
    }
    if (!this.isActiveSwitchTarget(workspace, sessionId, switchGeneration)) {
      return;
    }
    await this.loadChannelSummaries({ sessionId });
    if (!this.isActiveSwitchTarget(workspace, sessionId, switchGeneration)) {
      return;
    }

    void session.markAsRead({ manual: true });
    // Manager item 的手动未读只代表 main 分区。切到 IM channel 视图（derivedChannelId 存在）
    // 时不应清除，否则与 markMainSessionRead 的 channel 门控不一致，会误清 Manager 绿点。
    if (!derivedChannelId) {
      this.manualUnreadSessionIds.delete(sessionId);
    }

    if (derivedChannelId) {
      this.markGatewayChannelRead(derivedChannelId);
      if (!this.channelHistoryMap.get(derivedChannelId)?.hasLoaded) {
        void this.loadChannelHistory(derivedChannelId);
      }
    }

    // 恢复目标 session 之前记忆的打开状态（右侧 Task 面板 + 选中话题/频道）。
    this.restoreOpenState(sessionId, {
      explicitChannelId: hasExplicitChannel ? derivedChannelId : undefined,
    });

    // 通知主进程切换激活 session（避免快速切换造成的脏写）
    // TODO: setManagerActiveSession 仍被 sidecar/forwardToManager 使用；待 sidecar
    // 改造为基于 session 的路由后再清理
    if (this.isActiveSwitchTarget(workspace, sessionId, switchGeneration)) {
      await ipcService.projects.setManagerActiveSession(sessionId);
    }
  }

  private isActiveSwitchTarget(
    workspace: WorkspaceModel,
    sessionId: string,
    switchGeneration: number,
  ): boolean {
    return (
      switchGeneration === this.switchSessionGeneration && workspace.activeSession?.id === sessionId
    );
  }

  private async loadInitialMainHistoryForSwitch({
    sessionId,
    switchGeneration,
    locateTransactionKey,
  }: {
    sessionId: string;
    switchGeneration: number;
    locateTransactionKey: number | null;
  }): Promise<void> {
    if (locateTransactionKey !== null) {
      await this.resolveRequestedMainFeedLocateTransaction(locateTransactionKey, {
        sessionId,
        channelId: null,
      });
      if (switchGeneration !== this.switchSessionGeneration) {
        return;
      }
      const transaction = this.feedLocateTransaction;
      if (transaction?.key === locateTransactionKey && transaction.phase === 'window-committed') {
        return;
      }
    }

    // Force is required because switchSession pre-marks main history as loading.
    // Without it, loadMainHistory can early-return on "same owner + loading".
    await this.loadMainHistory({ sessionId, force: true });
  }

  private getInitialMainLocateTransactionKey(
    sessionId: string,
    channelId: string | null | undefined,
  ): number | null {
    const transaction = this.feedLocateTransaction;
    if (!transaction) return null;
    if (transaction.phase !== 'requested') return null;
    if (transaction.surface !== 'main') return null;
    if (transaction.sessionId !== sessionId) return null;
    if ((transaction.channelId ?? null) !== (channelId ?? null)) return null;
    if ((channelId ?? null) !== null) return null;
    if (transaction.historyStrategy !== 'around-message') return null;
    return transaction.key;
  }

  private mergeOpenState(sessionId: string, partial: Partial<ManagerSessionOpenState>): void {
    const prev = this.openStateBySession.get(sessionId);
    this.openStateBySession.set(sessionId, {
      embedded: prev?.embedded ?? null,
      channelId: prev?.channelId ?? null,
      taskPanelOpen: prev?.taskPanelOpen ?? false,
      activeTab: prev?.activeTab ?? 'chat',
      replyPanelMessage: prev?.replyPanelMessage ?? null,
      replyPanelFocusKey: prev?.replyPanelFocusKey ?? null,
      ...partial,
    });
  }

  /** 记录某个 manager session 当前的右侧 Task 面板与频道打开状态。 */
  private captureOpenState(sessionId: string): void {
    const pane = this.embeddedSessionPane;
    const embedded =
      pane.selectedSessionRef != null
        ? {
            projectId: pane.selectedSessionRef.projectId,
            projectSource: pane.selectedSessionRef.source,
            sessionId: pane.selectedSessionRef.sessionId,
            hideTopBar: pane.hideTopBar,
          }
        : null;
    // Only persist the selected channelId when the leaving session is itself an
    // IM channel session. For regular manager sessions the selectedGatewayChannelId
    // is a UI overlay that can belong to any channel; saving it would cause the
    // wrong IM feed to reappear when the user comes back to that manager session.
    const leavingSession = this.workspace?.findSessionById(sessionId);
    const channelIdToSave = leavingSession?.gatewayChannelId ? this.selectedGatewayChannelId : null;
    this.mergeOpenState(sessionId, {
      embedded,
      channelId: channelIdToSave,
      taskPanelOpen: appViewModel.activeRightPanel === 'embedded',
    });
  }

  /** 恢复某个 manager session 之前记忆的右侧 Task 面板与频道打开状态。 */
  private restoreOpenState(
    sessionId: string,
    { explicitChannelId }: { explicitChannelId?: string | null },
  ): void {
    const snapshot = this.openStateBySession.get(sessionId);
    if (!snapshot) return;

    // 仅 IM channel session 可以恢复记忆的频道。普通 Manager 历史上可能残留
    // channel overlay 快照；恢复它会让点击 Manager 本体后仍显示旧频道视图，
    // 主历史虽然已经加载成功，界面却表现为整页空白。
    const targetSession = this.workspace?.findSessionById(sessionId);
    if (explicitChannelId === undefined && targetSession?.gatewayChannelId && snapshot.channelId) {
      this.selectGatewayChannel(snapshot.channelId);
    }

    if (snapshot.embedded) {
      this.embeddedSessionPane.openSessionRef(
        {
          source: snapshot.embedded.projectSource,
          projectId: snapshot.embedded.projectId,
          sessionId: snapshot.embedded.sessionId,
        },
        { hideTopBar: snapshot.embedded.hideTopBar },
      );
      if (snapshot.taskPanelOpen) {
        appViewModel.setActiveRightPanel('embedded', { persist: false });
      }
    }
  }

  /** 右侧面板记忆的复合 key：按 manager session + 面板种类隔离，各 manager 互不影响。 */
  private rightPanelMemoKey(sessionId: string | undefined, kind: string): string {
    return `${sessionId ?? ''}::${kind}`;
  }

  /** 读取某 manager 某种面板的记忆宽度（Allotment sizes），无记录返回 undefined。 */
  getRightPanelSizes(sessionId: string | undefined, kind: string): number[] | undefined {
    return this.rightPanelSizesByKind.get(this.rightPanelMemoKey(sessionId, kind));
  }

  /** 记录某 manager 某种面板的分栏宽度（用户拖拽分隔条后调用）。 */
  setRightPanelSizes(sessionId: string | undefined, kind: string, sizes: number[]): void {
    this.rightPanelSizesByKind.set(this.rightPanelMemoKey(sessionId, kind), sizes);
  }

  /** 读取某 manager 话题回复面板的记忆放大状态，无记录返回 false。 */
  getTopicPanelEnlarged(sessionId: string | undefined, kind: string): boolean {
    return this.topicPanelEnlargedByKind.get(this.rightPanelMemoKey(sessionId, kind)) ?? false;
  }

  /** 记录某 manager 话题回复面板的放大状态。 */
  setTopicPanelEnlarged(sessionId: string | undefined, kind: string, enlarged: boolean): void {
    this.topicPanelEnlargedByKind.set(this.rightPanelMemoKey(sessionId, kind), enlarged);
  }

  /**
   * 记录某个 manager session 当前的话题状态（会话 tab + 打开的回复面板），
   * 并关闭回复面板（保持切换 session 时清场的既有行为）。在离开该 session
   * 前调用。
   */
  captureTopicState(sessionId: string): void {
    this.mergeOpenState(sessionId, {
      activeTab: topicStore.activeTab,
      replyPanelMessage: topicStore.replyPanelMessage,
      replyPanelFocusKey: topicStore.replyPanelFocusKey,
    });
    topicStore.closeReplyPanel();
  }

  /** 恢复某个 manager session 之前记忆的话题状态。进入该 session 时调用。 */
  restoreTopicState(sessionId: string): void {
    const snapshot = this.openStateBySession.get(sessionId);
    if (!snapshot) return;
    topicStore.setActiveTab(snapshot.activeTab);
    if (snapshot.replyPanelMessage) {
      topicStore.openReplyPanel(snapshot.replyPanelMessage, {
        focusKey: snapshot.replyPanelFocusKey,
      });
    }
  }

  destroy() {
    this.disposeFeedLocateTransactionReaction?.();
    this.disposeFeedLocateTransactionReaction = null;
    this.embeddedSessionPane.close();
    const workspace = this.workspace;
    if (workspace?.activeSession) {
      workspace.activeSession.pauseStream();
    }
    if (this.initRetryTimer) {
      clearTimeout(this.initRetryTimer);
      this.initRetryTimer = null;
    }
    this.initRetryAttempt = 0;
    this.composerHasText = false;
    this.selectedGatewayChannelId = null;
    this.mainReadMessageId = undefined;
    this.channelHistoryEpoch += 1;
    this.channelHistoryMap.clear();
    this.channelReadMessageIds.clear();
    this.channelReadBaselinesInitializedSessions.clear();
    this.dbChannelSummariesBySession.clear();
    this.initialActiveSessionId = null;
    this.project = null;
    this.status = 'offline';
    this.initialized = false;
  }
}

interface ManagerToolCallMessage {
  type: 'toolCall';
  toolName?: string;
  toolInput?: {
    command?: string;
    operation?: string;
  };
  toolResult?: string;
  toolStatus?: string;
  childTree?: {
    messages?: unknown[];
  };
}

function isManagerToolCallMessage(message: unknown): message is ManagerToolCallMessage {
  return (
    typeof message === 'object' &&
    message !== null &&
    (message as { type?: string }).type === 'toolCall'
  );
}

function getCommandFromTool(message: ManagerToolCallMessage): string | null {
  const { toolName, toolInput } = message;
  if (!toolName || !toolInput) return null;

  const normalizedToolName = toolName.toLowerCase();

  if (
    normalizedToolName === 'bash' ||
    normalizedToolName === 'tool_bash' ||
    normalizedToolName === 'run_shell_command'
  ) {
    return typeof toolInput.command === 'string' ? toolInput.command : null;
  }

  if (
    (normalizedToolName === 'bash_background' || normalizedToolName === 'tool_bash_background') &&
    toolInput.operation === 'execute'
  ) {
    return typeof toolInput.command === 'string' ? toolInput.command : null;
  }

  return null;
}

/**
 * 从 conversationId 中提取 channel 内的 chat id，例如:
 * - `feishu:default:oc_xxx`  -> `oc_xxx`
 * - `slack:T123:C456`        -> `C456`
 * - `feishu:oc_xxx`          -> `oc_xxx`
 */
function extractChannelChatId(conversationId: string): string {
  const segments = conversationId.split(':');
  if (segments.length === 0) return conversationId;
  return segments[segments.length - 1] ?? conversationId;
}

function extractBindingChannelId(
  binding: Pick<GatewayConversationBinding, 'allowListId' | 'conversationId'>,
  conversationId: string,
): string {
  const allowListId = binding.allowListId.trim();
  if (allowListId) return allowListId;
  return extractChannelChatId(conversationId);
}

function toTimestampMs(value: Date | string | number | null | undefined): number | null {
  if (value == null) return null;
  const timestamp =
    value instanceof Date ? value.getTime() : typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

function resolveGatewayChannelTarget(params: {
  channelId: string;
  channelType: string;
  conversationId: string;
  sessionType?: ChannelSessionType;
  handle?: GatewayChannelInfo['handle'];
  header?: ReturnType<typeof parseGatewayHeader>;
  pairedTitle?: string;
  runtimeDisplayName?: string;
}): string {
  const targetDisplayName = params.handle?.target?.displayName;
  const headerTarget = params.header?.target;
  const senderDisplayName = params.handle?.sender?.displayName ?? params.header?.sender;
  const targetLooksLikeSender = Boolean(
    targetDisplayName && senderDisplayName && targetDisplayName === senderDisplayName,
  );
  const isBotDmConversation =
    params.sessionType === 'bot_dm' || params.handle?.sessionType === 'bot_dm';
  if (params.channelType === 'line' && !isBotDmConversation) {
    // A group name must never fall back to the bot or an individual sender's name.
    return [targetDisplayName, params.pairedTitle, headerTarget].find(candidate =>
      candidate?.trim() && candidate !== params.channelId
        && candidate !== `LINE ${params.channelId}` && candidate !== 'LINE',
    ) ?? params.channelId;
  }
  const botDmPrimaryLabel = targetLooksLikeSender
    ? (params.runtimeDisplayName ?? params.pairedTitle)
    : (targetDisplayName ?? params.runtimeDisplayName ?? params.pairedTitle);
  const botDmSecondaryLabel = targetLooksLikeSender
    ? targetDisplayName
    : (params.pairedTitle ?? params.runtimeDisplayName);
  const candidates = [
    isBotDmConversation
      ? botDmPrimaryLabel
      : targetLooksLikeSender
        ? params.pairedTitle
        : targetDisplayName,
    isBotDmConversation
      ? botDmSecondaryLabel
      : targetLooksLikeSender
        ? targetDisplayName
        : params.pairedTitle,
    headerTarget,
    isBotDmConversation ? undefined : params.runtimeDisplayName,
    senderDisplayName,
    params.handle?.sender?.username,
    params.channelId,
  ];
  return (
    candidates.find(candidate => isGatewayDisplayLabel(params.channelType, candidate)) ??
    params.channelId
  );
}

function isGatewayDisplayLabel(channelType: string, value: string | undefined): value is string {
  if (!value) return false;
  if (channelType === 'slack') return !isSlackInternalId(value);
  if (channelType !== 'feishu') return true;
  return !isFeishuInternalId(value);
}

function isSlackInternalId(value: string): boolean {
  return /^[CDG][A-Z0-9]+$/.test(value);
}

function isFeishuInternalId(value: string): boolean {
  return (
    /^(ou|oc|om|on|cli|ouci|u)-[A-Za-z0-9_-]+$/.test(value) ||
    /^(ou|oc|om|on|cli|ouci|u)_[A-Za-z0-9_-]+$/.test(value)
  );
}

function getTurnBoundaryId(turn: ChatTurnData): TurnBoundaryId | undefined {
  if (typeof turn.statusMessageId === 'number' || typeof turn.statusMessageId === 'string') {
    return turn.statusMessageId;
  }
  if (typeof turn.userMessageId === 'number' || typeof turn.userMessageId === 'string') {
    return turn.userMessageId;
  }
  return undefined;
}

function getLastTurnBoundaryId(turns: readonly ChatTurnData[]): TurnBoundaryId | undefined {
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const turn = turns[index];
    if (!turn) continue;
    const boundaryId = getTurnBoundaryId(turn);
    if (boundaryId !== undefined) {
      return boundaryId;
    }
  }
  return undefined;
}

function buildGatewayChannelEntryFromTurn(
  turn: ChatTurnData,
  pairedTitleByConversationId: Map<string, string>,
  pairedTitleByChannelId: Map<string, string>,
  getRuntimeDisplayName?: (
    channelType: string,
    accountId: string,
    conversationId: string,
  ) => string | undefined,
): GatewayChannelInfo | null {
  const channelId = getTurnChannelId(turn);
  if (!channelId) return null;

  const metadata = turn.metadata;
  const handle = metadata?.gateway?.handle;
  const userText = turn.userMessage ? messageSerializer.userMessageToText(turn.userMessage) : '';
  const header = userText ? parseGatewayHeader(userText) : null;
  const conversationId = normalizeGatewayChannelConversationId(
    metadata?.gateway?.conversationId ?? (header ? getGatewayConversationId(header) : channelId),
  );
  const channelType =
    handle?.channelType ?? header?.channelType ?? conversationId.split(':')[0] ?? '';
  const accountId = handle?.accountId ?? getGatewayConversationAccountId(conversationId);
  const pairedTitle =
    pairedTitleByConversationId.get(conversationId) ?? pairedTitleByChannelId.get(channelId);
  const preview = getGatewayTurnVisiblePreview(turn, header?.bodyText);

  return {
    channelId,
    conversationId,
    accountId,
    channelType,
    handle,
    sender:
      handle?.sender?.displayName ||
      handle?.sender?.username ||
      handle?.sender?.id ||
      header?.sender ||
      '',
    target: resolveGatewayChannelTarget({
      channelId,
      channelType,
      conversationId,
      handle,
      header,
      pairedTitle,
      runtimeDisplayName: getRuntimeDisplayName?.(channelType, accountId, conversationId),
    }),
    lastMessage: preview?.text.slice(0, 80) ?? '',
    lastMessageIsFromAgent: preview?.isFromAgent ?? false,
    messageCount: 1,
    lastTimestamp: preview?.timestamp ?? turn.userMessageTimestamp,
    lastMessageId: typeof turn.userMessageId === 'number' ? turn.userMessageId : undefined,
    isLoading: !!turn.wip,
  };
}

function getGatewayTurnVisiblePreview(
  turn: ChatTurnData,
  gatewayBodyText?: string,
): SessionLatestPreview | null {
  const preview = getTurnVisiblePreview(turn);
  if (!preview) return null;
  if (preview.isFromAgent) {
    return {
      text: preview.text,
      timestamp: preview.timestamp,
      isFromAgent: true,
    };
  }
  return {
    text: (gatewayBodyText || preview.text).replace(/\s+/g, ' ').trim(),
    timestamp: preview.timestamp,
    isFromAgent: false,
  };
}

interface SessionLatestPreview {
  text: string;
  timestamp?: number;
  isFromAgent: boolean;
  lastMessageId?: number;
}

function compareSidebarSessionItems(
  a: ManagerSidebarSessionItem,
  b: ManagerSidebarSessionItem,
): number {
  if (a.session.pinned !== b.session.pinned) {
    return a.session.pinned ? -1 : 1;
  }
  if (a.session.pinned && b.session.pinned) {
    const aPinnedAt = a.session.pinnedAt ? new Date(a.session.pinnedAt).getTime() : 0;
    const bPinnedAt = b.session.pinnedAt ? new Date(b.session.pinnedAt).getTime() : 0;
    return bPinnedAt - aPinnedAt;
  }
  return b.activityTimestamp - a.activityTimestamp;
}
