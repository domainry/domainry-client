import {
  ControlPlaneClient,
  RuntimeHttpTransport,
  WorkspaceHttpSessionAdapter,
  WorkspaceEventController,
  createDeviceRegistration,
  type AgentSessionSummary,
  type ClientStateStorage,
  type NotificationPort,
  type PendingConversationMessage,
  type PendingConversationMessageStore,
  type ConsoleDevice,
} from '@domainry/client-core';
import type {
  ApprovalDecision,
  ApprovalRequest,
  CodingAgentAuthentication,
  ControlConfiguration,
  NodeSummary,
  Workspace,
  WorkspaceCommand,
  WorkspaceCommandResult,
  WorkspaceDiff,
  WorkspaceDirectoryListing,
  WorkspaceEvent,
  WorkspaceFileContent,
  WorkspaceGitStatus,
  WorkspacePullRequestStatus,
  WorkspaceServiceLog,
  WorkspaceTerminalResult,
} from '@praxis/protocol';
import {
  IdentityChallengeRequired,
  login,
  logout,
  refresh,
  verifyProvider,
  type IdentityProviderChallenge,
  type IdentitySession,
} from './console_auth.js';
import {
  relayConnectionRequestPort,
  relayProofKeyThumbprintPort,
} from './desktop_relay.js';
import './styles.css';

const appElement = document.querySelector<HTMLDivElement>('#app');
if (!appElement) throw new Error('Application root is missing');
const app = appElement;

const CONTROL_URL_KEY = 'domainry:control-url';
const DEVICE_ID_KEY = 'domainry:device-id';
const INSTALLATION_ID_KEY = 'domainry:installation-id';
const DEFAULT_CONTROL_URL = 'http://127.0.0.1:31800';
const initialLocation = new URL(window.location.href);
let pendingWorkspaceId = initialLocation.searchParams.get('workspaceId');
let pendingSessionId = initialLocation.searchParams.get('sessionId');
type WorkspaceTool = 'files' | 'diff' | 'git' | 'pr' | 'terminal' | 'logs';
const state: {
  controlUrl: string;
  session: IdentitySession | null;
  authChallenge: IdentityProviderChallenge | null;
  authLoading: boolean;
  configuration: ControlConfiguration | null;
  nodes: NodeSummary[];
  devices: ConsoleDevice[];
  workspaces: Workspace[];
  selected: Workspace | null;
  events: WorkspaceEvent[];
  controller: WorkspaceEventController | null;
  transport: RuntimeHttpTransport | null;
  sessionAdapter: WorkspaceHttpSessionAdapter | null;
  sessions: readonly AgentSessionSummary[];
  codingAgentAuthentication: CodingAgentAuthentication | null;
  selectedSessionId: string | null;
  tool: WorkspaceTool;
  directory: WorkspaceDirectoryListing | null;
  file: WorkspaceFileContent | null;
  diff: WorkspaceDiff | null;
  git: WorkspaceGitStatus | null;
  pullRequest: WorkspacePullRequestStatus | null;
  terminal: WorkspaceTerminalResult | null;
  serviceLog: WorkspaceServiceLog | null;
  promptDraft: string;
  terminalDraft: string;
  error: string | null;
  loading: boolean;
} = {
  controlUrl: localStorage.getItem(CONTROL_URL_KEY) ?? DEFAULT_CONTROL_URL,
  session: null,
  authChallenge: null,
  authLoading: true,
  configuration: null,
  nodes: [],
  devices: [],
  workspaces: [],
  selected: null,
  events: [],
  controller: null,
  transport: null,
  sessionAdapter: null,
  sessions: [],
  codingAgentAuthentication: null,
  selectedSessionId: null,
  tool: 'files',
  directory: null,
  file: null,
  diff: null,
  git: null,
  pullRequest: null,
  terminal: null,
  serviceLog: null,
  promptDraft: '',
  terminalDraft: '',
  error: null,
  loading: false,
};

let control = new ControlPlaneClient(state.controlUrl, fetch, relayProofKeyThumbprintPort);
let refreshingWorkspaces = false;
const storage: ClientStateStorage = {
  async readNumber(key) {
    const value = localStorage.getItem(key);
    return value === null ? null : Number(value);
  },
  async writeNumber(key, value) {
    localStorage.setItem(key, String(value));
  },
};
const pendingMessages: PendingConversationMessageStore = {
  async read(key) {
    const value = localStorage.getItem(`domainry:pending-conversation:${key}`);
    if (!value) return null;
    try {
      const parsed = JSON.parse(value) as PendingConversationMessage;
      return parsed.messageId && parsed.fingerprint ? parsed : null;
    } catch {
      return null;
    }
  },
  async write(key, value) {
    localStorage.setItem(`domainry:pending-conversation:${key}`, JSON.stringify(value));
  },
  async remove(key) {
    localStorage.removeItem(`domainry:pending-conversation:${key}`);
  },
};
const notifications: NotificationPort = {
  async approvalRequested(request) {
    await notify('等待工具审批', request.title);
  },
  async runFinished(run) {
    await notify(`Run ${run.status}`, run.runId);
  },
};

render();
void restoreConsoleSession();
window.setInterval(() => {
  if (state.session) void refreshWorkspaces(true);
}, 5_000);
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  void navigator.serviceWorker.register('./sw.js');
}

app.addEventListener('click', event => {
  const target = (event.target as HTMLElement).closest<HTMLElement>('[data-action]');
  if (!target) return;
  const action = target.dataset.action;
  if (action === 'refresh') void refreshWorkspaces();
  if (action === 'open-create') getCreateDialog().showModal();
  if (action === 'close-create') getCreateDialog().close();
  if (action === 'delete') getDeleteDialog().showModal();
  if (action === 'close-delete') getDeleteDialog().close();
  if (action === 'confirm-delete') void deleteWorkspace();
  if (action === 'select') void selectWorkspace(target.dataset.workspaceId ?? '');
  if (action === 'new-session') void newSession();
  if (action === 'accept-coding-agent-authentication') void resolveCodingAgentAuthentication('accept');
  if (action === 'cancel-coding-agent-authentication') void resolveCodingAgentAuthentication('cancel');
  if (action === 'select-session') {
    state.selectedSessionId = target.dataset.sessionId ?? null;
    render();
  }
  if (action === 'open-tool') {
    state.tool = (target.dataset.tool as WorkspaceTool | undefined) ?? 'files';
    void loadWorkspaceTool();
  }
  if (action === 'open-file') {
    void openWorkspaceEntry(target.dataset.path ?? '', target.dataset.kind ?? 'file');
  }
  if (action === 'parent-directory') void openParentDirectory();
  if (action === 'refresh-tool') void loadWorkspaceTool();
  if (action === 'stop-run') void stopRun();
  if (action === 'start' || action === 'stop' || action === 'sleep' || action === 'resume') {
    void lifecycle(action);
  }
  if (action === 'pair-device') void pairCurrentDevice();
  if (action === 'logout') void logoutCurrentSession();
  if (action === 'cancel-auth-challenge') {
    state.authChallenge = null;
    state.error = null;
    render();
  }
  if (action === 'approve' || action === 'deny') {
    void resolveApproval(
      target.dataset.approvalId ?? '',
      action === 'approve' ? 'approve' : 'deny',
    );
  }
});

