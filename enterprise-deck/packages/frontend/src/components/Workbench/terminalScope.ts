import { projectKey } from '../../models/projectSource';
import type { MainRoute } from './types';

/**
 * 底部终端开关按 scope 隔离记忆的持久化键。
 * scope key 形如 `local:project:<projectId>` / `cloud:project:<projectId>` 或 `manager:<sessionId>`，
 * 用命名空间前缀避免 project / manager 两类 id 冲突。
 */
export const TERMINAL_OPEN_STORAGE_KEY = 'verdent:terminal-open';

/** 从 localStorage 反序列化按 scope 记忆的终端开关状态；非法值忽略，缺省返回空 Map。 */
export function loadTerminalOpenState(): Map<string, boolean> {
  const result = new Map<string, boolean>();
  try {
    const raw = localStorage.getItem(TERMINAL_OPEN_STORAGE_KEY);
    if (!raw) return result;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return result;
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (key && typeof value === 'boolean') {
        result.set(key, value);
      }
    }
  } catch {
    // ignore parse / private mode errors
  }
  return result;
}

/** 把按 scope 记忆的终端开关 Map 序列化为可持久化的普通对象。 */
export function serializeTerminalOpenState(
  state: ReadonlyMap<string, boolean>,
): Record<string, boolean> {
  const data: Record<string, boolean> = {};
  for (const [scopeKey, open] of state) {
    data[scopeKey] = open;
  }
  return data;
}

/**
 * 计算给定主路由下底部终端归属的 scope key（用于按 project / manager 隔离记忆）：
 * - project-task 且 project 已创建（projectId >= 0）→ source-qualified project key
 * - manager-session → `manager:<sessionId>`
 * - 其他路由（pending project / new-task / 各类空态视图）→ null，走全局单值。
 */
export function resolveTerminalScopeKey(route: MainRoute): string | null {
  if (route.kind === 'project-task' && route.projectId >= 0) {
    return projectKey({ source: route.projectSource ?? 'local', projectId: route.projectId });
  }
  if (route.kind === 'manager-session') {
    return `manager:${route.id}`;
  }
  return null;
}
