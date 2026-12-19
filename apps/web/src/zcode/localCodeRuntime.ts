import { projectContaining, projectList, type LocalProject } from '../enterprise/projects.js';
import { finalAnswer, commitTitle, consumeBatch, type LocalTextEvent, type LocalToolEvent } from './localToolEvents.js';
import type { Checkpoint } from '../enterprise/changes.js';
import { invoke } from '@tauri-apps/api/core';
import type { ConversationContentBlock } from '@praxis/protocol';
import { controlFetch, isDesktopShell } from '../console_auth.js';
import { GooseAcpRuntime, workspacePathForId } from './praxisAcpRuntime.js';

const clients = { Codex: 'codex', 'Claude Code': 'claude' } as const;
type Client = keyof typeof clients;
export type LocalProgress = { taskId: string; cursor: number; tools: [string, string][] };
type CliOptions = { review?: boolean; images?: string[]; model?: string; effort?: string; approvalMode?: 'ask' | 'auto' | 'full'; readOnly: boolean };
type ToolApproval = { native?: boolean; id: string; server: string; tool: string; arguments: unknown };
type Task = {
  prompt: string;
  sessionId: string;
  agentId: string;
  projectDir: string;
  taskId: string;
  status: string;
  error?: string;
  diff?: string;
  checkpoint?: Checkpoint;
  events: string[];
};

function isAuthRetry(line: string) {
  try {
    const event = JSON.parse(line);
    return (
      event.type === 'system' && event.subtype === 'api_retry' && event.error === 'authentication_failed'
    );
  } catch {
    return false;
  }
}

// Reuse the workbench's session and composer contracts. Local tasks use only Code's loopback API.
export class LocalCodeRuntime extends GooseAcpRuntime {
  onApproval?: (id: string, approval: ToolApproval, request: Pick<Task, 'prompt' | 'projectDir'>) => Promise<boolean> | boolean;
  onCheckpoint?: (id: string, checkpoint: Checkpoint) => void;
  onProgress?: (sessionId: string, progress: LocalProgress) => void;
  onTextEvent?: (sessionId: string, event: LocalTextEvent) => void;
  onToolEvent?: (sessionId: string, event: LocalToolEvent) => void;
  private dir = '';
  deckProjects: LocalProject[] = [];
  private sessionRoots = new Map<string, string>();
  findSessionProject(id: string) {
    const path = this.sessionRoots.get(id);
    return this.deckProjects.find((p) => p.path === path);
  }
  projectForSession(id: string) {
    const project = this.findSessionProject(id);
    if (!project) throw Error('项目已关闭或未授权');
    return project;
  }
  async revealInFinder(path: string) {
    if (!isDesktopShell()) throw Error('请在桌面端管理本机目录');
    await this.ready();
    this.lifetime.throwIfAborted();
    const project = projectContaining(this.deckProjects, path);
    if (!project) throw Error('文件不在当前工作区');
    await invoke('desktop_reveal_project', { root: project.path, path });
  }
  async projectDirectory(name?: string) {
    if (!isDesktopShell()) throw Error('请在桌面端管理本机目录');
    await this.ready();
    return invoke<{ path: string; valid: boolean; error: string | null }>('desktop_project_directory', {
      name,
    });
  }
  async pickProjects(create?: string) {
    if (!isDesktopShell()) throw Error('请在桌面端管理本机目录');
    await this.ready();
    const paths = await invoke<string[]>('desktop_pick_projects', { create });
    if (paths.length) {
      this.grantDeadline = 0;
      await this.ready();
    }
    return paths;
  }
  async forgetProject(projectId: number) {
    if (!isDesktopShell()) throw Error('请在桌面端管理本机目录');
    const project = this.deckProjects.find((p) => p.id === projectId);
    if (!project || project.id === 1) throw Error('无法移除默认工作区');
    await this.request('projects/picked', { projectDir: project.path });
    this.grantDeadline = 0;
    await this.ready();
  }
  forProject(project: LocalProject) {
    const path = project.path;
    return {
      authorizedDirectory: path,
      projectId: project.id,
      files: (action: string, relative: string, options?: Record<string, unknown>) =>
        this.files(action, relative, options, path),
      cliSkills: (client: Client) => this.cliSkills(client, path),
      generateCommitMessage: (repo: string, model?: string) => this.generateCommitMessage(repo, model, path),
    };
  }
  private checkRoot(path: string) {
    if (!this.deckProjects.some((p) => p.path === path)) throw Error('当前目录未授权');
  }
  get authorizedDirectory() {
    return this.dir;
  }
  private grantId = '';
  private client: Client = 'Codex';
  private readonly selected = new Map<string, Client>();
  private readonly running = new Map<string, string>();
  private readonly stopped = new Set<string>();
  private readonly deviceId = (navigator.platform || 'desktop') + '-' + this.session.user.user_id;
  private readonly key =
    'praxis.local.tasks:' +
    JSON.stringify([this.controlUrl, this.session.tenantId, this.session.user.user_id]);

