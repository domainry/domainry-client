import type { AttachedImage } from '@verdent/app-shared-ui';
import {
  shouldFallbackSteerFailureToQueue,
  shouldSteerRunningMessage,
} from '@verdent/app-shared-ui/chatbox';
import type {
  ConversationMessageData,
  SessionData,
  SessionSidebarSnapshot,
  SessionStatus,
} from '@verdent/main/types';
import {
  type ActionType,
  AgentStreamEvent,
  AgentUsageMetadata,
  ChatTurnData,
  ConversationMessageMetadata,
  GatewayMessageHandle,
  InteractiveToolInputData,
  isAutoModelKey,
  LegacyThinkLevel,
  NextActionBody,
  PresetThinkLevel,
  SingleThinkLevel,
  TurnBoundaryId,
  UsedPlanRule,
  UserControlBody,
  UserMessageBody,
} from '@verdent/shared';
import {
  ChatTurnStateMachine,
  createRunningSteerEvent,
  findRunningSteerTargetTurnIndex,
  getRunningSteerTargetTurnUserMessageId,
  isLegacyTurnBoundaryId,
  isPresetThinkLevel,
  isSingleThinkLevel,
  isVisibleAgentOutput,
} from '@verdent/shared/functions';
import debug from 'debug';
import { EventEmitter } from 'eventemitter3';
import { throttle } from 'lodash-es';
import { computed, makeAutoObservable, observable } from 'mobx';
import { appViewModel } from '@/components/AppViewModel';
import { ChatboxData, type ModelTierSelection } from '@/components/Chatbox/ChatboxData';
import {
  InputSendSource,
  logFirstTokenFeProcess,
  logFirstTokenFeReceive,
  logInputSend,
  type PromptSource,
  tryLogFirstTokenPerformance,
} from '../components/Chatbox/logChatbox';
import {
  logToolCallDisplay,
  logToolCallDuration,
} from '../components/ChatMessage/utils/logToolCall';
import { resolveProjectTurnIndexByMessageId } from '../components/ChatMessage/utils/projectMessageLocate';
import { extractProjectPreviewCandidate } from '../services/editor/projectPreviewTarget';
import { ipcService } from '../services/IPCService';
import { hasImageContent } from '../utils/FileTypeUtils';
import { logger } from '../utils/logger';
import { normalizeMessageForRuntime } from '../utils/sessionCreateMode';
import { telemetry } from '../utils/telemetry';
import { getAgentSessionId } from '../utils/telemetryUtils';
import { getDefaultThinkLevel } from '../utils/thinkLevel';
import { isManagerWindow } from '../utils/windowRuntime';
import { appController } from './AppController';
import { MessageOutbox } from './MessageOutbox';
import { MessageQueueModel } from './MessageQueueModel';
import {
  type SessionHistoryCache,
  type SessionHistoryCacheScope,
  type SessionHistorySnapshot,
  type SessionModelOptions,
  type SessionTransport,
  toSessionHistoryRevision,
} from './modelTransport';
import type { ProjectSourceKind } from './projectSource';
import { ScrollController } from './ScrollController';
import { isOlderSessionData } from './sessionDataFreshness';
import {
  resolveSnapshotVersionState,
  shouldSkipHistorySnapshotApplication,
} from './sessionHistorySnapshot';
import {
  getGatewayChannelListSortMs,
  resolveSessionSidebarActivityTimestamp,
} from './sessionSidebarActivity';
import { getLatestVisibleSessionPreview, type TurnVisiblePreview } from './sessionVisiblePreview';
import { topicStore } from './TopicStore';
import { type TurnTelemetrySnapshot, TurnTelemetrySnapshotStore } from './TurnTelemetrySnapshot';

const log = debug('verdent:session-model');

const EMPTY_PENDING_TURNS: readonly ChatTurnData[] = Object.freeze([]);

function isDiskCapacityError(error: unknown): boolean {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = error.code;
    if (code === 'ENOSPC' || code === 'EDQUOT') return true;
  }
  const message = error instanceof Error ? error.message : String(error);
  return /ENOSPC|EDQUOT|no space left on device/i.test(message);
}

function mergeConversationMessageMetadata(
  baseMetadata: ConversationMessageMetadata | null | undefined,
  incomingMetadata: ConversationMessageMetadata | null | undefined,
): ConversationMessageMetadata | null | undefined {
  if (!baseMetadata) return incomingMetadata;
  if (!incomingMetadata) return baseMetadata;
  return {
    ...baseMetadata,
    ...incomingMetadata,
  };
}

export interface SessionEvent {
  resumed: (parentMsgId: number | null | undefined) => void;
  webPreviewToolSucceeded: (event: { treeId: string; toolCallId: string }) => void;
}

export interface TelemetryContext {
  from: 'manager' | 'home';
  page: string;
  promptSource?: PromptSource;
}

export type ProjectMessageLocateResult =
  | {
      status: 'found';
      messageId: number;
      localTurnIndex: number;
      globalTurnIndex: number;
      loadedStartIndex: number;
      loadedEndIndex: number;
      totalTurnCount: number;
    }
  | { status: 'not-found'; messageId: number };

type SessionSidebarSummary = SessionSidebarSnapshot;
type SessionDataWithSidebarSnapshot = SessionData & {
  sidebarSnapshot?: SessionSidebarSnapshot | null;
};

function isSessionStatus(value: unknown): value is SessionStatus {
  return value === 'pending' || value === 'running' || value === 'completed' || value === 'error';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isSessionDataWithSidebarSnapshot(value: unknown): value is SessionDataWithSidebarSnapshot {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.projectId === 'number' &&
    isSessionStatus(value.status)
  );
}

type ChatboxAgentConfigBase = {
  agentModel?: string;
  planModel?: string;
  reviewModel?: string;
  modelTierSelection?: ModelTierSelection;
  // `'longrun'` flows through `agentMode` once `@verdent/shared` widens the
  // SessionMode union; the frontend reads `lastTurn.agentMode` into this
  // shape, so this local copy must mirror the widening or typecheck fails on
  // every call site that assigns chat config (ChatPane / NewTaskView /
  // multiModelSend / SessionModel.lastModelConfig).
  mode?: 'normal' | 'plan' | 'manager' | 'longrun';
  planRules?: UsedPlanRule[];
};

export type ChatboxAgentConfigData = ChatboxAgentConfigBase &
  (SingleThinkLevel | PresetThinkLevel | LegacyThinkLevel);

type ReduceMessageSource = 'live' | 'replay';

interface PendingRenderCompleteAck {
  userMessageId: TurnBoundaryId;
}

type ChatTurnWithPresetFields = ChatTurnData & {
  presetId?: string;
  multiModelEnabled?: boolean;
};

type BufferedHistoryBootstrapEvent =
  | {
      kind: 'stream';
      data: AgentStreamEvent;
      seq: number;
      mainReceivedAt?: number;
      mainSendTimestamp?: number;
    }
  | {
      kind: 'checkpoint';
      payload: {
        turnUserMessageId: TurnBoundaryId;
        messageId: TurnBoundaryId;
        checkpointId: string;
        checkpointType: 'user' | 'control';
        toolUseId?: string;
      };
    }
  | {
      kind: 'db-message';
      message: ConversationMessageData;
    }
  | {
      kind: 'turn-metadata';
      statusMessageId: TurnBoundaryId;
      metadata: ConversationMessageMetadata | null;
    };

/**
 * Session 级别的内存模型，处理 session 内的数据
 */
const BATCH_UPDATE_INTERVAL = 200;
const STREAM_SUBSCRIBE_RETRY_DELAY_MS = 1000;

export class SessionModel {
  telemetryContext: TelemetryContext | null = null;
  runTelemetryContext: TelemetryContext | null = null;
  /** Source-aware transport: local Electron IPC or cloud container tRPC. */
  private readonly transport: SessionTransport;
  readonly sourceKind: ProjectSourceKind;

  private readonly historyCache: SessionHistoryCache | undefined;
  private readonly historyCacheScope: Omit<SessionHistoryCacheScope, 'sessionId'> | undefined;
  private readonly onMetadataChange: ((sessionId: string) => void) | undefined;
  private restoredFromPersistentHistory = false;
  // only for internal use, to use fields outside of this class, please add getters
  private sessionData: SessionData;
  private chatTurnStateMachine = new ChatTurnStateMachine();
  private streamSubscribed = false;
  private streamSubscribeRequested = false;
  private streamSubscribeAttempt = 0;
  private streamSubscribeRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private historyLoadAttempt = 0;
  private historyLoadInFlight: {
    lifecycleGeneration: number | undefined;
    promise: Promise<boolean>;
  } | null = null;
  private initializeInFlight: Promise<boolean> | null = null;
  private initializeRequested = false;
  private lifecycleGeneration = 0;
  /**
   * Disposers for external listeners (container status, etc.). Released in
   * {@link destroy} to avoid leaking when the model is replaced.
   */
  private disposers: Array<() => void> = [];
  /** True while {@link handleContainerSwitch} is mid-flight; coalesces near-simultaneous reset+reconnect. */
  private containerSwitchInFlight = false;
  private pendingChatTurns: ChatTurnData[] | null = null;
  // Optimistic UI: stable React identity for the locally-inserted user-message
  // turn that precedes the main-process round-trip. Kept in sync with the
  // `clientTurnKey` field on that turn so we can locate and merge/rollback it.
  // Cleared when the real user-message event from main replaces it, or when
  // sendMessage IPC fails and we roll back.
  private optimisticClientTurnKey: string | null = null;
  private isHistoryBootstrapping = false;
  private bufferedHistoryBootstrapEvents: BufferedHistoryBootstrapEvent[] = [];
  // Buffer checkpoint updates whose turn hasn't been reconciled yet. The backend
  // may emit `updateCheckpoint` with the real DB userMessageId before the
  // `user-message` event merges it into the optimistic turn — without this buffer
  // those checkpoint ids would be dropped and the turn would lack
  // `userCheckpointId` until the user manually reloads history.
  private pendingUserCheckpointByTurnUserMessageId = new Map<TurnBoundaryId, string>();
  private pendingControlCheckpointsByMessageId = new Map<
    TurnBoundaryId,
    { checkpointId: string; messageId: number; toolUseId: string }[]
  >();
  private manualUnread = false;
  private cachedHistoricalTurns: ChatTurnData[] = [];
  private cachedHistoricalLength = 0;
  /**
   * In-flight optimistic send outbox. Independent from `pendingChatTurns`
   * (which is the live virtual-window staging buffer for confirmed/streaming
   * turns); pendingOutbox is keyed by content signature and resolved when the
   * server's echoed `user-message` event arrives.
   */
  readonly pendingOutbox = new MessageOutbox();
  /** Frozen per-turn telemetry values, keyed by user message timestamp. */
  private readonly turnTelemetrySnapshots = new TurnTelemetrySnapshotStore();
  private sidebarSnapshot: SessionSidebarSnapshot | null = null;
  private sidebarSummary: SessionSidebarSummary | null = null;
  private sidebarSummaryLoading = false;
  chatTurns: ChatTurnData[] = [];
  hasMoreHistory = false;
  isLoadingHistory = false;
  hasLoadedHistoryOnce = false;
  historyLoadNeedsRetry = false;
  streamSeq = 0;
  historyVersion: number | undefined = undefined;
  hasMoreAfterHistory = false;

  /**
   * AbortController for the in-flight fetchSlice request.
   * New fetchSlice calls abort the previous one to avoid stale writes.
   * Method A: cancel-and-replace — prevents silent drops during fast scrolling.
   */
  private pendingFetchAbort: AbortController | null = null;

  /**
   * Sparse virtual window state: global turn count from DB (set on initial load).
   * When 0, the virtual window falls back to chatTurns.length (legacy / ts-agent).
   */
  totalTurnCount = 0;
  /** Global index of the first turn in chatTurns (0-based). */
  loadedStartIndex = 0;
  /** Global index one past the last turn in chatTurns (exclusive). */
  loadedEndIndex = 0;

  loading = false;
  stopping = false;
  isDeleting = false;
  /**
   * Synthetic "generating" flag used when a message is sent before the
   * container is ready. The UI treats this the same as `status === 'running'`
   * to show the generating indicator. Cleared automatically once the real
   * agent run begins (status transitions to 'running') or on timeout/failure.
   */
  preReadyGenerating = false;
  scrollController = new ScrollController();
  events = new EventEmitter<SessionEvent>();
  chatboxData: ChatboxData;
  activePlanModeSource: TurnTelemetrySnapshot['planModeSource'];
  planChatboxData: ChatboxData | null = null;
  codeReviewChatboxData: ChatboxData | null = null;
  reviewFixChatboxData: ChatboxData | null = null;
  planDrafts = new Map<string, string>();
  private toolCallStartTimestamps = new Map<string, number>();
  private toolCallDetailNames = new Map<string, string>();
  /** 工具入参缓存：与 tool_result 对齐 id，供 duration 埋点判定 is_integration */
  private toolCallBodies = new Map<string, Record<string, unknown>>();
  /** 避免 tool_use 流式重复打 display 埋点 */
  private toolCallDisplayLogged = new Set<string>();
  /** One first-visible-output ACK per turn, independent of working-tree placeholders. */
  private firstVisibleOutputAckedTurnIds = new Set<TurnBoundaryId>();
  messageQueue: MessageQueueModel;
  private steeringQueueMessagePromises = new Map<string, Promise<'sent' | 'queued'>>();

  get id() {
    return this.sessionData.id;
  }

  get hasUsableHistoryCache() {
    return (
      this.hasLoadedHistoryOnce &&
      (!this.historyLoadNeedsRetry || this.chatTurns.length > 0)
    );
  }

  get name() {
    return this.sessionData.name;
  }

  get isLongRun(): boolean {
    return this.sessionData.isLongRun ?? false;
  }

  get isLongRunContext(): boolean {
    if (this.isLongRun) return true;

    // Mirror backend fallback semantics: a session is treated as LongRun-
    // managed when the *first* user message in the session was sent in
    // LongRun mode. Looking at the latest turn would incorrectly flip
    // legacy LongRun sessions back to "normal" the moment a follow-up
    // message arrives in a different mode, dropping Goal mode lock,
    // sidebar nesting and task card context along the way.
    const firstTurn = this.chatTurns[0];
    return firstTurn?.agentMode === 'longrun' || firstTurn?.userMessage?.mode === 'longrun';
  }

  /** Optimistic in-flight sends rendered as turns; empty when outbox is idle. */
  get pendingTurns(): readonly ChatTurnData[] {
    if (!this.pendingOutbox.hasPending) return EMPTY_PENDING_TURNS;
    return this.pendingOutbox.asTurns();
  }

  get createdAt() {
    return this.sessionData.createdAt;
  }

  /**
   * @deprecated use workspace type instead
   */
  get isMainRepo() {
    return this.sessionData.workingDirMode === 'base';
  }

  get projectId() {
    return this.sessionData.projectId;
  }

  get multiModelKey() {
    return this.sessionData.multiModelKey;
  }

  get gatewayChannelId() {
    return this.sessionData.gatewayChannelId;
  }

  get resourceBucketId() {
    return this.sessionData.resourceBucketId;
  }

  get baseCommitHash() {
    return this.sessionData.baseCommitHash;
  }

  get mergedChildSessionId() {
    return this.sessionData.mergedChildSessionId;
  }

  get agentFactoryAgentId() {
    return this.sessionData.agentFactoryAgentId ?? null;
  }

  get agentFactoryAgentName() {
    return this.sessionData.agentFactoryAgentName ?? null;
  }

  get agentFactoryAvatarUrl() {
    return this.sessionData.agentFactoryAvatarUrl ?? null;
  }

  get canChangeAgent() {
    return this.sessionData.status !== 'running' && !this.isLongRun;
  }

  setMergedChildSessionId = (mergedChildSessionId: string | null) => {
    this.updateSessionData({
      ...this.sessionData,
      mergedChildSessionId,
    });
  };

  get runStartedAt() {
    return this.sessionData.runStartedAt;
  }

  get updatedAt() {
    return this.sessionData.updatedAt;
  }

