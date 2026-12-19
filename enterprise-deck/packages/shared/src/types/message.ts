export type AgentDaemonErrorCode = 'AGENT_DAEMON_CRASHED';

import type { PermissionContext } from './chat-state.js';
import type { KnowledgeScopeReference, KnowledgeSelectionReference } from './knowledge.js';
import type { GatewayMessageHandle } from './msgContext.js';
import type { UsedPlanRule } from './planRule.js';
import type { PresetThinkLevel, SingleThinkLevel } from './thinkLevel.js';
import type { ToolInput, ToolUseName } from './tool.js';

//  -- User Message Body --
export interface UserCommandMessageContent {
  type: 'command';
  command: string;
  content?: string;
}

export interface UserMentionFileContent {
  type: 'mention';
  subtype: 'fs' | undefined;
  path: string;
  name: string;
  isDirectory?: boolean;
  /** 代码起始行号 */
  startLine?: number;
  /** 代码结束行号 */
  endLine?: number;
  /** 选中的文件内容 */
  selectContent?: string;
}

export interface UserMentionSubagentContent {
  type: 'mention';
  subtype: 'subagent';
  name: string;
  agentType?: string;
  color: string;
  description?: string;
}

export interface UserMentionConflictContent {
  type: 'mention';
  subtype: 'conflict';
  path: string;
  name: string;
}

export interface UserMentionTaskContent {
  type: 'mention';
  subtype: 'session';
  sessionId: string;
  name: string;
}

export interface UserMentionPlanContent {
  type: 'mention';
  subtype: 'plan';
  planId: string;
  sessionId: string;
  name: string;
  path?: string;
  startPos?: number;
  endPos?: number;
  startLine?: number;
  endLine?: number;
  selectContent?: string;
  mtimeMs?: string;
}

export interface UserMentionSkillContent {
  type: 'mention';
  subtype: 'skill';
  skillId: string;
  name: string;
  description?: string;
  scope?: 'worker' | 'manager';
}

export interface UserMentionTerminalContent {
  type: 'mention';
  subtype: 'terminal';
  terminalId: string;
  name: string;
  selectContent?: string;
}

export interface UserMentionProjectContent {
  type: 'mention';
  subtype: 'project';
  projectId: string;
  name: string;
  workspaceId?: string;
  workspaceName?: string;
  projectPath?: string;
  branch?: string;
}

export interface UserMentionElementContent {
  type: 'mention';
  subtype: 'element';
  name: string;
  selectContent: string;
}

export interface UserMentionKnowledgeContent {
  type: 'mention';
  subtype: 'knowledge';
  name: string;
  reference: KnowledgeSelectionReference;
}

export interface UserMentionKnowledgeScopeContent {
  type: 'mention';
  subtype: 'knowledge_scope';
  name: string;
  reference: KnowledgeScopeReference;
}

export interface UserMentionImageAnnotationContent {
  type: 'mention';
  subtype: 'image-annotation';
  name: string;
  imagePath: string;
  maskPath: string;
  comment: string;
}

export type UserMentionMessageContent =
  | UserMentionFileContent
  | UserMentionSubagentContent
  | UserMentionConflictContent
  | UserMentionTaskContent
  | UserMentionPlanContent
  | UserMentionSkillContent
  | UserMentionTerminalContent
  | UserMentionProjectContent
  | UserMentionElementContent
  | UserMentionKnowledgeContent
  | UserMentionKnowledgeScopeContent
  | UserMentionImageAnnotationContent;

export interface UserImgMessageContent {
  type: 'img';
  path: string;
  alt: string;
  size: number;
  mimeType: string;
}

export interface UserTextMessageContent {
  type: 'text';
  text: string;
}

export interface UserDisplayLabelMessageContent {
  type: 'display_label';
  id: string;
  label: string;
  icon: string;
  message?: string;
}

export type UserMessageContent =
  | UserCommandMessageContent
  | UserMentionMessageContent
  | UserImgMessageContent
  | UserDisplayLabelMessageContent
  | UserTextMessageContent;

export interface UserMessageBlock {
  type: 'paragraph';
  content: UserMessageContent[];
}

export interface UserControlMessage {
  action: 'plan_confirm';
}

export interface UserAttachImage {
  name: string;
  urlPath: string | undefined;
  data: Uint8Array | undefined;
  size: number;
  type: string;
  targetFilename?: string;
}

export interface TaskNotificationMeta {
  type: 'task';
  taskSessionId: string;
  projectName: string;
  /** Stable project identity for project-scoped actions such as preview and publish. */
  projectRef?: {
    source: 'local' | 'cloud';
    projectId: number;
  };
  status: 'success' | 'pending' | 'stop' | 'error';
  triggerSource: 'manager' | 'user';
  pendingActionType?: 'clarification' | 'plan_approval';
  longRun?: {
    milestonePhase?: string;
    verificationPhase?: string;
  };
}