app.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target as HTMLFormElement;
  if (form.id === 'connection-form') updateConnection(new FormData(form));
  if (form.id === 'login-form') void loginCurrentSession(new FormData(form));
  if (form.id === 'verify-login-form') void verifyCurrentSession(new FormData(form));
  if (form.id === 'create-form') void createWorkspace(new FormData(form));
  if (form.id === 'prompt-form') void sendPrompt(form, new FormData(form));
  if (form.id === 'terminal-form') void runTerminal(new FormData(form));
});

app.addEventListener('input', event => {
  const input = event.target as HTMLInputElement | HTMLTextAreaElement;
  if (input.name === 'prompt') state.promptDraft = input.value;
  if (input.name === 'command') state.terminalDraft = input.value;
});

async function refreshWorkspaces(background = false): Promise<void> {
  if (!state.session) return;
  if (refreshingWorkspaces) return;
  refreshingWorkspaces = true;
  let connectWorkspaceId: string | null = null;
  const previousDirectoryState = JSON.stringify([state.workspaces, state.devices]);
  const refresh = async () => {
    const devices = await control.devices();
    state.devices = devices.items;
    reconcileDeviceIdentity();
    if (!deviceId()) {
      state.configuration = null;
      state.nodes = [];
      state.workspaces = [];
      return;
    }
    const [configuration, nodes, result] = await Promise.all([
      state.configuration ? Promise.resolve(state.configuration) : control.configuration(),
      control.nodes(),
      control.workspaceCommand({
        command: 'list',
        params: { cursor: null, limit: 100 },
      }),
    ]);
    state.configuration = configuration;
    state.nodes = nodes.items;
    state.workspaces = workspaceList(result);
    if (!state.selected && pendingWorkspaceId) {
      const target = state.workspaces.find(item => item.workspaceId === pendingWorkspaceId);
      if (target) connectWorkspaceId = target.workspaceId;
    }
    if (state.selected) {
      state.selected =
        state.workspaces.find(item => item.workspaceId === state.selected?.workspaceId) ?? null;
      if (state.selected?.status === 'ready' && !state.transport) {
        connectWorkspaceId = state.selected.workspaceId;
      }
      if (state.selected?.status !== 'ready' && state.transport) {
        state.controller?.disconnect();
        state.sessionAdapter?.close();
        state.controller = null;
        state.transport = null;
        state.sessionAdapter = null;
        state.sessions = [];
        state.codingAgentAuthentication = null;
        state.selectedSessionId = null;
        clearWorkspaceTools();
      }
    }
  };
  try {
    if (background) {
      await refresh();
      if (previousDirectoryState !== JSON.stringify([state.workspaces, state.devices])) render();
    } else {
      await execute(refresh);
    }
  } catch (error) {
    state.error = error instanceof Error ? error.message : String(error);
    render();
  } finally {
    refreshingWorkspaces = false;
  }
  if (connectWorkspaceId) await selectWorkspace(connectWorkspaceId);
}

async function selectWorkspace(workspaceId: string): Promise<void> {
  if (pendingWorkspaceId && workspaceId !== pendingWorkspaceId) {
    pendingWorkspaceId = null;
    pendingSessionId = null;
  }
  state.controller?.disconnect();
  state.sessionAdapter?.close();
  state.selected = state.workspaces.find(item => item.workspaceId === workspaceId) ?? null;
  state.events = [];
  state.controller = null;
  state.transport = null;
  state.sessionAdapter = null;
  state.sessions = [];
  state.codingAgentAuthentication = null;
  state.selectedSessionId = null;
  clearWorkspaceTools();
  render();
  if (!state.selected || state.selected.status !== 'ready') return;
  await execute(async () => {
    const selectedId = state.selected?.workspaceId;
    if (!selectedId) return;
    const transport = new RuntimeHttpTransport(
      id => control.workspaceConnection(id),
      fetch,
      relayConnectionRequestPort,
    );
    const sessionAdapter = new WorkspaceHttpSessionAdapter(
      selectedId,
      id => control.workspaceConnection(id),
      control,
      pendingMessages,
      fetch,
      relayConnectionRequestPort,
    );
    const controller = new WorkspaceEventController(selectedId, transport, storage, notifications);
    controller.onEvent(event => {
      state.events = [
        event,
        ...state.events.filter(item => item.eventId !== event.eventId),
      ].slice(0, 200);
      render();
    });
    state.transport = transport;
    state.sessionAdapter = sessionAdapter;
    state.controller = controller;
    const [, sessions, directory] = await Promise.all([
      controller.connect(),
      sessionAdapter.listSessions(selectedId),
      transport.listFiles(selectedId, ''),
      refreshCodingAgentAuthentication(selectedId),
    ]);
    state.sessions = sessions;
    state.selectedSessionId =
      sessions.find(session => session.sessionId === pendingSessionId)?.sessionId ??
      sessions[0]?.sessionId ??
      null;
    state.directory = directory;
    if (workspaceId === pendingWorkspaceId) {
      pendingWorkspaceId = null;
      pendingSessionId = null;
      const location = new URL(window.location.href);
      location.searchParams.delete('workspaceId');
      location.searchParams.delete('sessionId');
      window.history.replaceState(null, '', location);
    }
  });
}

function updateConnection(data: FormData): void {
  state.controlUrl = String(data.get('controlUrl') ?? DEFAULT_CONTROL_URL).replace(/\/$/, '');
  localStorage.setItem(CONTROL_URL_KEY, state.controlUrl);
  control = new ControlPlaneClient(state.controlUrl, fetch, relayProofKeyThumbprintPort);
  state.session = null;
  state.authChallenge = null;
  state.authLoading = true;
  control.setSession(null);
  state.configuration = null;
  state.nodes = [];
  state.devices = [];
  state.selected = null;
  state.controller?.disconnect();
  state.sessionAdapter?.close();
  state.controller = null;
  state.transport = null;
  state.sessionAdapter = null;
  state.sessions = [];
  state.codingAgentAuthentication = null;
  state.selectedSessionId = null;
  clearWorkspaceTools();
  render();
  void restoreConsoleSession();
}

async function restoreConsoleSession(): Promise<void> {
  state.authLoading = true;
  render();
  try {
    state.session = await refresh(state.controlUrl);
    state.authChallenge = null;
    control.setSession(state.session);
  } catch {
    state.session = null;
    control.setSession(null);
  } finally {
    state.authLoading = false;
    render();
  }
  if (state.session) await refreshWorkspaces();
}

async function loginCurrentSession(data: FormData): Promise<void> {
  const consoleUrl = String(data.get('consoleUrl') ?? DEFAULT_CONTROL_URL).replace(/\/$/, '');
  const account = String(data.get('login') ?? '').trim();
  const password = String(data.get('password') ?? '');
  if (!account || !password) {
    state.error = '请输入账号和密码';
    render();
    return;
  }
  if (consoleUrl !== state.controlUrl) {
    state.controlUrl = consoleUrl;
    localStorage.setItem(CONTROL_URL_KEY, consoleUrl);
    control = new ControlPlaneClient(consoleUrl, fetch, relayProofKeyThumbprintPort);
  }
  state.loading = true;
  state.error = null;
  render();
  try {
    state.session = await login(state.controlUrl, account, password);
    state.authChallenge = null;
    control.setSession(state.session);
    await refreshWorkspaces();
  } catch (error) {
    if (error instanceof IdentityChallengeRequired) {
      state.authChallenge = error.challenge;
    } else {
      state.error = error instanceof Error ? error.message : String(error);
    }
  } finally {
    state.loading = false;
    render();
  }
}

