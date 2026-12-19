import type {
  ControlConfiguration,
  CodingAgentAuthentication,
  ConversationContentBlock,
  ConversationRunAccepted,
  NodeList,
  ResolveApprovalCommand,
  ResolveApprovalResult,
  ResolveCodingAgentAuthenticationRequest,
  TrustedApprovalRequest,
  WorkspaceCommand,
  WorkspaceCommandResult,
  WorkspaceConnection,
  WorkspaceDiff,
  WorkspaceDirectoryListing,
  WorkspaceEvent,
  WorkspaceEventBatch,
  WorkspaceFileContent,
  WorkspaceGitStatus,
  WorkspaceId,
  WorkspacePullRequestStatus,
  WorkspaceServiceLog,
  WorkspaceTerminalCommand,
  WorkspaceTerminalResult,
} from '@praxis/protocol';
import type {
  ExecutionEvidence,
  ExecutionEvidenceRequest,
  RuntimeTransport,
  Unsubscribe,
} from './types.js';
import { relayProofKeyThumbprint } from './device_identity.js';
import {
  browserRelayConnectionRequest,
  relayHttpRequest,
  type RelayConnectionRequestPort,
} from './relay.js';

export type PublicationInput =
  | { action: 'list' }
  | { action: 'preview'; paths: string[] }
  | { action: 'publish'; paths: string[]; proof: string; until: number };

export interface PublicationView {
  repository: string;
  head: string;
  paths?: string[];
  files?: Record<string, string>;
  until?: number;
  proof?: string;
  pull?: string;
}

export type FetchPort = typeof fetch;
export type RelayProofKeyThumbprintPort = () => Promise<string>;

export type ConsoleSession = {
  accessToken: string;
  controlToken: () => Promise<string>;
  invalidateControlToken: (rejected: string) => void;
  tenantId: string;
};

export type ConsoleDevice = {
  id: string;
  displayName: string;
  platform: 'desktop' | 'mobile' | 'web';
  installationId: string;
  keyFingerprint: string;
  publicKey: string;
  trustLevel: 'registered' | 'trusted' | 'restricted' | 'revoked';
  updatedAt: string;
};

export type ConsoleDeviceList = {
  items: ConsoleDevice[];
};

export type DeviceRegistrationInput = {
  display_name: string;
  platform: ConsoleDevice['platform'];
  installation_id: string;
  key_fingerprint: string;
  public_key: string;
  proof: { issued_at: number; signature: string };
};

export class ControlPlaneClient {
  private session: ConsoleSession | null = null;

  constructor(
    private readonly baseUrl: string,
    private readonly fetcher: FetchPort = fetch,
    private readonly relayProofKey: RelayProofKeyThumbprintPort = relayProofKeyThumbprint,
  ) {}

  setSession(session: ConsoleSession | null): void {
    this.session = session;
  }

  workspaceCommand(command: WorkspaceCommand): Promise<WorkspaceCommandResult> {
    const headers = new Headers({ 'content-type': 'application/json' });
    if (command.command !== 'get' && command.command !== 'list') {
      headers.set('idempotency-key', command.params.commandId);
    }
    return this.codeRequest('/v1/workspaces/command', {
      method: 'POST',
      headers,
      body: JSON.stringify(command),
    }, command.command === 'get' || command.command === 'list');
  }

  workspacePlugins(workspace: string, runtime: string, signal: AbortSignal, ticket?: string): Promise<unknown> {
    return this.codeRequest('/v1/workspaces/plugins', {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal,
      body: JSON.stringify({ workspace, runtime, ticket }),
    });
  }

  configuration(): Promise<ControlConfiguration> {
    return this.codeRequest('/v1/config');
  }

  nodes(): Promise<NodeList> {
    return this.codeRequest('/v1/nodes');
  }

  async devices(): Promise<ConsoleDeviceList> {
    const page = await this.consoleRequest<{ items: Array<Record<string, unknown>> }>('/api/console/devices?page=1&page_size=100');
    return { items: page.items.map(consoleDevice) };
  }