export interface MemoryImportNotificationMeta {
  type: 'memory-import';
  status: 'in_progress' | 'skipped';
}

export interface CronNotificationMeta {
  type: 'cron';
  jobId: string;
  builtinKey?: string;
  /**
   * 仅云端使用:cron 任务执行时绑定的 verdent workspace。空 = 用 manager session 默认 workspace。
   */
  workspaceId?: string;
}

export type UserMessageNotificationMeta =
  | TaskNotificationMeta
  | MemoryImportNotificationMeta
  | CronNotificationMeta;

export interface UserMessageBodyBase {
  cliOptions?: { model?: string; effort?: string; approvalMode?: 'ask' | 'auto' | 'full'; readOnly: boolean };
  content: UserMessageBlock[];
  mode?: 'normal' | 'plan' | 'manager' | 'longrun';
  /** Whether this message was initiated by the manager orchestration flow. */
  initiatedByManager?: boolean;
  /** Structured metadata for notification messages shown in chat. */
  notification?: UserMessageNotificationMeta;
  /** LongRun-specific turn metadata. Ignored by Manager and ordinary task flows. */
  longRun?: {
    milestonePhase?: string;
    verificationPhase?: string;
  };
  /** Single 时是 model key，Preset 时是 preset id */
  agentModel?: string;
  /** Plan Mode 专用模型 */
  planModel?: string;
  /** Review 专用模型 */
  reviewModel?: string;
  /** Persisted send-time Eco Mode state for history and downstream replay. */
  isEcoMode?: boolean;
  /** Persisted send-time Auto Mode state for history and downstream replay. */
  isAutoMode?: boolean;
  /** Persisted product Free Mode state for history and downstream replay. */
  isFreeMode?: boolean;
  /** Persisted catalog Free-model capability state for history and downstream replay. */
  isLimitFree?: boolean;
  /** Runtime model selected for this turn when Auto routing is enabled. */
  resolvedModel?: string;
  /** Optional model effort label selected from the model capability editor. */
  effort?: string;
  /** Optional model speed override. Only `fast` is forwarded when enabled. */
  speed?: 'fast';
  /** Optional selected context window token count. */
  context_window_tokens?: number;
  /** Plan Mode 下选择的规则 */
  planRules?: UsedPlanRule[];
  /** 引用回复的目标消息信息 */
  reply_to?: {
    /** 被引用消息的 ID */
    message_id: string;
    /** 被引用消息的作者 */
    author: string;
    /** 被引用消息的纯文本摘要 */
    text: string;
  };
}

export type UserMessageBody = UserMessageBodyBase & (SingleThinkLevel | PresetThinkLevel);

export interface AgentUsageMetadata {
  /** Runtime-resolved model that produced this completed turn. */
  model?: string;
  input_tokens: number;
  cache_creation_input_tokens: number;
  cache_read_input_tokens: number;
  output_tokens: number;
  /**
   * 当前上下文使用率，范围 0-1
   */
  context_usage_ratio?: number;
  context_limit?: number;
  /**
   * Per-turn convId seed (UUID, no `conv_` prefix) for billing aggregation.
   * Server records 4 conv_id variants derived from this seed:
   *   - main:           conv_<seed>
   *   - text compact:   conv_compression-<seed>
   *   - image compact:  conv_compression-image-<seed>
   *   - media tools:    <seed> (raw, no prefix)
   */
  turnConvIdSeed?: string;
}

export interface AgentTextContent {
  type: 'text';
  text: string;
  /**
   * Marks the root agent's final answer. Absence means ordinary process text
   * and preserves compatibility with persisted legacy rows.
   */
  phase?: 'final';
  /**
   * Stable upstream content-block id (e.g. Anthropic SDK content_block id).
   * Persisted so that on history reload we can recover the same id that the
   * UI used while the message was streaming. Optional for backward
   * compatibility with rows persisted before this field was introduced.
   */
  id?: string;
}

export interface AgentToolUseContent {
  type: 'tool_use';
  id: string;
  name: ToolUseName;
  input: ToolInput<ToolUseName>;
  display_name?: string;
}

/**
 * 底层 agent 错误码
 */