  private async request<T>(path: string, body?: object): Promise<T> {
    const method = body ? 'POST' : 'GET';
    if (isDesktopShell()) {
      return invoke<T>('desktop_local_code_request', { method, path: '/v1/local/' + path, body });
    }
    const res = await fetch('/api/deck/local/' + path, {
      method,
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      signal: this.lifetime,
      headers: {
        authorization: 'Bearer ' + (await this.session.controlToken()),
        'content-type': 'application/json',
      },
      body: body && JSON.stringify(body),
    });
    if (!res.headers.get('content-type')?.includes('application/json'))
      throw Error('当前 Web 服务未连接 Praxis Code');
    const result = await res.json();
    if (!res.ok) throw Error(result.error || '本机服务请求失败');
    return result;
  }

  private async grant(action: string, body: object) {
    return controlFetch(
      this.controlUrl.replace(/\/$/, '') + '/api/code/v1/personal-devices/grants' + action,
      {
        method: 'POST',
        headers: { authorization: 'Bearer ' + (await this.session.controlToken()) },
        body: JSON.stringify(body),
      },
    );
  }

  private endpoint?: string;
  private checking?: Promise<void>;
  private grantDeadline = 0;

  private lastHealthCheck = 0;
  private ready() {
    return (this.checking ??= this.ensureService()
      .then(() => {
        this.lastHealthCheck = Date.now();
      })
      .finally(() => {
        this.checking = undefined;
      }));
  }

