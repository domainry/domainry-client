import type { Workspace } from '@praxis/protocol';

export class WorkspaceTargetError extends Error {
  constructor() {
    super('目标工作区不可用，请返回控制台确认工作区已就绪，并使用同一账号登录。');
  }
}

class WorkspaceWaitingError extends WorkspaceTargetError {
  readonly reason: string;
  constructor(status: 'starting' | 'pending' | 'unavailable') {
    super();
    this.reason = status === 'unavailable' ? '工作区运行时暂不可用' : '工作区正在启动';
    this.message = this.reason + '，请稍后重新连接。';
  }
}

export function workspaceRetryDelay(error: unknown, attempts: number): number | undefined {
  return error instanceof WorkspaceWaitingError ? [2000, 4000, 8000, 12000][attempts] : undefined;
}

export function waitingForRuntime(items: readonly Workspace[]): boolean {
  return items.length > 0 && !items.some(item => item.status === 'ready') &&
    items.some(item => item.status === 'unavailable' || item.status === 'starting' || item.status === 'pending');
}

export async function prioritizeWorkspace(
  items: Workspace[], target: string | null, lookup: (id: string) => Promise<Workspace | undefined>,
): Promise<Workspace[]> {
  if (target === null) return items;
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,190}$/.test(target)) throw new WorkspaceTargetError();
  const workspace = items.find(item => item.workspaceId === target) ?? await lookup(target).catch(error => {
    if (workspaceStatus(error) === 404) throw new WorkspaceTargetError();
    throw error;
  });
  if (workspace?.workspaceId === target &&
      (workspace.status === 'pending' || workspace.status === 'starting' || workspace.status === 'unavailable')) {
    throw new WorkspaceWaitingError(workspace.status);
  }
  if (workspace?.workspaceId !== target || workspace.status !== 'ready' || !workspace.activeRuntimeId) {
    throw new WorkspaceTargetError();
  }
  return [workspace, ...items.filter(item => item.workspaceId !== target)];
}

function workspaceStatus(error: unknown): number | undefined {
  if (error instanceof Error && 'status' in error && typeof error.status === 'number') return error.status;
  const match = /^(?:工作区授权失败|身份认证失败)（(\d{3})）/.exec(error instanceof Error ? error.message : String(error));
  return match ? Number(match[1]) : undefined;
}

export function requiresWorkspaceLogin(error: unknown): boolean {
  const status = workspaceStatus(error);
  return status === 401 || status === 403;
}

export function workspaceStartupMessage(error: unknown, retrying = false): string {
  if (retrying && error instanceof WorkspaceWaitingError) return error.reason + '，将自动重连。';
  if (error instanceof WorkspaceTargetError) return error.message;
  switch (workspaceStatus(error)) {
    case 401: return '工作区授权已失效，请重新登录。';
    case 403: return '当前账号没有工作区访问权限，请联系管理员。';
    default: return '工作台暂时无法连接，请检查网络后重试。';
  }
}

export function transientWorkspaceRead(error: unknown): boolean {
  const status = workspaceStatus(error);
  if (status !== undefined) return [502, 503, 504].includes(status);
  const message = error instanceof Error ? error.message : String(error);
  return /^(工作区请求失败|无法连接工作区授权服务|Failed to fetch|Load failed|NetworkError|Relay 请求失败（50[234]）)/i.test(message);
}

export async function retryWorkspaceRead<T>(read: () => Promise<T>): Promise<T> {
  const start = Date.now();
  try {
    return await read();
  } catch (error) {
    if (!transientWorkspaceRead(error) || Date.now() - start > 2000) throw error;
    await new Promise(resolve => setTimeout(resolve, 300));
    return read();
  }
}
