import { ChannelType } from './gateway.js';
import { GatewayMessageHandle } from './msgContext.js';
import { ConversationMessageMetadata, UserAttachImage, UserMessageBody } from './message.js';

export interface QueuedAgentFactoryRuntimeProfile {
  agentId?: number;
  persona?: string;
  systemPromptMode?: 'replace' | 'append';
  promptBodyTemplate?: string;
  skills?: string[];
  tools?: string[];
  excludedTools?: string[];
  extensions?: Array<{ id: string; config?: Record<string, unknown> }>;
}

export interface GatewayQueuedMessageRuntimePayload {
  type?: 'gateway';
  handle?: GatewayMessageHandle;
  conversationId?: string;
  channelType?: ChannelType;
  originalMessageId?: string;
  targetId?: string;
  targetDisplayName?: string;
  threadId?: string | null;
  originatingChannel?: ChannelType;
  originatingTarget?: string;
  agentFactoryProfile?: QueuedAgentFactoryRuntimeProfile;
}

export type QueuedMessageRuntimePayload = GatewayQueuedMessageRuntimePayload;

export type QueuedMessageEcoExecutionSource =
  | 'user-chat'
  | 'manager-task-notification'
  | 'manager-sidecar'
  | 'manager-worker-task'
  | 'gateway'
  | 'control'
  | 'steer'
  | 'other';

export type QueuedMessagePausedReason = 'interrupted';

export interface QueuedMessage {
  id: string;
  message: UserMessageBody;
  images: UserAttachImage[];
  metadata?: ConversationMessageMetadata | null;
  runtimePayload?: QueuedMessageRuntimePayload;
  ecoExecutionSource?: QueuedMessageEcoExecutionSource;
  /**
   * 这条 queue 条目是否由 manager 编排体系自动产生/转发，而不是用户在当前输入框里手动输入的。
   *
   * 注意：这里描述的是「来源」（发送方是 manager 自动路径），不是「收件方」。
   * - true  = 由 manager / sidecar 自动注入，包括：
   *           1) manager 调 `task create` / `message send` 追加给 worker task 的消息；
   *           2) worker 状态变化时系统回调 `notifyManager` 写入 manager session 的通知消息。
   * - false / undefined = 用户在该 session 输入框里手动输入的正常消息。
   *
   * 前端目前存在若干 `filter(m => !m.manager)`，用于隐藏"系统自动生成"的入队项。
   * 但 case 1 其实是"用户让 manager 追加"的 user-facing 消息，被一刀切隐藏会导致 queue 不显示
   * （参见 VER-3843）。后续如需细化，建议再拆出 `origin: 'manager-system' | 'manager-forward' | 'user'`。
   */
  manager?: boolean;
  /**
   * 紧急消息标记 — 入队时插到队列最前面，优先于已排队的普通消息发送。
   *
   * 典型场景：manager 发出纠正/中断指令时需要尽快到达 worker，
   * 不应等已排队的普通消息逐条发完。
   */
  urgent?: boolean;
  /**
   * 标记该条消息是在目标 worker 存在 pending 交互式中断（如 submit_plan /
   * clarification_tool 等待用户操作）时入队的。
   *
   * 仅当入队时 `chatService.hasPendingTsAgentInterrupt(sessionId)` 为 true 且
   * 识别出具体 pending 原因才会置为 true；worker 正常忙碌（isBusy 但无 pending
   * interrupt）时产生的排队消息不会带这个标记，会被 `processQueue` 正常消费。
   *
   * 用于 `TaskIpcServer.appendDroppedQueueWarning`：worker 非-pending 结束时，
   * 只清空并告警带此标记的消息，避免误删正常运行期间排队、等待 processQueue
   * 消费的合法 follow-up 消息。
   */
  queuedDuringPendingInterrupt?: boolean;
  /**
   * 入队时探测到的 pending 中断类型（plan_approval / clarification /
   * code_review / mcp_auth / other），仅在 `queuedDuringPendingInterrupt` 为
   * true 时有意义。用于结束告警文案按实际归因生成，而非硬编码 plan/clarification。
   */
  pendingActionType?: 'plan_approval' | 'clarification' | 'code_review' | 'mcp_auth' | 'other';
  createdAt: number;
  status: 'pending' | 'sending' | 'sent' | 'failed' | 'editing';
  /**
   * User-visible reason why automatic UI queue consumption is paused.
   *
   * Gateway messages share the same underlying queue but are intentionally
   * excluded because a local Stop action must not suspend independent IM traffic.
   */
  pausedReason?: QueuedMessagePausedReason;
}

export interface MessageQueueData {
  sessionId: string;
  messages: QueuedMessage[];
}

export interface MessageQueueEventScope {
  projectId: number;
  sessionId: string;
}

export interface MessageQueueUpdatedEvent {
  sessionId: string;
  queue: QueuedMessage[];
}

export interface MessageQueueSendingEvent {
  sessionId: string;
  messageId: string;
}

export interface MessageQueueSentEvent {
  sessionId: string;
  messageId: string;
  success: boolean;
}