async function verifyCurrentSession(data: FormData): Promise<void> {
  const challenge = state.authChallenge;
  const code = String(data.get('code') ?? '').trim();
  if (!challenge || !code) {
    state.error = '请输入身份验证码';
    render();
    return;
  }
  state.loading = true;
  state.error = null;
  render();
  try {
    state.session = await verifyProvider(state.controlUrl, challenge.provider, challenge.state, code);
    state.authChallenge = null;
    control.setSession(state.session);
    await refreshWorkspaces();
  } catch (error) {
    if (error instanceof IdentityChallengeRequired) state.authChallenge = error.challenge;
    state.error = error instanceof Error ? error.message : String(error);
  } finally {
    state.loading = false;
    render();
  }
}

async function logoutCurrentSession(): Promise<void> {
  const session = state.session;
  if (!session) return;
  await execute(async () => {
    await logout(state.controlUrl, session);
    state.session = null;
    state.authChallenge = null;
    control.setSession(null);
    state.workspaces = [];
    state.devices = [];
    state.selected = null;
    state.controller?.disconnect();
    state.sessionAdapter?.close();
  });
}

async function createWorkspace(data: FormData): Promise<void> {
  const session = state.session;
  if (!session || !hasPermission('code.workspaces.manage')) {
    state.error = '当前身份无权创建 Workspace';
    render();
    return;
  }
  const configuration = state.configuration;
  if (!configuration) {
    state.error = 'Control 尚未返回 Runtime 发布镜像配置';
    render();
    return;
  }
  const executionProfile = String(data.get('executionProfile'));
  const profile = configuration.runtimeProfiles.find(item => item.executionProfile === executionProfile);
  if (!profile) {
    state.error = '请选择 Control 发布的 Runtime 资源档位';
    render();
    return;
  }
  const workspaceDiskGiB = Number(data.get('workspaceDiskGiB'));
  const workspaceDiskBytes = workspaceDiskGiB * 1024 * 1024 * 1024;
  if (!Number.isInteger(workspaceDiskGiB) || workspaceDiskGiB < 1 || workspaceDiskBytes > profile.resources.volumeBytes) {
    state.error = 'Workspace 磁盘配额必须是正整数，且不能超过所选资源档位';
    render();
    return;
  }
  const command: WorkspaceCommand = {
    command: 'create',
    params: {
      commandId: commandId('create'),
      workspaceId: String(data.get('workspaceId')),
      preferredNodeId: null,
      spec: {
        displayName: String(data.get('displayName')),
        codingAgentProvider: 'codex-acp',
        codingAgentMode: 'smart_approve',
        requestedModelId: String(data.get('requestedModelId')).trim() || null,
        executionProfile,
        workspaceDiskBytes,
        repositoryBindingId: null,
        environmentId: null,
        budgetId: null,
        repository: null,
      },
    },
  };
  await execute(async () => {
    await control.workspaceCommand(command);
    getCreateDialog().close();
    await refreshWorkspaces();
  });
}

async function lifecycle(action: 'start' | 'stop' | 'sleep' | 'resume'): Promise<void> {
  const workspaceId = state.selected?.workspaceId;
  if (!workspaceId) return;
  await execute(async () => {
    await control.workspaceCommand({
      command: action,
      params: { commandId: commandId(action), workspaceId },
    });
    await refreshWorkspaces();
  });
}

async function newSession(): Promise<string | null> {
  const workspaceId = state.selected?.workspaceId;
  const adapter = state.sessionAdapter;
  if (!workspaceId || !adapter) return null;
  let created: string | null = null;
  const stopAuthenticationMonitor = monitorCodingAgentAuthentication(workspaceId);
  try {
    await execute(async () => {
      const sessionId = await adapter.startSession(workspaceId);
      created = sessionId;
      state.sessions = await adapter.listSessions(workspaceId);
      state.selectedSessionId = created;
    });
  } finally {
    stopAuthenticationMonitor();
    await refreshCodingAgentAuthentication(workspaceId);
  }
  return created;
}

function monitorCodingAgentAuthentication(workspaceId: string): () => void {
  let stopped = false;
  const poll = async () => {
    while (!stopped && state.selected?.workspaceId === workspaceId) {
      try {
        const authentication = await state.transport?.codingAgentAuthentication(workspaceId);
        if (authentication) {
          state.codingAgentAuthentication = authentication;
          render();
        }
      } catch {
        return;
      }
      await new Promise(resolve => window.setTimeout(resolve, 500));
    }
  };
  void poll();
  return () => {
    stopped = true;
  };
}

async function resolveCodingAgentAuthentication(decision: 'accept' | 'cancel'): Promise<void> {
  const workspaceId = state.selected?.workspaceId;
  const transport = state.transport;
  const challenge = state.codingAgentAuthentication?.challenge;
  if (!workspaceId || !transport || !challenge) return;
  if (decision === 'accept' && state.codingAgentAuthentication?.method === 'chat-gpt') {
    if (!('__TAURI_INTERNALS__' in window)) {
      state.error = 'Codex 浏览器 OAuth 需要 Domainry Code 桌面客户端接收本机回调。';
      render();
      return;
    }
    state.codingAgentAuthentication = {
      ...state.codingAgentAuthentication,
      state: 'authenticating',
    };
    render();
    let callbackPending = false;
    try {
      const rawQuery = await invokeDesktop<string>('desktop_codex_oauth_start', {
        authorizationUrl: challenge.url,
      });
      callbackPending = true;
      const html = await transport.forwardCodingAgentAuthenticationCallback(workspaceId, rawQuery);
      await invokeDesktop('desktop_codex_oauth_complete', { html, success: true });
      callbackPending = false;
      await refreshCodingAgentAuthentication(workspaceId);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (callbackPending) {
        await invokeDesktop('desktop_codex_oauth_complete', { html: message, success: false })
          .catch(() => undefined);
      }
      state.error = message;
      await refreshCodingAgentAuthentication(workspaceId);
    }
    return;
  }
  if (decision === 'accept') {
    window.open(challenge.url, '_blank', 'noopener,noreferrer');
  }
  try {
    state.codingAgentAuthentication = await transport.resolveCodingAgentAuthentication(
      workspaceId,
      { challengeId: challenge.challengeId, decision },
    );
    render();
  } catch (error) {
    state.error = error instanceof Error ? error.message : String(error);
    render();
  }
}

async function invokeDesktop<T = unknown>(
  command: string,
  args: Record<string, string | boolean>,
): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(command, args);
}

