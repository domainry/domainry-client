/**
 * Pending 标识与判定 helper。
 *
 * 用于"乐观跳转 + 后台创建"场景：在 ProjectTaskView 路由内用 pending 哨兵
 * id 占位，hydrate 完成后再 openMain 切到真实 ids。pending 与真路径同属
 * `'project-task'` kind，因此 ProjectTaskView 实例不重挂载，无视觉闪烁。
 */
import type { MainRouteOf } from './types';

export const PENDING_PROJECT_ID = -1;

const PENDING_TASK_ID_PREFIX = 'pending:';

export function makePendingTaskId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${PENDING_TASK_ID_PREFIX}${crypto.randomUUID()}`;
  }
  return `${PENDING_TASK_ID_PREFIX}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isPendingTaskId(id: string | undefined | null): boolean {
  return typeof id === 'string' && id.startsWith(PENDING_TASK_ID_PREFIX);
}

export function isPendingRoute(route: MainRouteOf<'project-task'>): boolean {
  return route.projectId === PENDING_PROJECT_ID || isPendingTaskId(route.taskId);
}
