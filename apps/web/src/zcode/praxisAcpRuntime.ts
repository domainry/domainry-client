import { collectUsage } from './workspaceUsage.js';
import { createRunTimings, type RunTiming } from './runTimings.js';
import { lastWorkspace, rememberWorkspace } from './desktopPreferences.js';
import { prioritizeWorkspace, retryWorkspaceRead, transientWorkspaceRead, waitingForRuntime, WorkspaceTargetError } from './workspaceTarget.js';
import { readSessionIndex, readSessionStarts, saveSessionIndex, saveSessionStarts, sessionIndexKey } from './sessionIndex.js';
import {
  ControlPlaneClient, type PublicationInput,
  directoryRoutes,
  readSessionDirectory,
  parseProjects, type WorkspaceProject, type AgentSessionSummary,
  RelayAuthorizationError,
  RuntimeHttpTransport,
  WorkspaceEventController,
  WorkspaceHttpSessionAdapter,
  type AgentCatalog,
  type NotificationPort,
  type PendingConversationMessage,
  type PendingConversationMessageStore,
} from '@domainry/client-core';
import type {
  CodingAgentAuthentication,
  ConversationContentBlock,
  CodingAgentAuthenticationDecision,
  Workspace,
  WorkspaceConnection,
  WorkspaceEvent,
} from '@praxis/protocol';
import {
  apiOrigin,
  controlFetch,
  isDesktopShell,
  type IdentitySession,
} from '../console_auth.js';
import {
  relayConnectionRequestPort,
  relayProofKeyThumbprintPort,
} from '../desktop_relay.js';

export const DEFAULT_GOOSE_MODEL = '工作区默认模型';
export const DEFAULT_GOOSE_THINKING_EFFORT = '跟随模型';
export const DEFAULT_GOOSE_MODE = 'approve';

export const PRAXIS_WORKSPACE_PREFIX = '/praxis/workspaces/';

export function workspacePathForId(workspaceId: string): string {
  return `${PRAXIS_WORKSPACE_PREFIX}${workspaceId}`;
}

export function workspaceIdFromPath(path: unknown): string | null {
  if (typeof path !== 'string' || !path) return null;
  if (path.startsWith(PRAXIS_WORKSPACE_PREFIX)) {
    const rest = path.slice(PRAXIS_WORKSPACE_PREFIX.length);
    return rest.split('/')[0] || null;
  }
  return null;
}

export function relativePathFromVirtual(virtualPath: string, workspacePath: string): string {
  if (typeof virtualPath !== 'string') return '';
  const normalizedWs = workspacePath.replace(/\/$/, '');
  if (virtualPath === normalizedWs || virtualPath === `${normalizedWs}/`) return '';
  if (virtualPath.startsWith(`${normalizedWs}/`)) {
    return virtualPath.slice(normalizedWs.length + 1);
  }
  return virtualPath.replace(/^\/+/, '');
}

export interface SessionConfigOption {
  id: string;
  type: 'select';
  currentValue: string;
  options: Array<{ value: string; name?: string } | { group: string; options: Array<{ value: string; name?: string }> }>;
}

export type SessionContentBlock =
  | { type: 'text'; text: string }
  | { type: string; text?: string; [key: string]: unknown };

export type SessionUpdate =
  | {
      sessionUpdate: 'user_message_chunk';
      content: SessionContentBlock;
      messageId?: string;
      _meta?: Record<string, unknown>;
    }
  | {
      sessionUpdate: 'agent_message_chunk';
      content: SessionContentBlock;
      messageId?: string;
      _meta?: Record<string, unknown>;
    }
  | {
      sessionUpdate: 'agent_thought_chunk';
      content: SessionContentBlock;
      messageId?: string;
      _meta?: Record<string, unknown>;
    }
  | {
      sessionUpdate: 'tool_call' | 'tool_call_update';
      toolCallId: string;
      name?: string;
      title?: string;
      status?: string;
      rawInput?: unknown;
      rawOutput?: unknown;
      content?: Array<{ type?: string; content?: SessionContentBlock; text?: string }>;
      _meta?: Record<string, unknown>;
    }
  | {
      sessionUpdate: 'session_info_update';
      title?: string | null;
      _meta?: Record<string, unknown>;
    }
  | {
      sessionUpdate: 'usage_update';
      used: number;
      size: number;
      _meta?: Record<string, unknown>;
    }
  | {
      sessionUpdate: 'unknown';
      _meta?: Record<string, unknown>;
      [key: string]: unknown;
    };

export type PromptTiming = { startedAt: number; endedAt: number };
export type PromptCompletion = { stopReason: string; timing?: PromptTiming };

export class PromptFailure extends Error {
  constructor(message: string, readonly timing?: PromptTiming) {
    super(message);
  }
}

type HistoricalOutcome = { startedAt?: number; status: 'completed' | 'cancelled' | 'failed'; endedAt: number };

export interface SessionNotification {
  runId?: string;
  outcome?: HistoricalOutcome;
  sessionId: string;
  update: SessionUpdate;
}

export interface LoadSessionResponse {
  activeRun?: { runId: string; startedAt: number; completion: Promise<PromptCompletion> };
  configOptions?: SessionConfigOption[];
}

export interface RequestPermissionRequest {
  sessionId: string;
  toolCall: {
    toolCallId: string;
    name?: string;
    title?: string;
    rawInput?: Record<string, unknown>;
  };
  options: Array<{
    optionId: string;
    name: string;
    kind: 'allow_once' | 'allow_always' | 'reject_once' | 'reject_always' | 'stop_run';
  }>;
}

export interface CreateElicitationRequest {
  sessionId?: string;
  mode?: 'form' | 'url';
  message: string;
  requestedSchema?: Record<string, unknown>;
}

export interface CreateElicitationResponse {
  action: 'accept' | 'decline' | 'cancel';
  content?: Record<string, unknown>;
}

export interface CodingAgentAuthSnapshot {
  workspaceId: string;
  workspaceName: string;
  auth: CodingAgentAuthentication;
}

export type GooseAcpEvent =
  | { type: 'connected'; payload: { server: { pid: number } } }
  | { type: 'disconnected'; payload: { cause?: unknown } }
  | { type: 'session.update'; payload: SessionNotification }
  | { type: 'permission.closed'; payload: { requestId: string } }
  | {
      type: 'permission.request';
      payload: { requestId: string; request: RequestPermissionRequest };
    }
  | {
      type: 'elicitation.request';
      payload: { requestId: string; request: CreateElicitationRequest };
    };

type GooseAcpListener = (event: GooseAcpEvent) => void;

export function pendingMessageStore(origin: string, session: IdentitySession, ws: Workspace): PendingConversationMessageStore {
  const prefix = 'praxis:pending:' + JSON.stringify([
    origin, session.tenantId, session.user.user_id, ws.workspaceId, ws.createdAt,
  ]) + ':';
  return {
    async read(key) {
      const raw = localStorage.getItem(prefix + key);
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw) as Partial<PendingConversationMessage>;
        if (typeof parsed.messageId === 'string' && typeof parsed.fingerprint === 'string') {
          return { messageId: parsed.messageId, fingerprint: parsed.fingerprint };
        }
      } catch {
        // ignore malformed entry
      }
      return null;
    },
    async write(key, value) {
      localStorage.setItem(prefix + key, JSON.stringify(value));
    },
    async remove(key) {
      localStorage.removeItem(prefix + key);
    },
  };
}

const notificationsPort: NotificationPort = {
  async approvalRequested() {},
  async runFinished() {},
};

interface WorkspaceHandle {
  directoryStarts: ReturnType<typeof readSessionStarts>;
  acceptRoute(route: WorkspaceConnection): void;
  workspace: Workspace;
  transport: RuntimeHttpTransport;
  adapter: WorkspaceHttpSessionAdapter;
  controller: WorkspaceEventController;
  watchedSessions: Set<string>;
  disposed: boolean;
  connected: boolean;
  connectPromise: Promise<void> | null;
}

function pendingToolRequest(payload: unknown) {
  const item = asRecord(payload);
  const tool = asRecord(item?.toolRequest);
  if (!item || typeof item.approvalId !== 'string' || !item.approvalId ||
      !tool || typeof tool.workspaceId !== 'string' || typeof tool.sessionId !== 'string' ||
      typeof tool.runId !== 'string' || !tool.runId || !tool.sessionId ||
      typeof tool.expiresAt !== 'number' || !Number.isSafeInteger(tool.expiresAt) ||
      tool.expiresAt <= Date.now()) return null;
  return { approvalId: item.approvalId, workspaceId: tool.workspaceId, sessionId: tool.sessionId,
    runId: tool.runId, expiresAt: tool.expiresAt };
}

const toolLabels = new Map([
  ['read', '读取文件'], ['edit', '编辑文件'], ['delete', '删除文件'], ['move', '移动文件'],
  ['search', '搜索'], ['execute', '执行命令'], ['think', '分析'], ['fetch', '获取内容'],
  ['switch_mode', '切换模式'], ['other', '外部工具'],
]);

export function displayTaskTitle(title: string) {
  return title
    .replace(/\s+--- Resource:(?: attachment:\/\/local\/.*)?$|\s+\[Image attachment\]$/, '')
    .replace(/\[((?:\\.|[^\]\\\n])+)\]\((?:\.\/|\/praxis\/workspaces\/)(?:\\.|[^)\\\n])*(?:\)|$)/g,
      (_, label: string) => label.replace(/\\([\[\]\\])/g, '$1'))
    .replace(/[ \t]{2,}/g, ' ').trim();
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function replayFragment(event: WorkspaceEvent) {
  if (event.data.event !== 'agent_session_update') return;
  const payload = event.data.payload;
  const body = asRecord(payload?.update?.body);
  if (!payload?.runId || body?.role !== 'assistant' || typeof body.id !== 'string' || !body.id ||
      body.update || body.sessionUpdate || !Array.isArray(body.content) || body.content.length !== 1) return;
  const block = asRecord(body.content[0]);
  if (block?.type !== 'text' || typeof block.text !== 'string' || !block.text) return;
  return { runId: payload.runId, id: body.id, text: block.text };
}

// Only the UI replay is compacted. Keep every original event for cursor recovery and live delivery.
function* replayHistory(events: readonly WorkspaceEvent[]): Generator<WorkspaceEvent> {
  let i = 0;
  while (i < events.length) {
    const first = events[i++]!;
    const fragment = replayFragment(first);
    if (!fragment || first.data.event !== 'agent_session_update') {
      yield first;
      continue;
    }
    const parts = [fragment.text];
    while (i < events.length && events[i]!.sessionId === first.sessionId) {
      const next = replayFragment(events[i]!);
      if (next?.id !== fragment.id || next.runId !== fragment.runId) break;
      parts.push(next.text);
      i++;
    }
    if (parts.length === 1) {
      yield first;
      continue;
    }
    const { payload } = first.data;
    const body = asRecord(payload.update.body)!;
    const block = (body.content as Record<string, unknown>[])[0]!;
    const update = { ...payload.update, body: { ...body, content: [{ ...block, text: parts.join('') }] } };
    yield { ...first, data: { ...first.data, payload: { ...payload, update } } };
  }
}

export function isTransientRelayError(error: unknown): boolean {
  if (error instanceof Error && 'status' in error && typeof error.status === 'number') {
    return [502, 503, 504].includes(error.status);
  }
  const msg = error instanceof Error ? error.message : String(error);
  return /(502|503|504|bad gateway|service unavailable|failed to fetch|networkerror|load failed|aborted|temporarily unavailable|timeout)/i.test(
    msg,
  );
}