async function refreshCodingAgentAuthentication(workspaceId: string): Promise<void> {
  try {
    const authentication = await state.transport?.codingAgentAuthentication(workspaceId);
    if (authentication) state.codingAgentAuthentication = authentication;
  } catch {
    state.codingAgentAuthentication = null;
  }
  render();
}

async function sendPrompt(form: HTMLFormElement, data: FormData): Promise<void> {
  const workspaceId = state.selected?.workspaceId;
  const adapter = state.sessionAdapter;
  const text = String(data.get('prompt') ?? '').trim();
  if (!workspaceId || !adapter || !text) return;
  let sessionId = state.selectedSessionId;
  if (!sessionId) sessionId = await newSession();
  if (!sessionId) return;
  state.promptDraft = '';
  form.reset();
  const active = activeRun();
  const operation = active
    ? adapter.steer(sessionId, active.runId, text)
    : adapter.prompt(sessionId, text);
  const stopAuthenticationMonitor = monitorCodingAgentAuthentication(workspaceId);
  void operation
    .catch(error => {
      state.promptDraft = text;
      state.error = error instanceof Error ? error.message : String(error);
      render();
    })
    .finally(async () => {
      stopAuthenticationMonitor();
      await refreshCodingAgentAuthentication(workspaceId);
    });
}

async function stopRun(): Promise<void> {
  const sessionId = state.selectedSessionId;
  const adapter = state.sessionAdapter;
  const active = activeRun();
  if (!sessionId || !adapter || !active) return;
  await execute(() => adapter.stop(sessionId, active.runId));
}

async function loadWorkspaceTool(): Promise<void> {
  const workspaceId = state.selected?.workspaceId;
  const transport = state.transport;
  if (!workspaceId || !transport) return;
  await execute(async () => {
    if (state.tool === 'files') {
      state.directory = await transport.listFiles(workspaceId, state.directory?.path ?? '');
      return;
    }
    if (state.tool === 'diff') {
      state.diff = await transport.diff(workspaceId);
      return;
    }
    if (state.tool === 'git') {
      state.git = await transport.gitStatus(workspaceId);
      return;
    }
    if (state.tool === 'pr') {
      state.pullRequest = await transport.pullRequest(workspaceId);
      return;
    }
    if (state.tool === 'logs') {
      state.serviceLog = await transport.serviceLog(workspaceId);
    }
  });
}

async function openWorkspaceEntry(path: string, kind: string): Promise<void> {
  const workspaceId = state.selected?.workspaceId;
  const transport = state.transport;
  if (!workspaceId || !transport || !path) return;
  await execute(async () => {
    if (kind === 'directory') {
      state.directory = await transport.listFiles(workspaceId, path);
      state.file = null;
    } else {
      state.file = await transport.readFile(workspaceId, path);
    }
  });
}

async function openParentDirectory(): Promise<void> {
  const workspaceId = state.selected?.workspaceId;
  const transport = state.transport;
  const current = state.directory?.path;
  if (!workspaceId || !transport || !current) return;
  const parent = current.split('/').slice(0, -1).join('/');
  await execute(async () => {
    state.directory = await transport.listFiles(workspaceId, parent);
    state.file = null;
  });
}

async function runTerminal(data: FormData): Promise<void> {
  const workspaceId = state.selected?.workspaceId;
  const transport = state.transport;
  const command = String(data.get('command') ?? '').trim();
  if (!workspaceId || !transport || !command) return;
  await execute(async () => {
    state.terminal = await transport.runTerminal(workspaceId, {
      command,
      cwd: state.directory?.path || null,
      timeoutSeconds: 60,
    });
    state.terminalDraft = '';
  });
}

function clearWorkspaceTools(): void {
  state.tool = 'files';
  state.directory = null;
  state.file = null;
  state.diff = null;
  state.git = null;
  state.pullRequest = null;
  state.terminal = null;
  state.serviceLog = null;
  state.promptDraft = '';
  state.terminalDraft = '';
  state.codingAgentAuthentication = null;
}

function activeRun(): { runId: string } | null {
  if (!state.controller || !state.selectedSessionId) return null;
  return (
    [...state.controller.runs.runs.values()].find(
      run =>
        run.sessionId === state.selectedSessionId &&
        (run.status === 'queued' ||
          run.status === 'running' ||
          run.status === 'awaiting_input'),
    ) ?? null
  );
}

async function deleteWorkspace(): Promise<void> {
  const workspaceId = state.selected?.workspaceId;
  if (!workspaceId) return;
  const deleteData = getDeleteDialog().querySelector<HTMLInputElement>('[name="deleteData"]')?.checked ?? false;
  await execute(async () => {
    await control.workspaceCommand({
      command: 'delete',
      params: { commandId: commandId('delete'), workspaceId, deleteData },
    });
    getDeleteDialog().close();
    state.selected = null;
    state.controller?.disconnect();
    state.sessionAdapter?.close();
    clearWorkspaceTools();
    await refreshWorkspaces();
  });
}

async function resolveApproval(
  approvalId: string,
  decision: ApprovalDecision,
): Promise<void> {
  const workspaceId = state.selected?.workspaceId;
  const request = pendingApprovals().find(item => item.approvalId === approvalId);
  if (!workspaceId || !request || !state.transport) return;
  await execute(async () => {
    const command = {
      commandId: commandId('approval'),
      approvalId: request.approvalId,
      expectedVersion: request.version,
      deviceId: deviceId(),
      decision,
      respondedAt: Date.now(),
    } as const;
    await state.transport?.resolveApproval(workspaceId, command);
  });
}

async function pairCurrentDevice(): Promise<void> {
  const current = state.devices.find(device => device.id === deviceId());
  if (current) {
    if (!window.confirm('从 Console 移除此安装登记？之后需要重新登记并由管理员重新授予可信级别。')) return;
    await execute(async () => {
      await control.removeDevice(current);
      localStorage.removeItem(DEVICE_ID_KEY);
      state.devices = (await control.devices()).items;
      state.workspaces = [];
    });
    return;
  }
  const displayName =
    window.prompt('设备名称', navigator.platform || 'Domainry device')?.trim() ?? '';
  if (!displayName) return;
  await execute(async () => {
    const request = await createDeviceRegistration(displayName, clientPlatform(), installationId());
    const registered = await control.registerDevice(request);
    localStorage.setItem(DEVICE_ID_KEY, registered.id);
    state.devices = (await control.devices()).items;
    await refreshWorkspaces();
  });
}

async function execute(work: () => Promise<void>): Promise<void> {
  state.loading = true;
  state.error = null;
  render();
  try {
    await work();
  } catch (error) {
    state.error = error instanceof Error ? error.message : String(error);
  } finally {
    state.loading = false;
    render();
  }
}