export type AgentErrorCode =
  | 'NETWORK_CONNECTION_ERROR'
  | 'OPERATION_TIMEOUT'
  | 'PI_TURN_ERROR'
  | 'LLM_API_TIMEOUT'
  | 'LLM_API_UNAUTHORIZED'
  | 'LLM_MODEL_TOKEN_LIMIT_EXCEEDED'
  | 'LLM_MODEL_NOT_FOUND'
  | 'LLM_RATE_LIMIT_EXCEEDED'
  | 'LLM_REQ_ERROR'
  | 'SERVER_ERROR'
  | 'LLM_CALLS_LIMIT_EXCEEDED'
  | 'MODEL_TOOL_CALL_ERR_LIMIT'
  | 'UNKNOWN_ERROR'
  | 'GEO_RESTRICTION_ERROR'
  | 'FORBIDDEN_USER_ERROR'
  | 'FREE_MODE_ACCESS_SUSPENDED'
  | 'UNEXPECTED_STOP_REASON'
  | 'UNEXPECTED_STOP_REASON_WITH_RETRY'
  | 'PROMPT_CACHE_DIAGNOSTIC_ERROR'
  | 'ACCOUNT_UNAVAILABLE'
  | 'CONTENT_POLICY_BLOCKED'
  | 'CREDITS_EXHAUSTED'
  | 'ECO_5H_LIMIT_EXCEEDED'
  | 'ECO_WEEKLY_LIMIT_EXCEEDED'
  | 'ECO_RPM_LIMIT_EXCEEDED'
  | 'ECO_MODEL_NOT_ALLOWED'
  | 'SUBSCRIPTION_INACTIVE'
  | 'BYOK_UPSTREAM_PROVIDER_ERROR'
  | 'POPUP_NOTIFICATION'
  | 'MODEL_LIMIT_REACHED'
  | 'KNOWLEDGE_SCOPE_UNAVAILABLE';

export interface AgentToolResultContent {
  type: 'tool_result';
  tool_use_id: string;
  tool_name?: ToolUseName;
  content?: string;
  is_error?: boolean;
  // error_code?: string;
}
export interface AgentThinkingContent {
  type: 'thinking';
  text: string;
  /** 思考开始时间 用于计算流式时长 */
  startTimestamp?: string;
}

export type AgentMessageContent =
  | AgentTextContent
  | AgentToolUseContent
  | AgentToolResultContent
  | AgentThinkingContent;

export interface AgentUserChatMessage {
  role: 'user';
  content: AgentMessageContent[] | string;
}

export interface AgentAssistantChatMessage {
  // id: string;
  // type?: string;
  role: 'assistant';
  // model: string;
  content: AgentMessageContent[] | string;
  // stop_reason: string | null;
  // stop_sequence?: number;
  usage?: AgentUsageMetadata;
}

export interface AgentUserLikeMessageBody {
  type: 'user';
  message: AgentUserChatMessage;
  parent_tool_use_id: string | null;
  /** Identifies one child stream within a batched spawn_subagent call. */
  subagent_stream_id?: string;
  /** Zero-based child position for events nested under one batched subagent call. */
  subagent_index?: number;
  timestamp?: string;
  // session_id: string;
}

export interface AgentAssistantMessageBody {
  type: 'assistant';
  message: AgentAssistantChatMessage;
  parent_tool_use_id: string | null;
  /** Identifies one child stream within a batched spawn_subagent call. */
  subagent_stream_id?: string;
  /** Zero-based child position for events nested under one batched subagent call. */
  subagent_index?: number;
  timestamp?: string;
  // session_id: string;
}

export type AgentSystemMessageBody = {
  type: 'system';
  timestamp?: string;
  subtype: 'init' | 'result';
  session_id: string;
  /** First visible model output measured from this turn's system/init event. */
  first_token?: {
    timestamp: string;
    init_to_first_token_ms: number;
    output_type: 'text' | 'thinking' | 'tool_use';
    tool_name?: string;
  };
};

/**
 * @deprecated 非流式场景的结果消息，流式场景下不再需要使用
 */
export interface AgentResultMessageBody {
  type: 'result';
  subtype?: 'error_during_execution' | string;
  result?: unknown;
  timestamp?: string;
  is_error: boolean;
  error_code?: AgentErrorCode;
  duration_ms: number;
  duration_api_ms?: number;
  num_turns?: number;
  session_id: string;
  total_cost_usd?: number;
  usage?: AgentUsageMetadata;
}

export interface AgentNextActionMessageBody {
  type: 'next_action';
  body: NextActionBody;
  timestamp?: string;
}

export type AgentMessageBody =
  | AgentUserLikeMessageBody
  | AgentAssistantMessageBody
  | AgentSystemMessageBody
  | AgentResultMessageBody
  | AgentNextActionMessageBody;

export type StatusMessageCode =
  | 'success'
  | 'stop'
  | 'interrupt'
  | 'pending'
  | AgentDaemonErrorCode
  | AgentErrorCode;

/**
 * 每轮结束后给出结果
 */
export interface StatusMessageBody {
  code: StatusMessageCode;
  detail?: string;
  usage?: AgentUsageMetadata;
}

export type ClarifyAnswer =
  | {
      type: 'select';
      index: number;
      text: string;
    }
  | {
      type: 'custom';
      content: UserMessageBlock[];
    };

export interface ClarifyResult {
  question: string;
  answerList: ClarifyAnswer[];
  custom?: boolean;
}

