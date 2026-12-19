import type { UserMessageBody, UserMessageNotificationMeta } from '@verdent/shared';
import {
  getUserNotificationPrefix,
  isUserNotificationText,
  messageSerializer,
  stripUserNotificationPrefix,
} from '@verdent/shared/functions';
import { parseGatewayHeader } from '@/utils/parseGatewayHeader';

const TASK_NOTIFICATION_PREFIX = '[Task Notification]';

export function getNotificationPrefix(text: string): string | null {
  return getUserNotificationPrefix(text);
}

export function isNotificationText(text: string): boolean {
  return isUserNotificationText(text);
}

export function stripNotificationPrefix(text: string): string {
  return stripUserNotificationPrefix(text);
}

export function isTaskNotification(text: string): boolean {
  return text.trimStart().startsWith(TASK_NOTIFICATION_PREFIX);
}

export function stripTaskNotificationPrefix(text: string): string {
  return isTaskNotification(text) ? stripNotificationPrefix(text) : text;
}

/**
 * 去除完整的 Task Notification 头部，包括 Task "id" (project: name) 部分；
 * 非 Task Notification 消息则回退到 stripNotificationPrefix。
 */
export function stripTaskNotificationHeader(text: string): string {
  const match = text.match(HEADER_RE);
  if (match) return match[3].trim();
  return stripNotificationPrefix(text);
}

const HEADER_RE = /\[Task Notification\]\s*Task\s+"([^"]+)"\s*\(project:\s*([^)]+)\)\s*(.*)/;

const STATUS_MAP = {
  'completed successfully': 'success',
  'encountered an error': 'error',
  'was stopped by user': 'stop',
  'is now pending': 'pending',
} as const;

function inferNotificationStatus(
  statusFragment: string,
): Extract<UserMessageNotificationMeta, { type: 'task' }>['status'] {
  for (const [keyword, status] of Object.entries(STATUS_MAP)) {
    if (statusFragment.startsWith(keyword)) return status;
  }
  return 'pending';
}

export interface ParsedTaskNotification {
  taskId: string;
  status: Extract<UserMessageNotificationMeta, { type: 'task' }>['status'];
}

function parseLegacyTaskNotification(text: string): ParsedTaskNotification | null {
  const headerMatch = text.match(HEADER_RE);
  if (!headerMatch) return null;

  const [, sessionId, , statusFragment] = headerMatch;

  return {
    taskId: sessionId,
    status: inferNotificationStatus(statusFragment.trim()),
  };
}

export function getNotificationMeta(
  userMessage?: UserMessageBody | null,
): UserMessageNotificationMeta | null {
  if (!userMessage) return null;
  if (userMessage.notification) return userMessage.notification;

  const text = messageSerializer.userMessageToText(userMessage);
  const parsed = parseLegacyTaskNotification(text);
  if (!parsed) return null;

  return {
    type: 'task',
    taskSessionId: parsed.taskId,
    projectName: '',
    status: parsed.status,
    triggerSource: 'user',
  };
}

export function getTaskNotificationMeta(
  userMessage?: UserMessageBody | null,
): Extract<UserMessageNotificationMeta, { type: 'task' }> | null {
  const meta = getNotificationMeta(userMessage);
  return meta?.type === 'task' ? meta : null;
}

export function isNotificationMessage(userMessage?: UserMessageBody | null): boolean {
  return getNotificationMeta(userMessage) !== null;
}

export function isTaskNotificationMessage(userMessage?: UserMessageBody | null): boolean {
  return getNotificationMeta(userMessage)?.type === 'task';
}

export function isCronNotificationMessage(userMessage?: UserMessageBody | null): boolean {
  return getNotificationMeta(userMessage)?.type === 'cron';
}

export function parseTaskNotification(text: string): ParsedTaskNotification | null {
  return parseLegacyTaskNotification(text);
}

const PENDING_REASON_RE = /is now pending:\s*(.+?)(?:\n|$)/;

const COMPLETION_PENDING_REASONS = new Set([
  'Waiting for plan approval',
  'Waiting for code review',
]);

/**
 * Returns true when the pending notification represents a phase that has
 * finished its work and is just waiting for approval (plan or code review).
 * Matches against the exact reason strings produced by TaskIpcServer.detectPendingReason().
 */
export function isApprovalPending(text: string): boolean {
  const match = text.match(PENDING_REASON_RE);
  return match ? COMPLETION_PENDING_REASONS.has(match[1].trim()) : false;
}

const MILESTONE_PHASE_RE = /\[Milestone Phase\]:\s*(\S+)/;

/**
 * Extract the `[Milestone Phase]` value from a task notification text.
 * Returns null when the marker is absent (e.g. older notifications).
 */
export function extractMilestonePhase(text: string): string | null {
  const match = text.match(MILESTONE_PHASE_RE);
  return match?.[1] ?? null;
}

const SUMMARY_TAG_RE = /<summary>\s*```json[\s\S]*?```\s*<\/summary>\s*$/;

/**
 * Strip the trailing `<summary>```json...```</summary>` block
 * appended by the agent for orchestrator consumption.
 */
export function stripSummaryTag(text: string): string {
  return text.replace(SUMMARY_TAG_RE, '').trim();
}

// These two markers are mutually exclusive by protocol:
// success/error notifications carry [Task Response], pending ones carry [Pending Detail].
const TASK_RESPONSE_RE = /\n\n\[Task Response\]:\n([\s\S]+)$/;
const PENDING_DETAIL_RE = /\n\n\[Pending Detail\]:\n([\s\S]+)$/;

/**
 * Extract the `[Task Response]` content from a task notification text.
 * Returns null when the marker is absent.
 */
export function extractTaskResponse(text: string): string | null {
  const match = text.match(TASK_RESPONSE_RE);
  return match?.[1]?.trim() || null;
}

/**
 * Extract the `[Pending Detail]` content from a task notification text.
 * Returns null when the marker is absent.
 */
export function extractPendingDetail(text: string): string | null {
  const match = text.match(PENDING_DETAIL_RE);
  return match?.[1]?.trim() || null;
}

/**
 * 将用户消息原始文本处理为适合预览展示的纯文本。
 * 与信息流 TurnItem 保持一致：
 *   - Gateway 消息 → 提取 body（信息流在 filteredChatTurns 数据层脱除）
 *   - 普通消息 → 原样返回
 * 注意：Notification 消息在调用方跳过（与信息流隐藏气泡一致），
 * 不会传入本函数。
 */
export function stripMessageTextForPreview(raw: string): string {
  const gatewayInfo = parseGatewayHeader(raw);
  if (gatewayInfo) {
    return gatewayInfo.bodyText;
  }

  return raw;
}