function render(): void {
  if (state.authLoading) {
    app.innerHTML = '<main class="auth-screen"><div class="auth-card"><span class="brand-mark">D</span><strong>正在恢复 Console 会话…</strong></div></main>';
    return;
  }
  if (!state.session && state.authChallenge) {
    const destination = state.authChallenge.masked_destination
      ? `<small>验证码已发送到 ${escapeHtml(state.authChallenge.masked_destination)}</small>`
      : '';
    app.innerHTML = `<main class="auth-screen">
      <form id="verify-login-form" class="auth-card">
        <span class="brand-mark">D</span>
        <div><span class="eyebrow">Identity verification</span><h1>完成身份验证</h1><p>密码已经验证，请完成 ${escapeHtml(state.authChallenge.provider)} 的第二因子后进入编码环境。</p></div>
        ${state.error ? `<div class="error-banner" role="alert">${escapeHtml(state.error)}</div>` : ''}
        <label><span>身份验证码</span><input name="code" inputmode="numeric" autocomplete="one-time-code" autofocus required />${destination}</label>
        <button type="submit" ${state.loading ? 'disabled' : ''}>${state.loading ? '正在验证…' : '验证并登录'}</button>
        <button class="quiet" type="button" data-action="cancel-auth-challenge">返回密码登录</button>
      </form>
    </main>`;
    return;
  }
  if (!state.session) {
    app.innerHTML = `<main class="auth-screen">
      <form id="login-form" class="auth-card">
        <span class="brand-mark">D</span>
        <div><span class="eyebrow">Domainry Engineer</span><h1>进入编码环境</h1><p>使用 Console 身份连接本地、云端或企业 Workspace。</p></div>
        ${state.error ? `<div class="error-banner" role="alert">${escapeHtml(state.error)}</div>` : ''}
        <label><span>Console 地址</span><input name="consoleUrl" value="${escapeHtml(state.controlUrl)}" required /></label>
        <label><span>账号</span><input name="login" type="email" autocomplete="username" value="admin@example.com" required /></label>
        <label><span>密码</span><input name="password" type="password" autocomplete="current-password" required /></label>
        <button type="submit" ${state.loading ? 'disabled' : ''}>${state.loading ? '正在登录…' : '登录'}</button>
      </form>
    </main>`;
    return;
  }
  if (!hasPermission('code.sessions.get')) {
    app.innerHTML = `<main class="auth-screen">
      <section class="auth-card">
        <span class="brand-mark">D</span>
        <div><span class="eyebrow">Domainry Engineer</span><h1>没有工程师模块权限</h1><p>当前账号已登录，但有效 Capability 中不包含 <code>code.sessions.get</code>。请由企业管理员分配工程师角色后重试。</p></div>
        <button type="button" data-action="logout">退出</button>
      </section>
    </main>`;
    return;
  }
  app.innerHTML = `
    <header class="topbar">
      <a class="brand" href="./index.html" aria-label="Domainry Code">
        <span class="brand-mark">D</span>
        <span><strong>Domainry</strong><small>Code Workspace</small></span>
      </a>
      <button class="quiet device-trust-button" type="button" data-action="pair-device" title="${deviceActionLabel()}">${deviceActionLabel()}</button>
      <button class="quiet" type="button" data-action="logout">退出</button>
      <form id="connection-form" class="connection-form">
        <span class="status-dot ${state.error ? 'error' : ''}"></span>
        <input name="controlUrl" aria-label="Console 地址" value="${escapeHtml(state.controlUrl)}" />
        <button class="quiet" type="submit">连接</button>
      </form>
    </header>
    <main class="layout">
      <aside class="sidebar">
        <div class="section-heading">
          <div><span class="eyebrow">Engineering</span><h1>工作空间</h1></div>
          <button class="icon-button" data-action="refresh" title="刷新">↻</button>
        </div>
        ${hasPermission('code.workspaces.manage') ? '<button class="create-button" data-action="open-create"><span>＋</span> 新建 Workspace</button>' : ''}
        <div class="workspace-list">
          ${state.workspaces.length ? state.workspaces.map(workspaceItem).join('') : emptyWorkspaces()}
        </div>
      </aside>
      <section class="content">
        ${state.error ? `<div class="error-banner" role="alert">${escapeHtml(state.error)}</div>` : ''}
        ${state.selected ? workspaceDetail(state.selected) : welcome()}
      </section>
    </main>
    ${hasPermission('code.workspaces.manage') ? createDialog() : ''}
    ${hasPermission('code.workspaces.manage') && state.selected ? deleteDialog(state.selected) : ''}
    ${state.loading ? '<div class="loading-bar" role="status" aria-label="正在加载"></div>' : ''}
  `;
}

function hasPermission(key: string): boolean {
  return state.session?.permissions.some(permission => permission.split(';', 1)[0] === key) ?? false;
}

function workspaceItem(workspace: Workspace): string {
  const active = state.selected?.workspaceId === workspace.workspaceId ? 'active' : '';
  return `<button class="workspace-item ${active}" data-action="select" data-workspace-id="${escapeHtml(workspace.workspaceId)}">
    <span class="workspace-glyph">${escapeHtml(workspace.spec.displayName.slice(0, 1).toUpperCase())}</span>
    <span class="workspace-copy"><strong>${escapeHtml(workspace.spec.displayName)}</strong><small>${escapeHtml(workspace.workspaceId)}</small></span>
    <span class="status-pill ${workspace.status}">${statusLabel(workspace.status)}</span>
  </button>`;
}

function workspaceDetail(workspace: Workspace): string {
  const node = state.nodes.find(item => item.nodeId === workspace.assignedNodeId);
  const profile = state.configuration?.runtimeProfiles.find(item => item.executionProfile === workspace.spec.executionProfile);
  return `<div class="workspace-header">
      <div><span class="eyebrow">Workspace / ${escapeHtml(workspace.workspaceId)}</span><h2>${escapeHtml(workspace.spec.displayName)}</h2></div>
      <div class="actions">${workspaceActions(workspace)}</div>
    </div>
    <div class="metric-grid">
      <article><span>状态</span><strong>${statusLabel(workspace.status)}</strong><small>${node ? `${escapeHtml(node.displayName)} · ${nodeStatusLabel(node)}` : workspace.assignedNodeId ? `Node · ${escapeHtml(workspace.assignedNodeId)}` : '等待 Node'}</small></article>
      <article><span>Runtime</span><strong>${workspace.activeRuntimeId ? '已分配' : '未创建'}</strong><small>${escapeHtml(workspace.activeRuntimeId ?? '—')}</small></article>
      <article><span>资源</span><strong>${profile ? `${profile.resources.cpuMillis / 1000} CPU · ${formatBytes(profile.resources.memoryBytes)}` : escapeHtml(workspace.spec.executionProfile)}</strong><small>${formatBytes(workspace.spec.workspaceDiskBytes)} Workspace 配额${profile ? ` · PID ${profile.resources.pidsLimit}` : ''}</small></article>
    </div>
    ${codingAgentAuthenticationCard()}
    <div class="workbench-grid">
      <section class="panel event-panel">
        <div class="panel-heading"><div><span class="eyebrow">Live stream</span><h3>${state.selectedSessionId ? 'Agent 对话' : '执行事件'}</h3></div><span class="live-indicator">${workspace.status === 'ready' ? '实时' : '暂停'}</span></div>
        <div class="event-list">${state.selectedSessionId ? conversationTimeline() : eventTimeline()}</div>
        ${promptComposer(workspace)}
      </section>
      <div class="side-stack">
        <section class="panel session-panel">
          <div class="panel-heading"><div><span class="eyebrow">Agent threads</span><h3>Sessions</h3></div><button class="icon-button" data-action="new-session" title="新建 Session">＋</button></div>
          <div class="session-list">${sessionCards()}</div>
        </section>
        <section class="panel approval-panel">
          <div class="panel-heading"><div><span class="eyebrow">Human in the loop</span><h3>待审批</h3></div><strong>${pendingApprovals().length}</strong></div>
          <div class="approval-list">${approvalCards()}</div>
        </section>
      </div>
    </div>
    ${workspaceTools(workspace)}`;
}

