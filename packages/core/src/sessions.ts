import type {
  ConversationContentBlock,
  ConversationRunAccepted,
  ConversationSession,
  ConversationSessionList,
  Run,
  SessionId,
  WorkspaceConnection,
  WorkspaceId,
} from '@praxis/protocol';
import {
  browserRelayConnectionRequest,
  RelayAuthorizationError,
  isRelayRouteReady,
  relayHttpRequest,
  type RelayConnectionRequestPort,
} from './relay.js';
import type { AgentSessionAdapter, AgentSessionSummary } from './types.js';

export interface PendingConversationMessage {
  messageId: string;
  fingerprint: string;
}

export interface PendingConversationMessageStore {
  read(key: string): Promise<PendingConversationMessage | null>;
  write(key: string, value: PendingConversationMessage): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface ConversationCommandPort {
  promptConversation(
    workspaceId: WorkspaceId,
    sessionId: SessionId,
    messageId: string,
    content: ConversationContentBlock[],
  ): Promise<ConversationRunAccepted>;
  steerConversation(
    workspaceId: WorkspaceId,
    sessionId: SessionId,
    runId: string,
    messageId: string,
    content: ConversationContentBlock[],
  ): Promise<ConversationRunAccepted>;
}

export class WorkspaceHttpSessionAdapter implements AgentSessionAdapter {
  constructor(
    private readonly workspaceId: WorkspaceId,
    private readonly route: (workspaceId: WorkspaceId, expired?: WorkspaceConnection) => Promise<WorkspaceConnection>,
    private readonly conversation: ConversationCommandPort,
    private readonly pendingMessages: PendingConversationMessageStore,
    private readonly fetcher: typeof fetch = fetch,
    private readonly relayRequest: RelayConnectionRequestPort = browserRelayConnectionRequest,
  ) {}

  async listSessions(workspaceId: WorkspaceId): Promise<readonly AgentSessionSummary[]> {
    return (await this.listConversations(workspaceId)).map(sessionSummary);
  }