  private async ensureService() {
    this.lifetime.throwIfAborted();
    const identity = {
      tenantId: this.session.tenantId,
      userId: this.session.user.user_id,
      deviceId: this.deviceId,
    };
    if (!isDesktopShell()) {
      // The browser attaches to the existing grant. Only Desktop owns its lifetime.
      const { authorizedDir } = await this.request<{ authorizedDir: string }>('projects/default', {});
      const picked = await this.request<{ paths: string[] }>('projects/picked');
      if (this.dir && this.dir !== authorizedDir) throw Error('工作区发生变化，请重新登录');
      this.dir = authorizedDir;
      this.deckProjects = projectList(authorizedDir, picked.paths);
      return;
    }
    const { loopbackEndpoint } = await invoke<{ loopbackEndpoint: string }>('desktop_local_initialize', {
      ...identity,
      autostart: false,
    });
    if (this.endpoint === loopbackEndpoint && this.grantDeadline > Date.now() + 60000) return;
    const dir = (await this.request<{ authorizedDir: string }>('projects/default', {})).authorizedDir;
    if (this.dir && this.dir !== dir) throw Error('工作区发生变化，请重新登录');
    this.dir = dir;
    this.lifetime.throwIfAborted();
    const picked = await this.request<{ paths: string[] }>('projects/picked');
    const projects = projectList(dir, picked.paths);
    const response = await this.grant('', {
      deviceId: this.deviceId,
      deviceOs: navigator.platform || 'desktop',
      boundProjectPaths: projects.map((p) => p.path),
      requireToolApproval: true,
      ttlSeconds: 28800,
    });
    if (!response.ok) throw new Error('工作区授权失败（' + response.status + '）');
    const issued = await response.json();
    if (!issued.GrantID) throw new Error('未获得工作区授权');
    const old = this.grantId;
    this.lifetime.throwIfAborted();
    await this.request('policy', {
      ...identity,
      grantId: issued.GrantID,
      controlUrl: this.controlUrl,
      controlBearerToken: await this.session.controlToken(),
      authorizedModelRoutes: [],
      approvedPlugins: issued.ApprovedPlugins ?? [],
      requireToolApproval: issued.RequireToolApproval ?? true,
      expiresAtUnix: Math.floor(Date.parse(issued.ExpiresAt) / 1000),
      revoked: false,
    });
    this.deckProjects = projects;
    this.grantId = issued.GrantID;
    this.endpoint = loopbackEndpoint;
    this.grantDeadline = Date.parse(issued.ExpiresAt);
    if (old && old !== this.grantId)
      void this.grant('/revoke', { grantId: old, reason: 'service_restart' }).catch(() => {});
  }
  cliSkills(client: Client, root = this.dir) {
    return this.nativeSkills(client, root);
  }
  async nativeSkills(client: Client, root?: string, detail?: string) {
    if (this.checking || Date.now() - this.lastHealthCheck > 2000) await this.ready();
    this.lifetime.throwIfAborted();
    if (root !== undefined) this.checkRoot(root);
    const result = await this.request<{
      skills: { name: string; scope: 'user' | 'project' | 'claude-project' | 'deck'; revision?: string; description: string; markdown?: string }[];
    }>('skills', { agent: clients[client], projectDir: root, detail });
    return result.skills;
  }
  async changeSkill(op: {action: 'import'; archive: string} | {action: 'delete'; name:string; revision:string}) {
    await this.ready();
    this.lifetime.throwIfAborted();
    await this.request('skill-packages', { ...op, tenantId: this.session.tenantId, userId: this.session.user.user_id });
    this.lifetime.throwIfAborted();
  }
  async cliModels(client: Client) {
    await this.ready();
    this.lifetime.throwIfAborted();
    return this.request<{ id: string; label: string; efforts?: string[]; defaultEffort?: string }[]>('agents/' + clients[client] + '/models');
  }
  async subagentSettings(update?: {content:string;revision:string}) {
    if (this.checking || Date.now() - this.lastHealthCheck > 2000) await this.ready();
    this.lifetime.throwIfAborted();
    const result = await this.request<{content:string;revision:string}>('subagents', {
      ...update, tenantId:this.session.tenantId, userId:this.session.user.user_id,
    });
    this.lifetime.throwIfAborted();
    return result;
  }
  private rulesRevision = new Map<string, string>();
  private rulesPending = Promise.resolve();
  personalRules(content?: string, path: 'personal-rules' | 'claude-permissions' | 'review-rules' = 'personal-rules') {
    const request = this.rulesPending.then(async () => {
      this.lifetime.throwIfAborted();
      if (content !== undefined && !this.rulesRevision.has(path)) throw Error('请重新打开用户规则');
      if (this.checking || Date.now() - this.lastHealthCheck > 2000) await this.ready();
      this.lifetime.throwIfAborted();
      const result = await this.request<{ content: string; revision: string }>(path, {
        tenantId: this.session.tenantId, userId: this.session.user.user_id,
        content, revision: this.rulesRevision.get(path),
      });
      this.lifetime.throwIfAborted();
      this.rulesRevision.set(path, result.revision);
      return result.content;
    });
    this.rulesPending = request.then(() => {}, () => {});
    return request;
  }
  async mcp<T>(request: object) {
    this.lifetime.throwIfAborted();
    if (this.checking || Date.now() - this.lastHealthCheck > 2000) await this.ready();
    this.lifetime.throwIfAborted();
    return this.request<T>('mcp', request);
  }
  async files(action: string, path: string, options: Record<string, unknown> = {}, root = this.dir) {
    this.lifetime.throwIfAborted();
    if (this.checking || Date.now() - this.lastHealthCheck > 2000) await this.ready();
    this.lifetime.throwIfAborted();
    this.checkRoot(root);
    return this.request<unknown>('projects/files', { ...options, action, path, projectDir: root });
  }
  async deckHistory<T>(projectDir: string, action: object) {
    this.lifetime.throwIfAborted();
    this.checkRoot(projectDir);
    return this.request<T>('history', {
      ...action, projectDir, tenantId: this.session.tenantId, userId: this.session.user.user_id,
    });
  }