function codingAgentAuthenticationCard(): string {
  const authentication = state.codingAgentAuthentication;
  if (!authentication) return '';
  if (authentication.state === 'idle') {
    const action = state.sessions.length === 0 ? '连接 Codex 并创建 Session' : '重新连接并创建 Session';
    return `<section class="coding-agent-authentication" role="status">
      <div><span class="eyebrow">Codex account</span><strong>Codex 尚未连接</strong><p>登录凭证只保存在当前 Workspace Runtime 内存中；Runtime 重启后需要重新登录。</p></div>
      <div class="actions"><button type="button" data-action="new-session">${action}</button></div>
    </section>`;
  }
  if (authentication.state === 'authenticated') {
    return `<section class="coding-agent-authentication" role="status">
      <div><span class="eyebrow">Codex account</span><strong>Codex 已连接</strong><p>当前 Workspace Runtime 可以使用你的 ChatGPT 账号；凭证不会写入 Workspace 或暴露给 Agent Shell。</p></div>
    </section>`;
  }
  const challenge = authentication.challenge;
  if (challenge && authentication.state === 'awaiting_user') {
    return `<section class="coding-agent-authentication" role="status">
      <div><span class="eyebrow">Codex account</span><strong>登录 Codex 后开始编程</strong><p>${escapeHtml(challenge.message)}</p></div>
      <div class="actions"><button type="button" data-action="accept-coding-agent-authentication">打开 ChatGPT 登录</button><button class="quiet" type="button" data-action="cancel-coding-agent-authentication">取消</button></div>
    </section>`;
  }
  if (challenge && authentication.state === 'authenticating') {
    return `<section class="coding-agent-authentication" role="status"><div><span class="eyebrow">Codex account</span><strong>等待 ChatGPT 确认登录</strong><p>${escapeHtml(challenge.message)}</p></div></section>`;
  }
  if (authentication.state === 'failed') {
    return `<section class="coding-agent-authentication error" role="alert"><div><strong>Codex 登录失败</strong><p>${escapeHtml(authentication.error ?? '请重新新建 Session 发起登录。')}</p></div></section>`;
  }
  return '<section class="coding-agent-authentication" role="status"><div><strong>正在确认 Codex 登录…</strong><p>请在刚打开的 ChatGPT 页面完成登录，完成后会自动继续创建 Session。</p></div></section>';
}

function workspaceTools(workspace: Workspace): string {
  if (workspace.status !== 'ready') return '';
  const tabs: WorkspaceTool[] = ['files', 'diff', 'git', 'pr', 'terminal', 'logs'];
  return `<section class="panel workspace-tools">
    <div class="tool-tabs">
      <div>${tabs.map(tool => `<button class="${state.tool === tool ? 'active' : ''}" data-action="open-tool" data-tool="${tool}">${toolLabel(tool)}</button>`).join('')}</div>
      <button class="icon-button" data-action="refresh-tool" title="刷新">↻</button>
    </div>
    <div class="tool-body">${workspaceToolBody()}</div>
  </section>`;
}

function workspaceToolBody(): string {
  if (state.tool === 'files') return fileBrowser();
  if (state.tool === 'diff') {
    if (!state.diff) return toolEmpty('点击刷新读取工作区 Diff');
    return state.diff.patch
      ? `<pre class="code-view">${escapeHtml(state.diff.patch)}</pre>${state.diff.truncated ? '<small>Diff 已截断</small>' : ''}`
      : toolEmpty('当前没有已跟踪文件变更');
  }
  if (state.tool === 'git') {
    if (!state.git) return toolEmpty('点击刷新读取 Git 状态');
    return `<div class="git-summary"><span>分支<strong>${escapeHtml(state.git.branch ?? '—')}</strong></span><span>HEAD<strong>${escapeHtml(state.git.head?.slice(0, 12) ?? '—')}</strong></span><span>Remote<strong>${escapeHtml(state.git.remoteUrl ?? '—')}</strong></span></div>
      <div class="change-list">${state.git.changes.length ? state.git.changes.map(change => `<div><code>${escapeHtml(change.status)}</code><span>${escapeHtml(change.path)}</span></div>`).join('') : toolEmpty('工作区干净')}</div>`;
  }
  if (state.tool === 'pr') {
    if (!state.pullRequest) return toolEmpty('点击刷新读取当前分支的 PR');
    const pullRequest = state.pullRequest.pullRequest;
    if (!pullRequest) {
      return toolEmpty(state.pullRequest.message ?? '当前分支没有 PR');
    }
    return `<div class="git-summary"><span>PR<strong>#${pullRequest.number}</strong></span><span>状态<strong>${escapeHtml(pullRequest.state)}${pullRequest.isDraft ? ' · Draft' : ''}</strong></span><span>分支<strong>${escapeHtml(pullRequest.headRefName)} → ${escapeHtml(pullRequest.baseRefName)}</strong></span></div>
      <div class="change-list"><div><code>PR</code><a href="${escapeHtml(pullRequest.url)}" target="_blank" rel="noreferrer">${escapeHtml(pullRequest.title)}</a></div></div>`;
  }
  if (state.tool === 'logs') {
    if (!state.serviceLog) return toolEmpty('点击刷新读取 Runtime 服务日志');
    return `<div class="log-header"><strong>${escapeHtml(state.serviceLog.path)}</strong><small>${formatCompactBytes(state.serviceLog.sizeBytes)}${state.serviceLog.truncated ? ' · 显示末尾 1 MiB' : ''}</small></div><pre class="code-view">${escapeHtml(state.serviceLog.content)}</pre>`;
  }
  return terminalPanel();
}

function fileBrowser(): string {
  const directory = state.directory;
  if (!directory) return toolEmpty('Runtime 文件列表尚未加载');
  const breadcrumb = directory.path || '/workspace';
  const entries = directory.entries
    .map(entry => `<button data-action="open-file" data-path="${escapeHtml(entry.path)}" data-kind="${entry.kind}">
      <span>${entry.kind === 'directory' ? '▸' : entry.kind === 'symlink' ? '↗' : '·'}</span><strong>${escapeHtml(entry.name)}</strong><small>${entry.kind === 'file' ? formatCompactBytes(entry.sizeBytes) : entry.kind}</small>
    </button>`)
    .join('');
  return `<div class="file-browser"><div class="file-tree"><header><button class="icon-button" data-action="parent-directory" ${directory.path ? '' : 'disabled'}>←</button><code>${escapeHtml(breadcrumb)}</code></header>${entries || toolEmpty('这个目录是空的')}</div>
    <div class="file-preview">${filePreview()}</div></div>`;
}