  get latestProjectPreviewCandidate() {
    for (let index = this.chatTurns.length - 1; index >= 0; index--) {
      const turn = this.chatTurns[index];
      if (!turn || turn.wip) continue;
      const candidate = extractProjectPreviewCandidate(
        turn.agentWorkingTree.messages,
        this.sourceKind,
      );
      if (candidate) {
        return {
          candidate,
          producedAt:
            turn.assistantTimestamp ??
            turn.userMessageTimestamp ??
            this.updatedAt.getTime(),
        };
      }
    }
    return null;
  }

  get latestVisiblePreview(): TurnVisiblePreview | null {
    const orchestratorSession: SessionModel | undefined = this.orchestratorSessionId
      ? appController.getProjectByRef({
          source: this.sourceKind,
          projectId: this.projectId,
        })?.findSessionById(this.orchestratorSessionId)
      : undefined;
    return getLatestVisibleSessionPreview(this.chatTurns, {
      managerTaskResponseContext: {
        isManagerWorkerSession: Boolean(
          this.orchestratorSessionId?.trim() &&
            !this.gatewayChannelId?.trim() &&
            orchestratorSession?.isLongRunContext !== true,
        ),
      },
    });
  }

  get latestSidebarVisiblePreview(): TurnVisiblePreview | null {
    const orchestratorSession: SessionModel | undefined = this.orchestratorSessionId
      ? appController.getProjectByRef({
          source: this.sourceKind,
          projectId: this.projectId,
        })?.findSessionById(this.orchestratorSessionId)
      : undefined;
    return getLatestVisibleSessionPreview(this.chatTurns, {
      excludeChannels: !this.gatewayChannelId,
      managerTaskResponseContext: {
        isManagerWorkerSession: Boolean(
          this.orchestratorSessionId?.trim() &&
            !this.gatewayChannelId?.trim() &&
            orchestratorSession?.isLongRunContext !== true,
        ),
      },
    });
  }

  get latestVisibleMessageText() {
    return this.latestVisiblePreview?.text ?? null;
  }

  get latestVisibleMessageTimestamp() {
    return this.latestVisiblePreview?.timestamp;
  }

  get lastActivityAt(): Date | null {
    const timestamp = resolveSessionSidebarActivityTimestamp(
      this.sidebarSnapshot,
      this.runStartedAt,
      this.createdAt,
    );
    if (timestamp > 0) {
      return new Date(timestamp);
    }
    return null;
  }

  get sidebarActivityTimestamp() {
    return this.sidebarSnapshot?.previewTimestamp;
  }

  /**
   * IM channel 侧边栏列表排序：与 {@link getGatewayChannelListSortMs} 同源，仅 snapshot。
   */
  get gatewayChannelListSortTimestamp(): number {
    return getGatewayChannelListSortMs(this.sidebarSnapshot);
  }

  get sidebarPreviewText() {
    if (this.latestSidebarVisiblePreview) {
      return this.latestSidebarVisiblePreview.text;
    }
    return this.sidebarSnapshot?.previewText ?? this.sidebarSummary?.previewText ?? null;
  }

  get sidebarPreviewTimestamp() {
    if (this.latestSidebarVisiblePreview?.timestamp !== undefined) {
      return this.latestSidebarVisiblePreview.timestamp;
    }
    return this.sidebarSnapshot?.previewTimestamp ?? this.sidebarSummary?.previewTimestamp;
  }

  get sidebarPreviewIsFromAgent() {
    if (this.latestSidebarVisiblePreview) {
      return this.latestSidebarVisiblePreview.isFromAgent;
    }
    return (
      this.sidebarSnapshot?.previewIsFromAgent ?? this.sidebarSummary?.previewIsFromAgent ?? false
    );
  }

  get sidebarGatewayHandle() {
    if (this.chatTurns.length > 0) {
      const handle = findLatestGatewayHandle(this.chatTurns);
      if (handle) return handle;
    }
    return this.sidebarSnapshot?.gatewayHandle ?? this.sidebarSummary?.gatewayHandle;
  }

  /**
   * @deprecated use workspace path instead
   */
  get workingDir() {
    return this.sessionData.workingDir;
  }

  /** normalized status */
  get status(): SessionStatus {
    if (this.preReadyGenerating && this.sessionData.status !== 'running') {
      return 'running';
    }
    return this.sessionData.status;
  }

  setPreReadyGenerating = (value: boolean) => {
    if (this.preReadyGenerating === value) return;
    this.preReadyGenerating = value;
    this.onMetadataChange?.(this.id);
  };

  get pendingOptimisticTurnKey(): string | null {
    return this.optimisticClientTurnKey;
  }

  get unread(): boolean {
    return this.sessionData.unread;
  }

  get pinned(): boolean {
    return this.sessionData.pinned;
  }

  get archived(): boolean {
    return this.sessionData.archived;
  }

  set archived(value: boolean) {
    if (this.sessionData.archived === value) return;
    this.sessionData.archived = value;
    this.onMetadataChange?.(this.id);
  }

  get pinnedAt(): Date | null {
    return this.sessionData.pinnedAt ?? null;
  }

  get parentSessionId() {
    return this.sessionData.parentSessionId;
  }

  get forkedBeforeMessageId() {
    return this.sessionData.forkedBeforeMessageId;
  }

  get forkSourceWorkspaceId() {
    return this.sessionData.forkSourceWorkspaceId;
  }

  get tsAgentTouched() {
    return this.sessionData.tsAgentTouched;
  }

  get orchestratorSessionId() {
    return this.sessionData.orchestratorSessionId;
  }

  get agentSessionId() {
    return this.sessionData.agentSessionId;
  }

  /** Get tag IDs as array (parsed from comma-separated string) */
  get tagIds(): string[] {
    const tagIdsStr = this.sessionData.tagIds;
    if (!tagIdsStr) return [];
    return tagIdsStr
      .split(',')
      .map(id => id.trim())
      .filter(id => id.length > 0);
  }

  get lastModelConfig(): ChatboxAgentConfigData | undefined {
    if (!this.lastTurn) return undefined;

    const base: ChatboxAgentConfigBase = {
      agentModel: this.lastTurn.agentModel,
      planModel: this.lastTurn.planModel,
      reviewModel: this.lastTurn.reviewModel,
      mode: this.lastTurn.agentMode ?? 'normal',
    };

    log(
      'lastModelConfig sessionId=%s turnAgentModel=%s turnPlanModel=%s turnReviewModel=%s turnMode=%s',
      this.id,
      this.lastTurn.agentModel ?? '<none>',
      this.lastTurn.planModel ?? '<none>',
      this.lastTurn.reviewModel ?? '<none>',
      this.lastTurn.agentMode ?? 'normal',
    );

    if (isPresetThinkLevel(this.lastTurn)) {
      return {
        ...base,
        thinkLevel: this.lastTurn.thinkLevel,
        presetId: this.lastTurn.presetId,
      };
    }

    if (isSingleThinkLevel(this.lastTurn)) {
      return {
        ...base,
        thinkLevel: this.lastTurn.thinkLevel,
      };
    }

    return base;
  }

  /**
   * Stable slice of all turns except the last one.
   * During streaming only the last turn changes, so this returns a stable array ref
   * as long as the historical portion doesn't change.
   */
  get historicalTurns(): ChatTurnData[] {
    const turns = this.chatTurns;
    const histLen = Math.max(0, turns.length - 1);

    // Reuse cached array if the historical portion hasn't changed
    if (
      histLen === this.cachedHistoricalLength &&
      histLen > 0 &&
      turns[histLen - 1] === this.cachedHistoricalTurns[histLen - 1]
    ) {
      return this.cachedHistoricalTurns;
    }

    const result = histLen === 0 ? [] : turns.slice(0, histLen);
    this.cachedHistoricalTurns = result;
    this.cachedHistoricalLength = histLen;
    return result;
  }

  /**
   * The currently active (last) turn, updated at high frequency during streaming.
   */
  get activeTurn(): ChatTurnData | undefined {
    const turns = this.chatTurns;
    return turns.length > 0 ? turns[turns.length - 1] : undefined;
  }

  get lastTurn(): ChatTurnData | undefined {
    return this.chatTurns[this.chatTurns.length - 1];
  }

  clearPermissionPending(toolCallId?: string) {
    const turn = this.lastTurn;
    if (!turn) return;
    const lastIndex = this.chatTurns.length - 1;
    const nextTurns = [...this.chatTurns];

    if (toolCallId && turn.permissionPendings) {
      const { [toolCallId]: _, ...rest } = turn.permissionPendings;
      nextTurns[lastIndex] = {
        ...turn,
        permissionPendings: Object.keys(rest).length > 0 ? rest : undefined,
      };
    } else {
      nextTurns[lastIndex] = {
        ...turn,
        permissionPendings: undefined,
      };
    }

    this.chatTurns = nextTurns;
  }

  get nextActions(): NextActionBody[] {
    return this.lastTurn?.nextActions ?? [];
  }

  /**
   * MobX computed: cached until `chatTurns` ref changes, no re-scan on every send.
   * Caps scan at the latest 200 turns to prevent UI freeze in extreme-length sessions.
   */
  get hasImageContext(): boolean {
    const turns = this.chatTurns;
    const start = Math.max(0, turns.length - 200);
    for (let i = turns.length - 1; i >= start; i--) {
      const msg = turns[i].userMessage;
      if (msg && hasImageContent(msg.content)) return true;
    }
    return false;
  }

  get lastUsage(): AgentUsageMetadata | undefined {
    for (let i = this.chatTurns.length - 1; i >= 0; i--) {
      const turn = this.chatTurns[i];
      if (turn.usage) {
        return turn.usage;
      }
    }
    return undefined;
  }

  constructor(sessionData: SessionDataWithSidebarSnapshot, options: SessionModelOptions = {}) {
    this.transport = options.transport ?? ipcService;
    this.sourceKind = options.sourceKind ?? 'local';

    this.historyCache = options.historyCache;
    this.historyCacheScope = options.historyCacheScope;
    this.onMetadataChange = options.onMetadataChange;
    this.sidebarSnapshot = sessionData.sidebarSnapshot ?? null;
    const { sidebarSnapshot: _sidebarSnapshot, ...baseSessionData } = sessionData;
    this.sessionData = baseSessionData;
    this.chatboxData = new ChatboxData();
    this.messageQueue = new MessageQueueModel(sessionData.id, this.transport);
    this.chatboxData.sessionId = sessionData.id;
    this.chatboxData.enableSync(sessionData.id);
    makeAutoObservable(this, {
      // @ts-expect-error mobx doesn't support ref for private fields
      sessionData: observable.ref,
      sidebarSnapshot: observable.ref,
      sidebarSummary: observable.ref,
      chatTurns: observable.ref,
      hasMoreHistory: observable,
      isLoadingHistory: observable,
      hasLoadedHistoryOnce: observable,
      historyLoadNeedsRetry: observable,
      hasUsableHistoryCache: computed,
      streamSeq: observable,
      historyVersion: observable,
      hasMoreAfterHistory: observable,
      totalTurnCount: observable,
      loadedStartIndex: observable,
      loadedEndIndex: observable,
      loading: observable,
      stopping: observable,
      isDeleting: observable,
      preReadyGenerating: observable,
      telemetryContext: observable.ref,
      runTelemetryContext: observable.ref,
      scrollController: false,
      cachedHistoricalTurns: false,
      cachedHistoricalLength: false,
      streamSubscribeRequested: false,
      streamSubscribeRetryTimer: false,
      historyLoadAttempt: false,
      historyLoadInFlight: false,
      loadHistoryFromTransport: false,
      historyCache: false,
      historyCacheScope: false,
      onMetadataChange: false,
      restoredFromPersistentHistory: false,
      pendingChatTurns: false,
      initializeInFlight: false,
      initializeRequested: false,
      lifecycleGeneration: false,
      pendingOutbox: false,
      turnTelemetrySnapshots: false,
      firstVisibleOutputAckedTurnIds: false,
      pendingTurns: computed,
      flushChatTurns: false,
      lastModelConfig: computed,
      historicalTurns: computed,
      activeTurn: computed,
      chatboxData: observable.ref,
      planChatboxData: observable.ref,
      codeReviewChatboxData: observable.ref,
      reviewFixChatboxData: observable.ref,
      planDrafts: observable.shallow,
      steeringQueueMessagePromises: observable.shallow,
      messageQueue: observable.ref,
      transport: false,
      sourceKind: false,
    });

    // Container-backed sessions (cloud / web) differentiate container id swap
    // (full reload + re-subscribe) from plain WS reconnect (re-subscribe only).
    // Local Electron-IPC sessions use a no-op lifecycle and skip this entirely.

  }

  setTelemetryContext = (context: TelemetryContext | null) => {
    this.telemetryContext = context;
  };

  private getDefaultTelemetryContext = (): TelemetryContext => {
    if (this.id === appController.managerSession.session?.id) {
      return { from: 'manager', page: 'manager' };
    }

    return {
      from: isManagerWindow() ? 'manager' : 'home',
      page: 'work',
    };
  };

  getCurrentTelemetryContext = (): TelemetryContext => {
    return this.runTelemetryContext ?? this.telemetryContext ?? this.getDefaultTelemetryContext();
  };

  private beginTelemetryRun = (context: TelemetryContext) => {
    this.runTelemetryContext = context;
  };

  clearTelemetryRun = () => {
    this.runTelemetryContext = null;
  };

  beginTurnTelemetrySnapshot = (snapshot: TurnTelemetrySnapshot): TurnTelemetrySnapshot => {
    if (snapshot.message.mode === 'plan' && snapshot.planModeSource === undefined) {
      snapshot.planModeSource = this.chatboxData.planModeSource ?? this.activePlanModeSource;
    }
    const storedSnapshot = this.turnTelemetrySnapshots.begin(snapshot);
    this.activePlanModeSource = storedSnapshot.planModeSource;
    return storedSnapshot;
  };

  getTurnTelemetrySnapshot = (startTimestamp: number | undefined): TurnTelemetrySnapshot | undefined => {
    return this.turnTelemetrySnapshots.get(startTimestamp);
  };

  markTurnInputSendLogged = (startTimestamp: number) => {
    this.turnTelemetrySnapshots.markInputSendLogged(startTimestamp);
  };

  markTurnHasSteer = (startTimestamp: number | undefined) => {
    this.turnTelemetrySnapshots.markSteer(startTimestamp);
  };

  markTurnHasSteerByUserMessageId = (
    userMessageId: TurnBoundaryId | null | undefined,
    turns: readonly ChatTurnData[] = this.pendingChatTurns ?? this.chatTurns,
  ): boolean => {
    if (userMessageId === null || userMessageId === undefined) return false;
    const targetIndex = findRunningSteerTargetTurnIndex(turns, userMessageId);
    if (targetIndex === -1) return false;
    this.markTurnHasSteer(turns[targetIndex].userMessageTimestamp);
    return true;
  };

  markCurrentTurnHasSteer = () => {
    this.markTurnHasSteer(this.lastTurn?.userMessageTimestamp);
  };

  hasCurrentTurnSteer = (): boolean => {
    return this.turnTelemetrySnapshots.hasSteer(this.lastTurn?.userMessageTimestamp);
  };

  lateFillTurnResolvedModel = (startTimestamp: number | undefined, resolvedModel: string) => {
    this.turnTelemetrySnapshots.lateFillResolvedModel(startTimestamp, resolvedModel);
  };

  lateFillTurnAutoRoutingCandidates = (
    startTimestamp: number | undefined,
    candidates: string[] | undefined,
  ) => {
    this.turnTelemetrySnapshots.lateFillAutoRoutingCandidates(startTimestamp, candidates);
  };

  hasLoggedTurnInputSendForSource = (source: InputSendSource): boolean => {
    return this.turnTelemetrySnapshots.hasLoggedInputSendForSource(source);
  };

  clearTurnTelemetrySnapshot = (startTimestamp: number) => {
    this.turnTelemetrySnapshots.clear(startTimestamp);
  };

  logInputSendWithContext = (
    message: UserMessageBody,
    source: InputSendSource,
    telemetryContext: TelemetryContext,
    promptSource: PromptSource = 'user',
  ) => {
    this.beginTelemetryRun(telemetryContext);
    logInputSend(this, message, source, telemetryContext.page, promptSource);
  };

