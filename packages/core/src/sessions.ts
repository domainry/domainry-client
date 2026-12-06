import type {
  ConversationContentBlock,
  ConversationRunAccepted,
  ConversationSession,
  ConversationSessionList,
  RuntimeConversationAccess,
  SessionId,
  WorkspaceConnection,
  WorkspaceId,
} from '@domainry/code-protocol';
import { relayHttpRequest } from './relay.js';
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

export class WorkspaceHttpSessionAdapter implements AgentSessionAdapter {
  private readonly relayRuntimes = new Set<string>();

  constructor(
    private readonly workspaceId: WorkspaceId,
    private readonly route: (workspaceId: WorkspaceId) => Promise<WorkspaceConnection>,
    private readonly conversation: (
      workspaceId: WorkspaceId,
    ) => Promise<RuntimeConversationAccess>,
    private readonly pendingMessages: PendingConversationMessageStore,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async listSessions(workspaceId: WorkspaceId): Promise<readonly AgentSessionSummary[]> {
    this.assertWorkspace(workspaceId);
    const response = await this.request<ConversationSessionList>(
      `/domainry/v1/workspaces/${encodeURIComponent(workspaceId)}/sessions`,
    );
    return response.sessions.map(sessionSummary);
  }

  async startSession(workspaceId: WorkspaceId): Promise<SessionId> {
    this.assertWorkspace(workspaceId);
    const session = await this.request<ConversationSession>(
      `/domainry/v1/workspaces/${encodeURIComponent(workspaceId)}/sessions`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: null, tags: {} }),
      },
    );
    return session.sessionId;
  }

  async prompt(sessionId: SessionId, input: unknown): Promise<void> {
    const content = promptBlocks(input);
    const key = this.pendingMessageKey('prompt', sessionId);
    const pending = await this.pendingMessage(key, content);
    try {
      await this.request<ConversationRunAccepted>(
        this.runCollectionPath(sessionId),
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            messageId: pending.messageId,
            conversationContext: await this.conversationContext(),
            content,
          }),
        },
      );
      await this.pendingMessages.remove(key);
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
      await this.request<ConversationRunAccepted>(
        `${this.runCollectionPath(sessionId)}/${encodeURIComponent(runId)}/steer`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            messageId: pending.messageId,
            conversationContext: await this.conversationContext(),
            expectedRunId: runId,
            content,
          }),
        },
      );
      await this.pendingMessages.remove(key);
    } catch (error) {
      if (!isRetryableAdmissionFailure(error)) await this.pendingMessages.remove(key);
      throw error;
    }
  }

  async stop(sessionId: SessionId, runId: string): Promise<void> {
    await this.request(
      `${this.runCollectionPath(sessionId)}/${encodeURIComponent(runId)}/stop`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reason: 'user_requested' }),
      },
    );
  }

  close(): void {}

  private runCollectionPath(sessionId: SessionId): string {
    return `/domainry/v1/workspaces/${encodeURIComponent(this.workspaceId)}/sessions/${encodeURIComponent(sessionId)}/runs`;
  }

  private assertWorkspace(workspaceId: WorkspaceId): void {
    if (workspaceId !== this.workspaceId) {
      throw new Error('AgentSessionAdapter cannot cross Workspace boundaries');
    }
  }

  private async conversationContext(): Promise<string> {
    const access = await this.conversation(this.workspaceId);
    if (!access.token.trim()) {
      throw new Error('Workspace has no signed Conversation context');
    }
    return access.token;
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

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const route = await this.route(this.workspaceId);
    let response: Response;
    if (route.relay && this.relayRuntimes.has(route.runtimeId)) {
      response = await relayHttpRequest(route, path, init, this.fetcher);
    } else {
      const headers = new Headers(init.headers);
      headers.set('x-secret-key', route.access.token);
      try {
        response = await this.fetcher(joinUrl(route.endpoint, path), {
          ...init,
          cache: 'no-store',
          headers,
        });
      } catch (error) {
        if (!route.relay) throw error;
        this.relayRuntimes.add(route.runtimeId);
        response = await relayHttpRequest(route, path, init, this.fetcher);
      }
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
  return (
    !(error instanceof RuntimeRequestError) ||
    error.status === 408 ||
    error.status === 409 ||
    error.status === 423 ||
    error.status === 425 ||
    error.status === 429 ||
    error.status >= 500
  );
}

function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
}