function filePreview(): string {
  if (!state.file) return toolEmpty('选择文件查看内容');
  if (state.file.encoding === 'base64') {
    return toolEmpty(`二进制文件 · ${formatCompactBytes(state.file.sizeBytes)}`);
  }
  return `<header><strong>${escapeHtml(state.file.path)}</strong><small>${formatCompactBytes(state.file.sizeBytes)}${state.file.truncated ? ' · 已截断' : ''}</small></header><pre class="code-view">${escapeHtml(state.file.content)}</pre>`;
}

function terminalPanel(): string {
  const result = state.terminal;
  return `<form id="terminal-form" class="terminal-form"><span>$</span><input name="command" required autocomplete="off" placeholder="在 /workspace 内运行命令" value="${escapeHtml(state.terminalDraft)}" /><button type="submit">运行</button></form>
    <div class="terminal-output">${result ? `<header><span>exit ${result.exitCode ?? 'signal'}</span>${result.truncated ? '<small>输出已截断</small>' : ''}</header><pre>${escapeHtml([result.stdout, result.stderr].filter(Boolean).join('\n'))}</pre>` : toolEmpty('命令只在隔离 Runtime 的 /workspace 内执行')}</div>`;
}

function toolLabel(tool: WorkspaceTool): string {
  return { files: '文件', diff: 'Diff', git: 'Git', pr: 'PR', terminal: '终端', logs: '服务日志' }[tool];
}

function toolEmpty(message: string): string {
  return `<div class="empty-state compact"><span>${escapeHtml(message)}</span></div>`;
}

function promptComposer(workspace: Workspace): string {
  if (workspace.status !== 'ready') return '';
  const active = activeRun();
  return `<form id="prompt-form" class="prompt-form">
    <textarea name="prompt" required placeholder="告诉编码 Agent 要做什么；Run 进行中发送会自动 Steer…">${escapeHtml(state.promptDraft)}</textarea>
    <div><span>${state.selectedSessionId ? `Session · ${escapeHtml(state.selectedSessionId)}` : '发送后自动创建 Session'}</span>
    ${active ? '<button type="button" class="quiet" data-action="stop-run">停止 Run</button>' : ''}<button type="submit">${active ? '追加指令' : '发送'}</button></div>
  </form>`;
}

function sessionCards(): string {
  if (state.sessions.length === 0) {
    return '<div class="empty-state compact"><strong>还没有 Session</strong><span>新建 Session 后即可发送编码任务。</span></div>';
  }
  return state.sessions
    .map(session => `<button class="session-item ${state.selectedSessionId === session.sessionId ? 'active' : ''}" data-action="select-session" data-session-id="${escapeHtml(session.sessionId)}">
      <strong>${escapeHtml(session.title)}</strong><small>${escapeHtml(session.updatedAt ? new Date(session.updatedAt).toLocaleString() : session.sessionId)}</small>
    </button>`)
    .join('');
}

function workspaceActions(workspace: Workspace): string {
  if (!hasPermission('code.workspaces.manage')) return '';
  if (workspace.status === 'stopped' || workspace.status === 'failed') {
    return '<button data-action="start">启动</button><button class="danger" data-action="delete">删除</button>';
  }
  if (workspace.status === 'pending') {
    return '<button class="quiet" disabled>等待调度</button><button class="danger" data-action="delete">删除</button>';
  }
  if (workspace.status === 'sleeping') {
    return '<button data-action="resume">恢复</button><button class="danger" data-action="delete">删除</button>';
  }
  if (workspace.status === 'ready') {
    return '<button class="quiet" data-action="sleep">休眠</button><button class="quiet" data-action="stop">停止</button>';
  }
  return '<button class="quiet" disabled>状态切换中</button>';
}

function eventTimeline(): string {
  if (state.events.length === 0) {
    return '<div class="empty-state"><strong>还没有 Runtime 事件</strong><span>启动 Workspace 后，这里会从 event_seq 自动补拉并实时更新。</span></div>';
  }
  return state.events
    .map(
      event => `<article class="event-row">
        <span class="event-sequence">#${event.sequence}</span>
        <div><strong>${eventLabel(event)}</strong><small>${new Date(event.occurredAt).toLocaleString()}</small></div>
        <code>${escapeHtml(event.sessionId ?? 'workspace')}</code>
      </article>`,
    )
    .join('');
}

function conversationTimeline(): string {
  const messages = state.events
    .filter(
      event =>
        event.sessionId === state.selectedSessionId &&
        event.data.event === 'agent_session_update',
    )
    .reverse()
    .map(event => messageFromEvent(event))
    .filter((message): message is ConversationMessage => message !== null);
  if (messages.length === 0) {
    return '<div class="empty-state"><strong>开始一个编码任务</strong><span>发送指令后，用户消息、Agent 回复和工具调用会从 Event Log 恢复到这里。</span></div>';
  }
  return messages
    .map(message => `<article class="chat-message ${message.role}">
      <div><span>${escapeHtml(message.role)}</span><small>${new Date(message.occurredAt).toLocaleTimeString()}</small></div>
      <p>${escapeHtml(message.text)}</p>
    </article>`)
    .join('');
}

interface ConversationMessage {
  role: string;
  text: string;
  occurredAt: number;
}

function messageFromEvent(event: WorkspaceEvent): ConversationMessage | null {
  if (event.data.event !== 'agent_session_update') return null;
  const body = event.data.payload.update.body;
  if (!isRecord(body) || typeof body.role !== 'string' || !Array.isArray(body.content)) return null;
  const text = body.content
    .map(blockText)
    .filter((part): part is string => Boolean(part))
    .join('\n\n');
  if (!text) return null;
  return { role: body.role, text, occurredAt: event.occurredAt };
}

function blockText(block: unknown): string | null {
  if (!isRecord(block) || typeof block.type !== 'string') return null;
  if (block.type === 'text' && typeof block.text === 'string') return block.text;
  if (block.type === 'thinking' && typeof block.thinking === 'string') {
    return `Thinking\n${block.thinking}`;
  }
  if (block.type === 'error' && typeof block.message === 'string') return `Error: ${block.message}`;
  if (block.type === 'toolRequest') return `Tool request · ${toolName(block.toolCall)}`;
  if (block.type === 'toolResponse') return `Tool response · ${String(block.id ?? '')}`;
  if (block.type === 'actionRequired') return '等待用户操作';
  return null;
}

