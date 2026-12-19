import type { ChatTurnData } from '@verdent/shared';
import { isLegacyTurnBoundaryId } from '@verdent/shared/functions';
import type { ProjectModel } from '@/models/ProjectModel';
import type { SessionModel } from '@/models/SessionModel';
import { isLongRunManagedChildSession } from '@/models/workspaceSessionHierarchy';

/**
 * 判断用户消息侧是否应该展示 rollback 入口。
 *
 * 目的：
 * 1. 生成中或等待用户澄清的 turn 也允许展示 rollback，让用户可以撤回消息。
 * 2. 保留调用侧的 disableRollback 语义，避免破坏 fork 边界等既有禁用场景。
 */
export function shouldShowUserRollback(
  turn: ChatTurnData,
  options: { disableRollback?: boolean; managerMode?: boolean } = {},
): boolean {
  if (options.disableRollback) {
    return false;
  }

  if (options.managerMode) {
    return isLegacyTurnBoundaryId(turn.userMessageId);
  }

  return !!turn.userCheckpointId;
}

/**
 * 判断当前会话是否处在 LongRun 编排上下文里。
 *
 * 规则：
 * 1. 会话自身是 LongRun orchestrator context → 处于 LR 上下文。
 * 2. 会话的 orchestrator parent 是 LongRun orchestrator → 处于 LR 上下文（典型的 LR
 *    child sub-session）。
 * 3. 其它情况（顶层用户会话、Manager session、Manager worker task 等）都不算 LR 上下文。
 *
 * 用途：
 * - LR 上下文里所有 user message 都隶属于 LongRun 编排，不应该再戴 Manager(`Verdee`)
 *   的头像，否则会跟 Manager worker task 混淆。
 * - parent 与 child 同 project，所以 `project.findSessionById` 一次查找就够，不必跨
 *   project 走 `appController` 全局索引。
 */
export function isLongRunManagedSession(session: SessionModel, project: ProjectModel): boolean {
  if (session.isLongRunContext) {
    return true;
  }

  return isLongRunManagedChildSession(session, sessionId => project.findSessionById(sessionId));
}