export interface ClarifyInput {
  result: ClarifyResult[];
}

export interface SubmitPlanInput {
  /**
   * 修改后的 plan 内容，没有修改的话为 undefined
   */
  content: string | undefined;
}

export interface CodeReviewInput {
  content: string;
}

export interface UserConfirmationInput {
  option_id?: string;
  confirm_type?: string;
}

/** MCP OAuth UI result for pending mcp_authorization_tool (downstream: prompt.mcp_auth_input). */
export interface McpAuthControlInput {
  server_name: string;
  status: 'authorized' | 'skipped';
}

export interface InteractiveToolInputData {
  submit_plan: SubmitPlanInput;
  submit_clarify: ClarifyInput;
  skip_clarify: undefined;
  submit_mcp_auth: McpAuthControlInput;
  submit_code_review: CodeReviewInput;
  submit_user_confirmation: UserConfirmationInput;
  skip_user_confirmation: UserConfirmationInput;
  permission_response: PermissionResponseInput;
}

export interface PermissionResponseInput {
  decision: 'allow' | 'deny' | 'allow_session' | 'allow_always';
  /** Present when decision is allow_always — primary command to persist as rule (e.g. "git") */
  suggestedRule?: string;
  /** Optional tool name for allow_always persistence (e.g. bash_background). */
  toolName?: string;
  /** Interrupt ID for targeted resolution in concurrent scenarios. */
  interruptId?: string;
}

export type ActionType = keyof InteractiveToolInputData;

interface UserControlBodyBase<T extends ActionType = ActionType>
  extends Omit<UserMessageBodyBase, 'content'> {
  action: T;
  input: InteractiveToolInputData[T];
  toolUseId: string;
}

/**
 * control 消息的落库结构，和实际发出的消息结构会有差别
 */
export type UserControlBody<T extends ActionType = ActionType> = UserControlBodyBase<T> &
  (SingleThinkLevel | PresetThinkLevel);

export type ConversationMessageSourceAndBody =
  | {
      source: 'user';
      body: UserMessageBody;
    }
  | {
      source: 'control';
      body: UserControlBody;
    }
  | {
      source: 'agent';
      body: AgentMessageBody;
    }
  | {
      source: 'status';
      body: StatusMessageBody;
    };

export type MessageSource = ConversationMessageSourceAndBody['source'];
/**
 * 落库结构，谨慎修改
 */
export type MessageBody = ConversationMessageSourceAndBody['body'];

// Conversation Message Metadata
export interface FullyStreamEvent {
  thinking: string;
  content: string;
  thinkingDone: boolean;
  contentDone: boolean;
  done: boolean;
}

export interface DiffStatusMetaItem {
  path: string;
  status: 'A' | 'M' | 'D';
  additions: number;
  deletions: number;
  mixedOwnership?: boolean;
}

export interface DiffStatusMeta {
  files?: Array<DiffStatusMetaItem>;
  truncated?: boolean;
  hasCrossSessionChanges?: boolean;
  fileChangesCount: number;
}

export type AssistantFeedbackIssueType =
  | 'did_not_follow_instructions'
  | 'incorrect_or_unreliable'
  | 'incomplete_or_too_shallow'
  | 'output_does_not_work'
  | 'missing_or_cut_off_content'
  | 'context_lost_or_confused'
  | 'agent_stuck_or_workflow_issue'
  | 'poor_format_or_visual_quality'
  | 'too_slow_or_too_costly'
  | 'other';

export type AssistantFeedbackReaction = 'like' | 'dislike';

export interface AssistantMessageFeedbackMetadata {
  rating?: {
    score: number;
    issueType?: AssistantFeedbackIssueType;
    comment: string;
    submittedAt: number;
  };
  reaction?: AssistantFeedbackReaction | null;
  reactionDetails?: {
    issueType?: AssistantFeedbackIssueType;
    comment: string;
    submittedAt: number;
  };
  updatedAt: number;
}

export interface ConversationMessageMetadata {
  /** Immutable Auto routing snapshot captured for this turn's execution and telemetry. */
  autoRoutingExecution?: {
    candidates: string[];
  };

  /** User feedback attached to the assistant status message for this turn. */
  assistantFeedback?: AssistantMessageFeedbackMetadata;

  /** Template import marker used to keep prebuilt UI history separate from real user turns. */
  projectTemplate?: {
    kind: 'builtin-chat';
    templateId: string;
    role?: 'user' | 'assistant' | 'gallery' | 'next_action' | 'status';
  };

  /** Gateway channel grouping id used by manager session channel views. */
  channel_chat_id?: string;

  /** When true, skip forwarding the agent reply to the IM channel. */
  skipGatewayOutbound?: boolean;