  logQueuedInputSend = (message: UserMessageBody, source: InputSendSource) => {
    this.logInputSendWithContext(message, source, this.getCurrentTelemetryContext(), 'user');
  };

  updateChatboxAgentConfigData = (data: Partial<ChatboxAgentConfigData>) => {
    log(
      'updateChatboxAgentConfigData sessionId=%s configedByUser=%s incomingAgentModel=%s incomingPlanModel=%s incomingReviewModel=%s incomingMode=%s currentChatboxAgentModel=%s',
      this.id,
      this.chatboxData.configedByUser,
      data.agentModel ?? '<none>',
      data.planModel ?? '<none>',
      data.reviewModel ?? '<none>',
      data.mode ?? '<none>',
      this.chatboxData.agentModel ?? '<none>',
    );

    if (isAutoModelKey(data.agentModel)) {
      this.chatboxData.setUserConfiged();
    }

    if (data.planRules && data.planRules.length > 0) {
      this.chatboxData.setSelectedPlanRules(data.planRules);
    }
    if (isPresetThinkLevel(data)) {
      const preset = appController.presetModel.findPreset(data.presetId);
      if (preset) {
        const agentModel = appController.agentModels?.find(m => m.key === preset.agentModel);
        const planModel = appController.agentModels?.find(m => m.key === preset.planModel);
        const defaultAgentThinkLevel = getDefaultThinkLevel(agentModel);
        const defaultPlanThinkLevel = getDefaultThinkLevel(planModel);

        const isCurrentPlanMode = data.mode === 'plan';
        this.chatboxData.setSelection({
          type: 'preset',
          id: data.presetId,
          thinkLevel: isCurrentPlanMode ? defaultAgentThinkLevel : data.thinkLevel,
          planThinkLevel: isCurrentPlanMode ? data.thinkLevel : defaultPlanThinkLevel,
        });
        if (data.modelTierSelection) {
          this.chatboxData.selectModelTier(data.modelTierSelection);
        }
        if (data.mode) this.chatboxData.setMode(data.mode);
      }
      return;
    }

    if (isSingleThinkLevel(data) && data.agentModel) {
      this.chatboxData.setSelection({
        type: 'single',
        id: data.agentModel,
        thinkLevel: data.thinkLevel,
      });
      if (data.modelTierSelection) {
        this.chatboxData.selectModelTier(data.modelTierSelection);
      }
      if (data.mode) this.chatboxData.setMode(data.mode);
      return;
    }

    if (data.agentModel) {
      this.chatboxData.setAgentModel(data.agentModel);
    }
    if (data.mode) {
      this.chatboxData.setMode(data.mode);
    }

    log(
      'updateChatboxAgentConfigData applied sessionId=%s chatboxAgentModel=%s mode=%s',
      this.id,
      this.chatboxData.agentModel ?? '<none>',
      this.chatboxData.mode,
    );
  };

  loadHistory = (options?: {
    forceApply?: boolean;
    lifecycleGeneration?: number;
  }): Promise<boolean> => {
    const lifecycleGeneration = options?.lifecycleGeneration;
    const inFlight = this.historyLoadInFlight;
    if (!options?.forceApply && inFlight && inFlight.lifecycleGeneration === lifecycleGeneration) {
      return inFlight.promise;
    }

    const promise = this.loadHistoryFromTransport(options);
    this.historyLoadInFlight = { lifecycleGeneration, promise };
    void promise.finally(() => {
      if (this.historyLoadInFlight?.promise === promise) {
        this.historyLoadInFlight = null;
      }
    });
    return promise;
  };

  private getPersistentHistoryScope(): SessionHistoryCacheScope | null {
    if (!this.historyCacheScope) return null;
    return {
      ...this.historyCacheScope,
      sessionId: this.id,
    };
  }

  private getPersistentHistoryRevision(): string {
    return toSessionHistoryRevision(this.sessionData.updatedAt);
  }

  private readPersistentHistory = (
    options?: { forceApply?: boolean },
  ): Promise<SessionHistorySnapshot | null> | null => {
    const scope = this.getPersistentHistoryScope();
    const revision = this.getPersistentHistoryRevision();
    if (
      !this.historyCache ||
      !scope ||
      !revision ||
      options?.forceApply ||
      this.status !== 'completed'
    ) {
      return null;
    }
    return this.historyCache.read(scope, revision).then(async snapshot => {
      if (!snapshot || snapshot.turns.length > 0) return snapshot;

      // An empty persisted snapshot is not authoritative. It can be produced
      // by a transient container/environment transition while the session
      // metadata revision remains unchanged. Falling through to transport
      // avoids turning that transient state into a permanent blank session.
      await this.historyCache?.delete(scope);
      return null;
    });
  };

  private persistHistory = (snapshot: SessionHistorySnapshot): void => {
    const scope = this.getPersistentHistoryScope();
    const revision = this.getPersistentHistoryRevision();
    if (
      !this.historyCache ||
      !scope ||
      !revision ||
      this.status !== 'completed' ||
      snapshot.turns.length === 0
    ) {
      return;
    }
    void this.historyCache.write(scope, revision, snapshot);
  };

  invalidatePersistentHistory = (): void => {
    this.restoredFromPersistentHistory = false;
    const scope = this.getPersistentHistoryScope();
    if (this.historyCache && scope) {
      void this.historyCache.delete(scope);
    }
  };

  private loadHistoryFromTransport = async (options?: {
    forceApply?: boolean;
    lifecycleGeneration?: number;
  }): Promise<boolean> => {
    const loadAttempt = ++this.historyLoadAttempt;
    this.setLoading(true);
    const liveTurnCountBeforeLoad = this.pendingChatTurns?.length ?? this.chatTurns.length;
    const streamSeqBeforeLoad = this.streamSeq;
    const historyVersionBeforeLoad = this.historyVersion ?? 'none';
    log(
      '[loadHistory:start] sessionId=%s streamSeq=%d historyVersion=%s liveTurnCount=%d',
      this.id,
      streamSeqBeforeLoad,
      historyVersionBeforeLoad,
      liveTurnCountBeforeLoad,
    );

    try {
      const cachedHistoryRequest = this.readPersistentHistory(options);
      const cachedSnapshot = cachedHistoryRequest ? await cachedHistoryRequest : null;
      const restoredFromPersistentHistory = cachedSnapshot !== null;
      const snapshot =
        cachedSnapshot ??
        (await this.transport.sessions.getHistoryWindow(this.id, { limit: 30 }));
      if (
        loadAttempt !== this.historyLoadAttempt ||
        !this.isLifecycleGenerationCurrent(options?.lifecycleGeneration)
      ) {
        log(
          '[loadHistory:stale] sessionId=%s attempt=%d currentAttempt=%d generation=%s currentGeneration=%d',
          this.id,
          loadAttempt,
          this.historyLoadAttempt,
          options?.lifecycleGeneration ?? 'none',
          this.lifecycleGeneration,
        );
        return false;
      }
      const snapshotVersionState = resolveSnapshotVersionState(snapshot);
      const liveTurnCountAtApply = this.pendingChatTurns?.length ?? this.chatTurns.length;
      const currentStreamSeqAtApply = this.streamSeq;
      const currentHistoryVersionAtApply = this.historyVersion;
      const pendingTurnsAtApply = this.pendingChatTurns;
      const currentTurnsAtApply = this.chatTurns;
      log(
        '[loadHistory:done] sessionId=%s snapshotSeq=%d snapshotHistoryVersion=%s snapshotTurns=%d liveTurnCountAtApply=%d currentStreamSeq=%d currentHistoryVersion=%s hasMore=%s',
        this.id,
        snapshot.seq,
        snapshotVersionState.historyVersion ?? 'none',
        snapshot.turns.length,
        liveTurnCountAtApply,
        currentStreamSeqAtApply,
        currentHistoryVersionAtApply ?? 'none',
        snapshot.hasMoreBefore ? 'true' : 'false',
      );
      this.historyLoadNeedsRetry = false;
      if (pendingTurnsAtApply) {
        logger.warn('[SessionModel] history snapshot applied while pending turns still exist', {
          sessionId: this.id,
          snapshotSeq: snapshot.seq,
          snapshotHistoryVersion: snapshotVersionState.historyVersion,
          snapshotTurns: snapshot.turns.length,
          currentTurns: currentTurnsAtApply.length,
          pendingTurns: pendingTurnsAtApply.length,
          currentLastUserMessageId: currentTurnsAtApply.at(-1)?.userMessageId,
          pendingLastUserMessageId: pendingTurnsAtApply.at(-1)?.userMessageId,
          snapshotLastUserMessageId: snapshot.turns.at(-1)?.userMessageId,
          currentStreamSeq: currentStreamSeqAtApply,
          currentHistoryVersion: currentHistoryVersionAtApply,
        });
      }

      // 第一步：新路径按 durable historyVersion 判定快照新旧；
      // 旧路径没有 historyVersion 时，继续回退到老的 seq 规则。
      const shouldSkipSnapshot =
        !options?.forceApply &&
        shouldSkipHistorySnapshotApplication({
          currentStreamSeq: currentStreamSeqAtApply,
          currentHistoryVersion: currentHistoryVersionAtApply,
          snapshotSeq: snapshot.seq,
          snapshotHistoryVersion: snapshotVersionState.historyVersion,
          liveTurnCountAtApply,
          snapshotTurnCount: snapshot.turns.length,
        });
      if (shouldSkipSnapshot && liveTurnCountAtApply > 0) {
        this.hasMoreHistory = snapshot.hasMoreBefore;
        // 跳过快照分支同样代表"加载流程已完成一次"，必须标记 hasLoadedHistoryOnce，
        // 否则上层 bootstrap effect 会判定缓存未命中并继续触发 loadHistory，
        // 形成死循环刷日志。
        this.hasLoadedHistoryOnce = true;
        this.restoredFromPersistentHistory = false;
        return true;
      }
      if (shouldSkipSnapshot) {
        log(
          '[loadHistory:recover-empty-cache] sessionId=%s snapshotTurns=%d streamSeq=%d snapshotSeq=%d historyVersion=%s snapshotHistoryVersion=%s',
          this.id,
          snapshot.turns.length,
          currentStreamSeqAtApply,
          snapshot.seq,
          currentHistoryVersionAtApply ?? 'none',
          snapshotVersionState.historyVersion ?? 'none',
        );
      }

      // 第二步：只有当 snapshot 没被判旧时，才允许它重建页面。
      this.chatTurns = snapshot.turns;
      // Snapshot 直接替换 chatTurns，之前因为 turn 尚未物化而缓冲的 checkpoint
      // 更新需要在这里重放一次，否则刚被快照带回来的 turn 会缺失 userCheckpointId。
      this.drainBufferedCheckpointsAcrossTurns();
      this.streamSeq = snapshotVersionState.streamSeq;
      this.historyVersion = snapshotVersionState.historyVersion;
      this.hasMoreHistory = snapshot.hasMoreBefore;
      this.hasMoreAfterHistory = false;

      // Sparse virtual window: set totalTurnCount and loaded range from backend
      const totalFromBackend = (snapshot as { totalTurnCount?: number }).totalTurnCount;
      const startFromBackend = (snapshot as { loadedStartIndex?: number }).loadedStartIndex;
      if (
        totalFromBackend !== undefined &&
        totalFromBackend > 0 &&
        startFromBackend !== undefined
      ) {
        this.totalTurnCount = totalFromBackend;
        this.loadedStartIndex = startFromBackend;
        this.loadedEndIndex = startFromBackend + snapshot.turns.length;
      } else {
        // Fallback for ts-agent or unbounded loads: use chatTurns length
        this.totalTurnCount = snapshot.turns.length;
        this.loadedStartIndex = 0;
        this.loadedEndIndex = snapshot.turns.length;
      }

      this.hasLoadedHistoryOnce = true;
      this.restoredFromPersistentHistory = restoredFromPersistentHistory;
      if (!restoredFromPersistentHistory) {
        this.persistHistory(snapshot);
      }
      return true;
    } catch (error) {
      if (
        loadAttempt !== this.historyLoadAttempt ||
        !this.isLifecycleGenerationCurrent(options?.lifecycleGeneration)
      ) {
        return false;
      }
      console.error(`[SessionModel] Error loading snapshot for session ${this.id}:`, error);
      // Keep the attempted marker to avoid an immediate bootstrap loop, but do
      // not expose the failed attempt as a usable cache. Explicit selection,
      // hover, or lifecycle recovery can retry it.
      this.hasLoadedHistoryOnce = true;
      this.historyLoadNeedsRetry = true;
      return false;
    } finally {
      if (loadAttempt === this.historyLoadAttempt) {
        this.setLoading(false);
      }
    }
  };

  loadMoreHistory = async () => {
    if (!this.hasMoreHistory || this.isLoadingHistory) return;
    const oldestTurn = this.chatTurns[0];
    if (!oldestTurn?.userMessageId) return;

    this.isLoadingHistory = true;
    try {
      const snapshot = await this.transport.sessions.getHistoryWindow(this.id, {
        cursor: { type: 'before', userMessageId: oldestTurn.userMessageId },
        limit: 50,
      });
      if (snapshot.turns.length > 0) {
        this.chatTurns = [...snapshot.turns, ...this.chatTurns];
        this.loadedStartIndex = Math.max(0, this.loadedStartIndex - snapshot.turns.length);
        this.drainBufferedCheckpointsAcrossTurns();
      }
      this.hasMoreHistory = snapshot.hasMoreBefore;
    } catch (error) {
      console.error(`[SessionModel] Error loading more history for session ${this.id}:`, error);
    } finally {
      this.isLoadingHistory = false;
    }
  };

  loadMoreAfterHistory = async () => {
    if (!this.hasMoreAfterHistory || this.isLoadingHistory) return;
    const newestTurn = this.chatTurns[this.chatTurns.length - 1];
    if (!newestTurn?.userMessageId) return;

    this.isLoadingHistory = true;
    try {
      const snapshot = await this.transport.sessions.getHistoryWindow(this.id, {
        cursor: { type: 'after', userMessageId: newestTurn.userMessageId },
        limit: 50,
      });
      if (snapshot.turns.length > 0) {
        this.chatTurns = [...this.chatTurns, ...snapshot.turns];
        this.loadedEndIndex = this.loadedEndIndex + snapshot.turns.length;
        this.drainBufferedCheckpointsAcrossTurns();
      }
      this.hasMoreAfterHistory = snapshot.hasMoreAfter;
    } catch (error) {
      console.error(
        `[SessionModel] Error loading more after-history for session ${this.id}:`,
        error,
      );
    } finally {
      this.isLoadingHistory = false;
    }
  };

