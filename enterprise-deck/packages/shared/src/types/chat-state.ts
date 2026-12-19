import type {
  ActionType,
  AgentUpstreamMessage,
  AgentUsageMetadata,
  AgentWorkingInfo,
  ClarifyInput,
  CodeReviewInput,
  ConversationMessageMetadata,
  McpAuthControlInput,
  NextActionBody,
  StatusMessageCode,
  SubmitPlanInput,
  UserControlBody,
  UserMessageBody,
} from './message.js';
import type { LegacyThinkLevel, PresetThinkLevel, SingleThinkLevel } from './thinkLevel.js';
import type { ToolInput, ToolsDescription, ToolUseName } from './tool.js';

export type TodoItem = ToolsDescription['todo_update']['todos'][number];

export type ToolCallStatus = 'streaming' | 'calling' | 'success' | 'error';

export type UserPendingStatus = 'pending' | 'done' | 'skip';

/** Interactive tool user response type mapping. */
export interface UserResponsesDescription {
  submit_plan: SubmitPlanInput;
  clarification_tool: ClarifyInput;
  submit_code_review: CodeReviewInput;
  mcp_authorization_tool: McpAuthControlInput;
}

/**
 * Agent 工作过程中的工具调用的消息，状态包括流式、运行中、运行成功、运行失败
 *
 * status 为 streaming 代表工具调用参数还在流式中
 */
export interface AgentWorkingTreeToolCallMessage<T extends ToolUseName = ToolUseName> {
  id: string;
  type: 'toolCall';
  parentToolUseId?: string | null;
  /** Identifies one child stream within a batched spawn_subagent call. */
  subagentStreamId?: string;
  /** Zero-based child position inside a batched spawn_subagent call. */
  subagentIndex?: number;
  toolName: T;
  displayName?: string;
  /**
   * 模型会先输出 toolName 再输出 toolInput，所以 toolInput 可能为空
   */
  toolInput: ToolInput<T> | null;
  toolStatus: ToolCallStatus;
  toolResult?: string;
  toolResultImages?: Array<{
    data: string;
    mimeType: string;
  }>;
  /**
   * User interaction status for interactive tools (submit_plan, clarification_tool)
   */
  userPendingStatus?: UserPendingStatus;
  /**
   * User response payload for interactive tools
   */
  userResponse?: T extends keyof UserResponsesDescription ? UserResponsesDescription[T] : never;
  childTree?: AgentWorkingTreeData;
  /**
   * Client-side timestamp (ISO string) when the tool started executing, i.e.
   * when its arguments finished streaming and it transitioned to `calling`.
   * Used to display an approximate elapsed time; not the server execution time.
   */
  startAt?: string;
  /**
   * Client-side timestamp (ISO string) when the tool result was received.
   */
  endAt?: string;
}

/**
 * Agent 工作过程中仅需展示的消息，只有流式和完成两种状态
 */
export interface AgentWorkingTreeViewMessage {
  id: string;
  type: 'view';
  parentToolUseId?: string | null;
  /** Identifies one child stream within a batched spawn_subagent call. */
  subagentStreamId?: string;
  /** Zero-based child position inside a batched spawn_subagent call. */
  subagentIndex?: number;
  textType: 'text' | 'thinking';
  phase?: 'final';
  status: 'streaming' | 'finished';
  text: string;
  startAt?: string;
  endAt?: string;
  /** Stable database msg_id of the agent message row this view was built from. */
  dbMsgId?: number;
}

/**
 * Agent 工作状态信息，不需要落库
 */
export interface AgentWorkingTreeWorkingInfoMessage {
  id: string;
  type: 'workingInfo';
  info: AgentWorkingInfo;
  startTimestamp?: number;
}

export interface AgentWorkingTreeUserSteerMessage {
  id: string;
  type: 'userSteer';
  msgId: TurnBoundaryId;
  message: UserMessageBody;
  timestamp?: number;
}

type AgentWorkingTreeMessage =
  | AgentWorkingTreeToolCallMessage
  | AgentWorkingTreeViewMessage
  | AgentWorkingTreeWorkingInfoMessage
  | AgentWorkingTreeUserSteerMessage;

export interface AgentWorkingTreeData {
  id: string;
  messages: AgentWorkingTreeMessage[];
  todos: TodoItem[];
}

/**
 * 对话轮次状态，包含状态机状态和持久化状态
 */
export interface ControlCheckpointData {
  checkpointId: string;
  messageId: number;
}

export type TurnBoundaryId = number | string;

/**
 * Cursor describing where to load a history window from.
 * Used by the unified `getHistoryWindow` API instead of multiple ad-hoc methods.
 *
 * - latest: load the most recent `limit` turns
 * - before: load `limit` turns strictly before the given user message
 * - after:  load `limit` turns strictly after the given user message
 * - around: load `limit` turns centered on the target message (limit/2 before, limit/2 after)
 * - offset: load `limit` turns centered on the turn at globalIndex (0-based);
 *           used by fetchSlice for disjoint jumps when no messageId is available
 */
export type HistoryCursor =
  | { type: 'latest' }
  | { type: 'before'; userMessageId: TurnBoundaryId }
  | { type: 'after'; userMessageId: TurnBoundaryId }
  | { type: 'around'; messageId: number }
  | { type: 'offset'; globalIndex: number };