  /** DiffLens - AI 生成的改动分析 */
  diffLens?: {
    content: FullyStreamEvent | string; // 兼容旧版本的string
    generatedAt: number; // 生成时间戳
  };

  /** Code Review - AI 生成的代码审查 */
  codeReview?: {
    content: FullyStreamEvent | string; // 兼容旧版本的string
    generatedAt: number; // 生成时间戳
  };

  /**
   * Marks a user message sent while a turn is already running. It is rendered
   * inside the target turn instead of becoming a new turn boundary.
   */
  runningMessage?: {
    kind: 'steer';
    targetTurnUserMessageId: number | string;
  };

  /** Step Changes Code Review - 基于 SubChat 的代码审查 */
  stepChangesCodeReview?: {
    localReport?: string;
    subSessionId: string;
    path: string;
    startedAt?: number;
    generatedAt: number;
    messageCount?: number;
    statusCode?: StatusMessageCode;
    errorDetail?: string;
    userPendingStatus?: 'pending' | 'done' | 'stopped';
    fixRequestedAt?: number;
    fixRequestId?: string;
    selectedIssueIds?: string[];
    stoppedByUser?: boolean;
  };

  /** Git Commit 信息 */
  gitCommit?: {
    sha: string; // commit SHA
    message: string; // commit message
    committedAt: number; // 提交时间戳
  };

  checkpoint?: DiffStatusMeta;

  /** Gateway identifier when the message originates from an IM channel. */
  gateway?: {
    handle: GatewayMessageHandle;
    conversationId: string;
  };

  /**
   * Correlation id used by external gateways (e.g. deck-integration) to match
   * stream events back to the originating user message when a single Verdent
   * session is shared by multiple concurrent IM webhook handlers.
   *
   * Populated automatically by `MessageQueueService.add` with the queued message
   * UUID. The local client does not read this field; it exists to give cloud
   * agents a stable per-turn identifier that survives serialization and is
   * meaningful across multi-instance deployments.
   */
  queueMessageId?: string;

  /**
   * Correlates a publish AI Fix attempt with its queued message, persisted
   * user message, turn, and stream events.
   */
  aiFixCycleId?: string;

  /**
   * Webhook callback URL for deck-integration to receive turn results directly.
   * When set, the container will POST the turn result to this URL upon completion
   * instead of relying on WebSocket events or polling. Only used in cloud (isWebMode).
   */
  callbackUrl?: string;

  /**
   * Reply-context token for webhook callbacks. For LINE, the token may be reused
   * by multiple Manager turns for the same inbound message while the context is alive.
   * Each callback POST carries a separate replyId for delivery idempotency.
   */
  callbackToken?: string;

  /** 旧 manager channel 消息复制到独立 channel session 时的幂等标记。 */
  legacyChannelMigration?: {
    sourceSessionId: string;
    sourceMsgId: number;
  };

  /** Topic session ID associated with this turn message. */
  topicSessionId?: string;

  /** Topic session ID created from the user message of this turn. */
  userTopicSessionId?: string;

  /**
   * Topic parent message ID. When present, this message belongs to a reply thread
   * anchored at the message with this msg_id. Messages sharing the same parentMsgId
   * form a single topic thread displayed in the Reply Panel.
   */
  parentMsgId?: number;

  /**
   * The display text of the parent message, extracted from the reply panel header
   * when the thread was opened. Used by the backend to build the thread context
   * without needing to query the database.
   */
  parentMsgText?: string;

  /**
   * When true, this thread message should also be shown in the main conversation feed
   * (i.e. the user sent it with "Also send to conversation" checked).
   */
  showInMainFeed?: boolean;

  /**
   * The kind of thread anchored at parentMsgId. 'task' means the thread was opened
   * from a task card Reply button; absent means it was opened from the assistant
   * message bubble Reply button.
   */
  parentMsgKind?: 'task';

  /**
   * Task ID associated with the quoted task card. Only present when
   * parentMsgKind === 'task'. Forwarded to agent context so the agent knows
   * which task the user is replying about.
   */
  parentMsgTaskId?: string;

  /**
   * Legacy auto-generated short title for the default reply thread anchored at
   * this message (msg_id === parentMsgId). New code should use
   * parentMsgTitles so task / assistant-block scoped threads do not share the
   * same title.
   */
  parentMsgTitle?: string;

  /**
   * Auto-generated short titles for reply threads anchored at this message,
   * keyed by thread identity (parentMsgKind + parentAssistantMsgId). Generated
   * from the first reply text via generateTaskName and persisted on the anchor
   * message metadata.
   */
  parentMsgTitles?: Record<
    string,
    {
      title: string;
      parentMsgKind?: 'task';
      parentAssistantMsgId?: string;
    }
  >;

  /**
   * When set, this message belongs to the reply thread anchored at a specific
   * assistant view-message block (message.id) within the parent turn. Used to
   * distinguish separate threads for each view block of the same agent turn.
   */
  parentAssistantMsgId?: string;
}