  attachHistory(id: string, project: LocalProject, client: Client) {
    if (this.sessionRoots.has(id) && this.sessionRoots.get(id) !== project.path)
      throw Error('任务所属项目不一致');
    this.sessionRoots.set(id, project.path);
    this.sessionToWorkspace.set(id, project.workspaceId);
    this.selected.set(id, client);
    this.localSessions.set(id, {
      sessionId: id, cwd: workspacePathForId(project.workspaceId), title: null, draft: false,
      updatedAt: new Date().toISOString(),
    });
  }

  override async bootstrap() {
    await this.ready();
    const agents = await this.request<{ id: string; readiness: string }[]>('agents');
    if (
      !agents.some((a) => a.id === 'codex' && a.readiness === 'ready') &&
      agents.some((a) => a.id === 'claude' && a.readiness === 'ready')
    )
      this.client = 'Claude Code';
    this.workspaces = [
      {
        workspaceId: 'local',
        runtimeOwnerKey: this.deviceId,
        assignedNodeId: null,
        activeRuntimeId: null,
        status: 'ready',
        createdAt: 0,
        updatedAt: 0,
        spec: {
          displayName: '工作区',
          codingAgentProvider: 'local-cli',
          codingAgentMode: 'approve',
          requestedModelId: null,
          executionProfile: 'local',
          workspaceDiskBytes: 0,
          repository: null,
        },
      },
    ];
    this.publishModels({
      workspaceId: 'local',
      sessionId: null,
      provider: 'local-cli',
      currentModelId: this.client,
      models: Object.keys(clients),
      canSwitch: true,
    });
    try {
      for (const row of JSON.parse(localStorage.getItem(this.key) || '[]')) {
        if (!Object.hasOwn(clients, row.client) || typeof row.sessionId !== 'string') continue;
        const root = row.projectRoot ?? this.dir;
        this.sessionRoots.set(row.sessionId, root);
        this.sessionToWorkspace.set(
          row.sessionId,
          this.deckProjects.find((p) => p.path === root)?.workspaceId ?? 'closed',
        );
        this.selected.set(row.sessionId, row.client);
        this.localSessions.set(row.sessionId, {
          ...row,
          cwd: workspacePathForId(this.sessionToWorkspace.get(row.sessionId)!),
          draft: false,
        });
      }
    } catch {
      /* A damaged sidebar cache must not prevent opening the workbench. */
    }
  }