  async registerDevice(request: DeviceRegistrationInput): Promise<ConsoleDevice> {
    const record = await this.consoleRequest<Record<string, unknown>>('/api/console/devices', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': `device-register-${crypto.randomUUID()}`,
      },
      body: JSON.stringify(request),
    });
    return consoleDevice(record);
  }

  removeDevice(device: ConsoleDevice): Promise<void> {
    return this.consoleRequest(`/api/console/devices/${encodeURIComponent(device.id)}`, {
      method: 'DELETE',
      headers: {
        'idempotency-key': `device-remove-${crypto.randomUUID()}`,
        'if-match': device.updatedAt,
      },
    });
  }

  resolveTrustedApproval(request: TrustedApprovalRequest): Promise<ResolveApprovalResult> {
    return this.codeRequest(
      `/v1/workspaces/${encodeURIComponent(request.workspaceId)}/approvals/${encodeURIComponent(request.command.approvalId)}/resolve`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(request),
      },
    );
  }

  async sessionDirectory(workspaceIds: WorkspaceId[]): Promise<import('./sessionDirectory.js').SessionDirectoryGrant> {
    return this.codeRequest('/v1/workspaces/session-directory', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ workspaceIds, proofKeyThumbprint: await this.relayProofKey() }),
    }, true);
  }

  async workspaceConnection(workspaceId: WorkspaceId): Promise<WorkspaceConnection> {
    return this.codeRequest(`/v1/workspaces/${encodeURIComponent(workspaceId)}/connection`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ proofKeyThumbprint: await this.relayProofKey() }),
    }, true);
  }

  promptConversation(
    workspaceId: WorkspaceId,
    sessionId: string,
    messageId: string,
    content: ConversationContentBlock[],
  ): Promise<ConversationRunAccepted> {
    return this.codeRequest(
      `/v1/workspaces/${encodeURIComponent(workspaceId)}/sessions/${encodeURIComponent(sessionId)}/runs`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': `code-${messageId}` },
        body: JSON.stringify({ messageId, content }),
      },
    );
  }

  steerConversation(
    workspaceId: WorkspaceId,
    sessionId: string,
    runId: string,
    messageId: string,
    content: ConversationContentBlock[],
  ): Promise<ConversationRunAccepted> {
    return this.codeRequest(
      `/v1/workspaces/${encodeURIComponent(workspaceId)}/sessions/${encodeURIComponent(sessionId)}/runs/${encodeURIComponent(runId)}/steer`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': `code-${messageId}` },
        body: JSON.stringify({ messageId, expectedRunId: runId, content }),
      },
    );
  }

  githubPublication(workspaceId: string, sessionId: string, runId: string, input: PublicationInput): Promise<PublicationView> {
    return this.codeRequest(
      `/v1/workspaces/${encodeURIComponent(workspaceId)}/sessions/${encodeURIComponent(sessionId)}/runs/${encodeURIComponent(runId)}/github-publication`,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) },
    );
  }

  private codeRequest<T>(path: string, init?: RequestInit, retryAuth = !init?.method || init.method === 'GET'): Promise<T> {
    const headers = new Headers(init?.headers);
    if (path !== '/v1/workspaces/command' && init?.method && init.method !== 'GET' && !headers.has('idempotency-key')) {
      headers.set('idempotency-key', `code-${crypto.randomUUID()}`);
    }
    return this.request(`/api/code${path}`, { ...init, headers }, retryAuth);
  }

  private consoleRequest<T>(path: string, init?: RequestInit): Promise<T> {
    return this.request(path, init);
  }

  private async request<T>(path: string, init?: RequestInit, retryAuth = false): Promise<T> {
    if (!this.session) throw new Error('请先登录企业控制台');
    const headers = new Headers(init?.headers);
    headers.set('accept', 'application/json');
    const session = this.session;
    const control = path.startsWith('/api/code/');
    const token = control ? await session.controlToken() : session.accessToken;
    if (this.session !== session) throw new Error('登录身份已变更');
    headers.set('authorization', `Bearer ${token}`);
    const response = await this.fetcher(joinUrl(this.baseUrl, path), {
      cache: 'no-store',
      ...init,
      credentials: 'omit',
      headers,
    });
    if (this.session !== session) throw new Error('登录身份已变更');
    if (control && response.status === 401) {
      session.invalidateControlToken(token);
      void response.body?.cancel().catch(() => {});
      if (retryAuth) return this.request(path, init, false);
      throw Object.assign(new Error('工作区授权已失效，请重新登录。'), { status: 401 });
    }
    if (control && response.status === 403) {
      void response.body?.cancel().catch(() => {});
      throw Object.assign(new Error('当前账号没有执行此工作区操作的权限（403）。'), { status: 403 });
    }
    if (!response.ok) {
      throw Object.assign(new Error(`Console request failed (${response.status}): ${await response.text()}`), {
        status: response.status,
      });
    }
    if (response.status === 204) return undefined as T;
    return response.json() as Promise<T>;
  }
}