/* -------------- websocket message -------------- */

/**
 * agent 返回给客户端的消息
 */
export type AgentUpstreamMessage<K extends AgentUpstreamMessageType = AgentUpstreamMessageType> =
  K extends K
    ? {
        type: K;
        /** 只有 agent_created 消息有 session_id */
        session_id?: string;
        group_id: string;
        timestamp: string;
        body: AgentUpstreamMessagesData[K];
      }
    : never;

/**
 * 客户端发送给 agent 的消息
 */
export type AgentDownstreamMessage<
  K extends AgentDownstreamMessageType = AgentDownstreamMessageType,
> = K extends K
  ? {
      type: K;
      body: AgentDownstreamMessagesData[K];
      group_id: string;
      timestamp: string;
      token: string;
      resume_session_id?: string;
    }
  : never;

export interface AgentProxyConfigData {
  http?: string;
  https?: string;
}

export interface ResolvedPlanRule {
  type: 'builtin' | 'custom';
  filePath?: string;
  content: string;
}

export type AgentModelCapabilitySource =
  | 'provider-api'
  | 'config-model-list'
  | 'static-exact'
  | 'static-family'
  | 'default';

/** Selected Desktop catalog capability forwarded to an SSH remote runtime. */
export interface AgentModelCapabilityData {
  catalogVersion: string;
  catalogIssuedAt: number;
  modelId: string;
  betaFeatures?: string[];
  displayName?: string;
  visible?: boolean;
  provider:
    | 'anthropic'
    | 'google'
    | 'openai'
    | 'azure'
    | 'deepseek'
    | 'minimax'
    | 'zhipu'
    | 'moonshotai'
    | 'qwen'
    | 'volcengine'
    | 'unknown';
  contextWindow: number;
  maxContextWindow?: number;
  maxOutputTokens: number;
  maxInputTokens?: number;
  supportsThinking?: boolean;
  supportsTemperature?: boolean;
  supportsVision?: boolean;
  supportsParallelTools?: boolean;
  capabilitySources?: {
    contextWindow?: AgentModelCapabilitySource;
    maxInputTokens?: AgentModelCapabilitySource;
    maxOutputTokens?: AgentModelCapabilitySource;
    supportsThinking?: AgentModelCapabilitySource;
    reasoningLevels?: AgentModelCapabilitySource;
  };
}

/** Auto 模型路由配置，由 Desktop 在 Remote SSH 执行前随本轮请求下发。 */
export interface AgentModelRoutingConfigData {
  candidates: Array<{
    modelId: string;
    description: string;
    lastResort?: boolean;
    thinkLevel?: number;
  }>;
  classifierModelId: string;
  fallbackModelId: string;
  timeoutMs?: number;
  bias?: 'cost' | 'balanced' | 'quality';
  promptTemplate?: string;
}

/** Optional W3C trace context propagated across Deck agent transports. */
export interface AgentTraceContextData {
  traceparent?: string;
  tracestate?: string;
}

export interface AgentPromptMessageBody {
  prompt: Omit<UserMessageBodyBase, 'content' | 'planRules'> &
    (SingleThinkLevel | PresetThinkLevel) & {
      rawText: string;
      content: UserMessageContent[];
      adminPolicy?: {
        policyVersion: string;
        disabledExtensions?: string[];
      };
      planRules?: ResolvedPlanRule[];
      usedPlanRules?: UsedPlanRule[];
      reply_to?: {
        message_id: string;
        author: string;
        text: string;
      };
    };
  agentPersona?: string;
  bucket_id: string;
  fork_source?: 'workspace' | 'task';
  manager?: boolean;
  is_rollback?: boolean;
  is_gateway_turn?: boolean;
  proxies: AgentProxyConfigData;
  llm_proxy_url?: string;
  debug_mode: boolean;
  is_eco?: boolean;
  is_auto?: boolean;
  is_free?: boolean;
  is_limit_free?: boolean;
  /**
   * Positive per-turn output-token limit resolved by the desktop model catalog.
   * Used by SSH remote execution; omitted preserves the remote provider default.
   */
  model_max_output_tokens?: number;
  /** Full selected catalog capability for dynamic models on SSH remote runtimes. */
  model_capability?: AgentModelCapabilityData;
  /** Auto routing config resolved by Desktop for the selected virtual Auto model. */
  model_routing?: AgentModelRoutingConfigData;
  byok_config?: Array<{
    provider?: string;
    protocol?: string;
    models: string[];
    api_key: string;
    base_url?: string;
  }>;
  /** Trace metadata: action type that produced this prompt (e.g. "text", "retry"). */
  action_type?: string;
  /** Trace metadata: best-effort user-facing query text for this prompt. */
  user_query?: string;
  /** Parent trace for runtimes that support W3C propagation. */
  trace_context?: AgentTraceContextData;
  /**
   * Millisecond epoch of the last persisted user/agent message before this
   * turn's user message was inserted.
   */
  prompt_cache_anchor_at?: number;
  /** Provider prompt-cache TTL applied to the first model request in this turn. */
  prompt_cache_ttl_ms?: number;
  /** Internal routing hint: this prompt must be delivered to an active run as steer. */
  running_message_intent?: 'steer';
}