  async listConversations(workspaceId: WorkspaceId): Promise<ConversationSession[]> {
    this.assertWorkspace(workspaceId);
    const response = await this.request<ConversationSessionList>(
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/sessions`,
    );
    if (response.workspaceId !== workspaceId || response.sessions.some(row => row.workspaceId !== workspaceId))
      throw Error('云端会话列表不属于当前工作区');
    return response.sessions;
  }

  async sessionSequence(sessionId: SessionId, signal?: AbortSignal): Promise<number> {
    const revision = await this.request<{ workspaceId: string; sessionId: string; eventSequence: number }>(
      `/praxis/v1/workspaces/${encodeURIComponent(this.workspaceId)}/sessions/${encodeURIComponent(sessionId)}/revision`,
      signal ? { signal } : {},
    );
    if (revision.workspaceId !== this.workspaceId || revision.sessionId !== sessionId ||
        !Number.isSafeInteger(revision.eventSequence) || revision.eventSequence < 0) return 0;
    return revision.eventSequence;
  }

  async changeProject(change: object) {
    return this.request<{ id: string | null; projects: import('./sessionDirectory.js').WorkspaceProject[] }>(
      `/praxis/v1/workspaces/${encodeURIComponent(this.workspaceId)}/projects`,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(change) },
    );
  }

  async startSession(workspaceId: WorkspaceId, signal?: AbortSignal, title?: string,
    project?: { id: string; directory: string },
    native?: { model?: string; effort?: string }): Promise<SessionId> {
    this.assertWorkspace(workspaceId);
    const base = `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}`;
    const initial = await this.route(workspaceId);
    let route = initial;
    const checkScope = (next: WorkspaceConnection) => {
      if (next.workspaceId !== initial.workspaceId || next.runtimeId !== initial.runtimeId ||
          next.nodeId !== initial.nodeId || !next.relay ||
          next.relay.scope.tenantId !== initial.relay?.scope.tenantId ||
          next.relay.scope.userId !== initial.relay?.scope.userId) throw new Error('工作区连接不匹配');
      return next;
    };
    for (let attempt = 0; ; attempt++) {
      signal?.throwIfAborted();
      if (route.relay && !isRelayRouteReady(route, this.relayRequest)) {
        await this.request(base + '/events?afterSequence=0&limit=1', signal ? { signal } : {}, route);
        route = checkScope(await this.route(workspaceId));
      }
      signal?.throwIfAborted();
      try {
        const session = await this.request<ConversationSession>(base + '/sessions', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ title: title ?? null, tags: {
            ...(project ? { "praxis.projectId": project.id, "praxis.directory": project.directory } : {}),
            ...(native ? { "praxis.nativeCli": "codex", "praxis.model": native.model, "praxis.effort": native.effort } : {}),
          } }),
        }, route);
        if (native && (session.workspaceId !== workspaceId || !session.sessionId)) throw Error('云端任务不属于当前工作区');
        return session.sessionId;
      } catch (error) {
        // Only the outer Relay admission 401 is known to precede forwarding to the Node.
        if (attempt || !route.relay || !(error instanceof RelayAuthorizationError)) throw error;
        signal?.throwIfAborted();
        route = checkScope(await this.route(workspaceId, route));
      }
    }
  }

  async prompt(sessionId: SessionId, input: unknown): Promise<void> {
    await this.submitPrompt(sessionId, input);
  }

  async nativeBinding(sessionId: SessionId) {
    const session = await this.request<{ workspaceId: string; sessionId: string; nativeCli: string; model: string | null; effort: string | null }>(
      `/praxis/v1/workspaces/${encodeURIComponent(this.workspaceId)}/sessions/${encodeURIComponent(sessionId)}?native=true`,
    );
    if (session.workspaceId !== this.workspaceId || session.sessionId !== sessionId || session.nativeCli !== 'codex')
      throw Error('未确认云端任务使用原生 Codex，未发送消息');
    if ((session.model !== null && (typeof session.model !== 'string' || !session.model.trim())) ||
        (session.effort !== null && (!session.model || typeof session.effort !== 'string' || !session.effort.trim())))
      throw Error('云端任务模型或推理强度无效');
    return session;
  }

  async hasPendingPrompt(sessionId: SessionId): Promise<boolean> {
    return (await this.pendingMessages.read(this.pendingMessageKey('prompt', sessionId))) !== null;
  }

  async submitPrompt(sessionId: SessionId, input: unknown): Promise<ConversationRunAccepted> {
    const content = promptBlocks(input);
    const key = this.pendingMessageKey('prompt', sessionId);
    const pending = await this.pendingMessage(key, content);
    try {
      const accepted = await this.conversation.promptConversation(
        this.workspaceId,
        sessionId,
        pending.messageId,
        content,
      );
      await this.pendingMessages.remove(key);
      return accepted;
    } catch (error) {
      if (!isRetryableAdmissionFailure(error)) await this.pendingMessages.remove(key);
      throw error;
    }
  }

  async steer(sessionId: SessionId, runId: string, input: unknown): Promise<void> {
    const content = promptBlocks(input);
    const key = this.pendingMessageKey('steer', sessionId, runId);
    const pending = await this.pendingMessage(key, content);
    try {
      const accepted = await this.conversation.steerConversation(
        this.workspaceId,
        sessionId,
        runId,
        pending.messageId,
        content,
      );
      if (accepted.workspaceId !== this.workspaceId || accepted.sessionId !== sessionId ||
          accepted.runId !== runId || accepted.messageId !== pending.messageId)
        throw Error('追加消息回执与当前任务不匹配');
      await this.pendingMessages.remove(key);
    } catch (error) {
      if (!isRetryableAdmissionFailure(error)) await this.pendingMessages.remove(key);
      throw error;
    }
  }

  async stop(sessionId: SessionId, runId: string): Promise<void> {
    const path = `${this.runCollectionPath(sessionId)}/${encodeURIComponent(runId)}`;
    const route = await this.route(this.workspaceId);
    const verify = (run: Run) => {
      if (run.workspaceId !== this.workspaceId || run.sessionId !== sessionId || run.runId !== runId) {
        throw new Error('停止请求返回了其他任务的状态');
      }
      return run.status === 'cancelled';
    };
    if (route.relay && !isRelayRouteReady(route, this.relayRequest)) {
      const current = await this.request<Run>(path, {}, route);
      if (verify(current)) return;
      if (current.status === 'completed' || current.status === 'failed') {
        throw new Error('任务已经结束');
      }
    }
    const result = await this.request<Run>(path + '/stop', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ commandId: crypto.randomUUID(), reason: 'user_requested' }),
    });
    if (!verify(result)) throw new Error('运行时尚未确认停止任务');
  }

  close(): void {}

  private runCollectionPath(sessionId: SessionId): string {
    return `/praxis/v1/workspaces/${encodeURIComponent(this.workspaceId)}/sessions/${encodeURIComponent(sessionId)}/runs`;
  }

  private assertWorkspace(workspaceId: WorkspaceId): void {
    if (workspaceId !== this.workspaceId) {
      throw new Error('AgentSessionAdapter cannot cross Workspace boundaries');
    }
  }

  private pendingMessageKey(
    kind: 'prompt' | 'steer',
    sessionId: SessionId,
    runId?: string,
  ): string {
    return [this.workspaceId, sessionId, kind, runId ?? 'new-run'].join(':');
  }

  private async pendingMessage(
    key: string,
    content: readonly ConversationContentBlock[],
  ): Promise<PendingConversationMessage> {
    const fingerprint = await messageFingerprint(content);
    const existing = await this.pendingMessages.read(key);
    if (existing) {
      if (existing.fingerprint !== fingerprint) {
        throw new Error('上一条消息仍在等待 Guard 判定，请恢复原文后精确重试');
      }
      return existing;
    }
    const created = { messageId: `msg_${crypto.randomUUID()}`, fingerprint };
    await this.pendingMessages.write(key, created);
    return created;
  }

  private async request<T>(path: string, init: RequestInit = {}, resolved?: WorkspaceConnection): Promise<T> {
    let route = resolved ?? await this.route(this.workspaceId);
    let response: Response;
    if (route.relay) {
      response = await relayHttpRequest(route, path, init, this.relayRequest, async expired => {
        route = await this.route(this.workspaceId, expired);
        return route;
      });
    } else {
      const headers = new Headers(init.headers);
      headers.set('x-secret-key', route.access.token);
      response = await this.fetcher(joinUrl(route.endpoint, path), { ...init, cache: 'no-store', headers });
    }
    if (!response.ok) {
      throw new RuntimeRequestError(response.status, await response.text());
    }
    return response.json() as Promise<T>;
  }
}

class RuntimeRequestError extends Error {
  constructor(
    readonly status: number,
    readonly responseBody: string,
  ) {
    super(`Runtime request failed (${status}): ${responseBody}`);
  }
}

function sessionSummary(session: ConversationSession): AgentSessionSummary {
  return {
    sessionId: session.sessionId,
    title: session.title || 'Untitled session',
    updatedAt: new Date(session.updatedAt).toISOString(),
  };
}

function promptBlocks(input: unknown): ConversationContentBlock[] {
  if (typeof input === 'string' && input.trim()) {
    return [{ type: 'text', text: input }];
  }
  if (Array.isArray(input) && input.length > 0) {
    return input as ConversationContentBlock[];
  }
  if (
    typeof input === 'object' &&
    input !== null &&
    'text' in input &&
    typeof input.text === 'string' &&
    input.text.trim()
  ) {
    return [{ type: 'text', text: input.text }];
  }
  throw new Error('Prompt must contain text or Conversation content blocks');
}

async function messageFingerprint(
  content: readonly ConversationContentBlock[],
): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(content));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), byte =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

function isRetryableAdmissionFailure(error: unknown): boolean {
  if (!(error instanceof Error) || !('status' in error) || typeof error.status !== 'number') return true;
  return [408, 409, 423, 425, 429].includes(error.status) || error.status >= 500;
}

function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
}
