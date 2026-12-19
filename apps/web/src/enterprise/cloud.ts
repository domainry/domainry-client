import type { FileSearchResult } from '../../../../enterprise-deck/packages/shared/src/types/file.js';
import type { GrepSearchResponse } from '../../../../enterprise-deck/packages/shared/src/types/grep.js';
import { watchCloudRuns } from './cloudSidebar.js';
import { DeliveryRejected } from './queue.js';
import { ControlPlaneClient, RuntimeHttpTransport, WorkspaceHttpSessionAdapter, WorkspaceEventController, type RelayConnectionRequestPort, type PendingConversationMessage } from '@domainry/client-core';
import { cloudSummary, cloudTurns } from './cloudHistory.js';
import type { ConversationContentBlock, WorkspaceConnection, WorkspaceEvent } from '@praxis/protocol';
import { apiOrigin, controlFetch, type IdentitySession } from '../console_auth.js';
import { relayConnectionRequestPort, relayProofKeyThumbprintPort } from '../desktop_relay.js';

import type { GitFileChange } from '../../../../enterprise-deck/packages/shared/src/types/git.js';

function gitChanges(status: NonNullable<Awaited<ReturnType<RuntimeHttpTransport['gitStatus']>>>) {
  const staged: GitFileChange[] = [], unstaged: GitFileChange[] = [];
  const untracked: GitFileChange[] = [], conflicted: GitFileChange[] = [];
  const labels: Record<string, GitFileChange['status']> = {
    A: 'added', D: 'deleted', M: 'modified', T: 'modified', R: 'renamed',
  };
  for (const { path, status: code } of status.changes) {
    if (code === 'UU') {
      conflicted.push({ path, status: 'conflicted', staged: false, conflictType: 'UU' });
      continue;
    }
    if (!/^(?:[ AMDRT][ MDRT?!]|[?][?])$/.test(code)) throw Error('无法读取云端 Git 文件状态');
    const index = labels[code.charAt(0)];
    const worktree = labels[code.charAt(1)];
    if (index) staged.push({ path, status: index, staged: true });
    if (code.endsWith('?')) untracked.push({ path, status: 'untracked', staged: false });
    else if (worktree) unstaged.push({ path, status: worktree, staged: false });
  }
  return { branch: status.branch ?? status.head?.slice(0, 7) ?? '', staged, unstaged, untracked, conflicted };
}

function searchPath(path: string) {
  return typeof path === 'string' && !/[\\\x00-\x1f]/.test(path) &&
    path.split('/').every(part => part && !part.startsWith('.'));
}

function belongsToWorkspace(id: string, event: WorkspaceEvent) {
  const { data } = event;
  return event.workspaceId === id && (data.event !== 'run_created' ||
    (data.payload.workspaceId === id && !!event.sessionId && event.sessionId === data.payload.sessionId));
}

class DeckCloudTransport extends RuntimeHttpTransport {
  override async listEvents(id: string, after: number, limit: number) {
    const page = await super.listEvents(id, after, limit);
    if (page.workspaceId !== id || page.events.some(event => !belongsToWorkspace(id, event)))
      throw Error('事件不属于当前工作区');
    if (page.hasMore && !page.events.length) throw Error('工作区事件分页未前进');
    return page;
  }

  override subscribeEvents(...args: Parameters<RuntimeHttpTransport['subscribeEvents']>) {
    const [id, after, receive, disconnect] = args;
    return super.subscribeEvents(id, after, event => {
      if (!belongsToWorkspace(id, event)) return disconnect(Error('事件不属于当前工作区'));
      receive(event);
    }, disconnect);
  }
}

type CloudCli = { agent?: string; options?: { model?: string; effort?: string; readOnly?: boolean } };

// A catalog alone does not mean the runtime can start a native conversation.
function unavailableReason(agent?: string) {
  return agent === 'codex/default' ? undefined : '当前云端任务仅支持原生 Codex';
}

function codexOptions(cli?: CloudCli) {
  const reason = unavailableReason(cli?.agent);
  if (!cli || reason) throw Error(reason);
  if (cli.options?.readOnly) throw Error('云端 Codex 不支持只读模式，未发送任务');
  return { model: cli.options?.model, effort: cli.options?.effort };
}