interface ChatTurnDataBase {
  userMessage: UserMessageBody | null;
  userMessageType?: 'input' | 'control';
  controlAction?: ActionType;
  /**
   * 作用相当于 turnId
   */
  userMessageId: TurnBoundaryId | null;
  /**
   * Frontend-only stable key used to keep React identity across the
   * optimistic -> real user-message transition. When set, it takes precedence
   * over userMessageId for list keys so the DOM node is not unmounted when
   * the real msgId from main replaces the optimistic one.
   * Must never be persisted or sent back to main.
   */
  clientTurnKey?: string;
  /**
   * 用户消息发送时间戳
   */
  userMessageTimestamp?: number;
  /**
   * Agent 响应结束时间戳
   */
  assistantTimestamp?: number;
  agentWorkingTree: AgentWorkingTreeData;
  agentSessionId: string | null;
  wip: boolean;
  /** Single 时是 model key，Preset 时是 preset id */
  agentModel?: string;
  /** Plan Mode 专用模型 */
  planModel?: string;
  /** Review 专用模型 */
  reviewModel?: string;
  /** Agent mode for the turn */
  agentMode?: 'normal' | 'plan' | 'manager' | 'longrun';
  /**
   * 本轮对话结束后的结果消息，对话结束前为空
   * 此条消息不从 agent 返回，为上层自行定义的结构
   */
  turnResult?: {
    statusCode: StatusMessageCode;
    detail?: string;
  };
  usage?: AgentUsageMetadata;
  /** 来自 next_action 消息的完整结构 */
  nextActions?: NextActionBody[];
  /** 持久化相关字段 */
  metadata?: ConversationMessageMetadata | null;
  userCheckpointId?: string | null;
  statusMessageId?: TurnBoundaryId;
  statusCheckpointId?: string | null;
  /**
   * 标记当前 turn 是否正好是 fork 复制历史的最后一轮。
   *
   * 约束：
   * 1. legacy session 按 numeric fork boundary 计算。
   * 2. ts-agent session 按 durable turn 顺序计算。
   */
  isForkBoundary?: boolean;
  /**
   * 标记当前 turn 是否属于 fork 复制出来的历史范围。
   *
   * 约束：
   * 1. 这只是 projection 字段，不代表 turn boundary 自身可比较大小。
   * 2. 外层组件应当优先消费这个字段，而不是自行比较 messageId。
   */
  isBeforeForkPoint?: boolean;
  /** Control message checkpoints, keyed by toolUseId */
  controlCheckpoints?: Record<string, ControlCheckpointData>;
  /** Permission prompts pending state, keyed by toolCallId for concurrent support */
  permissionPendings?: Record<
    string,
    {
      permissionContext: PermissionContext;
      interruptId?: string;
      toolCallId?: string;
      toolName?: string;
      displayName?: string;
    }
  >;
}

export type BashClassification = {
  level: 'readonly' | 'write' | 'risky_write' | 'destructive' | 'banned';
  primaryCommand: string;
  securityMarkers: string[];
  reasons: string[];
  isCompound: boolean;
  llmVerdict?: 'safe' | 'injection_detected' | 'none';
};

export type PermissionContext = {
  toolName: string;
  toolArgs?: Record<string, unknown>;
  command?: string;
  riskLevel: string;
  riskReason?: string;
  matchedRules?: string[];
  source?: string;
  suggestedRule?: string;
  bashClassification?: BashClassification;
};

export type ChatTurnData = ChatTurnDataBase &
  (SingleThinkLevel | PresetThinkLevel | LegacyThinkLevel);

export type AgentStreamEvent =
  // agent 工作过程中的流式输出，正在工作中的 agent 使用此消息来更新状态
  | {
      type: 'agent-stream';
      message: AgentUpstreamMessage;
      /**
       * Snapshot of the originating user message's metadata for this turn.
       * Cloud gateways (deck-integration) use this to correlate stream events
       * back to the specific user message when a single Verdent session is
       * shared by multiple concurrent IM handlers. Local client does not read
       * this field.
       */
      turnUserMessageMetadata?: ConversationMessageMetadata | null;
    }
  | {
      type: 'user-control';
      message: UserControlBody;
      checkpointId?: string | null;
      messageId?: number;
      userMessageTimestamp?: number;
    }
  // agent 运行结束后的状态消息
  | {
      type: 'agent-status';
      code: StatusMessageCode;
      detail?: string;
      usage?: AgentUsageMetadata;
      /**
       * main 返回到 frontend 时会带上 msgId
       */
      msgId?: TurnBoundaryId;
      metadata?: ConversationMessageMetadata | null;
      statusCheckpointId?: string | null;
      assistantTimestamp?: number;
      /**
       * Snapshot of the originating user message's metadata for this turn.
       * See `agent-stream.turnUserMessageMetadata` for usage details.
       */
      turnUserMessageMetadata?: ConversationMessageMetadata | null;
    }
  // agent 运行前的用户消息
  | {
      type: 'user-message';
      message: UserMessageBody;
      msgId: TurnBoundaryId;
      metadata?: ChatTurnData['metadata'];
      userCheckpointId?: string | null;
      userMessageTimestamp?: number;
    }
  | {
      type: 'steer-message';
      message: UserMessageBody;
      msgId: TurnBoundaryId;
      targetTurnUserMessageId: TurnBoundaryId;
      metadata?: ConversationMessageMetadata | null;
      userMessageTimestamp?: number;
    };