  /**
   * Fetch a slice of turns by global index range and merge into chatTurns.
   *
   * - If [from, to) is within [loadedStartIndex, loadedEndIndex): no-op (cache hit).
   * - If contiguous with existing range: prepend or append the missing segment.
   * - If disconnected (e.g. scrollToMessage jump): replace chatTurns entirely.
   */
  fetchSlice = async (from: number, to: number) => {
    if (this.totalTurnCount === 0) return;

    const clampedFrom = Math.max(0, from);
    const clampedTo = Math.min(to, this.totalTurnCount);
    if (clampedFrom >= clampedTo) return;

    // Already loaded
    if (clampedFrom >= this.loadedStartIndex && clampedTo <= this.loadedEndIndex) return;

    // Cancel-and-replace: abort any in-flight fetch so the latest request wins.
    // The IPC layer doesn't support AbortSignal, but we check `signal.aborted`
    // before writing state so stale responses are discarded.
    if (this.pendingFetchAbort) {
      this.pendingFetchAbort.abort();
    }
    const abortController = new AbortController();
    this.pendingFetchAbort = abortController;
    this.isLoadingHistory = true;

    try {
      // Determine which direction to fetch
      if (clampedFrom < this.loadedStartIndex && clampedTo >= this.loadedStartIndex) {
        // Contiguous prepend: fetch [clampedFrom, loadedStartIndex)
        const oldestTurn = this.chatTurns[0];
        if (!oldestTurn?.userMessageId) return;
        const needed = this.loadedStartIndex - clampedFrom;
        const snapshot = await this.transport.sessions.getHistoryWindow(this.id, {
          cursor: { type: 'before', userMessageId: oldestTurn.userMessageId },
          limit: needed,
        });
        if (abortController.signal.aborted) return;
        if (snapshot.turns.length > 0) {
          this.chatTurns = [...snapshot.turns, ...this.chatTurns];
          this.loadedStartIndex = this.loadedStartIndex - snapshot.turns.length;
          this.hasMoreHistory = snapshot.hasMoreBefore;
          this.drainBufferedCheckpointsAcrossTurns();
        }
      } else if (clampedTo > this.loadedEndIndex && clampedFrom <= this.loadedEndIndex) {
        // Contiguous append: fetch [loadedEndIndex, clampedTo)
        const newestTurn = this.chatTurns[this.chatTurns.length - 1];
        if (!newestTurn?.userMessageId) return;
        const needed = clampedTo - this.loadedEndIndex;
        const snapshot = await this.transport.sessions.getHistoryWindow(this.id, {
          cursor: { type: 'after', userMessageId: newestTurn.userMessageId },
          limit: needed,
        });
        if (abortController.signal.aborted) return;
        if (snapshot.turns.length > 0) {
          this.chatTurns = [...this.chatTurns, ...snapshot.turns];
          this.loadedEndIndex = this.loadedEndIndex + snapshot.turns.length;
          this.hasMoreAfterHistory = snapshot.hasMoreAfter;
          this.drainBufferedCheckpointsAcrossTurns();
        }
      } else {
        // Disconnected jump: clear chatTurns and load a centered window around the midpoint
        const midIndex = Math.floor((clampedFrom + clampedTo) / 2);
        const windowSize = clampedTo - clampedFrom;
        const snapshot = await this.transport.sessions.getHistoryWindow(this.id, {
          cursor: { type: 'offset', globalIndex: midIndex },
          limit: Math.max(60, windowSize),
        });
        if (abortController.signal.aborted) return;
        if (snapshot.turns.length > 0) {
          this.chatTurns = snapshot.turns;
          this.hasMoreHistory = snapshot.hasMoreBefore;
          this.hasMoreAfterHistory = snapshot.hasMoreAfter;
          this.drainBufferedCheckpointsAcrossTurns();
          // Reset sparse window state from the offset response
          const totalFromBackend = (snapshot as { totalTurnCount?: number }).totalTurnCount;
          const startFromBackend = (snapshot as { loadedStartIndex?: number }).loadedStartIndex;
          if (
            totalFromBackend !== undefined &&
            totalFromBackend > 0 &&
            startFromBackend !== undefined
          ) {
            this.totalTurnCount = totalFromBackend;
            this.loadedStartIndex = startFromBackend;
            this.loadedEndIndex = startFromBackend + snapshot.turns.length;
          } else {
            this.totalTurnCount = snapshot.turns.length;
            this.loadedStartIndex = 0;
            this.loadedEndIndex = snapshot.turns.length;
          }
        }
      }
    } catch (error) {
      if (abortController.signal.aborted) return;
      console.error(`[SessionModel] Error fetching slice for session ${this.id}:`, error);
    } finally {
      // Only clear loading flag if this controller is still the active one
      if (this.pendingFetchAbort === abortController) {
        this.pendingFetchAbort = null;
        this.isLoadingHistory = false;
      }
    }
  };

  locateMessageWindow = async (
    messageId: number,
    options?: { limit?: number },
  ): Promise<ProjectMessageLocateResult> => {
    const existingMatch = resolveProjectTurnIndexByMessageId(
      this.chatTurns,
      this.loadedStartIndex,
      messageId,
    );
    if (existingMatch) {
      const loadedEndIndex =
        this.loadedEndIndex > this.loadedStartIndex
          ? this.loadedEndIndex
          : this.loadedStartIndex + this.chatTurns.length;
      const totalTurnCount = Math.max(this.totalTurnCount, loadedEndIndex);
      return {
        status: 'found',
        messageId,
        localTurnIndex: existingMatch.localTurnIndex,
        globalTurnIndex: existingMatch.globalTurnIndex,
        loadedStartIndex: this.loadedStartIndex,
        loadedEndIndex,
        totalTurnCount,
      };
    }

    const result = await this.transport.sessions.getHistoryWindow(this.id, {
      cursor: { type: 'around', messageId },
      limit: options?.limit ?? 60,
    });
    if (result.anchorIndex === -1) return { status: 'not-found', messageId };

    const activeTurn = this.activeTurn;
    const dbTurns = result.turns;
    let turns = dbTurns;
    if (activeTurn?.wip) {
      turns = [...turns, activeTurn];
    }

    this.chatTurns = turns;
    this.hasMoreHistory = result.hasMoreBefore;
    this.hasMoreAfterHistory = result.hasMoreAfter;
    this.drainBufferedCheckpointsAcrossTurns();

    // Update sparse virtual window state from 'around' response
    const totalFromBackend = (result as { totalTurnCount?: number }).totalTurnCount;
    const startFromBackend = (result as { loadedStartIndex?: number }).loadedStartIndex;
    if (totalFromBackend !== undefined && totalFromBackend > 0 && startFromBackend !== undefined) {
      this.totalTurnCount = totalFromBackend;
      this.loadedStartIndex = startFromBackend;
      this.loadedEndIndex = startFromBackend + dbTurns.length;
    } else {
      this.totalTurnCount = dbTurns.length;
      this.loadedStartIndex = 0;
      this.loadedEndIndex = dbTurns.length;
    }

    const resolved = resolveProjectTurnIndexByMessageId(
      this.chatTurns,
      this.loadedStartIndex,
      messageId,
    );
    if (!resolved) return { status: 'not-found', messageId };

    return {
      status: 'found',
      messageId,
      localTurnIndex: resolved.localTurnIndex,
      globalTurnIndex: resolved.globalTurnIndex,
      loadedStartIndex: this.loadedStartIndex,
      loadedEndIndex: this.loadedEndIndex,
      totalTurnCount: this.totalTurnCount,
    };
  };

  loadAroundMessage = async (messageId: number): Promise<number | null> => {
    const result = await this.locateMessageWindow(messageId);
    return result.status === 'found' ? result.localTurnIndex : null;
  };

  initialize = async (): Promise<boolean> => {
    this.initializeRequested = true;
    if (this.initializeInFlight) return this.initializeInFlight;
    const generation = this.lifecycleGeneration;
    const promise = this.runInitialize(generation).finally(() => {
      if (this.initializeInFlight === promise) {
        this.initializeInFlight = null;
      }
    });
    this.initializeInFlight = promise;
    return promise;
  };

  private isLifecycleGenerationCurrent = (generation: number | undefined): boolean =>
    generation === undefined || generation === this.lifecycleGeneration;

  private runInitialize = async (generation: number): Promise<boolean> => {
    log('[initialize:start] sessionId=%s', this.id);
    // Container-gated: pre-ready, wait before entering the bootstrap sequence.
    // We must NOT flip `streamSubscribed`/historyBootstrap state machines
    // until the container can actually serve history and stream RPCs.

    this.beginHistoryBootstrap();
    this.subscribeStream();
    try {
      const loadedHistory = await this.loadHistory({ lifecycleGeneration: generation });
      if (!loadedHistory || !this.isLifecycleGenerationCurrent(generation)) {
        return false;
      }
    } finally {
      if (this.isLifecycleGenerationCurrent(generation)) {
        this.finishHistoryBootstrap();
      }
    }
    log(
      '[initialize:done] sessionId=%s streamSeq=%d historyVersion=%s turns=%d',
      this.id,
      this.streamSeq,
      this.historyVersion ?? 'none',
      this.chatTurns.length,
    );
    this.restoreTopicSessions();
    this.initializeRequested = false;
    return true;
  };

  private restoreTopicSessions() {
    topicStore.restoreFromChatTurns(this.chatTurns);
    void this.hydrateThreadTitles();
    const allSessions = [
      ...appController.allSessions,
      ...(appController.managerProject?.sessions ?? []),
    ];
    const initializedIds = new Set<string>();
    for (const turn of this.chatTurns) {
      const topicSessionId = turn.metadata?.topicSessionId;
      if (!topicSessionId || initializedIds.has(topicSessionId)) continue;
      const topicSession = allSessions.find(s => s.id === topicSessionId);
      if (topicSession && topicSession.chatTurns.length === 0) {
        initializedIds.add(topicSessionId);
        void topicSession.initialize();
      }
    }
  }

  /**
   * Load persisted reply-thread titles (stored on anchor messages) and populate
   * the topic store so the Reply Thread header and summary list show them after
   * reload, independent of how feed turns are reconstructed.
   */
  async hydrateThreadTitles() {
    if (typeof this.transport.sessions.getThreadTitles !== 'function') return;
    const titles = await this.transport.sessions.getThreadTitles(this.id);
    for (const { msgId, title, parentMsgKind, parentAssistantMsgId } of titles) {
      topicStore.setThreadTitle(
        { parentMsgId: msgId, parentMsgKind, parentAssistantMsgId },
        title,
      );
    }
  }

  /**
   * Rebuild the page from durable history after actions such as rollback or
   * checkpoint restore. Stream events emitted while the backend is stopping the
   * discarded run belong to the old timeline, so they must not be replayed on
   * top of the restored snapshot.
   */
  reloadHistoryFromBaseline = async (task?: () => Promise<void>, options?: { keepReplyPanel?: boolean }) => {
    this.clearPendingTurnOverlay();
    this.optimisticClientTurnKey = null;
    this.pendingUserCheckpointByTurnUserMessageId.clear();
    this.pendingControlCheckpointsByMessageId.clear();
    this.beginHistoryBootstrap();
    try {
      await task?.();
      // The restore task may synchronously trigger stop/status updates or a
      // concurrent history-reset refresh. Drop that old overlay immediately
      // before and after applying the authoritative rollback snapshot.
      this.clearPendingTurnOverlay();
      await this.loadHistory({ forceApply: true });
      this.clearPendingTurnOverlay();
      this.finishHistoryBootstrap({ discardStreamEvents: true });
      if (!options?.keepReplyPanel) {
        topicStore.closeReplyPanel();
      }
    } catch (error) {
      this.resetHistoryBootstrap();
      throw error;
    }
  };

  pauseStream = () => {
    this.unsubscribeStream();
  };

  resumeStream = () => {
    this.subscribeStream();
  };