function createTimedFetch(timeoutMs: number): typeof fetch {
  return (input, init) => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(new Error('Relay request timeout')), timeoutMs);
    const parentSignal = init?.signal;
    const onParentAbort = () => controller.abort(parentSignal?.reason);
    if (parentSignal) {
      if (parentSignal.aborted) {
        controller.abort(parentSignal.reason);
      } else {
        parentSignal.addEventListener('abort', onParentAbort, { once: true });
      }
    }
    return fetch(input, { ...init, signal: controller.signal }).finally(() => {
      window.clearTimeout(timer);
      parentSignal?.removeEventListener('abort', onParentAbort);
    });
  };
}

const rpcRelayFetch = createTimedFetch(12_000);
const longRelayFetch = createTimedFetch(180_000);

async function retryTransient<T>(
  operation: () => Promise<T>,
  attempts = 5,
  baseDelayMs = 350,
): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (!isTransientRelayError(error) || i === attempts - 1) {
        throw error;
      }
      await new Promise(resolve => window.setTimeout(resolve, baseDelayMs * (i + 1)));
    }
  }
  throw lastError;
}

export class GooseAcpRuntime {
  readonly server = { acpUrl: 'praxis-relay', pid: 1, port: 31800, reused: true };
  readonly control: ControlPlaneClient;
  readonly session: IdentitySession;
  readonly controlUrl: string;

  protected workspaces: Workspace[] = [];
  private readonly fileVersions = new Map<string, number>();
  private readonly handles = new Map<string, WorkspaceHandle>();
  protected readonly sessionToWorkspace = new Map<string, string>();
  private readonly pendingApprovals = new Map<
    string,
    { workspaceId: string; runId: string; sessionId: string; timer: number }
  >();
  private readonly pendingPrompts = new Map<
    string,
    {
      startedAt?: number;
      resolve: (value: PromptCompletion) => void;
      reject: (reason: Error) => void;
      runId: string;
      lastActivity: number;
      timer: number;
    }
  >();
  protected readonly localSessions = new Map<
    string,
    { projectId?: string; sessionId: string; cwd: string; title: string | null; updatedAt: string; draft: boolean }
  >();
  private readonly unsentSessions = new Set<string>();
  private readonly localToRemoteSession = new Map<string, string>();
  private readonly remoteToLocalSession = new Map<string, string>();
  private readonly cachedRemoteSessions = new Map<
    string,
    Array<{ projectId?: string; sessionId: string; cwd: string; title: string | null; updatedAt: string | null }>
  >();
  private readonly remoteSessionsFetchedAt = new Map<string, number>();
  private readonly sessionActiveRuns = new Map<string, { runId: string; status: string }>();
  private readonly hiddenSessionIds = new Set<string>();
  private lastWorkspaceSignature = '';
  private readonly listeners = new Set<GooseAcpListener>();
  private readonly workspaceListeners = new Set<() => void>();
  private readonly sessionListeners = new Set<() => void>();
  private readonly codingAgentAuthListeners = new Set<(snap: CodingAgentAuthSnapshot | null) => void>();
  private codingAgentAuth: CodingAgentAuthSnapshot | null = null;
  private readonly authPollers = new Map<string, {
    stop: () => void; pause: () => AbortSignal; resume: () => void; sessionId: string;
  }>();
  private readonly promptControllers = new Map<string, AbortController>();
  private pollTimer: number | undefined;
  private readonly lifetimeController = new AbortController();
  readonly lifetime = this.lifetimeController.signal;
  private closed = false;

  constructor(controlUrl: string, session: IdentitySession) {
    this.controlUrl = controlUrl;
    this.session = session;
    this.control = new ControlPlaneClient(
      apiOrigin(controlUrl),
      controlFetch,
      relayProofKeyThumbprintPort,
    );
    this.control.setSession(session);
  }

  private requestedWorkspace: string | null = null;

  async bootstrap(): Promise<void> {
    this.requestedWorkspace = new URLSearchParams(window.location?.search).get('workspace');
    await retryWorkspaceRead(() => {
      this.lifetimeController.signal.throwIfAborted();
      return this.refreshWorkspaces(true);
    });
    let delay = 2000;
    const schedule = () => {
      if (this.closed) return;
      const waiting = waitingForRuntime(this.workspaces);
      this.pollTimer = window.setTimeout(async () => {
        await this.refreshWorkspaces().catch(() => undefined);
        schedule();
      }, waiting ? delay : 30_000);
      delay = waiting ? Math.min(30_000, delay * 2) : 2000;
    };
    schedule();
  }

  getCodingAgentAuth(): CodingAgentAuthSnapshot | null {
    return this.codingAgentAuth;
  }

  onCodingAgentAuthChanged(
    listener: (snapshot: CodingAgentAuthSnapshot | null) => void,
  ): () => void {
    this.codingAgentAuthListeners.add(listener);
    listener(this.codingAgentAuth);
    return () => this.codingAgentAuthListeners.delete(listener);
  }

  private setCodingAgentAuth(snapshot: CodingAgentAuthSnapshot | null): void {
    const prev = this.codingAgentAuth;
    const same =
      prev?.workspaceId === snapshot?.workspaceId &&
      prev?.auth.state === snapshot?.auth.state &&
      prev?.auth.error === snapshot?.auth.error &&
      prev?.auth.challenge?.challengeId === snapshot?.auth.challenge?.challengeId &&
      prev?.auth.challenge?.url === snapshot?.auth.challenge?.url;
    if (same) return;
    this.codingAgentAuth = snapshot;
    for (const listener of this.codingAgentAuthListeners) {
      listener(snapshot);
    }
  }

  async checkCodingAgentAuth(workspaceId: string, signal?: AbortSignal): Promise<CodingAgentAuthentication | null> {
    const ws = this.workspaces.find(w => w.workspaceId === workspaceId);
    try {
      const transport = await this.getTransport(workspaceId);
      if (!transport || this.closed || signal?.aborted) return null;
      const auth = await transport.codingAgentAuthentication(workspaceId);
      if (this.closed || signal?.aborted) return null;
      if (auth.state === 'authenticated') this.negotiatedTransports.add(transport);
      else {
        this.authReads.delete(transport);
        this.negotiatedTransports.delete(transport);
      }
      if (auth.state === 'awaiting_user' || auth.state === 'authenticating' || auth.state === 'failed') {
        this.setCodingAgentAuth({
          workspaceId,
          workspaceName: ws?.spec.displayName || workspaceId,
          auth,
        });
      } else if (this.codingAgentAuth?.workspaceId === workspaceId) {
        this.setCodingAgentAuth(null);
      }
      return auth;
    } catch {
      return null;
    }
  }

  private startCodingAgentAuthPolling(workspaceId: string, sessionId: string): () => void {
    this.authPollers.get(workspaceId)?.stop();
    let controller = new AbortController();
    let timer: number | undefined;
    const clear = () => {
      controller.abort();
      window.clearTimeout(timer);
    };
    const stop = () => {
      clear();
      if (this.authPollers.get(workspaceId)?.stop !== stop) return;
      this.authPollers.delete(workspaceId);
      if (this.codingAgentAuth?.workspaceId === workspaceId && this.codingAgentAuth.auth.state !== 'failed') {
        this.setCodingAgentAuth(null);
      }
    };
    // Keep the run's original stop handle while the callback takes over status reads.
    const pause = () => {
      clear();
      controller = new AbortController();
      return controller.signal;
    };
    const poll = async (signal: AbortSignal) => {
      if (signal.aborted || this.closed) return;
      const auth = await this.checkCodingAgentAuth(workspaceId, signal);
      if (signal.aborted || this.closed) return;
      if (auth?.state === 'authenticated' || auth?.state === 'failed') return stop();
      timer = window.setTimeout(() => void poll(signal), auth?.state === 'awaiting_user' ? 1500 : 700);
    };
    const resume = () => void poll(controller.signal);
    this.authPollers.set(workspaceId, { stop, sessionId, pause, resume });
    resume();
    return stop;
  }

  private stopCodingAgentAuthPolling(workspaceId?: string): void {
    if (workspaceId) this.authPollers.get(workspaceId)?.stop();
    else for (const poller of this.authPollers.values()) poller.stop();
  }

  async submitCodingAgentOAuthCallback(workspaceId: string, rawInput: string): Promise<string> {
    const trimmed = rawInput.trim();
    let rawQuery = trimmed;
    if (/^https?:\/\//i.test(trimmed)) {
      const parsed = new URL(trimmed);
      rawQuery = parsed.search.startsWith('?') ? parsed.search.slice(1) : parsed.search;
    } else if (trimmed.startsWith('?')) {
      rawQuery = trimmed.slice(1);
    }
    if (!rawQuery) {
      throw new Error('请粘贴完整的回调地址（含 ?code=...&state=...）');
    }
    // OpenAI OAuth callbacks include extra standard query params such as `scope=...`;
    // forward only the minimal OAuth callback parameters accepted by Praxis Runtime.
    const params = new URLSearchParams(rawQuery);
    const minimal = new URLSearchParams();
    if (params.has('code')) {
      for (const key of ['code', 'state', 'iss'] as const) {
        const val = params.get(key);
        if (val !== null) minimal.set(key, val);
      }
      rawQuery = minimal.toString();
    } else if (params.has('error')) {
      for (const key of ['error', 'error_description', 'error_uri', 'state'] as const) {
        const val = params.get(key);
        if (val !== null) minimal.set(key, val);
      }
      rawQuery = minimal.toString();
    }
    const transport = await this.getTransport(workspaceId);
    if (!transport) throw new Error('工作区尚未就绪');
    const owner = this.authPollers.get(workspaceId);
    const signal = owner?.pause();
    try {
      const html = await transport.forwardCodingAgentAuthenticationCallback(workspaceId, rawQuery);
      // The callback is single-use. Only repeat the status read while the CLI finishes signing in.
      const retryUntil = Date.now() + 3000;
      for (const delay of [0, 250, 500, 1000]) {
        if (Date.now() + delay > retryUntil) break;
        if (delay) await new Promise(resolve => setTimeout(resolve, delay));
        if (this.closed || signal?.aborted) break;
        const result = await this.checkCodingAgentAuth(workspaceId, signal);
        if (result?.state === 'authenticated' || result?.state === 'failed' || result?.state === 'idle') {
          owner?.stop();
          if (result.state === 'authenticated') return html;
          break;
        }
      }
      throw new Error('已收到浏览器回调，但未能确认 Codex 登录。请返回工作区查看授权状态。');
    } finally {
      if (!signal?.aborted) owner?.resume();
    }
  }