function toolName(value: unknown): string {
  if (!isRecord(value)) return 'unknown';
  if (typeof value.name === 'string') return value.name;
  if (isRecord(value.Ok) && typeof value.Ok.name === 'string') return value.Ok.name;
  return 'unknown';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function approvalCards(): string {
  const approvals = pendingApprovals();
  if (approvals.length === 0) {
    return '<div class="empty-state compact"><strong>无需处理</strong><span>Agent 请求工具权限时会显示在这里。</span></div>';
  }
  return approvals
    .map(
      request => `<article class="approval-card">
        <div><span class="risk">approval</span><strong>${escapeHtml(request.title)}</strong></div>
        <p>${escapeHtml(request.description)}</p>
        <footer><button class="quiet" data-action="deny" data-approval-id="${escapeHtml(request.approvalId)}">拒绝</button><button data-action="approve" data-approval-id="${escapeHtml(request.approvalId)}">允许一次</button></footer>
      </article>`,
    )
    .join('');
}

function pendingApprovals(): ApprovalRequest[] {
  return state.controller ? [...state.controller.approvals.pending.values()] : [];
}

function currentDeviceTrusted(): boolean {
  const current = deviceId();
  return state.devices.some(device => device.id === current && device.trustLevel === 'trusted');
}

function deviceActionLabel(): string {
  const current = state.devices.find(device => device.id === deviceId());
  if (!current) return '登记本机';
  if (current.trustLevel === 'trusted') return '本机可信';
  if (current.trustLevel === 'revoked') return '本机已撤销';
  if (current.trustLevel === 'restricted') return '本机受限';
  return '本机已登记';
}

function createDialog(): string {
  const runtimeImage = state.configuration?.runtimeImage;
  const image = runtimeImage
    ? `${runtimeImage.reference}@${runtimeImage.digest}`
    : '等待 Control 配置';
  const profiles = state.configuration?.runtimeProfiles ?? [];
  return `<dialog id="create-dialog">
    <form id="create-form" class="create-form">
      <div class="dialog-heading"><div><span class="eyebrow">New environment</span><h2>创建 Workspace</h2></div><button type="button" class="icon-button" data-action="close-create">×</button></div>
      <label>名称<input name="displayName" required placeholder="Customer API" /></label>
      <label>资源档位<select name="executionProfile" required>${profiles.map(profile => `<option value="${escapeHtml(profile.executionProfile)}">${escapeHtml(profile.executionProfile)} · ${profile.resources.cpuMillis / 1000} CPU / ${Math.round(profile.resources.memoryBytes / 1024 / 1024 / 1024)} GiB</option>`).join('')}</select></label>
      <label>指定模型 ID（可选）<input name="requestedModelId" placeholder="留空时按企业策略路由" /></label>
      <label>Workspace ID<input name="workspaceId" required value="workspace_${crypto.randomUUID().slice(0, 8)}" pattern="[A-Za-z0-9_-]+" /></label>
      <label>磁盘硬配额（GiB）<input name="workspaceDiskGiB" type="number" min="1" max="1024" step="1" value="20" required /></label>
      <p>Runtime 发布镜像：<code>${escapeHtml(image)}</code></p>
      <p>租户、用户、Runtime 镜像、资源上限与 Node 调度全部由 Control 从可信会话和服务端策略派生，客户端不能覆盖。Workspace 只选择已发布资源档位；代码和 Session 保存在该用户独立 Volume 中。</p>
      <footer><button type="button" class="quiet" data-action="close-create">取消</button><button type="submit">创建</button></footer>
    </form>
  </dialog>`;
}

function deleteDialog(workspace: Workspace): string {
  return `<dialog id="delete-dialog">
    <form class="create-form" method="dialog">
      <div class="dialog-heading"><div><span class="eyebrow">Delete workspace</span><h2>删除 ${escapeHtml(workspace.spec.displayName)}</h2></div><button type="button" class="icon-button" data-action="close-delete">×</button></div>
      <p>删除后 Control 不再展示此 Workspace。默认保留用户 Volume 中的目录，便于使用相同 Workspace ID 恢复。</p>
      <label class="checkbox-row"><input name="deleteData" type="checkbox" /> 同时删除 Workspace 目录和其中的数据</label>
      <footer><button type="button" class="quiet" data-action="close-delete">取消</button><button type="button" class="danger" data-action="confirm-delete">确认删除</button></footer>
    </form>
  </dialog>`;
}

function welcome(): string {
  const instruction = hasPermission('code.workspaces.manage')
    ? '选择一个 Workspace，或创建新的持久化开发环境。'
    : '选择企业管理员已授权给你的 Workspace。';
  return `<div class="welcome"><span class="welcome-index">01 / WORKSPACE</span><h2>你的编程环境，<br />不属于某一台设备。</h2><p>${instruction}电脑、浏览器和手机看到的是同一条 Run 与事件流。</p><div class="principles"><span>持久 Volume</span><span>隔离 Runtime</span><span>多端续接</span></div></div>`;
}

function emptyWorkspaces(): string {
  return hasPermission('code.workspaces.manage')
    ? '<div class="empty-workspaces">没有 Workspace<br /><small>创建后由 Control 调度到可用 Node</small></div>'
    : '<div class="empty-workspaces">没有可访问的 Workspace<br /><small>请联系企业管理员完成环境与范围授权</small></div>';
}

function workspaceList(result: WorkspaceCommandResult): Workspace[] {
  if (result.result !== 'workspace_list') {
    throw new Error(`Unexpected Control response: ${result.result}`);
  }
  return result.data.items;
}

function eventLabel(event: WorkspaceEvent): string {
  return event.data.event.replaceAll('_', ' ');
}

function commandId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`;
}

function deviceId(): string {
  return localStorage.getItem(DEVICE_ID_KEY) ?? '';
}

function installationId(): string {
  const existing = localStorage.getItem(INSTALLATION_ID_KEY);
  if (existing) return existing;
  const id = `installation_${crypto.randomUUID()}`;
  localStorage.setItem(INSTALLATION_ID_KEY, id);
  return id;
}

function reconcileDeviceIdentity(): void {
  const stored = deviceId();
  if (stored && state.devices.some(device => device.id === stored)) return;
  const matched = state.devices.find(device => device.installationId === installationId());
  if (matched) localStorage.setItem(DEVICE_ID_KEY, matched.id);
  else localStorage.removeItem(DEVICE_ID_KEY);
}

function clientPlatform(): ConsoleDevice['platform'] {
  if ('__TAURI_INTERNALS__' in window) return 'desktop';
  return window.matchMedia('(max-width: 720px)').matches ? 'mobile' : 'web';
}

async function notify(title: string, body: string): Promise<void> {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'default') await Notification.requestPermission();
  if (Notification.permission === 'granted') {
    new Notification(title, { body, icon: '/icon.svg' });
  }
}

function getCreateDialog(): HTMLDialogElement {
  const dialog = document.querySelector<HTMLDialogElement>('#create-dialog');
  if (!dialog) throw new Error('Create dialog is missing');
  return dialog;
}

function getDeleteDialog(): HTMLDialogElement {
  const dialog = document.querySelector<HTMLDialogElement>('#delete-dialog');
  if (!dialog) throw new Error('Delete dialog is missing');
  return dialog;
}

function statusLabel(status: Workspace['status']): string {
  return {
    pending: '待启动',
    starting: '启动中',
    ready: '运行中',
    stopping: '停止中',
    stopped: '已停止',
    sleeping: '休眠',
    unavailable: '不可用',
    failed: '失败',
    deleting: '删除中',
  }[status];
}

function nodeStatusLabel(node: NodeSummary): string {
  if (node.status === 'sleeping' && node.placement.kind === 'local') return '本地电脑休眠';
  return {
    online: '在线',
    busy: '忙碌',
    sleeping: '休眠',
    offline: '离线',
  }[node.status];
}

function formatBytes(bytes: number): string {
  return `${(bytes / 1024 / 1024 / 1024).toFixed(0)} GB`;
}

function formatCompactBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>'"]/g,
    character =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character] ??
      character,
  );
}