  releaseHistory = () => {
    this.flushChatTurns.cancel();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.renderCompleteRafId !== null) {
      cancelAnimationFrame(this.renderCompleteRafId);
      this.renderCompleteRafId = null;
    }
    this.pendingRenderCompleteAcks.clear();
    this.renderCompleteAcksAwaitingPaint.clear();
    this.firstVisibleOutputAckedTurnIds.clear();
    this.resetHistoryBootstrap();
    this.pendingChatTurns = null;
    this.optimisticClientTurnKey = null;
    this.pendingUserCheckpointByTurnUserMessageId.clear();
    this.pendingControlCheckpointsByMessageId.clear();
    this.chatTurns = [];
    this.totalTurnCount = 0;
    this.loadedStartIndex = 0;
    this.loadedEndIndex = 0;
    this.hasLoadedHistoryOnce = false;
    this.historyLoadNeedsRetry = false;
    this.hasMoreAfterHistory = false;
    this.historyLoadAttempt += 1;
    this.historyLoadInFlight = null;
    this.restoredFromPersistentHistory = false;
    this.setLoading(false);
    this.planDrafts.clear();
    this.scrollController.clear();
    this.toolCallStartTimestamps.clear();
    this.toolCallDetailNames.clear();
    this.toolCallBodies.clear();
    this.toolCallDisplayLogged.clear();
  };

  reloadHistoryIfNeeded = async (options?: { force?: boolean }) => {
    const needsInitialOrRecoveryLoad =
      this.historyLoadNeedsRetry ||
      (this.chatTurns.length === 0 && !this.hasLoadedHistoryOnce);
    if (options?.force || (!this.loading && needsInitialOrRecoveryLoad)) {
      await this.loadHistory(options?.force ? { forceApply: true } : undefined);
      this.scrollController.resetScrollCooldown();
      this.restoreTopicSessions();
      return;
    }

    // Lightweight staleness check: compare the latest userMessageId in DB
    // with the one in chatTurns. Only triggers a full loadHistory when a
    // new turn actually exists (e.g. queue-consumed messages while this
    // session was backgrounded).
    if (this.hasLoadedHistoryOnce && (await this.hasNewerTurnsInDb())) {
      await this.loadHistory();
      this.scrollController.resetScrollCooldown();
      this.restoreTopicSessions();
    }
  };

  /**
   * Cheap DB round-trip: returns true when the latest userMessageId in DB
   * differs from the last turn in chatTurns, indicating new turns were
   * written while this session was not actively streaming.
   */
  private hasNewerTurnsInDb = async (): Promise<boolean> => {
    try {
      const dbLatestId = await this.transport.messages.getLatestUserMessageId(this.id);
      if (!dbLatestId) return false;
      return dbLatestId !== this.lastTurn?.userMessageId;
    } catch {
      return false;
    }
  };

  removeChannelTurns = (channelId: string) => {
    const trimmedChannelId = channelId.trim();
    if (!trimmedChannelId) return;

    const shouldKeepTurn = (turn: ChatTurnData) =>
      turn.metadata?.channel_chat_id?.trim() !== trimmedChannelId;

    const nextTurns = this.chatTurns.filter(shouldKeepTurn);
    const removedCount = this.chatTurns.length - nextTurns.length;
    if (removedCount > 0) {
      this.chatTurns = nextTurns;
      this.totalTurnCount = Math.max(0, this.totalTurnCount - removedCount);
      this.loadedEndIndex = Math.max(this.loadedStartIndex, this.loadedEndIndex - removedCount);
    }

    if (this.pendingChatTurns) {
      this.pendingChatTurns = this.pendingChatTurns.filter(shouldKeepTurn);
    }
  };

  preloadSidebarSummary = async () => {
    if (this.chatTurns.length > 0 || this.sidebarSnapshot || this.sidebarSummaryLoading) return;

    this.sidebarSummaryLoading = true;
    try {
      const cachedHistoryRequest = this.readPersistentHistory();
      const cachedSnapshot = cachedHistoryRequest ? await cachedHistoryRequest : null;
      if (cachedSnapshot) {
        this.sidebarSummary = buildSidebarSummary(cachedSnapshot.turns);
        return;
      }
      const snapshot = await this.transport.sessions.getHistoryWindow(this.id, {
        limit: 20,
        excludeChannels: !this.gatewayChannelId,
      });
      this.sidebarSummary = buildSidebarSummary(snapshot.turns);
    } catch (error) {
      console.error(
        `[SessionModel] Error preloading sidebar summary for session ${this.id}:`,
        error,
      );
    } finally {
      this.sidebarSummaryLoading = false;
    }
  };

  destroy = () => {
    this.lifecycleGeneration += 1;
    this.initializeRequested = false;
    this.initializeInFlight = null;
    this.streamSubscribeRequested = false;
    this.clearStreamSubscribeRetry();
    this.historyLoadAttempt += 1;
    this.setLoading(false);
    for (const dispose of this.disposers) {
      try {
        dispose();
      } catch (err) {
        log('disposer threw on destroy: %O', err);
      }
    }
    this.disposers = [];
    this.releaseHistory();
    this.streamSeq = 0;
    this.historyVersion = undefined;
    this.unsubscribeStream();
  };

  getPlanDraft = (toolReqId: string): string | undefined => this.planDrafts.get(toolReqId);

  canApprovePlan = (toolReqId: string): boolean => {
    for (const turn of this.chatTurns) {
      const tool = turn.agentWorkingTree.messages.find(
        msg => msg.type === 'toolCall' && msg.id === toolReqId && msg.toolName === 'submit_plan',
      );
      if (tool && tool.type === 'toolCall') {
        if (tool.userPendingStatus === 'done') return false;
        if (tool.toolStatus === 'streaming') return false;
        if (turn.wip) return false;
        if (this.status === 'running') return false;
        return true;
      }
    }
    return false;
  };

  setPlanDraft = (toolReqId: string, content: string) => {
    this.planDrafts.set(toolReqId, content);
  };

  clearPlanDraft = (toolReqId: string) => {
    this.planDrafts.delete(toolReqId);
  };

  private getOrCreateChatboxData = (
    getter: () => ChatboxData | null,
    setter: (data: ChatboxData) => void,
  ): ChatboxData => {
    let data = getter();
    if (!data) {
      data = new ChatboxData();
      const selection = { ...this.chatboxData.executionSelection };
      data.setSelection(selection);
      data.setMode('normal');
      setter(data);
    }
    return data;
  };

  private syncChatboxDataToMain = (getter: () => ChatboxData | null, clear: () => void) => {
    const data = getter();
    if (data) {
      const selection = data.executionSelection;
      this.chatboxData.setSelection(selection, true);
      this.chatboxData.setMode('normal');

      clear();
    }
  };

  getPlanChatboxData = (): ChatboxData => {
    return this.getOrCreateChatboxData(
      () => this.planChatboxData,
      data => (this.planChatboxData = data),
    );
  };

  syncPlanToChatbox = () => {
    this.syncChatboxDataToMain(
      () => this.planChatboxData,
      () => (this.planChatboxData = null),
    );
  };

  getCodeReviewChatboxData = (): ChatboxData => {
    return this.getOrCreateChatboxData(
      () => this.codeReviewChatboxData,
      data => (this.codeReviewChatboxData = data),
    );
  };

  syncCodeReviewToChatbox = () => {
    this.syncChatboxDataToMain(
      () => this.codeReviewChatboxData,
      () => (this.codeReviewChatboxData = null),
    );
  };

  getReviewFixChatboxData = (): ChatboxData => {
    return this.getOrCreateChatboxData(
      () => this.reviewFixChatboxData,
      data => (this.reviewFixChatboxData = data),
    );
  };

  syncReviewFixToChatbox = () => {
    this.syncChatboxDataToMain(
      () => this.reviewFixChatboxData,
      () => (this.reviewFixChatboxData = null),
    );
  };

  /**
   * 更新 Session 数据，不包括消息
   */
  updateSessionData = (updatedSessionData: SessionDataWithSidebarSnapshot) => {
    if (isOlderSessionData(this.sessionData, updatedSessionData)) {
      log(
        'ignored stale session update: sessionId=%s currentUpdatedAt=%s incomingUpdatedAt=%s',
        this.id,
        this.sessionData.updatedAt,
        updatedSessionData.updatedAt,
      );
      return;
    }
    const previousStatus = this.sessionData.status;
    const previousHistoryRevision = this.getPersistentHistoryRevision();
    const wasRestoredFromPersistentHistory = this.restoredFromPersistentHistory;
    if (updatedSessionData.sidebarSnapshot !== undefined) {
      this.sidebarSnapshot = updatedSessionData.sidebarSnapshot;
    }
    const { sidebarSnapshot: _sidebarSnapshot, ...baseSessionData } = updatedSessionData;
    // 直接更新 Session 数据
    this.sessionData = {
      ...baseSessionData,
    };
    // Clear the synthetic pre-ready run state once the real run starts.
    if (this.preReadyGenerating && this.sessionData.status === 'running') {
      this.preReadyGenerating = false;
    }
    this.onMetadataChange?.(this.id);
    if (previousStatus === 'running' && this.isTerminalStatus(this.sessionData.status)) {
      void this.reloadHistoryAfterRunFinished();

    }
    const currentHistoryRevision = this.getPersistentHistoryRevision();
    if (
      previousHistoryRevision &&
      currentHistoryRevision &&
      previousHistoryRevision !== currentHistoryRevision
    ) {
      this.invalidatePersistentHistory();
      if (wasRestoredFromPersistentHistory && this.status === 'completed') {
        this.historyLoadNeedsRetry = true;
        const pendingLoad = this.historyLoadInFlight?.promise ?? Promise.resolve(true);
        void pendingLoad.then(() => {
          if (this.historyLoadNeedsRetry && this.status === 'completed') {
            return this.loadHistory({ forceApply: true });
          }
          return false;
        });
      }
    }
  };

  private isTerminalStatus(status: SessionStatus): boolean {
    return status === 'completed' || status === 'error' || status === 'pending';
  }

  private reloadHistoryAfterRunFinished = async (): Promise<void> => {
    if (this.loading || this.isHistoryBootstrapping) return;
    const lastTurn = this.activeTurn;
    if (!lastTurn) return;
    // Reload if the last turn is still wip (stream events were missed) or
    // if the turn is finished but has an empty working tree (text stream
    // events were dropped while the agent-status event arrived).
    if (!lastTurn.wip && lastTurn.agentWorkingTree.messages.length > 0) return;
    await this.loadHistory();
  };

  /**
   * 更新 Session 名称
   */
  updateName = async (newName: string) => {
    this.sessionData = {
      ...this.sessionData,
      name: newName,
    };
    await this.transport.sessions.rename(this.id, newName);
  };

  updateAgent = async (agent: {
    id: number | null;
    name?: string | null;
    avatarUrl?: string | null;
  }) => {
    if (!this.canChangeAgent) return;
    const updatedSession = await this.transport.sessions.updateAgent(this.id, {
      agentFactoryAgentId: agent.id,
      agentFactoryAgentName: agent.name ?? null,
      agentFactoryAvatarUrl: agent.avatarUrl ?? null,
    });
    if (!updatedSession) return;
    this.updateSessionData(updatedSession);
  };

  markAsRead = async (options?: { manual?: boolean }) => {
    if (!this.unread) return;
    if (this.manualUnread && !options?.manual) return;
    this.manualUnread = false;
    this.updateSessionData({
      ...this.sessionData,
      unread: false,
    });
    await this.transport.sessions.markAsRead(this.id);
  };

  markAsUnread = async () => {
    this.manualUnread = true;
    if (this.unread) return;
    this.updateSessionData({
      ...this.sessionData,
      unread: true,
    });
    await this.transport.sessions.markAsUnread(this.id);
  };

  private getWorkspaceContext() {
    const project = appController.getProjectByRef({
      source: this.sourceKind,
      projectId: this.projectId,
    });
    const workspace = project?.findWorkspaceBySessionId(this.id);
    return { project, workspace };
  }

  setPinState = async (pinned: boolean) => {
    this.updateSessionData({
      ...this.sessionData,
      pinned,
      pinnedAt: pinned ? new Date() : null,
    });
    await this.transport.sessions.setPinState(this.id, pinned);
  };

  updateTurnFromDBMessage = (message: ConversationMessageData) => {
    if (this.enqueueHistoryBootstrapEvent({ kind: 'db-message', message })) {
      return;
    }
    this.applyTurnFromDBMessage(message);
  };

  updateTurnMetadataByStatusMessageId = (
    statusMessageId: TurnBoundaryId,
    metadata: ConversationMessageMetadata | null,
  ) => {
    if (this.enqueueHistoryBootstrapEvent({ kind: 'turn-metadata', statusMessageId, metadata })) {
      return;
    }
    this.applyTurnMetadataByStatusMessageId(statusMessageId, metadata);
  };

  private applyTurnMetadataByStatusMessageId = (
    statusMessageId: TurnBoundaryId,
    metadata: ConversationMessageMetadata | null,
  ) => {
    const currentTurns = this.pendingChatTurns ?? this.chatTurns;
    const turnIndex = currentTurns.findIndex(turn => turn.statusMessageId === statusMessageId);
    if (turnIndex === -1) return;

    const turn = currentTurns[turnIndex];
    const nextTurns = [...currentTurns];
    nextTurns[turnIndex] = {
      ...turn,
      metadata: mergeConversationMessageMetadata(turn.metadata, metadata),
    };
    this.pendingChatTurns = nextTurns;
    this.flushChatTurns();
  };

  private applyTurnFromDBMessage = (message: ConversationMessageData) => {
    const currentTurns = this.pendingChatTurns ?? this.chatTurns;
    let turnIndex = -1;

    if (message.source === 'user') {
      turnIndex = currentTurns.findIndex(turn => turn.userMessageId === message.msgId);
    } else if (message.source === 'status') {
      turnIndex = currentTurns.findIndex(turn => turn.statusMessageId === message.msgId);
    }

    if (turnIndex === -1) return;

    const turn = currentTurns[turnIndex];
    const updatedTurn: ChatTurnData = {
      ...turn,
      metadata: mergeConversationMessageMetadata(turn.metadata, message.metadata),
    };

    if (message.source === 'status' && message.checkpointId) {
      updatedTurn.statusCheckpointId = message.checkpointId;
      updatedTurn.metadata = mergeConversationMessageMetadata(turn.metadata, message.metadata);
    }

    const nextTurns = [...currentTurns];
    nextTurns[turnIndex] = updatedTurn;
    this.pendingChatTurns = nextTurns;
    this.flushChatTurns();
  };

  updateCheckpoint = (payload: {
    turnUserMessageId: TurnBoundaryId;
    messageId: TurnBoundaryId;
    checkpointId: string;
    checkpointType: 'user' | 'control';
    toolUseId?: string;
  }) => {
    if (this.enqueueHistoryBootstrapEvent({ kind: 'checkpoint', payload })) {
      return;
    }
    this.applyCheckpointUpdate(payload);
  };

  private applyCheckpointUpdate = (payload: {
    turnUserMessageId: TurnBoundaryId;
    messageId: TurnBoundaryId;
    checkpointId: string;
    checkpointType: 'user' | 'control';
    toolUseId?: string;
  }) => {
    const currentTurns = this.pendingChatTurns ?? this.chatTurns;
    const nextTurns = [...currentTurns];
    let updated = false;

    const turnIndex = currentTurns.findIndex(
      turn => turn.userMessageId === payload.turnUserMessageId,
    );
    logger.debug('[SessionModel] updateCheckpoint called', {
      sessionId: this.id,
      turnUserMessageId: payload.turnUserMessageId,
      messageId: payload.messageId,
      checkpointId: payload.checkpointId,
      checkpointType: payload.checkpointType,
      toolUseId: payload.toolUseId,
      turnCount: currentTurns.length,
      turnIndex,
      currentLastUserMessageId: currentTurns.at(-1)?.userMessageId,
      currentLastCheckpointId: currentTurns.at(-1)?.userCheckpointId,
    });
    if (turnIndex !== -1) {
      const turn = currentTurns[turnIndex];
      if (payload.checkpointType === 'user') {
        nextTurns[turnIndex] = {
          ...turn,
          userCheckpointId: payload.checkpointId,
        };
        updated = true;
      } else if (payload.checkpointType === 'control' && payload.toolUseId) {
        if (!isLegacyTurnBoundaryId(payload.messageId)) {
          logger.warn('[SessionModel] control checkpoint skipped: non-numeric messageId', {
            sessionId: this.id,
            turnUserMessageId: payload.turnUserMessageId,
            messageId: payload.messageId,
            toolUseId: payload.toolUseId,
          });
          return;
        }
        nextTurns[turnIndex] = {
          ...turn,
          controlCheckpoints: {
            ...turn.controlCheckpoints,
            [payload.toolUseId]: {
              checkpointId: payload.checkpointId,
              messageId: payload.messageId,
            },
          },
        };
        updated = true;
      }
    }

    if (payload.checkpointType === 'control') {
      const controlTurnIndex = currentTurns.findIndex(
        turn => turn.userMessageId === payload.messageId && turn.userMessageType === 'control',
      );
      if (controlTurnIndex !== -1) {
        const controlTurn = currentTurns[controlTurnIndex];
        nextTurns[controlTurnIndex] = {
          ...controlTurn,
          userCheckpointId: payload.checkpointId,
        };
        updated = true;
      }
    }

    if (!updated) {
      // Turn not yet materialized (classic race: backend emits updateCheckpoint
      // with the real userMessageId before the optimistic turn is reconciled
      // via the `user-message` stream event). Buffer the checkpoint so we can
      // apply it as soon as the turn boundary becomes known.
      if (payload.checkpointType === 'user') {
        this.pendingUserCheckpointByTurnUserMessageId.set(
          payload.turnUserMessageId,
          payload.checkpointId,
        );
      } else if (payload.checkpointType === 'control' && payload.toolUseId) {
        if (!isLegacyTurnBoundaryId(payload.messageId)) {
          logger.warn('[SessionModel] control checkpoint skipped: non-numeric messageId', {
            sessionId: this.id,
            turnUserMessageId: payload.turnUserMessageId,
            messageId: payload.messageId,
            toolUseId: payload.toolUseId,
          });
          return;
        }
        const key = payload.turnUserMessageId;
        const list = this.pendingControlCheckpointsByMessageId.get(key) ?? [];
        list.push({
          checkpointId: payload.checkpointId,
          messageId: payload.messageId,
          toolUseId: payload.toolUseId,
        });
        this.pendingControlCheckpointsByMessageId.set(key, list);
      }
      logger.warn('[SessionModel] updateCheckpoint skipped (buffered for later)', {
        sessionId: this.id,
        turnUserMessageId: payload.turnUserMessageId,
        messageId: payload.messageId,
        checkpointId: payload.checkpointId,
        checkpointType: payload.checkpointType,
        turnCount: currentTurns.length,
        knownUserMessageIds: currentTurns.map(t => t.userMessageId).filter(id => id !== undefined),
      });
      return;
    }

    logger.debug('[SessionModel] updateCheckpoint applied', {
      sessionId: this.id,
      turnUserMessageId: payload.turnUserMessageId,
      checkpointId: payload.checkpointId,
      checkpointType: payload.checkpointType,
      updatedTurnIndex: turnIndex,
    });
    this.pendingChatTurns = nextTurns;
    this.flushChatTurns();
  };

  receiveOutput = (
    data: AgentStreamEvent,
    seq: number,
    mainReceivedAt?: number,
    mainSendTimestamp?: number,
  ) => {
    if (
      this.enqueueHistoryBootstrapEvent({
        kind: 'stream',
        data,
        seq,
        mainReceivedAt,
        mainSendTimestamp,
      })
    ) {
      return;
    }
    this.applyStreamOutput(data, seq, mainReceivedAt, mainSendTimestamp);
  };

  private applyStreamOutput = (
    data: AgentStreamEvent,
    seq: number,
    mainReceivedAt?: number,
    mainSendTimestamp?: number,
  ) => {
    // 忽略已经处理过的消息
    if (seq <= this.streamSeq) {
      return;
    }
    this.streamSeq = seq;
    if (data.type === 'user-message' || data.type === 'user-control') {
      const parentMsgId = data.type === 'user-message' ? data.metadata?.parentMsgId : undefined;
      this.events.emit('resumed', parentMsgId);
    }
    this.reduceMessage(data, {
      source: 'live',
      mainReceivedAt,
      mainSendTimestamp,
    });
  };

  /**
   * Buffer live updates until the initial history snapshot has rebuilt the
   * durable turn baseline. This prevents remount-time live events from
   * overwriting older history before it is visible again.
   */
  private beginHistoryBootstrap = () => {
    this.isHistoryBootstrapping = true;
    this.bufferedHistoryBootstrapEvents = [];
  };

  /**
   * Flush buffered live updates after the history snapshot has been applied.
   * Replaying in original arrival order keeps bootstrap behavior consistent
   * with the normal live event flow.
   */
  private finishHistoryBootstrap = (options?: { discardStreamEvents?: boolean }) => {
    if (!this.isHistoryBootstrapping) {
      return;
    }

    const bufferedEvents = this.bufferedHistoryBootstrapEvents;
    this.resetHistoryBootstrap();

    for (const event of bufferedEvents) {
      if (event.kind === 'stream') {
        if (options?.discardStreamEvents) {
          continue;
        }
        this.applyStreamOutput(
          event.data,
          event.seq,
          event.mainReceivedAt,
          event.mainSendTimestamp,
        );
        continue;
      }

      if (event.kind === 'checkpoint') {
        this.applyCheckpointUpdate(event.payload);
        continue;
      }

      if (event.kind === 'turn-metadata') {
        this.applyTurnMetadataByStatusMessageId(event.statusMessageId, event.metadata);
        continue;
      }

      this.applyTurnFromDBMessage(event.message);
    }
  };

  private resetHistoryBootstrap = () => {
    this.isHistoryBootstrapping = false;
    this.bufferedHistoryBootstrapEvents = [];
  };

  private enqueueHistoryBootstrapEvent = (event: BufferedHistoryBootstrapEvent): boolean => {
    if (!this.isHistoryBootstrapping) {
      return false;
    }

    this.bufferedHistoryBootstrapEvents.push(event);
    return true;
  };

  /**
   * Synchronous prelude to a send: enqueue the optimistic pending turn so the
   * UI reflects the user's input within the same React frame, before any IPC
   * round-trip. Caller passes the returned `nonce` to {@link sendMessage} so
   * the real send path doesn't enqueue a second time, and so a failed send
   * can be rolled back via `pendingOutbox.fail(nonce)`.
   */
  enqueueOptimisticSend = (message: UserMessageBody, timestamp: number): string => {
    return this.pendingOutbox.enqueue({ message, timestamp });
  };

  sendMessage = async (
    message: UserMessageBody,
    images: AttachedImage[],
    options: {
      source: InputSendSource;
      page?: string;
      from?: TelemetryContext['from'];
      /** When set, the caller already enqueued via {@link enqueueOptimisticSend}. */
      nonce?: string;
      /** Timestamp re-used for echo matching when caller pre-enqueued. */
      timestamp?: number;
      /** reply page telemetry: 1 = also_send_to_chat checked, 0 = unchecked */
      alsoSendToChat?: number;
      /** reply page telemetry: 1 = sent with an inline quote, 0 = no quote */
      isQuoteSend?: number;
      /** Active turn id expected by a running steer send. */
      expectedTurnId?: TurnBoundaryId | null;
    },
    metadata?: ConversationMessageMetadata | null,
  ) => {
    void this.checkDiskSpace();
    const preparedMessage = normalizeMessageForRuntime(
      this.chatboxData.prepareCliMessage(message, options.source),
    );

    const filteredImages = images.filter(image => image.file || image.urlPath);
    const imagesResult = await Promise.all(
      filteredImages.map(async image => {
        // 没有 urlPath 时再转换出 file 对象，避免图片反复存储
        const arrayBuffer =
          !image.urlPath && image.file ? await image.file.arrayBuffer() : undefined;
        return {
          urlPath: image.urlPath,
          size: image.size,
          type: image.type,
          data: arrayBuffer ? new Uint8Array(arrayBuffer) : undefined,
          name: image.name,
        };
      }),
    );
    const telemetryContext: TelemetryContext = {
      from: options.from ?? (isManagerWindow() ? 'manager' : 'home'),
      page: options.page ?? this.telemetryContext?.page ?? 'chat',
      promptSource: 'user',
    };
    const timestamp = options.timestamp ?? Date.now();
    this.beginTelemetryRun(telemetryContext);
    // Freeze conversation id before the optimistic insert mutates `lastTurn`,
    // so the whole turn reports the conversation that was current at send time.
    const conversationIdAtSend = getAgentSessionId(this) ?? '';
    // Optimistic UI: when caller pre-enqueued via `enqueueOptimisticSend`, the
    // outbox-projected `pendingTurns` already renders the bubble — skip the
    // legacy in-list optimistic insert to avoid double-render. Otherwise fall
    // back to fenji's `pendingChatTurns` insert path. If images are attached,
    // inject them as img blocks for immediate preview.
    const hasOutboxOptimistic = options.nonce != null;
    const expectsRunningSteer = options.expectedTurnId !== null && options.expectedTurnId !== undefined;
    if (!hasOutboxOptimistic && !expectsRunningSteer) {
      const optimisticMessage =
        filteredImages.length > 0
          ? {
              ...preparedMessage,
              content: [
                ...preparedMessage.content,
                {
                  type: 'paragraph' as const,
                  content: filteredImages
                    .filter(img => img.urlPath || img.file)
                    .map(img => ({
                      type: 'img' as const,
                      // Prefer the in-memory File objectURL over `urlPath`. For
                      // remote projects `urlPath` is an SSH-host absolute path
                      // that the local `verdent-preview://` protocol cannot
                      // read, so favouring the local blob keeps the optimistic
                      // bubble preview working.
                      path: img.file ? URL.createObjectURL(img.file) : (img.urlPath ?? ''),
                      alt: img.name,
                      size: img.size,
                      mimeType: img.type,
                    })),
                },
              ],
            }
          : preparedMessage;
      this.insertOptimisticUserMessage(optimisticMessage, timestamp, metadata);
    }

    // Container not ready: await readiness with timeout.
    // The feed process container is already driven by `preReadyGenerating`
    // (set synchronously in the enqueueOptimistic callback).

    // Freeze the per-turn telemetry snapshot and log 11 before handing the
    // message to main: 11 marks the send initiation, and the snapshot is the
    // single source the 21 family reads for this turn.
    const snapshot = this.beginTurnTelemetrySnapshot({
      startTimestamp: timestamp,
      sessionId: this.id,
      message: preparedMessage,
      source: options.source,
      from: telemetryContext.from,
      page: telemetryContext.page,
      promptSource: 'user',
      conversationId: conversationIdAtSend,
      conversationIdSource: 'runtime',
    });
    if (!isAutoModelKey(preparedMessage.agentModel)) {
      logInputSend(
        this,
        preparedMessage,
        options.source,
        telemetryContext.page,
        'user',
        options.alsoSendToChat,
        options.isQuoteSend,
        snapshot.conversationId,
      );
      this.turnTelemetrySnapshots.markInputSendLogged(timestamp);
    }

    try {

      await this.transport.sessions.send(this.id, preparedMessage, imagesResult, timestamp, metadata, {
        actionType: options.source === 'retry' ? 'retry' : 'text',
        source: options.source,
        isEcoMode: false,
        expectedTurnId: options.expectedTurnId,
        teamId:
          undefined,
      });
      if (options.source === 'steer') {
        if (!this.markTurnHasSteerByUserMessageId(options.expectedTurnId)) {
          this.markCurrentTurnHasSteer();
        }
      }
    } catch (error) {
      if (hasOutboxOptimistic && options.nonce) {
        this.pendingOutbox.fail(options.nonce);
      } else {
        this.rollbackOptimisticUserMessage();
      }
      this.clearTelemetryRun();
      this.turnTelemetrySnapshots.clear(timestamp);
      if (isDiskCapacityError(error)) {
        await this.checkDiskSpace(true, true);
      }

      throw error;
    }
  };

  private async checkDiskSpace(force = false, capacityError = false): Promise<void> {
    try {
      const result = await this.transport.disk.checkSpace(this.id);
      if (result.warnings.length > 0 || capacityError) {
        appViewModel.showLowDiskSpaceDialog(result.warnings, force, capacityError);
      }
    } catch {
      if (capacityError) {
        appViewModel.showLowDiskSpaceDialog([], true, true);
      }
    }
  }
  sendQueuedMessage = async (messageId: string) => {
    const message = this.messageQueue.messages.find(m => m.id === messageId);
    if (!message || (message.status !== 'pending' && message.status !== 'failed')) return;

    const attachedImages = MessageQueueModel.convertToAttachedImages(message.images, messageId);

    await this.sendMessage(
      message.message,
      attachedImages,
      { source: 'queue_auto' },
      message.metadata,
    );
    await this.messageQueue.remove(messageId);
  };

  canSteerQueuedMessage = (
    messageId: string,
    options: {
      projectType?: string;
      hasPermissionPending?: boolean;
    } = {},
  ): boolean => {
    const message = this.messageQueue.messages.find(m => m.id === messageId);
    if (!message || (message.status !== 'pending' && message.status !== 'failed')) return false;

    return shouldSteerRunningMessage({
      sessionStatus: this.status,
      lastTurnWip: this.lastTurn?.wip,
      expectedTurnId: this.lastTurn?.userMessageId,
      hasPermissionPending: options.hasPermissionPending,
      projectType: options.projectType,
      source: 'steer',
      editingQueueMessageId: null,
      message: message.message,
    });
  };

  isQueueMessageSteering = (messageId: string): boolean => {
    return this.steeringQueueMessagePromises.has(messageId);
  };

  steerQueuedMessage = async (
    messageId: string,
    options: {
      projectType?: string;
      hasPermissionPending?: boolean;
    } = {},
  ): Promise<'sent' | 'queued'> => {
    const existingSteer = this.steeringQueueMessagePromises.get(messageId);
    if (existingSteer) return existingSteer;

    const message = this.messageQueue.messages.find(m => m.id === messageId);
    if (!message || (message.status !== 'pending' && message.status !== 'failed')) return 'queued';

    const attachedImages = MessageQueueModel.convertToAttachedImages(message.images, messageId);
    const expectedTurnId = this.lastTurn?.userMessageId;

    if (!this.canSteerQueuedMessage(messageId, options)) {
      return 'queued';
    }

    const steerPromise = (async (): Promise<'sent' | 'queued'> => {
      try {
        await this.sendMessage(
          message.message,
          attachedImages,
          {
            source: 'steer',
            expectedTurnId,
          },
          message.metadata,
        );
        await this.messageQueue.remove(messageId);
        return 'sent';
      } catch (error) {
        if (shouldFallbackSteerFailureToQueue(error)) {
          return 'queued';
        }
        throw error;
      }
    })();

    this.steeringQueueMessagePromises.set(messageId, steerPromise);
    try {
      return await steerPromise;
    } finally {
      if (this.steeringQueueMessagePromises.get(messageId) === steerPromise) {
        this.steeringQueueMessagePromises.delete(messageId);
      }
    }
  };

  sendCompact = async () => {
    const compactMode = this.chatboxData.mode;
    await this.sendMessage(
      {
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'command', command: 'compact', content: '' },
              { type: 'text', text: ' ' },
            ],
          },
        ],
        agentModel: this.chatboxData.agentModel,
        planModel: this.chatboxData.planModel,
        reviewModel: this.chatboxData.reviewModel,
        ...this.chatboxData.modelRequestFields,
        thinkLevel: this.chatboxData.getThinkLevelForMode(
          compactMode === 'plan' ? 'plan' : 'normal',
        ),
        mode: compactMode,
      },
      [],
      { source: 'compact' },
    );
  };

  compactAndWait = async (): Promise<void> => {
    const previousTurnCount = this.chatTurns.length;
    await this.sendCompact();
    await this.waitUntilIdle({ previousTurnCount });
  };

  private waitUntilIdle(options?: { timeoutMs?: number; previousTurnCount?: number }): Promise<void> {
    const timeoutMs = options?.timeoutMs ?? 120_000;
    const hasObservedTurnStart = () =>
      options?.previousTurnCount === undefined || this.chatTurns.length > options.previousTurnCount;
    if (hasObservedTurnStart() && this.status !== 'running' && this.lastTurn?.wip !== true) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const startedAt = Date.now();
      const interval = window.setInterval(() => {
        if (hasObservedTurnStart() && this.status !== 'running' && this.lastTurn?.wip !== true) {
          window.clearInterval(interval);
          resolve();
          return;
        }
        if (Date.now() - startedAt >= timeoutMs) {
          window.clearInterval(interval);
          reject(new Error('Timed out waiting for compaction to finish'));
        }
      }, 250);
    });
  }

  stop = async (source = 'session_model', reason = 'user_stop') => {
    if (this.stopping) return;
    const startedAt = Date.now();
    this.stopping = true;
    const ext = {
      session_id: this.id,
      status_before: this.sessionData.status,
      conversation_id: this.lastTurn?.agentSessionId ?? '',
      active_turn_user_message_id: String(this.activeTurn?.userMessageId ?? ''),
      source,
      reason,
    };
    telemetry.info('session_stop_rpc_start', ext);
    try {
      const updatedSession = await this.transport.sessions.stop(this.id, { source, reason });
      if (isSessionDataWithSidebarSnapshot(updatedSession)) {
        this.updateSessionData(updatedSession);
      }
      telemetry.info('session_stop_rpc_success', {
        ...ext,
        status_after: this.sessionData.status,
        duration_ms: Date.now() - startedAt,
      });
    } catch (error) {
      telemetry.error('session_stop_rpc_error', error instanceof Error ? error : String(error), {
        ...ext,
        status_after: this.sessionData.status,
        duration_ms: Date.now() - startedAt,
      });
      throw error;
    } finally {
      this.stopping = false;
    }
  };

  approvePlan = async (toolUseId: string, content: string | undefined) => {
    this.chatboxData.setPlanMode(false);
    await this.sendControlMessage('submit_plan', toolUseId, { content }, this.getPlanChatboxData());
    this.clearPlanDraft(toolUseId);
  };

  approveFix = async (toolUseId: string, content: string) => {
    console.log('[CR-FIX] approveFix enter', {
      toolUseId,
      contentLength: content.length,
      sessionId: this.id,
      sessionStatus: this.sessionData.status,
      lastTurnId: this.lastTurn?.userMessageId,
    });
    await this.sendControlMessage(
      'submit_code_review',
      toolUseId,
      { content },
      this.getReviewFixChatboxData(),
    );
    console.log('[CR-FIX] approveFix sendControlMessage done');
  };

  requestReviewFix = async (content: string) => {
    const chatboxData = this.getReviewFixChatboxData();
    const selection = chatboxData.executionSelection;
    const checkedModels =
      await appController.presetModel.getEffectiveModelsWithSubagentCheck(selection);
    const planModel =
      checkedModels.planModel.split(',').filter(Boolean).length > 1
        ? chatboxData.planModel
        : chatboxData.agentModel;
    const baseMessage = {
      content: [
        {
          type: 'paragraph' as const,
          content: [
            {
              type: 'text' as const,
              text: content,
            },
          ],
        },
      ],
      mode: this.chatboxData.mode,
      agentModel: chatboxData.agentModel,
      planModel,
      reviewModel: chatboxData.reviewModel,
      ...chatboxData.modelRequestFields,
      thinkLevel: chatboxData.thinkLevel,
    };
    const message: UserMessageBody =
      selection.type === 'preset'
        ? {
            ...baseMessage,
            presetId: selection.id,
            multiModelEnabled: planModel.split(',').filter(Boolean).length > 1,
          }
        : baseMessage;

    await this.sendMessage(message, [], { source: 'button' });
  };

  sendControlMessage = async <T extends ActionType>(
    action: T,
    toolUseId: string,
    input: InteractiveToolInputData[T],
    chatboxData: ChatboxData = this.chatboxData,
  ) => {
    const turnUserMessageId = this.lastTurn?.userMessageId;
    if (!turnUserMessageId) return;

    const selection = chatboxData.executionSelection;
    const checkedModels =
      await appController.presetModel.getEffectiveModelsWithSubagentCheck(selection);
    const agentModel = chatboxData.agentModel;
    const planModel =
      checkedModels.planModel.split(',').filter(Boolean).length > 1
        ? chatboxData.planModel
        : agentModel;
    const multiModelEnabled =
      planModel
        .split(',')
        .map(model => model.trim())
        .filter(Boolean).length > 1;
    const thinkLevelFields =
      selection.type === 'preset'
        ? {
            thinkLevel: chatboxData.thinkLevel,
            presetId: selection.id,
            multiModelEnabled,
          }
        : { thinkLevel: chatboxData.thinkLevel };
    const reviewModel = chatboxData.reviewModel;
    const controlBody: UserControlBody<T> = {
      action,
      input,
      toolUseId,
      mode: this.chatboxData.mode,
      agentModel,
      planModel,
      reviewModel,
      ...chatboxData.modelRequestFields,
      ...thinkLevelFields,
    };
    const timestamp = Date.now();
    const previousStatus = this.sessionData.status;

    if (previousStatus !== 'running') {
      this.updateSessionData({
        ...this.sessionData,
        status: 'running',
      });
    }

    try {
      await this.transport.sessions.sendControlMessage(
        this.id,
        controlBody,
        turnUserMessageId,
        timestamp,
        {
          isEcoMode: false,
          teamId:
            undefined,
        },
      );
    } catch (error) {
      if (previousStatus !== 'running') {
        this.updateSessionData({
          ...this.sessionData,
          status: previousStatus,
        });
      }
      throw error;
    }
  };

  private subscribeStream = () => {
    if (this.streamSubscribed) return;
    this.streamSubscribeRequested = true;
    // Container-gated: pre-ready, skip subscription — must NOT flip
    // `streamSubscribed`, otherwise runContainerSwitch will think we are
    // already subscribed and skip re-subscription on swap.

    this.clearStreamSubscribeRetry();
    const attempt = ++this.streamSubscribeAttempt;
    this.streamSubscribed = true;
    log('subscribeStream: %s', this.id);
    void (async () => {
      await this.transport.sessions.subscribeStream(this.id);
      if (attempt === this.streamSubscribeAttempt) {
        this.streamSubscribeRequested = false;
      }
    })().catch(error => {
      if (attempt !== this.streamSubscribeAttempt) return;
      this.streamSubscribed = false;
      log('subscribeStream failed: %s %O', this.id, error);
      if (this.streamSubscribeRequested) {
        this.scheduleStreamSubscribeRetry();
      }
    });
  };

  private scheduleStreamSubscribeRetry = () => {
    if (this.streamSubscribeRetryTimer !== null) return;
    this.streamSubscribeRetryTimer = setTimeout(() => {
      this.streamSubscribeRetryTimer = null;
      if (!this.streamSubscribeRequested || this.streamSubscribed) return;
      this.subscribeStream();
    }, STREAM_SUBSCRIBE_RETRY_DELAY_MS);
  };

  private clearStreamSubscribeRetry = () => {
    if (this.streamSubscribeRetryTimer === null) return;
    clearTimeout(this.streamSubscribeRetryTimer);
    this.streamSubscribeRetryTimer = null;
  };

  private invalidateStreamSubscription = () => {
    this.clearStreamSubscribeRetry();
    this.streamSubscribeAttempt += 1;
    this.streamSubscribed = false;
  };

  private unsubscribeStream = () => {
    this.streamSubscribeRequested = false;
    this.clearStreamSubscribeRetry();
    if (!this.streamSubscribed) return;
    this.invalidateStreamSubscription();
    log('unsubscribeStream: %s', this.id);
    // During an environment/container transition the old backend is already
    // detached. Keep the local subscription state closed without routing a
    // best-effort cleanup RPC into the starting or target container.

    this.transport.sessions.unsubscribeStream(this.id);
  };

  private reduceMessage = (
    output: AgentStreamEvent,
    options: {
      source?: ReduceMessageSource;
      mainReceivedAt?: number;
      mainSendTimestamp?: number;
    } = {},
  ) => {
    const { source = 'live', mainReceivedAt, mainSendTimestamp } = options;
    const currentTurns = this.pendingChatTurns ?? this.chatTurns;

    if (output.type === 'user-message') {
      if (source === 'live' && this.pendingOutbox.hasPending) {
        this.pendingOutbox.resolveByEcho(output);
      }

      const steerTargetTurnUserMessageId = getRunningSteerTargetTurnUserMessageId(output.metadata);
      if (steerTargetTurnUserMessageId !== null) {
        const targetIndex = findRunningSteerTargetTurnIndex(
          currentTurns,
          steerTargetTurnUserMessageId,
        );
        if (targetIndex !== -1) {
          this.markTurnHasSteer(currentTurns[targetIndex].userMessageTimestamp);
          const steerEvent = createRunningSteerEvent({
            message: output.message,
            msgId: output.msgId,
            targetTurnUserMessageId: steerTargetTurnUserMessageId,
            metadata: output.metadata,
            userMessageTimestamp: output.userMessageTimestamp,
          });
          const nextTurns = [...currentTurns];
          nextTurns[targetIndex] = this.chatTurnStateMachine.reduce(
            nextTurns[targetIndex],
            steerEvent,
          );
          this.pendingChatTurns = nextTurns;
          this.flushChatTurns();
        }
        return;
      }

      // Resolve any outbox-enqueued pending send whose signature matches this echo.
      // Optimistic UI: if we previously inserted a local user-message turn for
      // this send, merge the real payload into the same turn in-place so that
      // React keeps the same DOM node (key stays as `client-${clientTurnKey}`)
      // across the optimistic -> real transition. Only replaces live events;
      // replay / history paths are untouched.
      if (source === 'live' && this.optimisticClientTurnKey !== null) {
        const optimisticIndex = currentTurns.findIndex(
          turn => turn.clientTurnKey === this.optimisticClientTurnKey,
        );
        if (optimisticIndex !== -1) {
          const merged = this.mergeDuplicateUserMessageTurn(currentTurns[optimisticIndex], output);
          // Preserve the stable clientTurnKey so the React key does not flip.
          const mergedWithKey: ChatTurnData = {
            ...merged,
            clientTurnKey: this.optimisticClientTurnKey,
          };
          const nextTurns = [...currentTurns];
          nextTurns[optimisticIndex] = mergedWithKey;
          this.pendingChatTurns = nextTurns;
          this.optimisticClientTurnKey = null;
          this.flushChatTurns();
          return;
        }
        // Optimistic turn not found (e.g. history reload dropped it). Clear
        // the tracker and fall through to the normal append path.
        this.optimisticClientTurnKey = null;
      }

      const duplicateTurnIndex = this.findTurnIndexByUserMessageId(
        currentTurns,
        output.msgId,
        'input',
      );
      if (duplicateTurnIndex !== -1) {
        const nextTurns = [...currentTurns];
        nextTurns[duplicateTurnIndex] = this.mergeDuplicateUserMessageTurn(
          nextTurns[duplicateTurnIndex],
          output,
        );
        this.pendingChatTurns = nextTurns;
        this.flushChatTurns();
        return;
      }

      const updatedTurns = this.markLastTurnPendingAsSkip(currentTurns);
      const baseState = this.chatTurnStateMachine.getInitialState(output.msgId.toString());
      const nextState = this.chatTurnStateMachine.reduce(baseState, output);
      const finalState = this.applyBufferedCheckpointsToTurn(nextState, output.msgId);
      this.pendingChatTurns = [...updatedTurns, finalState];
      // Sparse virtual window: new turn appended at the end
      if (this.totalTurnCount > 0) {
        this.totalTurnCount++;
        this.loadedEndIndex++;
      }
      this.flushChatTurns();
      return;
    }
    if (output.type === 'steer-message') {
      const targetIndex = findRunningSteerTargetTurnIndex(
        currentTurns,
        output.targetTurnUserMessageId,
      );
      if (targetIndex !== -1) {
        const nextTurns = [...currentTurns];
        nextTurns[targetIndex] = this.chatTurnStateMachine.reduce(nextTurns[targetIndex], output);
        this.pendingChatTurns = nextTurns;
        this.flushChatTurns();
      }
      return;
    }
    if (output.type === 'user-control') {
      console.log('[CR-FIX] reduceMessage user-control', {
        action: output.message.action,
        toolUseId: output.message.toolUseId,
        messageId: output.messageId,
      });
      const existingControlTurnIndex =
        output.messageId !== undefined
          ? this.findTurnIndexByUserMessageId(currentTurns, output.messageId, 'control')
          : -1;

      if (existingControlTurnIndex !== -1) {
        const nextTurns = [...currentTurns];
        nextTurns[existingControlTurnIndex] = this.chatTurnStateMachine.reduce(
          nextTurns[existingControlTurnIndex],
          output,
        );
        this.pendingChatTurns = nextTurns;
        this.flushChatTurns();
        return;
      }

      if (currentTurns.length === 0) return;
      const toolUseId = output.message.toolUseId;
      const action = output.message.action;

      if (action === 'permission_response') {
        const lastIndex = currentTurns.length - 1;
        const lastTurn = currentTurns[lastIndex];
        const updatedTurn = this.chatTurnStateMachine.applyUserControlToTurn(lastTurn, output);
        const nextTurns = [...currentTurns];

        const respondedToolCallId = toolUseId;
        let permissionPendings = updatedTurn.permissionPendings;
        if (respondedToolCallId && permissionPendings) {
          const { [respondedToolCallId]: _, ...rest } = permissionPendings;
          permissionPendings = Object.keys(rest).length > 0 ? rest : undefined;
        } else {
          permissionPendings = undefined;
        }

        nextTurns[lastIndex] = {
          ...updatedTurn,
          wip: true,
          permissionPendings,
        };
        this.pendingChatTurns = nextTurns;
        this.flushChatTurns();
        return;
      }

      let targetIndex = currentTurns.length - 1;
      if (action === 'submit_plan' || action === 'submit_mcp_auth') {
        const foundIndex = currentTurns.findIndex(turn =>
          turn.agentWorkingTree.messages.some(
            msg => msg.type === 'toolCall' && msg.id === toolUseId,
          ),
        );
        if (foundIndex !== -1) {
          targetIndex = foundIndex;
        }
      }

      const targetTurn = currentTurns[targetIndex];
      const updatedTurn = this.chatTurnStateMachine.applyUserControlToTurn(targetTurn, output);
      const baseState = this.chatTurnStateMachine.getInitialState(
        String(output.messageId ?? Date.now()),
      );
      const reducedNextState = this.chatTurnStateMachine.reduce(baseState, output);
      const parentControlCheckpoint = updatedTurn.controlCheckpoints?.[toolUseId];
      const inheritedCheckpointId =
        output.messageId !== undefined &&
        parentControlCheckpoint &&
        String(parentControlCheckpoint.messageId) === String(output.messageId)
          ? parentControlCheckpoint.checkpointId
          : undefined;
      const nextState =
        reducedNextState.userCheckpointId || !inheritedCheckpointId
          ? reducedNextState
          : { ...reducedNextState, userCheckpointId: inheritedCheckpointId };
      const nextTurns = [...currentTurns];
      nextTurns[targetIndex] = updatedTurn;
      this.pendingChatTurns = [...nextTurns, nextState];
      this.flushChatTurns();
      return;
    }

    const lastIndex = currentTurns.length - 1;
    if (lastIndex < 0) {
      return;
    }

    const lastTurn = currentTurns[lastIndex];
    const upstreamReduction =
      output.type === 'agent-stream'
        ? this.chatTurnStateMachine.reduceAgentUpstreamMessageInTurns(
            currentTurns,
            output.message,
          )
        : null;
    const reducedTurnIndex = upstreamReduction?.turnIndex ?? lastIndex;
    const nextState =
      upstreamReduction?.nextState ?? this.chatTurnStateMachine.reduce(lastTurn, output);

    if (
      source === 'live' &&
      output.type === 'agent-stream' &&
      output.message.type === 'tool_result' &&
      (output.message.body.name === 'web_open_in_browser') &&
      !output.message.body.is_error
    ) {
      this.events.emit('webPreviewToolSucceeded', {
        treeId: nextState.agentWorkingTree.id,
        toolCallId: output.message.body.id,
      });
    }

    // Finalize this turn's conversation id with the runtime run id carried by
    // `agent_created`. `nextState.agentSessionId` is the current turn's run id
    // while `lastTurn.agentSessionId` holds the previous turn's (or none on the
    // first turn), so a changed non-empty id means a new turn started and its
    // snapshot must be synced to the run id.
    if (nextState.agentSessionId && nextState.agentSessionId !== lastTurn.agentSessionId) {
      this.turnTelemetrySnapshots.syncConversationId(
        nextState.userMessageTimestamp,
        nextState.agentSessionId,
      );
    }

    if (source === 'live' && output.type === 'agent-stream' && output.message.type === 'tool_result') {
      const { name, is_error: isError } = output.message.body;
      if (name === 'activate_plan_mode' && !isError) {
        // Preserve a manual source for redundant activation; otherwise carry
        // the automatic source into subsequent turns until Plan Mode exits.
        this.turnTelemetrySnapshots.markAutoPlanMode(nextState.userMessageTimestamp);
        const planModeSource =
          this.turnTelemetrySnapshots.get(nextState.userMessageTimestamp)?.planModeSource ?? 'auto';
        this.activePlanModeSource = planModeSource;
        this.chatboxData.setPlanMode(true, planModeSource);
      } else if (name === 'exit_plan_mode' && !isError) {
        this.activePlanModeSource = undefined;
        this.chatboxData.setPlanMode(false);
      }
    }

    if (nextState.userMessage?.resolvedModel) {
      this.lateFillTurnResolvedModel(
        nextState.userMessageTimestamp,
        nextState.userMessage.resolvedModel,
      );
    }

    const firstVisibleOutputTurnId = nextState.userMessageId;
    const isFirstVisibleOutput =
      source === 'live' &&
      output.type === 'agent-stream' &&
      isVisibleAgentOutput(output.message) &&
      firstVisibleOutputTurnId !== null &&
      !this.firstVisibleOutputAckedTurnIds.has(firstVisibleOutputTurnId);

    if (isFirstVisibleOutput) {
      this.firstVisibleOutputAckedTurnIds.add(firstVisibleOutputTurnId);
      const turnSnapshot = this.turnTelemetrySnapshots.get(nextState.userMessageTimestamp);
      const overrides = turnSnapshot
        ? {
            message: turnSnapshot.message,
            promptSourceOverride: turnSnapshot.promptSource,
            conversationIdOverride: turnSnapshot.conversationId,
            fromOverride: turnSnapshot.from,
            pageOverride: turnSnapshot.page,
            autoRoutingCandidates: turnSnapshot.autoRoutingCandidates,
            planModeSourceOverride: turnSnapshot.planModeSource,
            resolvedModel: turnSnapshot.message.resolvedModel,
          }
        : undefined;
      setTimeout(() => {
        const renderAt = Date.now();
        tryLogFirstTokenPerformance(this, lastTurn, renderAt, overrides);
        if (mainReceivedAt && Number.isFinite(mainReceivedAt) && mainReceivedAt > 0) {
          logFirstTokenFeReceive({
            session: this,
            mainReceivedAt,
            renderAt,
            ...overrides,
          });
          if (mainSendTimestamp && Number.isFinite(mainSendTimestamp) && mainSendTimestamp > 0) {
            logFirstTokenFeProcess({
              session: this,
              mainSendTimestamp,
              mainReceivedAt,
              ...overrides,
            });
            if (
              nextState.userMessageId !== null &&
              nextState.userMessageTimestamp !== undefined
            ) {
              void this.transport.sessions
                .reportFirstOutputRendered({
                  sessionId: this.id,
                  userMessageId: nextState.userMessageId,
                  startTimestamp: nextState.userMessageTimestamp,
                  mainSendTimestamp,
                  mainReceivedAt,
                  renderAt,
                })
                .catch(() => {});
            }
          }
        }
      }, 0);
    }

    // Tool call telemetry: display on tool_use finished, duration on tool_result
    if (source === 'live' && output.type === 'agent-stream') {
      const msg = output.message;
      if (msg.type === 'tool_use' && msg.body.id) {
        if (!this.toolCallStartTimestamps.has(msg.body.id)) {
          this.toolCallStartTimestamps.set(msg.body.id, Date.now());
        }
        // Keep updating detailName as tool_body streams in
        if (!this.toolCallDetailNames.has(msg.body.id)) {
          const subagentType =
            msg.body.name === 'spawn_subagent'
              ? (msg.body.tool_body as { subagent_type?: string }).subagent_type
              : undefined;
          const skillName =
            msg.body.name === 'skill'
              ? (msg.body.tool_body as { skill?: string }).skill
              : undefined;
          const detailName = subagentType ?? skillName;
          if (detailName) {
            this.toolCallDetailNames.set(msg.body.id, detailName);
          }
        }
        this.toolCallBodies.set(msg.body.id, msg.body.tool_body as Record<string, unknown>);
        // Log display once tool params are fully streamed
        if (msg.body.finished && !this.toolCallDisplayLogged.has(msg.body.id)) {
          this.toolCallDisplayLogged.add(msg.body.id);
          void logToolCallDisplay({
            session: this,
            toolName: msg.body.name,
            detailName: this.toolCallDetailNames.get(msg.body.id),
            toolInput: msg.body.tool_body as Record<string, unknown>,
          });
        }
      }
      if (msg.type === 'tool_result') {
        const startTime = this.toolCallStartTimestamps.get(msg.body.id);
        if (startTime !== undefined) {
          const toolInput = this.toolCallBodies.get(msg.body.id);
          void logToolCallDuration({
            session: this,
            toolName: msg.body.name ?? '',
            detailName: this.toolCallDetailNames.get(msg.body.id),
            startTime,
            endTime: Date.now(),
            isError: !!msg.body.is_error,
            toolInput,
          });
          this.toolCallStartTimestamps.delete(msg.body.id);
          this.toolCallDetailNames.delete(msg.body.id);
          this.toolCallBodies.delete(msg.body.id);
          this.toolCallDisplayLogged.delete(msg.body.id);
        }
      }
    }

    const nextTurns = [...currentTurns];
    nextTurns[reducedTurnIndex] = nextState;
    const nextUserMessageId = nextState.userMessageId;
    if (
      source === 'live' &&
      output.type === 'agent-status' &&
      mainReceivedAt !== undefined &&
      Number.isFinite(mainReceivedAt) &&
      nextUserMessageId != null
    ) {
      this.pendingRenderCompleteAcks.set(
        `${typeof nextUserMessageId}:${nextUserMessageId}`,
        { userMessageId: nextUserMessageId },
      );
    }
    this.pendingChatTurns = nextTurns;
    this.flushChatTurns();
  };

  private rafId: number | null = null;
  private renderCompleteRafId: number | null = null;
  private readonly pendingRenderCompleteAcks = new Map<string, PendingRenderCompleteAck>();
  private readonly renderCompleteAcksAwaitingPaint = new Map<
    string,
    PendingRenderCompleteAck
  >();

  private clearPendingTurnOverlay = () => {
    this.flushChatTurns.cancel();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.renderCompleteRafId !== null) {
      cancelAnimationFrame(this.renderCompleteRafId);
      this.renderCompleteRafId = null;
    }
    this.pendingRenderCompleteAcks.clear();
    this.renderCompleteAcksAwaitingPaint.clear();
    this.firstVisibleOutputAckedTurnIds.clear();
    this.pendingChatTurns = null;
  };

  private flushChatTurnsInner = () => {
    if (this.rafId !== null) return;
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      if (this.pendingChatTurns) {
        const pendingTurns = this.pendingChatTurns;
        const currentTurns = this.chatTurns;
        logger.debug('[SessionModel] flushing pending turns into current chatTurns', {
          sessionId: this.id,
          currentTurns: currentTurns.length,
          pendingTurns: pendingTurns.length,
          currentLastUserMessageId: currentTurns.at(-1)?.userMessageId,
          pendingLastUserMessageId: pendingTurns.at(-1)?.userMessageId,
          currentLastStatusMessageId: currentTurns.at(-1)?.statusMessageId,
          pendingLastStatusMessageId: pendingTurns.at(-1)?.statusMessageId,
          currentStreamSeq: this.streamSeq,
          currentHistoryVersion: this.historyVersion,
        });
        this.chatTurns = this.pendingChatTurns;
        this.pendingChatTurns = null;

        for (const [key, ack] of this.pendingRenderCompleteAcks) {
          this.renderCompleteAcksAwaitingPaint.set(key, ack);
        }
        this.pendingRenderCompleteAcks.clear();
        if (
          this.renderCompleteAcksAwaitingPaint.size > 0 &&
          this.renderCompleteRafId === null
        ) {
          this.renderCompleteRafId = requestAnimationFrame(() => {
            this.renderCompleteRafId = null;
            const renderAt = Date.now();
            const completedAcks = [...this.renderCompleteAcksAwaitingPaint.values()];
            this.renderCompleteAcksAwaitingPaint.clear();
            for (const ack of completedAcks) {
              void this.transport.sessions
                .reportRenderComplete({
                  sessionId: this.id,
                  userMessageId: ack.userMessageId,
                  renderAt,
                })
                .catch(() => {});
            }
          });
        }
      }
    });
  };

  private flushChatTurns = throttle(this.flushChatTurnsInner, BATCH_UPDATE_INTERVAL, {
    leading: true,
    trailing: true,
  });

  private markLastTurnPendingAsSkip = (turns: ChatTurnData[]): ChatTurnData[] => {
    if (turns.length === 0) return turns;
    const lastIndex = turns.length - 1;
    const lastTurn = turns[lastIndex];
    const updatedTurn = this.chatTurnStateMachine.markPendingInteractiveToolsAsSkip(lastTurn);
    if (updatedTurn === lastTurn) return turns;
    const nextTurns = [...turns];
    nextTurns[lastIndex] = updatedTurn;
    return nextTurns;
  };

  insertOptimisticUserMessage = (
    message: UserMessageBody,
    timestamp: number,
    metadata?: ConversationMessageMetadata | null,
  ) => {
    // Build a stable client-side key used both for React identity and to
    // locate this turn later when the real user-message event arrives.
    const clientTurnKey = `optimistic-${timestamp}-${Math.random().toString(36).slice(2, 8)}`;
    this.optimisticClientTurnKey = clientTurnKey;

    // Construct the optimistic turn via the state machine so its shape matches
    // a regular user-message turn exactly. The clientTurnKey itself doubles as
    // the temporary userMessageId: TurnBoundaryId allows string, and downstream
    // code never persists this value because the real event will merge in-place
    // and overwrite userMessageId with the real numeric DB id before any
    // durable action is taken.
    const baseState = this.chatTurnStateMachine.getInitialState(clientTurnKey);
    const turn = this.chatTurnStateMachine.reduce(baseState, {
      type: 'user-message',
      message,
      msgId: clientTurnKey,
      metadata: metadata ?? undefined,
      userMessageTimestamp: timestamp,
    });
    const optimisticTurn: ChatTurnData = { ...turn, clientTurnKey };

    const currentTurns = this.pendingChatTurns ?? this.chatTurns;
    const updatedTurns = this.markLastTurnPendingAsSkip(currentTurns);
    this.pendingChatTurns = [...updatedTurns, optimisticTurn];
    if (this.totalTurnCount > 0) {
      this.totalTurnCount++;
      this.loadedEndIndex++;
    }
    this.flushChatTurns();
  };

  appendDisplayUserMessage = (message: UserMessageBody, timestamp: number): string => {
    const clientTurnKey = `display-${timestamp}-${Math.random().toString(36).slice(2, 8)}`;
    const baseState = this.chatTurnStateMachine.getInitialState(clientTurnKey);
    const turn = this.chatTurnStateMachine.reduce(baseState, {
      type: 'user-message',
      message,
      msgId: clientTurnKey,
      metadata: undefined,
      userMessageTimestamp: timestamp,
    });
    const displayTurn: ChatTurnData = { ...turn, clientTurnKey, wip: false };
    const currentTurns = this.pendingChatTurns ?? this.chatTurns;
    this.pendingChatTurns = [...currentTurns, displayTurn];
    if (this.totalTurnCount > 0) {
      this.totalTurnCount++;
      this.loadedEndIndex++;
    }
    this.flushChatTurns();
    return clientTurnKey;
  };

  /**
   * Mirror a source turn (typically from a topic / reply-panel session) into an
   * existing display-only turn identified by `clientTurnKey`. This is used by
   * "Also send to conversation" to stream the agent's assistant response from
   * the topic session into the main conversation view without triggering any
   * agent execution locally.
   *
   * - Does NOT change `totalTurnCount` / window indices (no new turn added).
   * - Preserves the original display `clientTurnKey` and `userMessageId` so the
   *   React identity of the turn is stable across streaming updates.
   * - Forces `wip: false` because the main conversation is a read-only mirror;
   *   any "Generating…" indicator belongs to the topic (reply-panel) session
   *   only and should not surface here.
   * - Strips `permissionPendings` because interactive permission prompts belong
   *   to the topic session only.
   */
  updateDisplayTurnMirror = (clientTurnKey: string, sourceTurn: ChatTurnData) => {
    const currentTurns = this.pendingChatTurns ?? this.chatTurns;
    const index = currentTurns.findIndex(turn => turn.clientTurnKey === clientTurnKey);
    if (index === -1) return;
    const existing = currentTurns[index];
    const mirrored: ChatTurnData = {
      ...sourceTurn,
      clientTurnKey,
      userMessageId: existing.userMessageId,
      statusMessageId: existing.statusMessageId,
      permissionPendings: undefined,
      wip: false,
    };
    const nextTurns = [...currentTurns];
    nextTurns[index] = mirrored;
    this.pendingChatTurns = nextTurns;
    this.flushChatTurns();
  };

  removeDisplayTurn = (clientTurnKey: string) => {
    const currentTurns = this.pendingChatTurns ?? this.chatTurns;
    const index = currentTurns.findIndex(turn => turn.clientTurnKey === clientTurnKey);
    if (index === -1) return;
    const nextTurns = [...currentTurns.slice(0, index), ...currentTurns.slice(index + 1)];
    this.pendingChatTurns = nextTurns;
    if (this.totalTurnCount > 0) {
      this.totalTurnCount = Math.max(0, this.totalTurnCount - 1);
      this.loadedEndIndex = Math.max(this.loadedStartIndex, this.loadedEndIndex - 1);
    }
    this.flushChatTurns();
  };

  private rollbackOptimisticUserMessage = () => {
    const clientTurnKey = this.optimisticClientTurnKey;
    if (clientTurnKey === null) return;
    this.optimisticClientTurnKey = null;
    const currentTurns = this.pendingChatTurns ?? this.chatTurns;
    const index = currentTurns.findIndex(turn => turn.clientTurnKey === clientTurnKey);
    if (index === -1) return;
    const nextTurns = [...currentTurns.slice(0, index), ...currentTurns.slice(index + 1)];
    this.pendingChatTurns = nextTurns;
    if (this.totalTurnCount > 0) {
      this.totalTurnCount = Math.max(0, this.totalTurnCount - 1);
      this.loadedEndIndex = Math.max(this.loadedStartIndex, this.loadedEndIndex - 1);
    }
    this.flushChatTurns();
  };

  private findTurnIndexByUserMessageId = (
    turns: ChatTurnData[],
    userMessageId: TurnBoundaryId,
    userMessageType?: ChatTurnData['userMessageType'],
  ) =>
    turns.findIndex(
      turn =>
        turn.userMessageId === userMessageId &&
        (userMessageType === undefined || turn.userMessageType === userMessageType),
    );

  private applyBufferedCheckpointsToTurn = (
    turn: ChatTurnData,
    userMessageId: TurnBoundaryId,
  ): ChatTurnData => {
    const bufferedUser = this.pendingUserCheckpointByTurnUserMessageId.get(userMessageId);
    if (bufferedUser !== undefined) {
      this.pendingUserCheckpointByTurnUserMessageId.delete(userMessageId);
    }
    const bufferedControl = this.pendingControlCheckpointsByMessageId.get(userMessageId);
    if (bufferedControl !== undefined) {
      this.pendingControlCheckpointsByMessageId.delete(userMessageId);
    }
    if (bufferedUser === undefined && !bufferedControl?.length) {
      return turn;
    }
    const mergedControlCheckpoints = bufferedControl?.length
      ? bufferedControl.reduce<NonNullable<ChatTurnData['controlCheckpoints']>>(
          (acc, entry) => {
            acc[entry.toolUseId] = {
              checkpointId: entry.checkpointId,
              messageId: entry.messageId,
            };
            return acc;
          },
          { ...(turn.controlCheckpoints ?? {}) },
        )
      : turn.controlCheckpoints;
    return {
      ...turn,
      // Buffered updates always reflect the newest backend event. When a snapshot
      // brings back an older checkpointId for the same turn, the buffered value
      // must win — matching the direct applyCheckpointUpdate path which
      // unconditionally overwrites `userCheckpointId`.
      userCheckpointId: bufferedUser ?? turn.userCheckpointId,
      controlCheckpoints: mergedControlCheckpoints,
    };
  };

  /**
   * 遍历当前 chatTurns，把所有缓冲中的 checkpoint 更新应用到对应 turn 上。
   * 在 history snapshot / loadMoreHistory 等批量替换 chatTurns 的路径之后调用，
   * 避免刚被快照带回的 turn 因缺失 userCheckpointId 导致 DiffSummaryCard 无法点击。
   */
  private drainBufferedCheckpointsAcrossTurns = () => {
    if (
      this.pendingUserCheckpointByTurnUserMessageId.size === 0 &&
      this.pendingControlCheckpointsByMessageId.size === 0
    ) {
      return;
    }
    // 同时处理 chatTurns 和 pendingChatTurns。后者是尚未 flush 的最新快照，
    // flushChatTurnsInner 会用 pendingChatTurns 覆盖 chatTurns；如果只改 chatTurns
    // 就删除 buffer，下一帧 flush 会把 checkpoint 再次冲掉，等于 race 没修掉。
    const drain = (turns: readonly ChatTurnData[]): ChatTurnData[] | null => {
      let mutated = false;
      const next = turns.map(turn => {
        if (turn.userMessageId === undefined || turn.userMessageId === null) return turn;
        const id = turn.userMessageId;
        const hasUserBuffer = this.pendingUserCheckpointByTurnUserMessageId.has(id);
        const hasControlBuffer = this.pendingControlCheckpointsByMessageId.has(id);
        if (!hasUserBuffer && !hasControlBuffer) return turn;
        const merged = this.applyBufferedCheckpointsToTurn(turn, id);
        if (merged !== turn) mutated = true;
        return merged;
      });
      return mutated ? next : null;
    };
    const nextChat = drain(this.chatTurns);
    const nextPending = this.pendingChatTurns ? drain(this.pendingChatTurns) : null;
    if (nextChat) this.chatTurns = nextChat;
    if (nextPending) this.pendingChatTurns = nextPending;
  };

  private mergeDuplicateUserMessageTurn = (
    existingTurn: ChatTurnData,
    output: Extract<AgentStreamEvent, { type: 'user-message' }>,
  ): ChatTurnData => {
    const existingThinkLevel = 'thinkLevel' in existingTurn ? existingTurn.thinkLevel : undefined;
    const mergedMetadata = mergeConversationMessageMetadata(existingTurn.metadata, output.metadata);
    const nextTurn: ChatTurnWithPresetFields = {
      ...existingTurn,
      userMessage: output.message,
      userMessageType: 'input',
      userMessageId: output.msgId,
      userMessageTimestamp: output.userMessageTimestamp ?? existingTurn.userMessageTimestamp,
      metadata: mergedMetadata,
      userCheckpointId: output.userCheckpointId ?? existingTurn.userCheckpointId,
      agentModel: output.message.agentModel ?? existingTurn.agentModel,
      planModel: output.message.planModel ?? existingTurn.planModel,
      reviewModel: output.message.reviewModel ?? existingTurn.reviewModel,
      agentMode: output.message.mode ?? existingTurn.agentMode,
      thinkLevel: output.message.thinkLevel ?? existingThinkLevel,
    };
    // Drain any checkpoint updates that arrived before the turn was reconciled.
    const withBuffered = this.applyBufferedCheckpointsToTurn(nextTurn, output.msgId);
    Object.assign(nextTurn, withBuffered);

    if (isPresetThinkLevel(output.message)) {
      nextTurn.presetId = output.message.presetId;
      nextTurn.multiModelEnabled = output.message.multiModelEnabled;
      return nextTurn;
    }

    delete nextTurn.presetId;
    delete nextTurn.multiModelEnabled;
    return nextTurn;
  };

  private setLoading = (loading: boolean) => {
    this.loading = loading;
  };
}

function buildSidebarSummary(turns: ChatTurnData[]): SessionSidebarSummary | null {
  const preview = getLatestVisibleSessionPreview(turns);
  const handle = findLatestGatewayHandle(turns);
  const lastTurn = turns[turns.length - 1];
  const rawLastMessageId = lastTurn?.statusMessageId ?? lastTurn?.userMessageId ?? undefined;

  if (!preview && !handle) return null;

  return {
    previewText: preview?.text.slice(0, 80) ?? null,
    previewTimestamp: preview?.timestamp,
    previewIsFromAgent: preview?.isFromAgent ?? false,
    gatewayHandle: handle,
    lastMessageId: typeof rawLastMessageId === 'number' ? rawLastMessageId : undefined,
  };
}

function findLatestGatewayHandle(turns: readonly ChatTurnData[]): GatewayMessageHandle | undefined {
  for (let i = turns.length - 1; i >= 0; i -= 1) {
    const handle = turns[i].metadata?.gateway?.handle;
    if (handle) return handle;
  }
  return undefined;
}