function consoleDevice(record: Record<string, unknown>): ConsoleDevice {
  return {
    id: String(record.id ?? ''),
    displayName: String(record.display_name ?? ''),
    platform: String(record.platform ?? 'web') as ConsoleDevice['platform'],
    installationId: String(record.installation_id ?? ''),
    keyFingerprint: String(record.key_fingerprint ?? ''),
    publicKey: String(record.public_key ?? ''),
    trustLevel: String(record.trust_level ?? 'registered') as ConsoleDevice['trustLevel'],
    updatedAt: String(record.updated_at ?? ''),
  };
}

export interface AgentCatalog {
  workspaceId: string;
  sessionId: string | null;
  provider: string;
  currentModelId: string;
  models: string[];
  canSwitch: boolean;
}

export class RuntimeHttpTransport implements RuntimeTransport {
  constructor(
    private readonly connection: (workspaceId: WorkspaceId, expired?: WorkspaceConnection) => Promise<WorkspaceConnection>,
    private readonly fetcher: FetchPort = fetch,
    private readonly relayRequest: RelayConnectionRequestPort = browserRelayConnectionRequest,
  ) {}

  async listEvents(
    workspaceId: WorkspaceId,
    afterSequence: number,
    limit: number,
  ): Promise<WorkspaceEventBatch> {
    const route = await this.connection(workspaceId);
    const query = new URLSearchParams({
      afterSequence: String(afterSequence),
      limit: String(limit),
    });
    if (typeof DecompressionStream !== 'undefined') query.set('gzip', 'true');
    return this.runtimeRequest(
      route,
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/events?${query}`,
    );
  }

  subscribeEvents(
    workspaceId: WorkspaceId,
    afterSequence: number,
    onEvent: (event: WorkspaceEvent) => void,
    onDisconnect: (error: unknown) => void,
  ): Unsubscribe {
    const abort = new AbortController();
    void this.stream(workspaceId, afterSequence, onEvent, abort.signal).catch(error => {
      if (!abort.signal.aborted) onDisconnect(error);
    });
    return () => abort.abort();
  }

  async resolveApproval(
    workspaceId: WorkspaceId,
    command: ResolveApprovalCommand,
  ): Promise<ResolveApprovalResult> {
    const route = await this.connection(workspaceId);
    return this.runtimeRequest(
      route,
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/approvals/${encodeURIComponent(command.approvalId)}/resolve`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(command),
      },
    );
  }

  async nativeCodexAuth(workspaceId: WorkspaceId, action: 'status' | 'start' | 'cancel' | 'logout', challengeId?: string) {
    const route = await this.connection(workspaceId);
    const path = `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/coding-agent/authentication`;
    if (action === 'status') return this.runtimeRequest<CodingAgentAuthentication>(route, path + '?native=true');
    return this.runtimeRequest<CodingAgentAuthentication>(route, path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(action === 'cancel' ? { native: action, challengeId } : { native: action }),
    });
  }

  async nativeCatalog(workspaceId: WorkspaceId) {
    const route = await this.connection(workspaceId);
    const result = await this.runtimeRequest<{
      agent: 'codex' | 'claude';
      models: { id: string; label: string; efforts?: string[]; defaultEffort?: string }[];
    }>(route, `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/coding-agent/models?native=true`);
    if (!['codex', 'claude'].includes(result.agent) || !Array.isArray(result.models) ||
        !result.models.every(m => typeof m.id === 'string' && !!m.id && typeof m.label === 'string'))
      throw Error('云端 CLI 模型列表无效');
    return result;
  }

  async agentCatalog(workspaceId: WorkspaceId, sessionId?: string, modelId?: string): Promise<AgentCatalog> {
    if (modelId !== undefined && (!sessionId || !modelId)) throw new Error('请选择会话和模型');
    const route = await this.connection(workspaceId);
    const base = `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}`;
    const session = encodeURIComponent(sessionId ?? '');
    const catalog = await this.runtimeRequest<AgentCatalog>(route,
      modelId ? `${base}/sessions/${session}/model` :
        `${base}/coding-agent/models${session ? '?sessionId=' + session : ''}`,
      modelId ? {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ modelId }),
      } : undefined,
    );
    if (catalog.workspaceId !== workspaceId || catalog.sessionId !== (sessionId ?? null) ||
        typeof catalog.provider !== 'string' || !catalog.provider ||
        typeof catalog.canSwitch !== 'boolean' || !Array.isArray(catalog.models) ||
        !catalog.models.every(id => typeof id === 'string' && id.trim()) ||
        !catalog.models.includes(catalog.currentModelId) ||
        (modelId && catalog.currentModelId !== modelId)) {
      throw new Error('运行时未确认所选模型');
    }
    return catalog;
  }

  async codingAgentAuthentication(
    workspaceId: WorkspaceId,
  ): Promise<CodingAgentAuthentication> {
    const route = await this.connection(workspaceId);
    return this.runtimeRequest(
      route,
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/coding-agent/authentication`,
    );
  }

  async setCodingAgentAuthenticationMethod(
    workspaceId: WorkspaceId,
    method: 'chat-gpt' | 'chat-gpt-device-code',
  ): Promise<CodingAgentAuthentication> {
    const route = await this.connection(workspaceId);
    return this.runtimeRequest(
      route,
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/coding-agent/authentication/method`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ method }),
      },
    );
  }

  async resolveCodingAgentAuthentication(
    workspaceId: WorkspaceId,
    request: ResolveCodingAgentAuthenticationRequest,
  ): Promise<CodingAgentAuthentication> {
    const route = await this.connection(workspaceId);
    return this.runtimeRequest(
      route,
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/coding-agent/authentication`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(request),
      },
    );
  }

  async forwardCodingAgentAuthenticationCallback(
    workspaceId: WorkspaceId,
    rawQuery: string,
  ): Promise<string> {
    if (!rawQuery || rawQuery.includes('#')) {
      throw new Error('Codex OAuth callback query is invalid');
    }
    const route = await this.connection(workspaceId);
    const response = await this.runtimeResponse(
      route,
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/coding-agent/authentication/callback`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ rawQuery }),
      },
    );
    if (!response.ok) {
      throw Object.assign(new Error(`Runtime request failed (${response.status}): ${await response.text()}`), { status: response.status });
    }
    return response.text();
  }

  async executionEvidence(request: ExecutionEvidenceRequest): Promise<ExecutionEvidence> {
    const route = await this.connection(request.workspaceId);
    return this.runtimeRequest(
      route,
      `/praxis/v1/workspaces/${encodeURIComponent(request.workspaceId)}/sessions/${encodeURIComponent(request.sessionId)}/runs/${encodeURIComponent(request.expectedRunId)}/execution-evidence`,
    );
  }

  async listFiles(
    workspaceId: WorkspaceId,
    path: string,
  ): Promise<WorkspaceDirectoryListing> {
    const route = await this.connection(workspaceId);
    const query = workspacePathQuery(path);
    return this.runtimeRequest(
      route,
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/files?${query}`,
    );
  }

  async searchWorkspace(workspaceId: WorkspaceId, path: string, grep: boolean, params: unknown) {
    const query = workspacePathQuery(path);
    if (path.split('/').some(part => part.startsWith('.'))) throw Error('无法搜索隐藏目录');
    const bytes = new TextEncoder().encode(JSON.stringify({ grep, params }));
    if (bytes.length > 2304) throw Error('搜索条件过长');
    const search = btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
    const url = `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/files?${query}&search=${search}`;
    if (url.length > 4096) throw Error('搜索路径过长');
    const route = await this.connection(workspaceId);
    return this.runtimeRequest<unknown>(route, url);
  }

  async readFile(workspaceId: WorkspaceId, path: string): Promise<WorkspaceFileContent> {
    const route = await this.connection(workspaceId);
    const query = workspacePathQuery(path);
    return this.runtimeRequest(
      route,
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/file?${query}`,
    );
  }

  async diff(workspaceId: WorkspaceId, path?: string): Promise<WorkspaceDiff> {
    const route = await this.connection(workspaceId);
    return this.runtimeRequest(
      route,
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/diff${path ? "?" + workspacePathQuery(path) : ""}`,
    );
  }

  async gitHistory(workspaceId: WorkspaceId, path: string, limit: number, offset: number) {
    if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(offset) || offset < 0 || offset > 100000)
      throw Error('提交分页参数无效');
    const query = (path ? workspacePathQuery(path) + '&' : '') +
      'history=' + encodeURIComponent(JSON.stringify([Math.min(limit, 100), offset]));
    const route = await this.connection(workspaceId);
    const result = await this.runtimeRequest<{ hash: string }[]>(
      route, `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/git?${query}`,
    );
    if (!Array.isArray(result) || result.length > Math.min(limit, 100) ||
        result.some(item => !/^[0-9a-f]{40}$/.test(item?.hash))) throw Error('云端提交记录无效');
    return result;
  }

  async gitCommit(workspaceId: WorkspaceId, path: string, hash: string, file?: string, original?: string) {
    if (!/^[0-9a-f]{40}$/.test(hash) || file === '' || original === '' || (original && !file))
      throw Error('提交参数无效');
    let query = (path ? workspacePathQuery(path) + '&' : '') + 'commit=' + hash;
    if (file) query += '&' + workspacePathQuery(file, 'file');
    if (original) query += '&' + workspacePathQuery(original, 'original');
    const route = await this.connection(workspaceId);
    const url = `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/git?${query}`;
    if (!file) {
      const files = await this.runtimeRequest<{ path: string; originalPath?: string }[]>(route, url);
      if (!Array.isArray(files) || files.length > 2000 || files.some(item => !item?.path))
        throw Error('云端提交文件列表无效');
      return files;
    }
    const result = await this.runtimeRequest<{ path: string; original: string; modified: string; isBinary: boolean }>(route, url);
    if (result?.path !== file || typeof result.original !== 'string' || typeof result.modified !== 'string' ||
        typeof result.isBinary !== 'boolean') throw Error('云端提交差异不匹配');
    return result;
  }

  async gitFileDiff(workspaceId: WorkspaceId, path: string, file: string, staged: boolean) {
    if (!file || file.split('/').some(part => ['.git', '.praxis', '.verdent-trash'].includes(part)))
      throw Error('文件路径无效');
    const query = (path ? workspacePathQuery(path) + '&' : '') +
      workspacePathQuery(file, staged ? 'staged' : 'unstaged');
    const route = await this.connection(workspaceId);
    const result = await this.runtimeRequest<{ path: string; before: string; after: string; isBinary: boolean }>(
      route, `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/git?${query}`,
    );
    if (result?.path !== file || typeof result.before !== 'string' || typeof result.after !== 'string' ||
        typeof result.isBinary !== 'boolean') throw Error('云端 Git 文件差异不匹配');
    return result;
  }

  async gitRepositories(workspaceId: WorkspaceId, path: string) {
    const query = (path ? workspacePathQuery(path) + '&' : '') + 'repositories=true';
    const route = await this.connection(workspaceId);
    const result = await this.runtimeRequest<{ repositories: string[] }>(
      route, `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/git?${query}`,
    );
    if (!Array.isArray(result?.repositories) || result.repositories.length > 128)
      throw Error('无法读取云端 Git 仓库');
    for (const name of result.repositories) {
      if (typeof name !== 'string' || name.split('/').some(part => part.startsWith('.')))
        throw Error('云端仓库路径无效');
      workspacePathQuery(name);
    }
    return result.repositories;
  }

  async gitBranches(workspaceId: WorkspaceId, path: string, includeRemote: boolean) {
    const query = (path ? workspacePathQuery(path) + '&' : '') + 'branches=' + (includeRemote ? 'all' : 'local');
    const route = await this.connection(workspaceId);
    const result = await this.runtimeRequest<{ branches: unknown[]; detached: boolean }>(
      route, `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/git?${query}`,
    );
    if (!Array.isArray(result?.branches) || typeof result.detached !== 'boolean')
      throw Error('无法读取云端 Git 分支');
    return result;
  }

  async gitStatus(workspaceId: WorkspaceId, path?: string): Promise<WorkspaceGitStatus | null> {
    const route = await this.connection(workspaceId);
    return this.runtimeRequest(
      route,
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/git${path ? "?" + workspacePathQuery(path) : ""}`,
    );
  }

  async pullRequest(workspaceId: WorkspaceId): Promise<WorkspacePullRequestStatus> {
    const route = await this.connection(workspaceId);
    return this.runtimeRequest(
      route,
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/pull-request`,
    );
  }

  async serviceLog(workspaceId: WorkspaceId): Promise<WorkspaceServiceLog> {
    const route = await this.connection(workspaceId);
    return this.runtimeRequest(
      route,
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/logs`,
    );
  }

  async runTerminal(
    workspaceId: WorkspaceId,
    command: WorkspaceTerminalCommand,
  ): Promise<WorkspaceTerminalResult> {
    const route = await this.connection(workspaceId);
    return this.runtimeRequest(
      route,
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/terminal`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(command),
      },
    );
  }

  private async stream(
    workspaceId: WorkspaceId,
    afterSequence: number,
    onEvent: (event: WorkspaceEvent) => void,
    signal: AbortSignal,
  ): Promise<void> {
    const route = await this.connection(workspaceId);
    const query = new URLSearchParams({
      afterSequence: String(afterSequence),
    });
    const path = `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/events/stream?${query}`;
    const init = {
      cache: 'no-store' as const,
      headers: { accept: 'text/event-stream' },
      signal,
    };
    const response = await this.runtimeResponse(route, path, init);
    if (!response.ok || !response.body) {
      throw new Error(`Runtime event stream failed (${response.status}): ${await response.text()}`);
    }
    // Control replaces routes in the final five seconds. Request the successor
    // while this stream can still deliver events, without restarting the stream.
    const renewal = route.relay ? setTimeout(() => {
      if (!signal.aborted) void this.connection(workspaceId, route).catch(() => {});
    }, Math.max(0, route.relay.expiresAt - Date.now() - 4000)) : undefined;
    const clearRenewal = () => clearTimeout(renewal);
    signal.addEventListener('abort', clearRenewal, { once: true });
    try {
      await consumeSse(response.body, event => {
        if (event.type === 'workspace_event') onEvent(JSON.parse(event.data) as WorkspaceEvent);
        if (event.type === 'error') throw new Error(event.data);
      });
    } finally {
      clearRenewal();
      signal.removeEventListener('abort', clearRenewal);
    }
    if (!signal.aborted) throw new Error('Runtime event stream closed');
  }

  private async runtimeRequest<T>(
    route: WorkspaceConnection,
    path: string,
    init: RequestInit = {},
  ): Promise<T> {
    const response = await this.runtimeResponse(route, path, init);
    if (!response.ok) throw Object.assign(new Error(`Runtime request failed (${response.status}): ${await response.text()}`), { status: response.status });
    if (response.body && response.headers.get('content-type') === 'application/gzip') {
      return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json() as Promise<T>;
    }
    return response.json() as Promise<T>;
  }

  private async runtimeResponse(
    route: WorkspaceConnection,
    path: string,
    init: RequestInit = {},
  ): Promise<Response> {
    if (route.relay) return relayHttpRequest(route, path, init, this.relayRequest, expired => this.connection(route.workspaceId, expired));
    const headers = new Headers(init.headers);
    headers.set('x-secret-key', route.access.token);
    return this.fetcher(joinUrl(route.endpoint, path), { ...init, cache: 'no-store', headers });
  }
}

interface SseMessage {
  type: string;
  data: string;
}

async function consumeSse(
  stream: ReadableStream<Uint8Array>,
  consume: (event: SseMessage) => void,
): Promise<void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    // A Relay frame can end between CR and LF, including the event delimiter.
    if (buffer.includes('\r')) buffer = buffer.replaceAll('\r\n', '\n');
    let boundary = buffer.indexOf('\n\n');
    while (boundary >= 0) {
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const message = parseSseBlock(block);
      if (message) consume(message);
      boundary = buffer.indexOf('\n\n');
    }
    if (done) return;
  }
}

function parseSseBlock(block: string): SseMessage | null {
  let type = 'message';
  const data: string[] = [];
  for (const line of block.split('\n')) {
    if (line.startsWith(':')) continue;
    const separator = line.indexOf(':');
    const field = separator < 0 ? line : line.slice(0, separator);
    const value = separator < 0 ? '' : line.slice(separator + 1).replace(/^ /, '');
    if (field === 'event') type = value;
    if (field === 'data') data.push(value);
  }
  return data.length === 0 ? null : { type, data: data.join('\n') };
}

function workspacePathQuery(path: string, key: 'path' | 'staged' | 'unstaged' | 'file' | 'original' = 'path'): string {
  const parts = path.split('/');
  if (parts.some(part => part === '..' || part === '.' || /[\\\x00-\x1f]/.test(part)) ||
      (path && parts.includes(''))) {
    throw new Error('工作区文件路径无效');
  }
  // The Node accepts literal directory separators and rejects encoded slashes.
  return key + '=' + parts.map(encodeURIComponent).join('/');
}

function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
}
