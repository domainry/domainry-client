import type { WorkspaceConnection } from '@praxis/protocol';
import type { AgentSessionSummary } from './types.js';
import { relayHttpRequest, type RelayConnectionRequestPort } from './relay.js';

type ScopedAccess = WorkspaceConnection['access'] & {
  workspaceId: string;
  profile: 'workspace_client_v1';
};

export interface SessionDirectoryGrant {
  connection: WorkspaceConnection;
  accesses: ScopedAccess[];
}

export function directoryRoutes(grant: SessionDirectoryGrant, runtimeId: string, ids: string[]) {
  const { connection, accesses } = grant;
  if (!ids.length || ids.length > 100 || new Set(ids).size !== ids.length ||
      connection.runtimeId !== runtimeId || connection.workspaceId !== ids[0] ||
      accesses.length !== ids.length || connection.access.token !== accesses[0]?.token) {
    throw new Error('工作区目录连接不匹配');
  }
  return accesses.map((access, index): WorkspaceConnection => {
    if (access.workspaceId !== ids[index] || access.profile !== 'workspace_client_v1' ||
        !access.token || !Number.isFinite(access.expiresAt) || access.expiresAt <= Date.now()) {
      throw new Error('工作区目录授权无效');
    }
    // Relay readiness is tied to the exact route used for the directory read.
    if (index === 0) {
      const first = connection.access;
      if (!('workspaceId' in first) || first.workspaceId !== access.workspaceId ||
          !('profile' in first) || first.profile !== access.profile || first.expiresAt !== access.expiresAt) {
        throw new Error('工作区目录连接不匹配');
      }
      return connection;
    }
    return { ...connection, workspaceId: access.workspaceId, access };
  });
}

export interface WorkspaceProject {
  id: string;
  name: string;
  roots: string[];
  position: number;
  pinned: boolean;
  deleted: boolean;
  createdAt: number;
  updatedAt: number;
}

export function validProjectPath(path: string) {
  return typeof path === 'string' && path.split('/').every(part =>
    part && !['.', '..', '.git', '.praxis'].includes(part) && !part.includes('\\') && !part.includes('\0'));
}

export function parseProjects(rows: WorkspaceProject[]): WorkspaceProject[] {
  if (!Array.isArray(rows) || rows.some(p => typeof p?.id !== 'string' || !p.id ||
      typeof p.name !== 'string' || !Array.isArray(p.roots) || !p.roots.length || !p.roots.every(validProjectPath))) {
    throw new Error('项目目录无效');
  }
  return rows;
}

type ProjectReceiver = (id: string, rows: WorkspaceProject[]) => void;
export function parseSessionDirectory(data: unknown, ids: string[], receive?: ProjectReceiver) {
  const projects = new Map<string, WorkspaceProject[]>();
  if (!Array.isArray(data) || data.length !== ids.length) throw new Error('工作区目录不完整');
  const result = new Map<string, AgentSessionSummary[]>();
  for (const [index, group] of data.entries()) {
    const id = ids[index]!;
    if (group?.workspaceId !== id || !Array.isArray(group.sessions) || result.has(id)) {
      throw new Error('工作区目录范围不匹配');
    }
    projects.set(id, parseProjects(group.projects ?? []));
    const seen = new Set<string>();
    result.set(id, group.sessions.map((item: {projectId?: string; directory?: string; sessionId: string; updatedAt: number; title: string; history?: AgentSessionSummary["history"]}) => {
      if (typeof item?.sessionId !== 'string' || !item.sessionId || seen.has(item.sessionId) ||
          typeof item.title !== 'string' || !Number.isSafeInteger(item.updatedAt)) {
        throw new Error('工作区任务摘要无效');
      }
      seen.add(item.sessionId);
      const { history } = item;
      if (history && (!Number.isSafeInteger(history.sequence) || history.sequence < 1 ||
          !Number.isSafeInteger(history.lastSequence) || history.lastSequence < history.sequence ||
          typeof history.runId !== 'string' || !history.runId)) throw new Error('会话历史范围无效');
      if (item.projectId !== undefined && (!item.projectId || typeof item.projectId !== 'string' || !item.directory) ||
          item.directory !== undefined && !validProjectPath(item.directory)) throw new Error('任务目录无效');
      return { ...(item.directory ? { projectId: item.projectId, directory: item.directory } : {}), history, sessionId: item.sessionId, title: item.title || 'Untitled session', updatedAt: new Date(item.updatedAt).toISOString() };
    }));
  }
  if (receive) projects.forEach((rows, id) => receive(id, rows));
  return result;
}

export async function readSessionDirectory(
  grant: SessionDirectoryGrant, relay: RelayConnectionRequestPort, signal: AbortSignal, receive?: ProjectReceiver,
) {
  const response = await relayHttpRequest(grant.connection, '/praxis/v1/runtime/session-directory', {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(grant.accesses),
  }, relay);
  if (!response.ok) {
    await response.body?.cancel();
    throw Object.assign(new Error('读取工作区目录失败'), { status: response.status });
  }
  return parseSessionDirectory(await response.json(), grant.accesses.map(a => a.workspaceId), receive);
}