  async resolveCodingAgentChallenge(
    workspaceId: string,
    challengeId: string,
    decision: CodingAgentAuthenticationDecision,
  ): Promise<void> {
    const owner = this.authPollers.get(workspaceId);
    const transport = await this.getTransport(workspaceId);
    if (!transport) throw new Error('工作区尚未就绪');
    if (this.closed || owner !== this.authPollers.get(workspaceId)) return;
    if (decision === 'cancel') {
      // Rejecting the login first can turn a user stop into a durable provider startup failure.
      if (owner) {
        const signal = owner.pause();
        try {
          await this.cancel(owner.sessionId);
        } catch (error) {
          if (!signal.aborted) owner.resume();
          throw error;
        }
        owner.stop();
      } else if (this.codingAgentAuth?.workspaceId === workspaceId) {
        this.setCodingAgentAuth(null);
      }
      await transport.resolveCodingAgentAuthentication(workspaceId, { challengeId, decision });
      return;
    }
    const signal = owner?.pause();
    try {
      const auth = await transport.resolveCodingAgentAuthentication(workspaceId, { challengeId, decision });
      if (this.closed || signal?.aborted) return;
      if (auth.state === 'authenticated' || auth.state === 'idle') {
        owner?.stop();
        if (this.codingAgentAuth?.workspaceId === workspaceId) this.setCodingAgentAuth(null);
      } else {
        if (auth.state === 'failed') owner?.stop();
        const ws = this.workspaces.find(w => w.workspaceId === workspaceId);
        this.setCodingAgentAuth({ workspaceId, workspaceName: ws?.spec.displayName || workspaceId, auth });
      }
    } finally {
      if (!signal?.aborted) owner?.resume();
    }
  }

  // Skip only method negotiation. The runtime still authenticates every turn.
  private readonly negotiatedTransports = new WeakSet<RuntimeHttpTransport>();
  private readonly authReads = new WeakMap<RuntimeHttpTransport, Promise<CodingAgentAuthentication>>();
  private readonly authMethods = new Map<string, 'chat-gpt' | 'chat-gpt-device-code'>();

  preferredCodexAuthMethod(): 'chat-gpt' | 'chat-gpt-device-code' {
    return isDesktopShell() ? 'chat-gpt' : 'chat-gpt-device-code';
  }

  private readAuthStatus(transport: RuntimeHttpTransport, workspaceId: string) {
    const pending = this.authReads.get(transport);
    if (pending) return pending;
    const read = transport.codingAgentAuthentication(workspaceId).then(auth => {
      if (this.authReads.get(transport) === read && auth.state === 'authenticated' && !this.closed) {
        this.negotiatedTransports.add(transport);
      }
      return auth;
    }).finally(() => {
      if (this.authReads.get(transport) === read) this.authReads.delete(transport);
    });
    this.authReads.set(transport, read);
    return read;
  }

  async ensurePreferredCodexAuthMethod(
    workspaceId: string,
    override?: 'chat-gpt' | 'chat-gpt-device-code',
  ): Promise<void> {
    const transport = await this.getTransport(workspaceId);
    if (!transport) return;
    if (!override && this.negotiatedTransports.has(transport)) return;
    const target = override ?? this.authMethods.get(workspaceId) ?? this.preferredCodexAuthMethod();
    try {
      const auth = await this.readAuthStatus(transport, workspaceId);
      if (this.closed || auth.state === 'authenticated') return;
      if (auth.state === 'failed' || (auth.state === 'idle' && auth.method !== target)) {
        await transport.setCodingAgentAuthenticationMethod(workspaceId, target);
      }
    } catch {
      // Workspace may use native LLM Gateway (404 on coding-agent/authentication) or older runtime
    }
  }

  async switchCodingAgentAuthMethod(
    workspaceId: string,
    method: 'chat-gpt' | 'chat-gpt-device-code',
  ): Promise<void> {
    const transport = await this.getTransport(workspaceId);
    if (!transport) throw new Error('工作区尚未就绪');
    const owner = this.authPollers.get(workspaceId)?.sessionId;
    await transport.setCodingAgentAuthenticationMethod(workspaceId, method);
    this.authReads.delete(transport);
    this.negotiatedTransports.delete(transport);
    this.authMethods.set(workspaceId, method);
    this.dismissCodingAgentAuth();
    if (owner) await this.cancel(owner);
  }

  dismissCodingAgentAuth(): void {
    if (this.codingAgentAuth) {
      this.stopCodingAgentAuthPolling(this.codingAgentAuth.workspaceId);
    }
    this.setCodingAgentAuth(null);
  }

  async refreshWorkspaces(initial = false): Promise<Workspace[]> {
    const res = await this.control.workspaceCommand({
      command: 'list',
      params: { cursor: null, limit: 100 },
    });
    if (res.result === 'workspace_list') {
      if (this.closed) return [];
      const target = this.requestedWorkspace;
      let items = res.data.items;
      if (target !== null) {
        try {
          items = await prioritizeWorkspace(items, target, async workspaceId => {
            const result = await this.control.workspaceCommand({command: 'get', params: { workspaceId }});
            return result.result === 'workspace' ? result.data : undefined;
          });
        } catch (err) {
          if (initial) throw err;
          this.requestedWorkspace = null;
        }
      }
      if (this.closed) return [];
      this.workspaces = items;
      for (const [id, handle] of this.handles) {
        const current = this.workspaces.find(w => w.workspaceId === id);
        if (current?.status === 'ready' && current.createdAt === handle.workspace.createdAt &&
            current.activeRuntimeId === handle.workspace.activeRuntimeId) continue;
        handle.disposed = true;
        for (const [key, entry] of this.pendingApprovals) {
          if (entry.workspaceId === id) this.closeApproval(key);
        }
        handle.controller.disconnect();
        handle.adapter.close();
        this.stopCodingAgentAuthPolling(id);
        if (this.codingAgentAuth?.workspaceId === id) this.setCodingAgentAuth(null);
        for (const sessionId of this.sessionActiveRuns.keys()) {
          if (this.sessionToWorkspace.get(sessionId) === id) this.sessionActiveRuns.delete(sessionId);
        }
        for (const [sessionId, waiter] of this.pendingPrompts) {
          if (this.sessionToWorkspace.get(sessionId) !== id) continue;
          window.clearTimeout(waiter.timer);
          this.pendingPrompts.delete(sessionId);
          waiter.reject(new Error('工作区连接已变更，运行结果未确认，请重新打开会话查看'));
        }
        this.handles.delete(id);
        this.invalidateWorkspaceFiles(id);
        if (id === this.modelWorkspace) {
          this.modelRequest++;
          this.publishModels();
        }
        this.projects.delete(id);
        this.sessionReads.delete(id);
        this.cachedRemoteSessions.delete(id);
        this.remoteSessionsFetchedAt.delete(id);
        const timer = this.sessionRetries.get(id);
        this.sessionRetries.delete(id);
        if (timer !== undefined && ![...this.sessionRetries.values()].includes(timer)) window.clearTimeout(timer);
      }
      const sig = this.workspaces
        .map(w => `${w.workspaceId}:${w.status}:${w.createdAt}:${w.activeRuntimeId}:${w.spec.displayName}`)
        .join('|');
      if (sig !== this.lastWorkspaceSignature) {
        this.lastWorkspaceSignature = sig;
        if (!this.closed) void this.listSessions();
        for (const listener of this.workspaceListeners) listener();
      }
    } else if (initial && this.requestedWorkspace !== null) {
      throw new WorkspaceTargetError();
    }
    return this.workspaces;
  }

  workspaceFileVersion(workspaceId: string): number {
    return this.fileVersions.get(workspaceId) ?? 0;
  }

  private invalidateWorkspaceFiles(workspaceId: string) {
    this.fileVersions.set(workspaceId, this.workspaceFileVersion(workspaceId) + 1);
  }

  getWorkspaces(): Workspace[] {
    return this.workspaces;
  }

  validateWorkspaceTarget(): void {
    if (this.requestedWorkspace === null) return;
    const target = this.workspaces.find(ws => ws.workspaceId === this.requestedWorkspace);
    if (!target || target.status !== 'ready' || !target.activeRuntimeId) throw new WorkspaceTargetError();
  }

  primaryWorkspacePath(): string {
    const recent = this.requestedWorkspace == null ? lastWorkspace(this, this.workspaces) : undefined;
    const target = recent ?? this.workspaces.find(w => w.workspaceId === this.requestedWorkspace) ?? this.workspaces.find(w => w.status === 'ready') ?? this.workspaces[0];
    return workspacePathForId(target?.workspaceId ?? 'default');
  }

  rememberManualSession(sessionId: string) {
    const id = this.sessionToWorkspace.get(sessionId);
    const workspace = this.workspaces.find(item => item.workspaceId === id);
    if (!this.closed && workspace?.status === 'ready' && workspace.activeRuntimeId) rememberWorkspace(this, workspace);
  }

  onWorkspacesChanged(listener: () => void): () => void {
    this.workspaceListeners.add(listener);
    return () => this.workspaceListeners.delete(listener);
  }

  onSessionsChanged(listener: () => void): () => void {
    this.sessionListeners.add(listener);
    return () => this.sessionListeners.delete(listener);
  }

  notifySessionsChanged(): void {
    for (const listener of this.sessionListeners) listener();
  }

  promoteLocalSession(sessionId: string, firstText?: string): void {
    const existing = this.localSessions.get(sessionId);
    const title = displayTaskTitle(firstText?.trim().split('\n')[0] ?? '').slice(0, 60) || existing?.title || null;
    if (existing) {
      existing.draft = false;
      existing.updatedAt = new Date().toISOString();
      if (title && !existing.title) existing.title = title;
    } else {
      const wsId = this.sessionToWorkspace.get(sessionId);
      if (wsId) {
        this.localSessions.set(sessionId, {
          sessionId,
          cwd: this.sessionPath(wsId, sessionId),
          title,
          updatedAt: new Date().toISOString(),
          draft: false,
        });
      }
    }
    this.hiddenSessionIds.delete(sessionId);
    this.notifySessionsChanged();
  }