export interface AgentToolUseMessageBody<T extends ToolUseName> {
  id: string;
  name: T;
  /** 是否已经开始流式工具入参，为 false 时工具参数为空 */
  started: boolean;
  /** 是否已经完成工具参数流式 */
  finished: boolean;
  parent_tool_use_id: string | null;
  /** Identifies one child stream within a batched spawn_subagent call. */
  subagent_stream_id?: string;
  /** Zero-based child position for events nested under one batched subagent call. */
  subagent_index?: number;
  /** 当前正在流式输出的字段 */
  streaming_field: string; // 字段为空时，所有字段全部展现，即非流式
  tool_body: ToolInput<T>;
  display_name?: string;
}

export type AgentWorkingInfo = {
  type:
    | 'compact_start'
    | 'compact_end'
    | 'retry_by_err'
    | 'retry_by_network'
    | 'stream_error'
    // ts-agent working_info types
    | 'compressing'
    | 'retrying'
    | 'steering';
  text?: string;
};
export interface AgentControlMessageBody {
  action: ActionType;
  bucket_id?: string;
  proxies?: AgentProxyConfigData;
  llm_proxy_url?: string;
  debug_mode?: boolean;
  is_eco?: boolean;
  is_auto?: boolean;
  is_free?: boolean;
  is_limit_free?: boolean;
  fork_source?: 'workspace' | 'task';
  manager?: boolean;
  is_rollback?: boolean;
  is_gateway_turn?: boolean;
  /**
   * Positive per-turn output-token limit resolved by the desktop model catalog.
   * Used when a control message falls back to a new SSH remote AgentRun.
   */
  model_max_output_tokens?: number;
  /** Full selected catalog capability for fallback SSH remote runs. */
  model_capability?: AgentModelCapabilityData;
  /** Auto routing config for a fallback resume; normally omitted once model is resolved. */
  model_routing?: AgentModelRoutingConfigData;
  byok_config?: Array<{
    provider?: string;
    protocol?: string;
    models: string[];
    api_key: string;
    base_url?: string;
  }>;
  /** Trace metadata: action type that produced this control (mirrors `action`). */
  action_type?: string;
  /** Trace metadata: best-effort user-facing query text for this control. */
  user_query?: string;
  /** Parent trace for runtimes that support W3C propagation. */
  trace_context?: AgentTraceContextData;

  prompt: Omit<UserMessageBodyBase, 'content'> &
    (SingleThinkLevel | PresetThinkLevel) & {
      rawText?: string;
      /** Forwarded when decision is allow_always — used by AgentTsAgentChannel to persist the rule */
      suggestedRule?: string;
      /** Original tool name for allow_always persistence routing. */
      toolName?: string;
      /** Interrupt ID for targeted resolution in concurrent tool scenarios. */
      interruptId?: string;
      clarify_input?: {
        result: Array<{ question: string; answer_list: Array<{ text: string }> }>;
        other?: { text: string };
      };
      /** MCP OAuth resume payload for submit_mcp_auth control. */
      mcp_auth_input?: {
        server_name: string;
        status: 'authorized' | 'skipped';
      };
      issues?: CodeReviewInput['content'];
      confirm_type?: string;
      option_id?: string;
    };
}

/**
 * 客户端发送给 agent 的消息
 */
export interface AgentDownstreamMessagesData {
  ping: { nonce: string };
  pong: { nonce: string };
  prompt: AgentPromptMessageBody;
  control: AgentControlMessageBody;
  create_req: {
    system_info: {
      version: string;
      cwd: string;
      device_id: string;
      [key: string]: unknown;
    };
  };
  create_topic: {
    session_id: string;
    title: string;
    created_by: string;
    source_message_id?: string;
    group_id?: string;
  };
  create_reply: {
    target_type: 'topic' | 'message';
    target_id: string;
    session_id: string;
    content: string;
    author: string;
  };
  get_topics: { session_id: string };
  get_topic_replies: { target_type: 'topic' | 'message'; target_id: string };
  get_message_interactions: { session_id: string; message_ids: string[] };
}

/**
 * A single prompt item in the unified next_prompts event.
 */
export interface NextActionPromptItem {
  prompt: string;
  reason?: string;
  /** Stable integration id required before this prompt can be sent. */
  plugin?: string;
}

/**
 * next_action 消息的 body 类型 - next_prompts
 */