  override primaryWorkspacePath() {
    return workspacePathForId('local');
  }
  override async refreshWorkspaces() {
    return this.workspaces;
  }
  override async getTransport() {
    return null;
  }
  override async workspaceModels() {
    return this.catalog;
  }
  override async listSessions() {
    return {
      sessions: [...this.localSessions.values()].filter(
        (s) => !s.draft && this.deckProjects.some((p) => p.path === this.sessionRoots.get(s.sessionId)),
      ),
      nextCursor: null,
    };
  }
  override selectedModel(id: string) {
    return this.selected.get(id);
  }
  override async focusModels(
    _path: string,
    id?: string,
    signal?: AbortSignal,
  ): Promise<'unavailable' | undefined> {
    if (signal?.aborted) return;
    if (!this.catalog) return 'unavailable';
    const current = id ? (this.selected.get(id) ?? this.client) : this.client;
    if (this.catalog.currentModelId !== current || this.catalog.sessionId !== (id ?? null)) {
      this.publishModels({ ...this.catalog, currentModelId: current, sessionId: id ?? null });
    }
  }
  override async selectModel(id: string, model: string) {
    if (!this.localSessions.has(id) || this.running.has(id) || !Object.hasOwn(clients, model)) return false;
    this.client = model as Client;
    this.selected.set(id, this.client);
    await this.focusModels('', id);
    this.save();
    return true;
  }
  override async createSession(
    cwd: string,
    _dirs: string[] = [],
    options: { draft?: boolean; title?: string } = {},
  ) {
    const project = this.deckProjects.find((p) => workspacePathForId(p.workspaceId) === cwd);
    if (!project) throw new Error('该目录尚未获得本机授权');
    const sessionId = 'sess-' + crypto.randomUUID();
    this.sessionToWorkspace.set(sessionId, project.workspaceId);
    this.sessionRoots.set(sessionId, project.path);
    this.selected.set(sessionId, this.client);
    this.localSessions.set(sessionId, {
      sessionId,
      cwd,
      draft: !!options.draft,
      title: options.title ?? null,
      updatedAt: new Date().toISOString(),
    });
    return { sessionId, configOptions: [] };
  }
  private save() {
    const rows = [...this.localSessions.values()]
      .filter((row) => !row.draft)
      .map((row) => ({
        ...row,
        projectRoot: this.sessionRoots.get(row.sessionId),
        client: this.selected.get(row.sessionId),
      }));
    try {
      localStorage.setItem(this.key, JSON.stringify(rows));
    } catch {
      /* storage quota */
    }
  }
  override async loadSession(id: string) {
    if (!this.selected.has(id)) throw new Error('找不到本机会话');
    return { configOptions: [] };
  }
  override async deleteSession(id: string) {
    await super.deleteSession(id);
    this.selected.delete(id);
    this.sessionRoots.delete(id);
    this.save();
  }
  override async prompt(id: string, text: string | ConversationContentBlock[]) {
    if (typeof text !== 'string') throw new Error('本机客户端暂不支持附件');
    return this.followTask(id, { text });
  }
  async generateCommitMessage(repo: string, model?: string, root = this.dir) {
    const client =
      model === 'codex/default' ? 'Codex' : model === 'claudecode/default' ? 'Claude Code' : this.client;
    const id = crypto.randomUUID();
    const result = await this.followTask(id, { text: '生成 Git 提交说明', summary: { repo, client, root } });
    if (!result.title) throw Error('未生成提交说明');
    return result.title;
  }
  async reviewChanges(root:string, agent:'codex/default'|'claudecode/default',
    options:CliOptions|undefined, text:string, signal:AbortSignal) {
    const id = crypto.randomUUID();
    signal.throwIfAborted();
    const cancel = () => { void this.cancel(id).catch(() => {}); };
    signal.addEventListener('abort', cancel, {once:true});
    try {
      const result = await this.followTask(id, {
        text, review: {root,client:agent === 'codex/default' ? 'Codex' : 'Claude Code'},
        cliOptions: {review:true, readOnly:true, model:options?.model, effort:options?.effort},
      });
      signal.throwIfAborted();
      if (!result.report) throw Error('客户端未返回审查结果');
      return result.report;
    } finally {
      signal.removeEventListener('abort', cancel);
    }
  }
  async followTask(
    id: string,
    request:
      | { text: string; runKey?: string; forkTaskId?: string; cliOptions?: CliOptions; review?: {root:string;client:Client}; summary?: { repo: string; client: Client; root: string } }
      | { resume: LocalProgress },
  ) {
    const summary = 'text' in request ? request.summary : undefined;
    const resume = 'resume' in request ? request.resume : undefined;
    const review = 'text' in request ? request.review : undefined;
    const detached = review ?? summary;
    const client = detached?.client ?? this.selected.get(id);
    if (!client || this.running.has(id)) throw new Error('会话不可用或任务正在运行');
    this.running.set(id, '');
    if (!detached) this.save();
    const tools = new Map<string, string>(resume?.tools);
    const consume = (lines: string[]) =>
      consumeBatch(
        lines,
        tools,
        publish,
        this.onToolEvent && ((event) => this.onToolEvent?.(id, event)),
        this.onTextEvent && ((event) => this.onTextEvent?.(id, event)),
      );
    const publish = (value: string) => {
      if (value)
        this.emit({
          type: 'session.update',
          payload: {
            sessionId: id,
            update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: value + '\n' } },
          },
        });
    };
    try {
      await this.ready();
      this.lifetime.throwIfAborted();
      if (!summary && !resume) await this.rulesPending;
      this.lifetime.throwIfAborted();
      if (this.stopped.has(id)) return { stopReason: 'cancelled' };
      const root = detached?.root ?? this.projectForSession(id).path;
      this.checkRoot(root);
      const task =
        'resume' in request
          ? await this.request<Task>('tasks/' + encodeURIComponent(request.resume.taskId))
          : await this.request<Task>('tasks', {
              agentId: clients[client],
              projectDir: root,
              sessionId: id,
              prompt: request.text,
              forkTaskId: request.forkTaskId,
              commitMessageRepo: summary?.repo,
              cliOptions: request.cliOptions,
              stream: true,
              idempotencyKey: request.runKey ?? crypto.randomUUID(),
            });
      if (task.sessionId !== id || task.projectDir !== root || task.agentId !== clients[client])
        throw Error('任务与当前工作区或客户端不匹配');
      const path = 'tasks/' + encodeURIComponent(task.taskId);
      this.running.set(id, path);
      if (this.stopped.has(id)) await this.request(path + '/cancel', {});
      let cursor = resume?.cursor ?? 0;
      const checkpoint = () =>
        !detached && this.onProgress?.(id, { taskId: task.taskId, cursor, tools: Array.from(tools) });
      checkpoint();
      while (!this.lifetime.aborted) {
        const batch = await this.request<{
          status: string;
          approval?: ToolApproval;
          events: { seq: number; line: string }[];
        }>(path + '/events/' + cursor);
        if (client === 'Claude Code' && batch.events.some((event) => isAuthRetry(event.line))) {
          if (batch.status === 'running') await this.request(path + '/cancel', {});
          throw new Error('Claude Code 鉴权失败，请检查本机 CLI 的登录状态和服务地址。');
        }
        if (batch.status !== 'running') {
          const final = await this.request<Task>(path);
          if (!detached) consume(final.events.slice(cursor));
          if (final.status === 'cancelled') return { stopReason: 'cancelled' };
          if (final.status !== 'completed') throw new Error(final.error || '任务执行失败');
          if (review) return {stopReason:'end_turn', report:finalAnswer(final.events)};
          if (summary) return { stopReason: 'end_turn', title: commitTitle(final.events) };
          if (final.checkpoint && this.onCheckpoint) this.onCheckpoint(id, final.checkpoint);
          else if (final.diff) publish('\n```diff\n' + final.diff + '\n```');
          return { stopReason: 'end_turn' };
        }
        if (batch.events.length) {
          if (!detached) consume(batch.events.map((event) => event.line));
          cursor = batch.events[batch.events.length - 1]!.seq;
          checkpoint();
        }
        if (batch.approval) {
          const approval = batch.approval;
          const claim = { id: approval.id, window: crypto.randomUUID() };
          const renew = () => this.request<{ claimed: boolean }>(path + '/approval', claim);
          // One window shows the confirmation. A closed window stops renewing
          // its lease and another attached client can take over.
          if (!(await renew().catch(() => null))?.claimed) {
            await new Promise((resolve) => setTimeout(resolve, 750));
            continue;
          }
          const timer = setInterval(() => {
            if (this.lifetime.aborted || this.stopped.has(id)) clearInterval(timer);
            else void renew().catch(() => clearInterval(timer));
          }, 4000);
          try {
            const allow = (await this.onApproval?.(id, approval, task)) === true;
            if (this.lifetime.aborted || this.stopped.has(id)) continue;
            // An expired claim must never cancel another window's live task.
            await this.request(path + '/approval', { ...claim, allow }).catch(() => undefined);
          } finally {
            clearInterval(timer);
          }
          continue;
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      return { stopReason: 'cancelled' };
    } finally {
      this.running.delete(id);
      this.stopped.delete(id);
    }
  }
  override async cancel(id: string) {
    const path = this.running.get(id);
    if (path) await this.request(path + '/cancel', {});
    else if (path === '') this.stopped.add(id);
  }
  override close() {
    if (this.grantId)
      void this.grant('/revoke', { grantId: this.grantId, reason: 'client_close' }).catch(() => {});
    this.grantId = '';
    super.close();
  }
}