export function cloudWorkspace(origin: string, session: IdentitySession, workspaceId: string) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(workspaceId)) throw Error('云端工作区标识无效');
  const control = new ControlPlaneClient(apiOrigin(origin), controlFetch, relayProofKeyThumbprintPort);
  control.setSession(session);
  let active: WorkspaceConnection | undefined;
  let pending: Promise<WorkspaceConnection> | undefined;
  const lifetime = new AbortController();
  async function connect(id: string, expired?: WorkspaceConnection) {
    if (lifetime.signal.aborted || id !== workspaceId) throw Error('云端工作区已关闭或不匹配');
    if (active && active !== expired && active.relay &&
        Math.min(active.access.expiresAt, active.relay.expiresAt) > Date.now() + 5000) return active;
    pending ??= control.workspaceConnection(id).then(route => {
      if (lifetime.signal.aborted || route.workspaceId !== workspaceId || !route.relay || !route.access)
        throw Error('云端工作区授权无效');
      active = route;
      return route;
    }).finally(() => { pending = undefined; });
    return pending;
  }
  const relay: RelayConnectionRequestPort = (url, ticket, body, signal) => {
    const cancel = signal ? AbortSignal.any([lifetime.signal, signal]) : lifetime.signal;
    cancel.throwIfAborted();
    return relayConnectionRequestPort(url, ticket, body, cancel);
  };
  const transport = new DeckCloudTransport(connect, fetch, relay);
  const messages = new Map<string, PendingConversationMessage>();
  const adapter = new WorkspaceHttpSessionAdapter(workspaceId, connect, control, {
    async read(key) { return messages.get(key) ?? null; },
    async write(key, value) { messages.set(key, value); },
    async remove(key) { messages.delete(key); },
  }, fetch, relay);
  const events = new WorkspaceEventController(workspaceId, transport, {
    async approvalRequested() {},
    async runFinished() {},
  });
  let connected: Promise<void> | undefined;
  function connectEvents() {
    lifetime.signal.throwIfAborted();
    return connected ??= events.connect().catch(error => {
      connected = undefined;
      throw error;
    });
  }
  let onRun: ((row: ReturnType<typeof cloudSummary>) => void) | undefined;
  // A single initial history read probes the tunnel for the whole workbench.
  // Keep the loader after failure so a later retry also restores the sidebar.
  let loadSidebar: ((rows: ReturnType<typeof cloudSummary>[]) => void) | undefined;
  let opening: Promise<void> | undefined;
  async function ready() {
    lifetime.signal.throwIfAborted();
    if (!loadSidebar) return;
    opening ??= adapter.listConversations(workspaceId).then(rows => {
      lifetime.signal.throwIfAborted();
      loadSidebar?.(rows.map(row => cloudSummary(workspaceId, row)));
      loadSidebar = undefined;
      if (onRun) watchCloudRuns(workspaceId, rows, events, connectEvents,
        () => adapter.listConversations(workspaceId), onRun, lifetime.signal);
    }).catch(() => {
      lifetime.signal.throwIfAborted();
      throw Error('云端工作区连接失败，请在模型菜单中重试');
    }).finally(() => { opening = undefined; });
    return opening;
  }
  let readingCatalog: ReturnType<RuntimeHttpTransport['nativeCatalog']> | undefined;
  let codexSignedIn = false;
  const project = { id: 1, workspaceId, name: workspaceId, path: '/workspaces/' + workspaceId };
  async function entries(path: string) {
    const listing = await transport.listFiles(workspaceId, path);
    if (listing.path !== path) throw Error('云端目录不匹配');
    return listing.entries.filter(e => e.kind !== 'symlink').map(e => ({
      name: e.name, isDirectory: e.kind === 'directory', type: e.kind,
      mtime: e.modifiedAt ?? 0, size: e.sizeBytes,
    }));
  }
  async function stat(path: string) {
    if (!path) return { name: workspaceId, type: 'directory', isDirectory: true, mtime: 0, size: 0 };
    const index = path.lastIndexOf('/');
    return (await entries(index < 0 ? '' : path.slice(0, index))).find(e => e.name === path.slice(index + 1)) ?? null;
  }
  return {
    unavailableReason, project, session, projectId: project.id, authorizedDirectory: project.path,
    async create(name: string, cli?: CloudCli) {
      const selected = codexOptions(cli);
      if ((await this.codexAuth('status')).state !== 'authenticated')
        throw Error('请先在模型菜单中登录 Codex');
      const id = await adapter.startSession(workspaceId, lifetime.signal, name, undefined, selected);
      lifetime.signal.throwIfAborted();
      return id;
    },
    async binding(id: string) {
      lifetime.signal.throwIfAborted();
      const { model, effort } = await adapter.nativeBinding(id);
      lifetime.signal.throwIfAborted();
      return { model, effort };
    },
    async checkBinding(id: string, cli: CloudCli) {
      const selected = codexOptions(cli);
      const binding = await this.binding(id);
      if ((selected.model && selected.model !== binding.model) || (selected.effort && selected.effort !== binding.effort))
        throw Error('当前任务已绑定其他模型或推理强度，请新建任务');
    },
    async steer(id: string, runId: string, expected: string | number, cli: CloudCli, content: ConversationContentBlock[]) {
      await this.checkBinding(id, cli);
      await this.turns(id);
      lifetime.signal.throwIfAborted();
      // Deck identifies a turn by its first user event. Control identifies it by run ID.
      const user = events.sessions.events.get(id)?.find(({ data }) =>
        data.event === 'agent_session_update' && data.payload.runId === runId &&
        (data.payload.update.body as { role?: string } | null)?.role === 'user');
      const status = events.runs.runs.get(runId)?.status;
      if (!user || String(user.sequence) !== String(expected) || (status && status !== 'running'))
        throw new DeliveryRejected('runningSteerTargetInactive');
      await adapter.steer(id, runId, content);
      lifetime.signal.throwIfAborted();
    },
    async send(id: string, cli: CloudCli, content: ConversationContentBlock[]) {
      await this.checkBinding(id, cli);
      if ((await this.codexAuth('status')).state !== 'authenticated')
        throw Error('请先在模型菜单中登录 Codex');
      await this.turns(id);
      lifetime.signal.throwIfAborted();
      const accepted = await adapter.submitPrompt(id, content);
      lifetime.signal.throwIfAborted();
      if (accepted.workspaceId !== workspaceId || accepted.sessionId !== id || !accepted.runId)
        throw Error('任务回执与当前会话不匹配');
      const user = events.sessions.events.get(id)?.find(({ data }) =>
        data.event === 'agent_session_update' && data.payload.runId === accepted.runId &&
        (data.payload.update.body as { role?: string } | null)?.role === 'user');
      return { runId: accepted.runId, msgId: user?.sequence, status: events.runs.runs.get(accepted.runId)?.status };
    },
    openSidebar(receive: NonNullable<typeof loadSidebar>, update?: typeof onRun) {
      onRun = update;
      loadSidebar = receive;
      return ready();
    },
    activeRun(id: string) {
      const run = events.runs.activeForSession(id);
      return run?.workspaceId === workspaceId ? run.runId : undefined;
    },
    onEvent: events.onEvent.bind(events),
    async turns(id: string) {
      lifetime.signal.throwIfAborted();
      await connectEvents();
      lifetime.signal.throwIfAborted();
      return cloudTurns(workspaceId, id, events.sessions.events.get(id) ?? []);
    },
    async stop(id: string, runId: string) {
      await adapter.stop(id, runId);
      lifetime.signal.throwIfAborted();
    },
    async codexAuth(action: 'status' | 'start' | 'cancel' | 'logout', challengeId?: string) {
      if (loadSidebar) await ready();
      lifetime.signal.throwIfAborted();
      const result = await transport.nativeCodexAuth(workspaceId, action, challengeId);
      lifetime.signal.throwIfAborted();
      if (result.provider !== 'codex' || result.method !== 'chat-gpt-device-code')
        throw Error('云端登录方式不匹配');
      const signedIn = result.state === 'authenticated';
      if (signedIn !== codexSignedIn) {
        codexSignedIn = signedIn;
        readingCatalog = undefined;
      }
      if (result.state === 'awaiting_user') {
        const c = result.challenge;
        if (!c || c.url !== 'https://auth.openai.com/codex/device' ||
            typeof c.message !== 'string' || !/^[A-Za-z0-9-]{4,32}$/.test(c.message) ||
            typeof c.challengeId !== 'string' || !/^[A-Za-z0-9_-]{1,180}$/.test(c.challengeId))
          throw Error('Codex 设备授权信息无效');
        return { state: result.state, code: c.message, id: c.challengeId };
      }
      if (result.state !== 'idle' && result.state !== 'authenticated' && result.state !== 'failed')
        throw Error('Codex 登录状态无效');
      return { state: result.state };
    },
    async cliModels(client: 'codex' | 'claude') {
      if (loadSidebar) await ready();
      lifetime.signal.throwIfAborted();
      // Reopening the picker during a Relay reconnect must not start a new retry loop.
      const request = readingCatalog ??= transport.nativeCatalog(workspaceId);
      const catalog = await request.finally(() => {
        if (readingCatalog === request) readingCatalog = undefined;
      });
      lifetime.signal.throwIfAborted();
      if (catalog.agent !== client) throw Error('云端工作区未分配此 CLI');
      return catalog.models;
    },
    async files(action: string, path: string, options: Record<string, unknown> = {}) {
      if (loadSidebar) await ready();
      lifetime.signal.throwIfAborted();
      switch (action) {
        case 'git:getCommitHistory': {
          const page = JSON.parse(String(options.content));
          if (!Array.isArray(page) || page.length !== 2) throw Error('提交分页参数无效');
          return transport.gitHistory(workspaceId, path, page[0], page[1]);
        }
        case 'git:getCommitFileList':
          return transport.gitCommit(workspaceId, path, String(options.content));
        case 'git:getCommitFileDiff': {
          const original = Array.isArray(options.paths) ? options.paths[0] : undefined;
          if (typeof options.target !== 'string' || (original !== undefined && typeof original !== 'string'))
            throw Error('提交文件路径无效');
          return transport.gitCommit(workspaceId, path, String(options.content), options.target, original);
        }
        case 'git:getFileDiff':
          if (typeof options.target !== 'string' || !['staged', 'unstaged'].includes(String(options.content)))
            throw Error('文件差异参数无效');
          return transport.gitFileDiff(workspaceId, path, options.target, options.content === 'staged');
        case 'git:getTree': {
          const repositories = await transport.gitRepositories(workspaceId, path);
          const roots = repositories.map(relative => {
            const gitRepoPath = [project.path, path, relative].filter(Boolean).join('/');
            return { gitRepoPath, name: gitRepoPath.split('/').at(-1), parentGitRepoPath: null,
              isSubmodule: false, submodulePath: null, children: [] };
          });
          const now = Date.now();
          return { roots, version: now, generatedAt: now };
        }
        case 'git:getGitStatus':
        case 'git:getCurrentBranchName':
        case 'git:getHeadCommit': {
          const status = await transport.gitStatus(workspaceId, path);
          if (!status) return null;
          if (action === 'git:getHeadCommit') return status.head;
          if (action === 'git:getCurrentBranchName') return status.branch;
          return gitChanges(status);
        }
        case 'git:listBranches': return transport.gitBranches(workspaceId, path, options.content === 'remote');
        case 'searchFiles': {
          const result = await transport.searchWorkspace(workspaceId, path, false, options.search) as
            { result: FileSearchResult[]; truncated: boolean };
          lifetime.signal.throwIfAborted();
          if (!Array.isArray(result?.result) || result.result.some(item => {
            const relative = item.isDirectory ? item.path.replace(/\/$/, '') : item.path;
            return !searchPath(relative) || relative.split('/').at(-1) !== item.name;
          })) throw Error('云端文件搜索结果无效');
          return result;
        }
        case 'grepSearch': {
          const result = await transport.searchWorkspace(workspaceId, path, true, options.search) as GrepSearchResponse;
          lifetime.signal.throwIfAborted();
          if (!result?.success || !Array.isArray(result.contentMatches)) throw Error('云端代码搜索结果无效');
          return { ...result, contentMatches: result.contentMatches.map(match => {
            if (!searchPath(match.filePath) || (path && !match.filePath.startsWith(path + '/')))
              throw Error('云端搜索结果不属于当前目录');
            return { ...match, filePath: project.path + '/' + match.filePath };
          }) };
        }
        case 'listDirectory': return entries(path);
        case 'getFileStat': return stat(path);
        case 'checkPathType': return (await stat(path))?.type ?? null;
        case 'batchCheckPathType': {
          const paths = options.paths as string[];
          return Promise.all(paths.map(async path => ({ path, type: (await stat(path))?.type ?? null })));
        }
        case 'readFile':
        case 'readFileBuffer': {
          const file = await transport.readFile(workspaceId, path);
          if (file.path !== path || file.truncated) throw Error('云端文件路径不匹配或内容不完整');
          if (action === 'readFileBuffer') {
            if (file.encoding === 'base64') return file.content;
            const bytes = new TextEncoder().encode(file.content);
            let data = '';
            for (let i = 0; i < bytes.length; i += 8192)
              data += String.fromCharCode(...bytes.subarray(i, i + 8192));
            return btoa(data);
          }
          if (file.encoding !== 'utf8') throw Error('无法以文本方式打开二进制文件');
          return file.content;
        }
        default: throw Error('当前云端工作区不支持此文件操作');
      }
    },
    async generateCommitMessage(): Promise<string> { throw Error('云端提交助手尚未接入'); },
    list: (path = '') => transport.listFiles(workspaceId, path),
    read: (path: string) => transport.readFile(workspaceId, path),
    close() {
      lifetime.abort();
      events.disconnect();
      messages.clear();
      active = undefined;
      control.setSession(null);
    },
  };
}