export interface NextActionNextPromptsData {
  action_type: 'next_prompts';
  data: {
    prompts: NextActionPromptItem[];
    /**
     * Index-aligned with `prompts`: `plugins[i]` is the matched integration's
     * canonical toolkit slug for `prompts[i]`, or `''` when none was referenced.
     * Optional for backward compatibility with older payloads.
     */
    plugins?: string[];
  };
}

/**
 * next_action 消息的 body 类型 - code_review
 */
export interface NextActionCodeReviewData {
  action_type: 'code_review';
  data: {
    reason?: string;
    context?: string;
    options?: Array<{ label: string; value: string }>;
  };
}

/**
 * next_action 消息的 body 类型 - skill
 */
export interface NextActionSkillData {
  action_type: 'skill';
  data: {
    skill_name: string;
    reason?: string;
    context?: string;
    options?: Array<{ label: string; value: string }>;
  };
}

/**
 * next_action 消息的 body 类型 - task_changes
 */
export interface NextActionTaskChangesData {
  action_type: 'task_changes';
  data: {
    reason?: string;
    context?: string;
    options?: Array<{ label: string; value: string }>;
  };
}

/**
 * next_action 消息的 body 类型 - integration
 */
export interface NextActionIntegrationData {
  action_type: 'integration';
  data: {
    integrations: Array<{ name: string; reason: string }>;
    context?: string;
  };
}

/**
 * next_action 消息的 body 联合类型，便于扩展
 */
export type NextActionBody =
  | NextActionNextPromptsData
  | NextActionCodeReviewData
  | NextActionSkillData
  | NextActionTaskChangesData
  | NextActionIntegrationData;

/**
 *  agent 返回给客户端的消息
 */
export interface AgentUpstreamMessagesData {
  ping: { nonce: string };
  pong: { nonce: string };
  /**
   * @deprecated 流式前返回结构
   */
  complete_output: AgentMessageBody;
  stream_text: {
    id: string;
    parent_tool_use_id: string | null;
    subagent_stream_id?: string;
    subagent_index?: number;
    text: string;
  };
  stream_reset: {
    id: string;
    parent_tool_use_id: string | null;
    subagent_stream_id?: string;
    subagent_index?: number;
    reason: 'silent_retry';
  };
  complete_text: {
    id: string;
    parent_tool_use_id: string | null;
    subagent_stream_id?: string;
    subagent_index?: number;
    text: string;
    phase?: 'final';
    usage?: AgentUsageMetadata;
    dbMsgId?: number;
  };
  llm_trace_context: {
    turnConvIdSeed: string;
  };
  tool_use: AgentToolUseMessageBody<ToolUseName>;
  tool_result: {
    id: string;
    // agent 流式返回的时候有 name，但数据库历史数据可能没有
    name: ToolUseName | undefined;
    is_error: boolean;
    parent_tool_use_id: string | null;
    subagent_stream_id?: string;
    subagent_index?: number;
    tool_body: {
      content: string;
      images?: Array<{
        data: string;
        mimeType: string;
      }>;
    };
  };
  agent_created: { model?: string } | null;
  tool_view: {
    id: string;
    name: 'thinking';
    started: boolean;
    finished: boolean;
    parent_tool_use_id: string | null;
    subagent_stream_id?: string;
    subagent_index?: number;
    streaming_field: string;
    tool_body: {
      content: string;
    };
  };
  agent_end: null;
  agent_pending: null | {
    permissionContext?: PermissionContext;
    interruptId?: string;
    toolCallId?: string;
    toolName?: string;
    displayName?: string;
  };
  agent_error: {
    error_code: AgentErrorCode;
    error_msg: string;
  };
  working_info: AgentWorkingInfo;
  create_res: null;
  next_action: NextActionBody;
  topic_created: {
    id: string;
    session_id: string;
    group_id: string | null;
    title: string;
    source_message_id: string | null;
    created_by: string;
    created_at: number;
    reply_count: number;
  };
  reply_created: {
    id: string;
    target_type: 'topic' | 'message';
    target_id: string;
    session_id: string;
    content: string;
    author: string;
    created_at: number;
  };
  topics_list: {
    topics: Array<{
      id: string;
      session_id: string;
      group_id: string | null;
      title: string;
      source_message_id: string | null;
      created_by: string;
      created_at: number;
      reply_count: number;
    }>;
  };
  topic_replies_list: {
    replies: Array<{
      id: string;
      target_type: 'topic' | 'message';
      target_id: string;
      session_id: string;
      content: string;
      author: string;
      created_at: number;
    }>;
  };
  message_interactions: {
    interactions: Record<string, { reply_count: number; topic_count: number }>;
  };
}

export type AgentDownstreamMessageType = keyof AgentDownstreamMessagesData;
export type AgentUpstreamMessageType = keyof AgentUpstreamMessagesData;
