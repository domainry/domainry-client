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

export type FetchPort = typeof fetch;
export type RelayProofKeyThumbprintPort = () => Promise<string>;

export type ConsoleSession = {
  accessToken: string;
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

  async workspaceConnection(workspaceId: WorkspaceId): Promise<WorkspaceConnection> {
    return this.codeRequest(`/v1/workspaces/${encodeURIComponent(workspaceId)}/connection`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ proofKeyThumbprint: await this.relayProofKey() }),
    });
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
        headers: { 'content-type': 'application/json' },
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
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messageId, expectedRunId: runId, content }),
      },
    );
  }

  private codeRequest<T>(path: string, init?: RequestInit): Promise<T> {
    const headers = new Headers(init?.headers);
    if (path !== '/v1/workspaces/command' && init?.method && init.method !== 'GET' && !headers.has('idempotency-key')) {
      headers.set('idempotency-key', `code-${crypto.randomUUID()}`);
    }
    return this.request(`/api/code${path}`, { ...init, headers });
  }

  private consoleRequest<T>(path: string, init?: RequestInit): Promise<T> {
    return this.request(path, init);
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    if (!this.session) throw new Error('请先登录 Domainry Console');
    const headers = new Headers(init?.headers);
    headers.set('accept', 'application/json');
    headers.set('authorization', `Bearer ${this.session.accessToken}`);
    const response = await this.fetcher(joinUrl(this.baseUrl, path), {
      cache: 'no-store',
      ...init,
      credentials: 'omit',
      headers,
    });
    if (!response.ok) throw new Error(`Console request failed (${response.status}): ${await response.text()}`);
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

export class RuntimeHttpTransport implements RuntimeTransport {
  private readonly relayRuntimes = new Set<string>();

  constructor(
    private readonly connection: (workspaceId: WorkspaceId) => Promise<WorkspaceConnection>,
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

  async codingAgentAuthentication(
    workspaceId: WorkspaceId,
  ): Promise<CodingAgentAuthentication> {
    const route = await this.connection(workspaceId);
    return this.runtimeRequest(
      route,
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/coding-agent/authentication`,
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
      throw new Error(`Runtime request failed (${response.status}): ${await response.text()}`);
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
    const query = new URLSearchParams({ path });
    return this.runtimeRequest(
      route,
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/files?${query}`,
    );
  }

  async readFile(workspaceId: WorkspaceId, path: string): Promise<WorkspaceFileContent> {
    const route = await this.connection(workspaceId);
    const query = new URLSearchParams({ path });
    return this.runtimeRequest(
      route,
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/file?${query}`,
    );
  }

  async diff(workspaceId: WorkspaceId): Promise<WorkspaceDiff> {
    const route = await this.connection(workspaceId);
    return this.runtimeRequest(
      route,
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/diff`,
    );
  }

  async gitStatus(workspaceId: WorkspaceId): Promise<WorkspaceGitStatus> {
    const route = await this.connection(workspaceId);
    return this.runtimeRequest(
      route,
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/git`,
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
    let response: Response;
    if (route.relay && this.relayRuntimes.has(route.runtimeId)) {
      response = await relayHttpRequest(route, path, init, this.relayRequest);
    } else try {
      const headers = new Headers(init.headers);
      headers.set('x-secret-key', route.access.token);
      response = await this.fetcher(
        joinUrl(route.endpoint, path),
        { ...init, headers },
      );
    } catch (error) {
      if (!route.relay || signal.aborted) throw error;
      this.relayRuntimes.add(route.runtimeId);
      response = await relayHttpRequest(route, path, init, this.relayRequest);
    }
    if (!response.ok || !response.body) {
      throw new Error(`Runtime event stream failed (${response.status}): ${await response.text()}`);
    }
    await consumeSse(response.body, event => {
      if (event.type === 'workspace_event') onEvent(JSON.parse(event.data) as WorkspaceEvent);
      if (event.type === 'error') throw new Error(event.data);
    });
    if (!signal.aborted) throw new Error('Runtime event stream closed');
  }

  private async runtimeRequest<T>(
    route: WorkspaceConnection,
    path: string,
    init: RequestInit = {},
  ): Promise<T> {
    const response = await this.runtimeResponse(route, path, init);
    if (!response.ok) throw new Error(`Runtime request failed (${response.status}): ${await response.text()}`);
    return response.json() as Promise<T>;
  }

  private async runtimeResponse(
    route: WorkspaceConnection,
    path: string,
    init: RequestInit = {},
  ): Promise<Response> {
    if (route.relay && this.relayRuntimes.has(route.runtimeId)) {
      return relayHttpRequest(route, path, init, this.relayRequest);
    }
    const headers = new Headers(init.headers);
    headers.set('x-secret-key', route.access.token);
    let response: Response;
    try {
      response = await this.fetcher(joinUrl(route.endpoint, path), {
        ...init,
        cache: 'no-store',
        headers,
      });
    } catch (error) {
      if (!route.relay) throw error;
      this.relayRuntimes.add(route.runtimeId);
      response = await relayHttpRequest(route, path, init, this.relayRequest);
    }
    return response;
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
    buffer += decoder.decode(value, { stream: !done }).replaceAll('\r\n', '\n');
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

function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
}