  subscribe(listener: GooseAcpListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private readonly modelListeners = new Set<() => void>();
  private readonly draftModels = new Map<string, string>();
  private readonly missingCatalog = new WeakMap<RuntimeHttpTransport, { session?: string; retryAt: number }>();
  private modelSession?: string;
  selectedModel(id: string) {
    if (this.modelSession !== id) return undefined;
    return this.catalogNeedsCodexAuth ? DEFAULT_GOOSE_MODEL : this.catalog?.currentModelId;
  }
  private modelWorkspace?: string;
  private modelRequest = 0;
  modelRevision = 1;
  catalog?: AgentCatalog;

  onModelsChanged(listener: () => void) {
    this.modelListeners.add(listener);
    return { dispose: () => this.modelListeners.delete(listener) };
  }

  private catalogState: 'settled' | 'loading' | 'auth' = 'settled';
  get catalogNeedsCodexAuth() { return this.catalogState === 'auth'; }
  get catalogLoading() { return this.catalogState === 'loading'; }

  private workspaceCatalog?: AgentCatalog;
  private firstFocusCatalog?: {
    id: string;
    transport: RuntimeHttpTransport;
    catalog: AgentCatalog;
    expiresAt: number;
  };

  protected publishModels(catalog?: AgentCatalog, state: 'settled' | 'loading' | 'auth' = 'settled', source = catalog) {
    this.workspaceCatalog = source?.sessionId === null ? source : undefined;
    if (this.catalog === catalog && this.catalogState === state) return;
    this.catalogState = state;
    this.catalog = catalog;
    this.modelRevision++;
    for (const listener of this.modelListeners) listener();
  }

  private readonly catalogRequests = new WeakMap<RuntimeHttpTransport, Map<string, {
    model: string | undefined;
    result: Promise<AgentCatalog>;
  }>>();

  private requestCatalog(transport: RuntimeHttpTransport, ws: string, session?: string, model?: string) {
    let requests = this.catalogRequests.get(transport);
    if (!requests) {
      requests = new Map();
      this.catalogRequests.set(transport, requests);
    }
    const key = JSON.stringify([ws, session]);
    const pending = requests.get(key);
    if (pending && (!model || pending.model === model)) return pending.result;
    // Runtime uses the same non-blocking session lock for catalog reads and writes.
    const result: Promise<AgentCatalog> = (async () => {
      if (pending) await pending.result.catch(() => {});
      if (this.closed) throw new Error('工作区连接已关闭');
      return transport.agentCatalog(ws, session, model);
    })().finally(() => {
      if (requests.get(key)?.result === result) requests.delete(key);
    });
    requests.set(key, { model, result });
    return result;
  }

  async workspaceAuthState(ws: string) {
    const transport = await this.getTransport(ws);
    if (!transport || this.closed) return;
    const auth = await this.readAuthStatus(transport, ws);
    if (!this.closed) return auth.state;
  }

  async workspaceModels(ws: string): Promise<AgentCatalog | undefined> {
    const transport = await this.getTransport(ws);
    if (!transport || this.closed) return;
    const request = this.modelRequest;
    const catalog = await this.requestCatalog(transport, ws);
    if (this.closed) return;
    if (request !== this.modelRequest) return catalog;
    this.missingCatalog.delete(transport);
    if (ws === this.modelWorkspace && !this.modelSession) {
      this.publishModels(catalog);
    } else if (ws === this.modelWorkspace && !this.catalog) {
      // A workspace default cannot replace a session's confirmed selection.
      void this.focusModels(workspacePathForId(ws), this.modelSession);
    }
    return catalog;
  }

  watchModelWorkspace(path: string, id: string | undefined, reload: () => void) {
    const readyScope = () => {
      const ws = (id && this.sessionToWorkspace.get(id)) || workspaceIdFromPath(path);
      const current = this.workspaces.find(item => item.workspaceId === ws);
      return current?.status === 'ready'
        ? JSON.stringify([ws, current.createdAt, current.activeRuntimeId])
        : undefined;
    };
    let previous = readyScope();
    return this.onWorkspacesChanged(() => {
      const next = readyScope();
      if (next === previous) return;
      previous = next;
      if (next && !this.closed) reload();
    });
  }

  async focusModels(path: string, id?: string, signal?: AbortSignal) {
    const ws = id ? this.sessionToWorkspace?.get(id) : workspaceIdFromPath(path);
    if (!ws || this.closed || signal?.aborted || !this.modelListeners) return;
    const request = ++this.modelRequest;
    const confirmed = this.firstFocusCatalog;
    this.firstFocusCatalog = undefined;
    // The first send moves focus from the workspace picker to its new task.
    // Publishing an empty list here makes the composer reject the model it just used.
    const openingNewTask = id && !this.modelSession && this.localSessions.has(id) &&
      this.catalog?.sessionId === null && this.catalog.workspaceId === ws;
    if (ws !== this.modelWorkspace || (id !== this.modelSession && !openingNewTask)) {
      this.publishModels(undefined, id ? 'loading' : 'settled');
    }
    this.modelWorkspace = ws;
    this.modelSession = id;
    try {
      const remote = id ? this.resolveRemoteSessionId(id) : undefined;
      const transport = await this.getTransport(ws);
      if (request !== this.modelRequest || signal?.aborted || this.closed) return;
      if (!transport) return 'unavailable' as const;
      // The model POST already returned a validated session catalog before the
      // pane mounted. Consume it only for the immediate switch into that task.
      if (confirmed && confirmed.id === id && confirmed.transport === transport &&
          confirmed.catalog.workspaceId === ws && confirmed.catalog.sessionId === remote &&
          confirmed.expiresAt > Date.now()) {
        this.publishModels(confirmed.catalog);
        return;
      }
      // Read only. Opening a conversation must never initiate or change a login.
      const initialAuth = id && this.isExternalCodexWorkspace(ws) && !this.negotiatedTransports.has(transport)
        ? this.readAuthStatus(transport, ws).catch(() => undefined) : undefined;
      const session = remote?.startsWith('draft_') ? undefined : remote;
      const missing = this.missingCatalog.get(transport);
      if (missing && missing.session === session && Date.now() < missing.retryAt) return;
      const current = () => request === this.modelRequest && !this.closed && !signal?.aborted;
      const delays = [300, 1200, 3000, 6000];
      let catalog: AgentCatalog;
      for (let attempt = 0; ; attempt++) {
        if (!current()) return;
        try {
          catalog = await this.requestCatalog(transport, ws, session);
          break;
        } catch (error) {
          if (!current()) return;
          if (error instanceof Error && 'status' in error && error.status === 409 &&
              this.isExternalCodexWorkspace(ws)) {
            const initial = attempt === 0 ? await initialAuth : undefined;
            if (!current()) return;
            const auth = initial && (initial.state === 'idle' || initial.state === 'failed')
              ? initial : await this.readAuthStatus(transport, ws);
            if (!current()) return;
            if (auth.state === 'idle' || auth.state === 'failed') {
              this.negotiatedTransports.delete(transport);
              this.publishModels(undefined, 'auth');
              return;
            }
          }
          if (error instanceof Error && 'status' in error && error.status === 404) {
            this.missingCatalog.set(transport, { session, retryAt: Date.now() + 15000 });
          }
          if (!transientWorkspaceRead(error)) throw error;
          const delay = delays[attempt];
          if (delay === undefined) return 'unavailable' as const;
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
      if (!current()) return;
      this.missingCatalog.delete(transport);
      const pending = id && this.draftModels.get(id);
      this.publishModels(pending && catalog.models.includes(pending)
        ? { ...catalog, sessionId: id!, currentModelId: pending } : catalog, 'settled', catalog);
    } catch {
      if (request === this.modelRequest && !signal?.aborted) this.publishModels();
    } finally {
      if (!this.closed && request === this.modelRequest && this.catalogLoading) this.publishModels();
    }
  }

  canSelectModel(path: string, model: string) {
    const catalog = this.catalog;
    return !!catalog && catalog.workspaceId === workspaceIdFromPath(path) &&
      catalog.models.includes(model) && (catalog.canSwitch || model === catalog.currentModelId);
  }

  async selectModel(id: string, model: string): Promise<boolean> {
    const ws = this.sessionToWorkspace?.get(id);
    if (!ws || !this.canSelectModel(workspacePathForId(ws), model) || !this.catalog) return false;
    const remote = this.resolveRemoteSessionId(id);
    this.firstFocusCatalog = undefined;
    const request = id === this.modelSession ? ++this.modelRequest : this.modelRequest;
    try {
      if (remote.startsWith('draft_')) {
        if (this.catalog.canSwitch) this.draftModels.set(id, model);
        if (id === this.modelSession) {
          this.publishModels({ ...this.catalog, sessionId: id, currentModelId: model }, 'settled', this.workspaceCatalog);
        }
        return true;
      }
      if (!this.catalog.canSwitch) {
        if (model !== this.catalog.currentModelId) return false;
        if (this.draftModels.has(id) && this.catalog.sessionId !== remote) return false;
        this.draftModels.delete(id);
        return true;
      }
      const transport = await this.getTransport(ws);
      if (!transport) return false;
      const updated = await this.requestCatalog(transport, ws, remote, model);
      this.draftModels.delete(id);
      if (request === this.modelRequest) {
        if (id === this.modelSession) this.publishModels(updated);
        else if (this.unsentSessions.has(id)) {
          this.firstFocusCatalog = { id, transport, catalog: updated, expiresAt: Date.now() + 2000 };
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  async getTransport(workspacePathOrId: string): Promise<RuntimeHttpTransport | null> {
    const wsId = workspaceIdFromPath(workspacePathOrId) ?? workspacePathOrId;
    if (!wsId) return null;
    const handle = await this.ensureHandle(wsId);
    return handle?.transport ?? null;
  }

  private async ensureHandle(workspaceId: string): Promise<WorkspaceHandle | null> {
    const ws = this.workspaces.find(w => w.workspaceId === workspaceId);
    if (!ws || ws.status !== 'ready') return null;

    let handle = this.handles.get(workspaceId);
    if (handle) {
      return handle;
    }

    let pendingRoute: Promise<WorkspaceConnection> | undefined;
    let activeRoute: WorkspaceConnection | undefined;
    const resolveConnection = async (id: string, expired?: WorkspaceConnection): Promise<WorkspaceConnection> => {
      if (expired === activeRoute) activeRoute = undefined;
      if (
        activeRoute &&
        Math.min(activeRoute.access.expiresAt, activeRoute.relay?.expiresAt ?? Infinity) >
          Date.now() + 5000
      ) {
        return activeRoute;
      }
      const assertActive = () => {
        if (this.closed || this.handles.get(id) !== active) throw new Error('工作区连接已关闭');
      };
      pendingRoute ??= retryTransient(async () => {
        assertActive();
        return this.control.workspaceConnection(id);
      }, 2, 400)
        .then(route => {
          assertActive();
          activeRoute = route;
          return route;
        })
        .catch(error => {
          if (isTransientRelayError(error)) {
            throw Object.assign(new Error('工作区暂时无法连接，请稍后重新连接', { cause: error }), { status: 503 });
          }
          throw error;
        })
        .finally(() => {
          pendingRoute = undefined;
        });
      return pendingRoute;
    };

    const transport = new RuntimeHttpTransport(
      resolveConnection,
      fetch,
      relayConnectionRequestPort,
    );
    const adapter = new WorkspaceHttpSessionAdapter(
      workspaceId,
      resolveConnection,
      this.control,
      pendingMessageStore(this.controlUrl, this.session, ws),
      longRelayFetch,
      relayConnectionRequestPort,
    );
    const controller = new WorkspaceEventController(
      workspaceId,
      transport,
      notificationsPort,
    );

    handle = {
      directoryStarts: new Map(),
      acceptRoute(route) {
        if (!pendingRoute) activeRoute = route;
      },
      workspace: ws,
      transport,
      adapter,
      controller,
      watchedSessions: new Set(),
      disposed: false,
      connected: false,
      connectPromise: null,
    };
    this.handles.set(workspaceId, handle);

    const active = handle;
    controller.onEvent(event => {
      if (this.closed || this.handles.get(workspaceId) !== active) return;
      const terminal = event.data.event === 'run_status_changed' &&
        ['completed', 'cancelled', 'failed'].includes(event.data.payload.current);
      if (terminal && (active.connected || (event.sessionId && active.watchedSessions.has(event.sessionId)))) {
        this.invalidateWorkspaceFiles(workspaceId);
      }
      if (event.sessionId && !active.watchedSessions.has(event.sessionId)) return;
      if (event.sessionId && event.data.event === 'run_created' &&
          controller.sessions.events.get(event.sessionId)?.length === 1) {
        const key = sessionIndexKey(this.controlUrl, this.session, active.workspace);
        const starts = readSessionStarts(key);
        starts.set(event.sessionId, { sequence: event.sequence, runId: event.data.payload.runId, at: Date.now() });
        saveSessionStarts(key, starts);
      } else if (terminal && event.sessionId) {
        const key = sessionIndexKey(this.controlUrl, this.session, active.workspace);
        const starts = readSessionStarts(key);
        const start = starts.get(event.sessionId);
        if (start && event.sequence > (start.lastSequence ?? start.sequence)) {
          starts.set(event.sessionId, { ...start, lastSequence: event.sequence });
          saveSessionStarts(key, starts);
        }
      }
      this.forwardWorkspaceEvent(workspaceId, event);
    });
    return handle;
  }

  private async startRemoteSession(handle: WorkspaceHandle, wsId: string, signal?: AbortSignal, title?: string, projectId?: string, cwd?: string) {
    signal?.throwIfAborted();
    const auth = this.isExternalCodexWorkspace(wsId)
      ? this.ensurePreferredCodexAuthMethod(wsId).catch(() => {})
      : undefined;
    const previous = this.cachedRemoteSessions.get(wsId)?.[0];
    let sequence = 0;
    let revision: Promise<number> | undefined;
    if (previous && !handle.connected && !handle.connectPromise) {
      // A new run cannot precede this workspace's directory snapshot. Any newer
      // events will be caught up when subscribing, even if the latest task is empty.
      for (const range of handle.directoryStarts.values()) {
        sequence = Math.max(sequence, range.lastSequence ?? 0);
      }
      if (!sequence) revision = handle.adapter.sessionSequence(previous.sessionId, signal).catch(() => 0);
    }
    const id = await handle.adapter.startSession(wsId, signal, title, projectId && cwd
      ? { id: projectId, directory: relativePathFromVirtual(cwd, workspacePathForId(wsId)) } : undefined);
    // Creating an empty session cannot emit this task's first run. Resolve the
    // previous task's cursor in parallel, before allowing the prompt to submit.
    if (revision) sequence = await revision;
    if (sequence > 0) void this.connectEvents(handle, sequence).catch(() => {});
    await auth;
    return id;
  }

  private connectEvents(handle: WorkspaceHandle, afterSequence = 0, expectHistory = false): Promise<void> {
    if (handle.connected) return Promise.resolve();
    handle.connectPromise ??= handle.controller.connect(afterSequence, expectHistory).then(() => {
      handle.connected = true;
    }).finally(() => {
      handle.connectPromise = null;
    });
    return handle.connectPromise;
  }

  attachmentScope(sessionId: string, path: string): string | null {
    const id = this.sessionToWorkspace.get(sessionId);
    if (this.closed || !id || this.sessionPath(id, sessionId) !== path) return null;
    const ws = this.workspaces.find(w => w.workspaceId === id);
    if (ws?.status !== 'ready' || !ws.activeRuntimeId) return null;
    return JSON.stringify([id, ws.createdAt, ws.activeRuntimeId, sessionId]);
  }

  sessionProject(sessionId: string, path: string) {
    const ws = this.sessionToWorkspace.get(sessionId);
    if (!ws || this.sessionPath(ws, sessionId) !== path) return;
    const remote = this.resolveRemoteSessionId(sessionId);
    const task = this.cachedRemoteSessions.get(ws)?.find(row => row.sessionId === remote)
      ?? this.localSessions.get(sessionId);
    if (!task?.projectId) return;
    return this.workspaceProjects().find(p => !p.deleted && p.workspaceId === ws && p.id === task.projectId);
  }

  reactionKey(sessionId: string, entityId: string): string | undefined {
    const id = this.sessionToWorkspace.get(sessionId);
    const workspace = this.workspaces.find(w => w.workspaceId === id);
    if (this.closed || !workspace) return;
    return 'praxis:reaction:' + JSON.stringify([
      this.controlUrl, this.session.tenantId, this.session.user.user_id, id, workspace.createdAt,
      this.resolveRemoteSessionId(sessionId), entityId,
    ]);
  }

  resolveRemoteSessionId(sessionId: string): string {
    return this.localToRemoteSession.get(sessionId) ?? sessionId;
  }

  private resolveUiSessionId(workspaceId: string, remoteSessionId: string): string {
    // The runtime allocates session numbers independently in each workspace.
    const key = JSON.stringify([workspaceId, remoteSessionId]);
    const id = this.remoteToLocalSession.get(key) ?? key;
    this.localToRemoteSession.set(id, remoteSessionId);
    this.sessionToWorkspace.set(id, workspaceId);
    return id;
  }

  private forwardWorkspaceEvent(
    workspaceId: string,
    event: WorkspaceEvent,
    replaying = false,
    replayedUserText?: Map<string, string>,
    outcome?: HistoricalOutcome,
  ): void {
    const rawSessionId = event.sessionId;
    const sessionId = rawSessionId ? this.resolveUiSessionId(workspaceId, rawSessionId) : null;

    if (!replaying && sessionId && (event.data.event === 'agent_session_update' ||
        event.data.event === 'run_status_changed')) {
      const waiting = this.pendingPrompts.get(sessionId);
      if (waiting && waiting.runId === event.data.payload.runId) waiting.lastActivity = performance.now();
    }

    if (event.data.event === 'agent_session_update' && sessionId) {
      const body = asRecord(event.data.payload.update.body);
      if (!body) return;
      const rawUpdate = asRecord(body.update) ?? body;

      if (typeof rawUpdate.sessionUpdate === 'string') {
        const update: SessionUpdate = {
          ...rawUpdate,
          sessionUpdate: rawUpdate.sessionUpdate,
          _meta: {
            ...(asRecord(rawUpdate._meta) ?? {}),
            goose: { created: event.occurredAt },
          },
        } as SessionUpdate;
        this.emit({
          type: 'session.update',
          payload: { sessionId, update, outcome, runId: event.data.payload.runId },
        });
        return;
      }

      // Translate Praxis Goose Message payload (application/vnd.praxis.goose.message+json)
      const role = typeof body.role === 'string' ? body.role : null;
      const contentBlocks = Array.isArray(body.content) ? body.content : null;
      if (role && contentBlocks) {
        const baseId = typeof body.id === 'string' ? body.id : `ev:${event.eventId}`;
        const created = role === 'user' && outcome ? event.occurredAt :
          typeof body.created === 'number' && Number.isFinite(body.created)
            ? (body.created < 1e12 ? body.created * 1000 : body.created)
            : event.occurredAt;
        const meta = { goose: { created } };

        for (let idx = 0; idx < contentBlocks.length; idx += 1) {
          const block = asRecord(contentBlocks[idx]);
          if (!block) continue;
          const blockType = typeof block.type === 'string' ? block.type : '';

          if (blockType === 'text' && typeof block.text === 'string' && block.text) {
            const messageId = `${baseId}:${idx}`;
            // A steer can be recorded at admission and again at agent handoff.
            if (role === 'user' && replayedUserText && typeof body.id === 'string' && body.id) {
              if (replayedUserText.get(messageId) === block.text) continue;
              replayedUserText.set(messageId, block.text);
            }
            this.emit({
              type: 'session.update',
              payload: {
                sessionId,
                runId: event.data.payload.runId,
                outcome,
                update: {
                  sessionUpdate: role === 'user' ? 'user_message_chunk' : 'agent_message_chunk',
                  content: { type: 'text', text: block.text },
                  messageId: role === 'user' ? baseId : messageId,
                  _meta: meta,
                },
              },
            });
          } else if (blockType === 'thinking' || blockType === 'redactedThinking') {
            const thinkingText =
              typeof block.thinking === 'string'
                ? block.thinking
                : typeof block.text === 'string'
                  ? block.text
                  : '';
            if (thinkingText) {
              this.emit({
                type: 'session.update',
                payload: {
                  sessionId,
                  update: {
                    sessionUpdate: 'agent_thought_chunk',
                    content: { type: 'text', text: thinkingText },
                    messageId: `${baseId}:thinking:${idx}`,
                    _meta: meta,
                  },
                },
              });
            }
          } else if (blockType === 'toolRequest') {
            const toolCallId = typeof block.id === 'string' ? block.id : `${baseId}:tool:${idx}`;
            const toolCall = asRecord(block.toolCall);
            const value = asRecord(toolCall?.value) ?? toolCall;
            const kind = asRecord(block._meta)?.['goose.acp.kind'];
            const toolName = value?.name === 'external_tool'
              ? toolLabels.get(typeof kind === 'string' ? kind : 'other') ?? '外部工具'
              : typeof value?.name === 'string' ? value.name : '工具';
            this.emit({
              type: 'session.update',
              payload: {
                sessionId,
                update: {
                  sessionUpdate: 'tool_call',
                  toolCallId,
                  name: toolName,
                  title: toolName,
                  status: 'in_progress',
                  rawInput: value?.arguments,
                  _meta: meta,
                },
              },
            });
          } else if (blockType === 'toolResponse') {
            const toolCallId = typeof block.id === 'string' ? block.id : `${baseId}:tool:${idx}`;
            const toolResult = asRecord(block.toolResult);
            const result = asRecord(toolResult?.value);
            const failed = toolResult?.status === 'error' || result?.isError === true;
            // Praxis returns only the outcome for redacted external tools.
            const summary = result?.resultType === 'complete' && Array.isArray(result.content) &&
              result.content.length === 0 && typeof result.isError === 'boolean'
              ? (failed ? '操作失败。工作区只返回执行状态，未保留工具的错误输出。' : '操作完成。工作区只返回执行状态，未保留工具的原始输出。')
              : undefined;
            this.emit({
              type: 'session.update',
              payload: {
                sessionId,
                update: {
                  sessionUpdate: 'tool_call_update',
                  toolCallId,
                  status: failed ? 'failed' : 'completed',
                  rawOutput: summary ?? toolResult?.value ?? toolResult?.error ?? toolResult,
                  _meta: meta,
                },
              },
            });
          }
        }
      }
      return;
    }

    if (event.data.event === 'run_created' && sessionId) {
      const run = event.data.payload;
      const waiter = !replaying && this.pendingPrompts.get(sessionId);
      if (waiter && waiter.runId === run.runId) waiter.startedAt = event.occurredAt;
      if (run.status === 'queued' || run.status === 'running' || run.status === 'awaiting_input') {
        this.sessionActiveRuns.set(sessionId, { runId: run.runId, status: run.status });
      } else {
        this.sessionActiveRuns.delete(sessionId);
      }
      return;
    }

    if (event.data.event === 'run_status_changed' && sessionId) {
      const { runId, current, error } = event.data.payload;
      if (current === 'queued' || current === 'running' || current === 'awaiting_input') {
        this.sessionActiveRuns.set(sessionId, { runId, status: current });
      } else if (this.sessionActiveRuns.get(sessionId)?.runId === runId) {
        this.sessionActiveRuns.delete(sessionId);
      }
      if (!replaying) {
        if (current === 'completed' || current === 'failed' || current === 'cancelled') {
          for (const [key, entry] of this.pendingApprovals) {
            if (entry.workspaceId === workspaceId && entry.runId === runId) this.closeApproval(key);
          }
        }
        const waiter = this.pendingPrompts.get(sessionId);
        if (waiter?.runId === runId && (current === 'completed' || current === 'cancelled' || current === 'failed')) {
          this.pendingPrompts.delete(sessionId);
          window.clearTimeout(waiter.timer);
          const timing = waiter.startedAt !== undefined && event.occurredAt >= waiter.startedAt
            ? { startedAt: waiter.startedAt, endedAt: event.occurredAt } : undefined;
          if (current === 'failed') {
            waiter.reject(new PromptFailure(error?.message || '运行执行失败', timing));
          } else {
            waiter.resolve({ stopReason: current === 'completed' ? 'end_turn' : 'cancelled', timing });
          }
        }
      } else if (current === 'failed' && error?.message) {
        this.emit({
          type: 'session.update',
          payload: {
            sessionId,
            update: {
              sessionUpdate: 'agent_message_chunk',
              content: { type: 'text', text: `\n[运行错误] ${error.message}\n` },
              messageId: `run-error:${event.data.payload.runId}`,
              _meta: { goose: { created: event.occurredAt } },
            },
          },
        });
      }
      return;
    }

    if (event.data.event === 'approval_resolved' && !replaying) {
      this.closeApproval(JSON.stringify([workspaceId, event.data.payload.approvalId]));
      return;
    }
    if (event.data.event === 'approval_requested' && !replaying) {
      const approval = pendingToolRequest(event.data.payload);
      if (!approval || approval.workspaceId !== workspaceId ||
          (rawSessionId && rawSessionId !== approval.sessionId)) return;
      const targetSessionId = sessionId ?? this.resolveUiSessionId(workspaceId, approval.sessionId);
      const active = this.pendingPrompts.get(targetSessionId) ??
        this.handles.get(workspaceId)?.controller.runs.activeForSession(approval.sessionId);
      if (active?.runId !== approval.runId) return;
      const requestId = JSON.stringify([workspaceId, approval.approvalId]);
      if (this.pendingApprovals.has(requestId)) return;
      const timer = window.setTimeout(() => this.closeApproval(requestId), approval.expiresAt - Date.now());
      this.pendingApprovals.set(requestId, { workspaceId, runId: approval.runId, sessionId: targetSessionId, timer });
      // The event contains digests only. A user relay cannot issue a trusted decision.
      this.emit({
        type: 'permission.request',
        payload: {
          requestId,
          request: {
            sessionId: targetSessionId,
            toolCall: {
              toolCallId: approval.approvalId,
              name: '等待工具审批',
              title: '当前客户端无法批准此操作。可以等待审批结果或停止本轮任务。',
            },
            options: [{ optionId: 'stop-run', name: '停止本轮任务', kind: 'stop_run' }],
          },
        },
      });
    }
  }

  private readonly sessionReads = new Map<string, Promise<void>>();
  private readonly sessionRetries = new Map<string, number>();

  private readonly projects = new Map<string, WorkspaceProject[]>();

  workspaceProjects() {
    return this.workspaces.flatMap(ws => ws.status !== 'ready' ? [] :
      (this.projects.get(ws.workspaceId) ?? []).map(row => ({
        ...row, workspaceId: ws.workspaceId,
        roots: row.roots.map(path => workspacePathForId(ws.workspaceId) + '/' + path),
      })));
  }

  async changeProject(wsId: string, change: object) {
    const handle = await this.ensureHandle(wsId);
    if (!handle) throw new Error('工作区尚未就绪');
    const result = await handle.adapter.changeProject(change);
    if (this.closed || this.handles.get(wsId) !== handle) throw new Error('工作区已变更');
    this.projects.set(wsId, parseProjects(result.projects));
    this.notifySessionsChanged();
    return result.id;
  }

  async moveProjectTask(wsId: string, taskId: string, id: string, addMissingRoot: boolean) {
    if (this.sessionToWorkspace.get(taskId) !== wsId) throw new Error('不能跨工作区移动任务');
    const session = this.resolveRemoteSessionId(taskId);
    await this.changeProject(wsId, { action: 'move', id, session, addMissingRoot });
    const remote = this.cachedRemoteSessions.get(wsId)?.find(row => row.sessionId === session);
    if (remote) remote.projectId = id;
    const local = this.localSessions.get(taskId);
    if (local) local.projectId = id;
    this.notifySessionsChanged();
  }

  private sessionPath(id: string, sessionId: string) {
    return this.localSessions.get(sessionId)?.cwd ??
      this.cachedRemoteSessions?.get(id)?.find(row => row.sessionId === this.resolveRemoteSessionId(sessionId))?.cwd ??
      workspacePathForId(id);
  }

  private async readDirectory(runtimeId: string, ids: string[]) {
    const handles = await Promise.all(ids.map(id => this.ensureHandle(id)));
    const active = () => !this.closed && handles.every((handle, i) =>
      handle && this.handles.get(ids[i]!) === handle && handle.workspace.activeRuntimeId === runtimeId);
    if (!active()) throw new Error('工作区已变更');
    const grant = await this.control.sessionDirectory(ids);
    const routes = directoryRoutes(grant, runtimeId, ids);
    if (!active()) throw new Error('工作区已变更');
    handles.forEach((handle, index) => handle!.acceptRoute(routes[index]!));
    if (grant.connection.relay) {
      const before = new Map(ids.map(id => [id, this.projects.get(id)]));
      return readSessionDirectory(grant, relayConnectionRequestPort, this.lifetime, (id, rows) => {
        if (active() && before.get(id) === this.projects.get(id)) this.projects.set(id, rows);
      });
    }
    // Direct gateways accept only per-workspace paths and scoped credentials.
    return new Map(await Promise.all(handles.map(async (handle, i) =>
      [ids[i]!, await handle!.adapter.listSessions(ids[i]!)] as const)));
  }

  private directoryNotificationQueued = false;

  // A shared directory response resumes one refresh per workspace in the same
  // microtask checkpoint. Publish after those caches have all been updated.
  private notifyDirectoryChanged(): void {
    if (this.directoryNotificationQueued) return;
    this.directoryNotificationQueued = true;
    queueMicrotask(() => {
      this.directoryNotificationQueued = false;
      if (!this.closed) this.notifySessionsChanged();
    });
  }

  private async refreshSessionList(wsId: string, directory?: Promise<Map<string, readonly AgentSessionSummary[]>>): Promise<void> {
    const handle = await this.ensureHandle(wsId);
    if (!handle) return;
    try {
      const list = directory ? (await directory).get(wsId) : await handle.adapter.listSessions(wsId);
      if (!list) throw new Error('工作区任务列表缺失');
      if (this.closed || this.handles.get(wsId) !== handle) return;
      const cwd = workspacePathForId(wsId);
      const mapped = list.map(item => {
        return {
          sessionId: item.sessionId,
          projectId: item.projectId,
          cwd: item.directory ? cwd + '/' + item.directory : cwd,
          title: item.title ?? null,
          updatedAt: item.updatedAt ?? null,
        };
      });
      const key = sessionIndexKey(this.controlUrl, this.session, handle.workspace);
      // Only root tasks can be restored without persisting private directory names.
      saveSessionIndex(key, mapped.filter(row => row.cwd === cwd && !row.projectId));
      if (directory) {
        handle.directoryStarts.clear();
        for (const { sessionId, history } of list) {
          if (history) handle.directoryStarts.set(sessionId, { ...history, at: Date.now() });
        }
      }
      this.cachedRemoteSessions.set(wsId, mapped);
      this.remoteSessionsFetchedAt.set(wsId, Date.now());
      this.notifyDirectoryChanged();
    } catch (error) {
      if (this.closed || this.handles.get(wsId) !== handle) return;
      this.remoteSessionsFetchedAt.delete(wsId);
      const status = error instanceof Error && 'status' in error ? error.status : undefined;
      if (error instanceof RelayAuthorizationError || status === 401 || status === 403 || status === 404 || status === 410) {
        const key = sessionIndexKey(this.controlUrl, this.session, handle.workspace);
        saveSessionIndex(key, []);
        handle.directoryStarts.clear();
        saveSessionStarts(key, new Map());
        this.projects.delete(wsId);
        if (this.cachedRemoteSessions.delete(wsId)) this.notifyDirectoryChanged();
      }
      const shared = directory && [...this.sessionRetries].find(([id]) =>
        this.handles.get(id)?.workspace.activeRuntimeId === handle.workspace.activeRuntimeId);
      const timer = shared?.[1] ?? window.setTimeout(() => {
        for (const [id, pending] of this.sessionRetries) {
          if (pending === timer) this.sessionRetries.delete(id);
        }
        if (!this.closed) void this.listSessions();
      }, 5000);
      this.sessionRetries.set(wsId, timer);
    }
  }

  async listSidebarSessions() {
    const snapshot = this.listSessions();
    const pending = [...this.sessionReads.values()];
    const page = await snapshot;
    if (!pending.length || page.sessions.length || this.workspaceProjects().length) return page;
    // An empty cold cache is not a completed directory. Other runtimes publish independently.
    await Promise.race(pending);
    this.lifetime.throwIfAborted();
    return this.listSessions();
  }

  async listSessions(_cursor?: string): Promise<{
    sessions: Array<{
      sessionId: string;
      cwd: string;
      projectId?: string;
      title?: string | null;
      updatedAt?: string | null;
    }>;
    nextCursor?: string | null;
  }> {
    const readyWorkspaces = this.workspaces.filter(w => w.status === 'ready');
    const results: Array<{
      sessionId: string;
      cwd: string;
      projectId?: string;
      title?: string | null;
      updatedAt?: string | null;
    }> = [];

    const groups = new Map<string, string[]>();
    for (const ws of readyWorkspaces) {
      const wsId = ws.workspaceId;
      if (Date.now() - (this.remoteSessionsFetchedAt.get(wsId) ?? 0) > 30_000 &&
          !this.sessionReads.has(wsId) && !this.sessionRetries.has(wsId)) {
        if (!this.cachedRemoteSessions.has(wsId)) {
          const rows = readSessionIndex(sessionIndexKey(this.controlUrl, this.session, ws));
          this.cachedRemoteSessions.set(wsId, rows.map(row => ({ ...row, cwd: workspacePathForId(wsId) })));
        }
        const runtimeId = ws.activeRuntimeId ?? '';
        const ids = groups.get(runtimeId) ?? [];
        ids.push(wsId);
        groups.set(runtimeId, ids);
      }
    }
    for (const [runtimeId, ids] of groups) {
      const directory = runtimeId
        ? retryTransient(() => this.readDirectory(runtimeId, ids), 3, 300)
        : undefined;
      for (const wsId of ids) {
        const flight = this.refreshSessionList(wsId, directory).finally(() => {
          if (this.sessionReads.get(wsId) === flight) this.sessionReads.delete(wsId);
        });
        this.sessionReads.set(wsId, flight);
      }
    }
    for (const ws of readyWorkspaces) {
      const cached = this.cachedRemoteSessions.get(ws.workspaceId) ?? [];
      for (const item of cached) {
        const sessionId = this.resolveUiSessionId(ws.workspaceId, item.sessionId);
        if (this.hiddenSessionIds.has(sessionId)) continue;
        const local = this.localSessions.get(sessionId);
        if (local?.draft || sessionId.startsWith('draft_')) continue;
        results.push({
          sessionId,
          cwd: item.cwd,
          projectId: item.projectId,
          title: item.title ? displayTaskTitle(item.title) : local?.title || null,
          updatedAt: item.updatedAt || local?.updatedAt || null,
        });
      }
    }

    const seen = new Set(results.map(item => item.sessionId));
    for (const local of this.localSessions.values()) {
      if (local.draft || this.hiddenSessionIds.has(local.sessionId) || seen.has(local.sessionId)) {
        continue;
      }
      results.push({
        sessionId: local.sessionId,
        cwd: local.cwd,
        projectId: local.projectId,
        title: local.title,
        updatedAt: local.updatedAt,
      });
    }

    return { sessions: results, nextCursor: null };
  }

  async createSession(
    cwd: string,
    _additionalDirectories: string[] = [],
    options: { draft?: boolean; title?: string } = {},
  ): Promise<{ sessionId: string; configOptions?: SessionConfigOption[] }> {
    const wsId = workspaceIdFromPath(cwd);
    if (!wsId) throw new Error('请选择有效的工作区根目录');
    const project = workspacePathForId(wsId) === cwd ? undefined : this.workspaceProjects().find(p =>
      !p.deleted && p.workspaceId === wsId && p.roots[0] === cwd);
    if (!project && workspacePathForId(wsId) !== cwd) throw new Error('请选择有效的工作区根目录');
    const normalizedCwd = cwd;

    // Draft prewarm sessions live purely in memory (0ms, zero network/codex-acp overhead)
    // and materialize lazily into a real Praxis Runtime session only when the user sends a prompt.
    if (options.draft) {
      const draftId = `draft_${crypto.randomUUID()}`;
      this.sessionToWorkspace.set(draftId, wsId);
      this.localSessions.set(draftId, {
        sessionId: draftId,
        cwd: normalizedCwd, projectId: project?.id,
        title: null,
        updatedAt: new Date().toISOString(),
        draft: true,
      });
      return { sessionId: draftId, configOptions: [] };
    }

    const handle = await this.ensureHandle(wsId);
    if (!handle) throw new Error(`Workspace ${wsId} 尚未就绪`);
    const remoteId = await this.startRemoteSession(handle, wsId, undefined, options.title, project?.id, cwd);
    const sessionId = this.resolveUiSessionId(wsId, remoteId);
    this.unsentSessions.add(sessionId);
    this.hiddenSessionIds.delete(sessionId);
    this.localSessions.set(sessionId, {
      sessionId,
      cwd: normalizedCwd, projectId: project?.id,
      title: options.title ?? null,
      updatedAt: new Date().toISOString(),
      draft: false,
    });
    this.notifySessionsChanged();
    return { sessionId, configOptions: [] };
  }

  async workspaceUsage(wsId: string, full: boolean) {
    if (this.closed) throw new Error('工作区连接已关闭');
    const handle = full ? await this.ensureHandle(wsId) : this.handles.get(wsId);
    if (!handle) {
      if (full) throw new Error('工作区尚未就绪');
      return { rows: [], complete: false };
    }
    if (full) {
      if (handle.connected) await handle.controller.catchUp();
      else await this.connectEvents(handle);
      await handle.controller.restoreHistory();
    }
    if (this.closed || handle.disposed || this.handles.get(wsId) !== handle) throw new Error('工作区连接已关闭');
    return {
      rows: collectUsage(handle.controller.sessions.events),
      complete: handle.connected && handle.controller.historyAfter === 0,
    };
  }

  async githubPublication(sessionId: string, workspacePath: string, runId: string, input: PublicationInput) {
    const id = this.sessionToWorkspace.get(sessionId);
    if (this.closed || !id || this.sessionPath(id, sessionId) !== workspacePath) throw new Error('会话与当前工作区不匹配');
    return this.control.githubPublication(id, this.resolveRemoteSessionId(sessionId), runId, input);
  }

  async watchSessionTimings(sessionId: string, workspacePath: string, refresh: boolean,
    publish: (rows: RunTiming[]) => void, signal: AbortSignal) {
    const wsId = this.sessionToWorkspace.get(sessionId);
    if (!wsId || this.sessionPath(wsId, sessionId) !== workspacePath) throw new Error('会话与当前工作区不匹配');
    const remoteSessionId = this.resolveRemoteSessionId(sessionId);
    if (remoteSessionId.startsWith('draft_')) return publish([]);
    const handle = await this.ensureHandle(wsId);
    if (!handle) throw new Error('工作区尚未就绪');
    if (!handle.watchedSessions.has(remoteSessionId)) await this.prepareHistory(wsId, remoteSessionId, handle);
    if (refresh) await handle.controller.catchUp();
    if (this.closed || this.handles.get(wsId) !== handle) throw new Error('工作区连接已关闭');
    if (signal.aborted) return;
    const timings = createRunTimings(remoteSessionId);
    for (const event of handle.controller.sessions.events.get(remoteSessionId) ?? []) timings.append(event);
    let timer: number | undefined;
    const flush = () => {
      window.clearTimeout(timer);
      timer = undefined;
      if (!signal.aborted && !this.closed && !handle.disposed) publish(timings.snapshot());
    };
    const unsubscribe = handle.controller.onEvent(event => {
      if (!timings.append(event)) return;
      if (event.data.event === 'agent_session_update') timer ??= window.setTimeout(flush, 250);
      else flush();
    });
    signal.addEventListener('abort', () => {
      window.clearTimeout(timer);
      unsubscribe();
    }, { once: true });
    flush();
  }

  private async prepareHistory(wsId: string, remoteSessionId: string, handle: WorkspaceHandle) {
    const key = sessionIndexKey(this.controlUrl, this.session, handle.workspace);
    const starts = readSessionStarts(key);
    if (!starts.has(remoteSessionId) && !handle.directoryStarts?.has(remoteSessionId)) {
      await this.sessionReads?.get(wsId);
      if (this.closed || this.handles.get(wsId) !== handle) throw new Error('工作区连接已关闭');
    }
    let directoryEnd = 0;
    for (const [id, range] of handle.directoryStarts ?? []) {
      directoryEnd = Math.max(directoryEnd, range.lastSequence ?? 0);
      const cached = starts.get(id);
      if (!cached || cached.runId !== range.runId || (cached.lastSequence ?? 0) < (range.lastSequence ?? 0)) {
        starts.set(id, range);
      }
    }
    const hint = starts.get(remoteSessionId);
    const after = hint ? hint.sequence - 1 : 0;
    const newest = Math.max(after, ...Array.from(starts.values(), start => start.sequence - 1));
    // On the newest conversation, leave the last known page for live catch-up.
    // Earlier full pages can then use the bounded parallel history reader.
    const knownLength = (hint?.lastSequence ?? after) - after;
    const range = handle.directoryStarts?.get(remoteSessionId);
    // Entries from the same SQL snapshot include every event through directoryEnd.
    // Local storage alone cannot establish that a session has no later events.
    const verifiedEnd = range && range.sequence === hint?.sequence && range.runId === hint.runId
      ? range.lastSequence : undefined;
    // Combine nearby tails into one request unless unrelated events dominate
    // a short conversation. In that case the live and history reads can overlap.
    const page = 500;
    const lastPage = (end: number) => after + Math.floor((end - after - 1) / page) * page;
    const isolated = verifiedEnd !== undefined && verifiedEnd < directoryEnd - 1 &&
      (lastPage(verifiedEnd) + page < directoryEnd ||
        directoryEnd - verifiedEnd > Math.max(64, verifiedEnd - after));
    const liveAfter = isolated ? directoryEnd - 1
      : verifiedEnd !== undefined ? lastPage(directoryEnd)
      : newest === after && knownLength > 1000 ? lastPage(after + knownLength)
      : newest - after > page ? newest : after;
    const coldHistory = hint && !handle.connected && !handle.connectPromise && liveAfter > after;
    const connect = this.connectEvents(handle, liveAfter, Boolean(hint));
    const controller = handle.controller;
    const revision = () => handle.adapter.sessionSequence(remoteSessionId).catch(() => 0);
    const coversGap = (end: number) => (hint?.lastSequence ?? 0) >= end;
    const directoryRevision = (end: number) => verifiedEnd && end <= directoryEnd && verifiedEnd < end
      ? verifiedEnd : undefined;
    const parallelRead = coldHistory && controller.historyAfter === liveAfter && verifiedEnd;
    const parallelEnd = parallelRead && isolated ? directoryRevision(liveAfter) : undefined;
    if (parallelRead && verifiedEnd >= liveAfter) {
      await Promise.all([connect, controller.restoreHistory(after, connect)]);
    } else if (parallelEnd) {
      await Promise.all([connect, controller.restoreSessionHistory(remoteSessionId, after,
        parallelEnd, connect)]);
    } else {
      const pendingRevision = coldHistory && !coversGap(liveAfter) && !directoryRevision(liveAfter)
        ? revision() : undefined;
      await connect;
      if (hint && coversGap(controller.historyAfter)) {
        await controller.restoreHistory(after);
      } else if (hint) {
        await controller.restoreSessionHistory(remoteSessionId, after,
          directoryRevision(controller.historyAfter) ?? (() => pendingRevision ?? revision()));
      } else {
        await controller.restoreHistory();
      }
    }
    const events = controller.sessions.events.get(remoteSessionId);
    const first = events?.[0];
    if (hint && (first?.sequence !== hint.sequence || first.data.event !== 'run_created' ||
        first.data.payload.runId !== hint.runId)) {
      await controller.restoreHistory();
    }
    if (this.closed || this.handles.get(wsId) !== handle) throw new Error('工作区连接已关闭');
    // Only a complete replay proves which run came first for every session.
    if (controller.historyAfter !== 0 && hint && events?.length) {
      const lastSequence = events[events.length - 1]!.sequence;
      if (hint.lastSequence !== lastSequence) {
        const current = readSessionStarts(key);
        if (current.get(remoteSessionId)?.runId === hint.runId) {
          current.set(remoteSessionId, { ...hint, lastSequence });
          saveSessionStarts(key, current);
        }
      }
    } else if (controller.historyAfter === 0) {
      const starts: ReturnType<typeof readSessionStarts> = new Map();
      for (const [id, events] of controller.sessions.events) {
        const start = events[0];
        if (start?.data.event === 'run_created') {
          starts.set(id, { sequence: start.sequence, runId: start.data.payload.runId, at: Date.now(), lastSequence: events[events.length - 1]!.sequence });
        }
      }
      saveSessionStarts(key, starts);
    }
  }

  async loadSession(sessionId: string, _cwd: string, beforeReplay?: (activeRunId?: string) => void): Promise<LoadSessionResponse> {
    if (sessionId.startsWith('draft_') && !this.localToRemoteSession.has(sessionId)) {
      return { configOptions: [] };
    }
    const remoteSessionId = this.resolveRemoteSessionId(sessionId);
    const wsId = this.sessionToWorkspace.get(sessionId);
    if (!wsId) throw new Error("无法定位会话工作区");
    const handle = await this.ensureHandle(wsId);
    if (!handle) throw new Error("工作区尚未就绪");

    await this.prepareHistory(wsId, remoteSessionId, handle);
    handle.watchedSessions.add(remoteSessionId);
    const historical = handle.controller.sessions.events.get(remoteSessionId) ?? [];
    const replayedUserText = new Map<string, string>();
    const admissions = new Map<string, number>();
    const outcomes = new Map<string, HistoricalOutcome>();
    for (const { data, occurredAt } of historical) {
      if (data.event === 'run_created') admissions.set(data.payload.runId, occurredAt);
      if (data.event !== 'run_status_changed') continue;
      const { runId, current } = data.payload;
      if (current === 'completed' || current === 'cancelled' || current === 'failed') {
        outcomes.set(runId, { status: current, startedAt: admissions.get(runId), endedAt: occurredAt });
        admissions.delete(runId);
      }
    }
    const active = handle.controller.runs.activeForSession(remoteSessionId);
    const resumed = active && !this.pendingPrompts.has(sessionId) ? active : undefined;
    const startedAt = resumed && (admissions.get(resumed.runId) ?? resumed.startedAt);
    beforeReplay?.(resumed?.runId);
    for (const ev of replayHistory(historical)) {
      const outcome = ev.data.event === 'agent_session_update' ? outcomes.get(ev.data.payload.runId) : undefined;
      const pendingApproval = ev.data.event === 'approval_requested' && resumed &&
        pendingToolRequest(ev.data.payload)?.runId === resumed.runId &&
        handle.controller.approvals.pending.get(ev.data.payload.approvalId)?.version === ev.data.payload.version;
      this.forwardWorkspaceEvent(wsId, ev, !pendingApproval, replayedUserText, outcome);
    }
    if (resumed) {
      const completion = this.waitForRun(handle, wsId, sessionId, remoteSessionId, resumed.runId);
      return { configOptions: [], activeRun: { runId: resumed.runId, startedAt: startedAt ?? Date.now(), completion } };
    }
    return { configOptions: [] };
  }

  private isExternalCodexWorkspace(workspaceId: string): boolean {
    const ws = this.workspaces.find(w => w.workspaceId === workspaceId);
    const provider = ws?.spec?.codingAgentProvider;
    return !provider || provider === 'codex-acp';
  }

  async prompt(sessionId: string, text: string | ConversationContentBlock[]): Promise<PromptCompletion> {
    const controller = new AbortController();
    this.promptControllers.set(sessionId, controller);
    try {
      return await this.sendPrompt(sessionId, text, controller.signal);
    } catch (error) {
      if (controller.signal.aborted && error === controller.signal.reason) return { stopReason: 'cancelled' };
      throw error;
    } finally {
      if (this.promptControllers.get(sessionId) === controller) this.promptControllers.delete(sessionId);
      if (this.modelSession === sessionId && !this.catalog) void this.focusModels('', sessionId);
    }
  }

  private async sendPrompt(sessionId: string, text: string | ConversationContentBlock[], signal: AbortSignal): Promise<PromptCompletion> {
    const wsId = this.sessionToWorkspace.get(sessionId);
    if (!wsId) throw new Error('找不到会话对应的工作区');
    const handle = await this.ensureHandle(wsId);
    if (!handle) throw new Error(`Workspace ${wsId} 尚未就绪`);

    // Lazily materialize local draft session into a real Praxis Runtime session on first send
    let remoteSessionId = this.resolveRemoteSessionId(sessionId);
    const creating = remoteSessionId.startsWith('draft_');
    const defaults = creating && this.modelSession === sessionId ? this.workspaceCatalog : undefined;
    if (creating) {
      signal.throwIfAborted();
      const draft = this.localSessions.get(sessionId);
      const createdId = await this.startRemoteSession(handle, wsId, signal, undefined, draft?.projectId, draft?.cwd);
      this.unsentSessions.add(sessionId);
      this.localToRemoteSession.set(sessionId, createdId);
      this.remoteToLocalSession.set(JSON.stringify([wsId, createdId]), sessionId);
      remoteSessionId = createdId;
      signal.throwIfAborted();
    }

    const pendingModel = this.draftModels?.get(sessionId);
    if (pendingModel) {
      // A new session already follows the workspace default. A materialized retry must still confirm it.
      if (defaults?.workspaceId !== wsId || defaults !== this.workspaceCatalog || defaults.currentModelId !== pendingModel) {
        await this.requestCatalog(handle.transport, wsId, remoteSessionId, pendingModel);
      }
      this.draftModels.delete(sessionId);
      signal.throwIfAborted();
    }
    handle.watchedSessions.add(remoteSessionId);
    // A just-created session has no prior run to steer. Its durable events can arrive
    // during replay and are reconciled after Control returns the accepted run ID.
    const firstSend = this.unsentSessions.delete(sessionId);
    if (firstSend) {
      void this.connectEvents(handle).catch(() => {});
    } else {
      await this.connectEvents(handle);
    }
    signal.throwIfAborted();
    const activeRun = handle.controller.runs.activeForSession(remoteSessionId) ?? this.sessionActiveRuns.get(sessionId);
    if (activeRun && !(await handle.adapter.hasPendingPrompt(remoteSessionId))) {
      if (activeRun.status === 'queued') throw new Error('当前任务正在排队，请稍后再追加消息');
      await retryTransient(async () => {
        signal.throwIfAborted();
        await handle.adapter.steer(remoteSessionId, activeRun.runId, text);
      }, 2, 300);
      return { stopReason: 'end_turn' };
    }

    const previous = this.pendingPrompts.get(sessionId);
    if (previous) {
      window.clearTimeout(previous.timer);
      this.pendingPrompts.delete(sessionId);
      previous.resolve({ stopReason: 'cancelled' });
    }

    if (!firstSend && this.isExternalCodexWorkspace(wsId)) await this.ensurePreferredCodexAuthMethod(wsId);
    // Control derives a stable run ID from the original message ID. Conflicts must
    // never stop another turn or clear the identity of an unacknowledged prompt.
    const acceptedRunId = await retryTransient(async () => {
      signal.throwIfAborted();
      return (await handle.adapter.submitPrompt(remoteSessionId, text)).runId;
    }, 2, 350);
    if (!acceptedRunId) throw new Error('控制台未返回运行 ID');
    const runId = acceptedRunId;
    if (this.closed || handle.disposed) throw new Error('工作区连接已变更，运行结果未确认，请重新打开会话查看');
    if (signal.aborted) {
      await handle.adapter.stop(remoteSessionId, runId);
      return { stopReason: 'cancelled' };
    }
    return this.waitForRun(handle, wsId, sessionId, remoteSessionId, runId);
  }

  private waitForRun(handle: WorkspaceHandle, wsId: string, sessionId: string, remoteSessionId: string, runId: string) {
    const stopAuth = this.isExternalCodexWorkspace(wsId)
      ? this.startCodingAgentAuthPolling(wsId, sessionId)
      : () => {};
    const history = () => handle.controller.sessions.events.get(remoteSessionId);
    // The stream can beat admission. Stop at this run's creation even if it is still active.
    // A partial replay can contain a terminal event without its run_created record.
    const events = handle.controller.historyAfter === 0 && !handle.controller.runs.runs.has(runId)
      ? [] : history() ?? [];
    let terminal: WorkspaceEvent | undefined;
    let startedAt: number | undefined;
    for (let i = events.length - 1; i >= 0; i--) {
      const event = events[i]!;
      if (event.sessionId !== remoteSessionId) continue;
      const { data } = event;
      if (data.event === 'run_created' && data.payload.runId === runId) {
        startedAt = event.occurredAt;
        break;
      }
      if (data.event === 'run_status_changed' && data.payload.runId === runId &&
          ['completed', 'failed', 'cancelled'].includes(data.payload.current)) terminal ??= event;
    }
    const completion = new Promise<PromptCompletion>((resolve, reject) => {
      const idleLimit = 300_000;
      // Check the monotonic deadline only on expiry, without allocating a timer per token.
      const checkIdle = () => {
        const waiter = this.pendingPrompts.get(sessionId);
        if (!waiter || waiter.resolve !== resolve) return;
        const remaining = idleLimit - (performance.now() - waiter.lastActivity);
        if (remaining > 0) {
          waiter.timer = window.setTimeout(checkIdle, Math.ceil(remaining));
          return;
        }
        this.pendingPrompts.delete(sessionId);
        reject(new Error('连续 5 分钟未收到运行进度，请重新打开会话查看实际状态'));
      };
      this.pendingPrompts.set(sessionId, { runId, startedAt, resolve, reject, lastActivity: performance.now(),
        timer: window.setTimeout(checkIdle, idleLimit) });
    });

    let watchdog: number | undefined;
    const pending = () => !this.closed && !handle.disposed && this.pendingPrompts.get(sessionId)?.runId === runId;
    const schedule = () => {
      const sequence = history()?.at(-1)?.sequence;
      watchdog = window.setTimeout(async () => {
        if (!pending()) return;
        if (!handle.connected) {
          await this.connectEvents(handle).catch(() => {});
        } else if (history()?.at(-1)?.sequence === sequence) {
          await handle.controller.catchUp().catch(() => {});
        }
        if (pending()) schedule();
      }, 2000);
    };
    if (terminal) this.forwardWorkspaceEvent(wsId, terminal);
    else schedule();
    return completion.finally(() => {
      window.clearTimeout(watchdog);
      stopAuth();
    });
  }

  async cancel(sessionId: string): Promise<void> {
    const waiter = this.pendingPrompts.get(sessionId);
    const controller = this.promptControllers.get(sessionId);
    if (!waiter && controller) {
      // Admission may still return a run ID. sendPrompt then stops that exact run.
      controller.abort();
      return;
    }
    const remoteSessionId = this.resolveRemoteSessionId(sessionId);
    const wsId = this.sessionToWorkspace.get(sessionId);
    if (!wsId) return;
    const handle = this.handles.get(wsId);
    if (!handle) {
      if (waiter) throw new Error('工作区已断开，无法确认停止');
      return;
    }
    const activeRun = waiter ?? handle.controller.runs.activeForSession(remoteSessionId) ?? this.sessionActiveRuns.get(sessionId);
    if (!activeRun) return;
    try {
      await handle.adapter.stop(remoteSessionId, activeRun.runId);
    } catch (error) {
      await handle.controller.catchUp().catch(() => {});
      if (waiter && this.pendingPrompts.get(sessionId) !== waiter) return;
      throw error;
    }
    if (this.sessionActiveRuns.get(sessionId)?.runId === activeRun.runId) this.sessionActiveRuns.delete(sessionId);
    if (waiter && this.pendingPrompts.get(sessionId) === waiter) {
      window.clearTimeout(waiter.timer);
      this.pendingPrompts.delete(sessionId);
      waiter.resolve({ stopReason: 'cancelled' });
    }
  }

  async deleteSession(sessionId: string): Promise<void> {
    this.draftModels.delete(sessionId);
    this.unsentSessions.delete(sessionId);
    this.localSessions.delete(sessionId);
    this.hiddenSessionIds.add(sessionId);
    this.notifySessionsChanged();
  }

  private closeApproval(requestId: string) {
    const entry = this.pendingApprovals.get(requestId);
    if (entry && this.pendingApprovals.delete(requestId)) {
      window.clearTimeout(entry.timer);
      this.emit({ type: 'permission.closed', payload: { requestId } });
    }
  }

  private readonly resolvingApprovals = new Set<string>();

  async respondPermission(requestId: string, optionId: string | null): Promise<boolean> {
    const entry = this.pendingApprovals.get(requestId);
    if (!entry || optionId !== 'stop-run' || this.resolvingApprovals.has(requestId)) return false;
    const handle = this.handles.get(entry.workspaceId);
    if (!handle || handle.disposed || this.sessionToWorkspace.get(entry.sessionId) !== entry.workspaceId) return false;
    const active = this.pendingPrompts.get(entry.sessionId) ??
      handle.controller.runs.activeForSession(this.resolveRemoteSessionId(entry.sessionId));
    if (active?.runId !== entry.runId) return false;
    this.resolvingApprovals.add(requestId);
    try {
      await this.cancel(entry.sessionId);
      this.closeApproval(requestId);
      return true;
    } catch {
      return false;
    } finally {
      this.resolvingApprovals.delete(requestId);
    }
  }

  respondElicitation(_requestId: string, _response: CreateElicitationResponse): boolean {
    return false;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.modelRequest++;
    this.catalog = undefined;
    this.workspaceCatalog = undefined;
    this.firstFocusCatalog = undefined;
    this.lifetimeController.abort();
    for (const waiter of this.pendingPrompts.values()) {
      window.clearTimeout(waiter.timer);
      waiter.resolve({ stopReason: 'cancelled' });
    }
    this.pendingPrompts.clear();
    for (const entry of this.pendingApprovals.values()) window.clearTimeout(entry.timer);
    this.pendingApprovals.clear();
    if (this.pollTimer !== undefined) window.clearTimeout(this.pollTimer);
    for (const timer of this.sessionRetries.values()) window.clearTimeout(timer);
    this.sessionRetries.clear();
    this.stopCodingAgentAuthPolling();
    for (const controller of this.promptControllers.values()) controller.abort();
    for (const handle of this.handles.values()) {
      handle.controller.disconnect();
      handle.adapter.close();
    }
    this.handles.clear();
  }

  protected emit(event: GooseAcpEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}
