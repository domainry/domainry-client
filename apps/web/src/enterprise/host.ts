import { LocalLanguage } from './localLanguage.js';
import { allowNotifications, localTaskStatus } from './localNotifications.js';
import { reviewTurn } from './review.js';
import { subagents } from './subagents.js';
import { confirmSkillPackages, pickSkillPackages, importSkillPackages, managedId, enterpriseSkills, installedSkills, searchInstalled, skillDetail, skillPrompts } from './skills.js';
import { checkDelivery, DeckQueue, DeliveryRejected } from './queue.js';
import { cloudWorkspace } from './cloud.js';
import { codexApproval } from './approval.js';
import { workspacePathForId } from '../zcode/praxisAcpRuntime.js';
import type { LocalProject } from './projects.js';
import type { UserMessageBody } from '../../../../enterprise-deck/packages/shared/src/types/message.js';
import { showExplorerMenu } from './explorerMenu.js';
import { prepareImages } from './images.js';
import { DeckMcp } from './mcp.js';
import { DeckTerminals } from './terminal.js';
import { projectCommands } from './commands.js';
import { WorkspaceFiles, taskPrompt } from './files.js';
import { changes, planDiscard, summary, type Checkpoint } from './changes.js';
import { searchMessages } from './search.js';
import { History, cliKey, forkHistory, historyWindow, type Session } from './history.js';
import {
  apiOrigin,
  isDesktopShell,
  controlFetch,
  defaultConsoleUrl,
  logout,
  refresh,
  type IdentitySession,
  IdentityChallengeRequired,
  login,
  pluginCatalog,
  verifyProvider,
  type IdentityProviderChallenge,
} from '../console_auth.js';
import { LocalCodeRuntime } from '../zcode/localCodeRuntime.js';
import { deckPreferences, projectPreferences } from './preferences.js';
import { resolveProductCapabilities } from '../../../../enterprise-deck/packages/core/src/types/productCapabilities.js';
import { ChatTurnStateMachine } from '../../../../enterprise-deck/packages/shared/dist/functions/index.js';

type Listener = (...params: unknown[]) => void;
const events = new Map<string, Set<Listener>>();
function emit(name: string, ...params: unknown[]) {
  events.get(name)?.forEach((fn) => fn({}, ...params));
}
const models = [
  { key: 'codex/default', label: 'Codex', icon: 'codex' },
  { key: 'claudecode/default', label: 'Claude Code', icon: 'claudecode' },
].map((m) => ({
  ...m,
  source: 'cli',
  enabled: true,
  cliAgentDisplayName: m.label,
  costMultiplier: 0,
  supportsImages: true,
}));
function preferences() {
  const session = (cloud ?? code)?.session;
  return deckPreferences(localStorage, session && JSON.stringify([origin, session.tenantId, session.user.user_id]));
}
let origin = localStorage.getItem('deck.enterprise.origin') || defaultConsoleUrl();
function defaultKnowledgeOrigin(enterpriseOrigin: string): string | undefined {
  try {
    const parsed = new URL(enterpriseOrigin);
    if (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') {
      return `${parsed.protocol}//${parsed.hostname}:8081`;
    }
  } catch {
    return undefined;
  }
  return undefined;
}
let knowledgeOrigin = localStorage.getItem('deck.enterprise.knowledgeOrigin') || defaultKnowledgeOrigin(origin);
let code: LocalCodeRuntime | undefined;
let cloud: ReturnType<typeof cloudWorkspace> | undefined;
const identity = () => ({
  origin,
  knowledgeOrigin,
  status: code || cloud ? 'signed_in' : 'signed_out',
  user: (cloud ?? code)?.session.user,
});
const machine = new ChatTurnStateMachine();
let history: History | undefined;
let mcp: DeckMcp | undefined;
let languages: LocalLanguage | undefined;
const projectFiles = new Map<number, WorkspaceFiles>();
function installProject(runtime: LocalCodeRuntime, p: LocalProject) {
  if (projectFiles.has(p.id)) return;
  projectFiles.set(
    p.id,
    new WorkspaceFiles(
      runtime.forProject(p),
      (data) => {
        languages?.changed(p.id, data.changes);
        emit('file:changed', data);
      },
      (data) => emit('git:changed', data),
      (id, dir) => emit('git:branch-changed', id, dir),
    ),
  );
}
function closeProjects() {
  languages?.close();
  languages = undefined;
  for (const files of projectFiles.values()) files.close();
  projectFiles.clear();
}
type Stream = Parameters<typeof machine.reduce>[1];
const pendingChanges = new Map<string, Checkpoint>();
let terminals: DeckTerminals | undefined;
const sessions = new Map<string, Session>();
// The stop response can beat the terminal event on the separate event stream.
const stoppedRuns = new WeakMap<Session, string>();

const queues = new WeakMap<Session, DeckQueue>();
function sessionProject(id: string) {
  return cloud?.project ?? code!.projectForSession(id);
}

function snapshot(s: Session) {
  const { id: projectId, workspaceId, path: workingDir } = sessionProject(s.id);
  return {
    id: s.id,
    name: s.name,
    projectId,
    workspaceId,
    workingDir,
    workingDirMode: 'base',
    agentType: 'verdent',
    parentSessionId: s.parentSessionId ?? null,
    status: s.status,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
    mode: 'normal',
    archived: !!s.archived,
    pinned: !!s.pinnedAt,
    pinnedAt: s.pinnedAt ?? null,
    unread: !!s.unread,
  };
}
function localProjectPreferences(p: LocalProject) {
  if (!code) throw Error('本机项目未授权');
  const { tenantId, user } = code.session;
  return projectPreferences(localStorage, JSON.stringify([origin, tenantId, user.user_id]), p.path);
}

function project(p: LocalProject) {
  const runtime = cloud ?? code;
  if (!runtime) throw Error('请先登录');
  const { path, id, workspaceId } = p;
  const prefs = code ? localProjectPreferences(p) : undefined;
  const name = prefs?.name || p.name;
  const now = new Date();
  return {
    id,
    name,
    path,
    settings: prefs?.settings ?? {},
    userId: runtime.session.user.user_id,
    type: cloud ? 'cloud' : 'local',
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    workspaces: [
      {
        id: workspaceId,
        name,
        projectId: id,
        type: 'base',
        path,
        archived: false,
        createdAt: now,
        updatedAt: now,
        sessions: Array.from(sessions.values())
          .filter((s) => sessionProject(s.id).id === id)
          .map(snapshot),
      },
    ],
  };
}
function stream(s: Session, event: Stream) {
  if (event.type === 'user-message') s.turns.push(machine.getInitialState(String(event.msgId)));
  const last = s.turns.length - 1;
  if (last < 0) return;
  s.turns[last] = machine.reduce(s.turns[last]!, event);
  emit('session:stream', event, sessionProject(s.id).id, s.id, ++s.seq);
}
function answer(s: Session, text: string, id: string = crypto.randomUUID(), complete = true) {
  stream(s, {
    type: 'agent-stream',
    message: {
      type: complete ? 'complete_text' : 'stream_text',
      timestamp: new Date().toISOString(),
      group_id: s.id + '-' + s.turns.length,
      body: { id, parent_tool_use_id: null, text },
    },
  });
}
function persist(s: Session) {
  void history?.write(s, false, s.turns.length - 1, s.status === 'completed').catch((error) => {
    if (sessions.get(s.id) === s)
      answer(s, String(error).includes('其他窗口') ? '任务已在其他窗口更新，请刷新后重试。' : '本机历史记录未能同步，请检查授权和磁盘空间。');
  });
}
function notifyLocalTask(id: string, state: 'completed' | 'pending' | 'error') {
  try {
    localTaskStatus(emit, sessionProject(id).id, id, state, preferences().current.notificationSystemEnabled === true,
      document.hasFocus(), window.Notification);
  } catch (error) {
    // Unavailable OS notification services must never interrupt approval or completion.
    console.warn('本机任务通知未送达', error);
  }
}
function run(s: Session, runtime: LocalCodeRuntime, task: Promise<{ stopReason: string }>) {
  const finish = (status: 'success' | 'stop', failed = false) => {
    if (runtime !== code) return;
    const checkpoint = pendingChanges.get(s.id);
    pendingChanges.delete(s.id);
    const userId = s.turns.at(-1)?.userMessageId;
    stream(s, {
      type: 'agent-status',
      code: status,
      msgId: typeof userId === 'number' ? userId + 1 : Date.now(),
      assistantTimestamp: Date.now(),
      statusCheckpointId: checkpoint?.files.length ? s.runKey ?? crypto.randomUUID() : null,
      metadata: checkpoint ? { checkpoint: summary(checkpoint) } : undefined,
    });
    const turn = s.turns.at(-1);
    const key = turn?.userMessage?.agentModel;
    const reviewed = turn?.userMessage?.content.some(block=>block.content.some(item=>
      item.type==='mention' && item.subtype==='subagent' && item.name==='Reviewer' &&
      (!item.agentType || item.agentType==='reviewer')));
    if (!reviewed && status === 'success' && turn && cliKey(key) && s.progress) {
      turn.nativeTaskId = s.progress.taskId;
      if (s.pendingForks) delete s.pendingForks[key];
    }
    if (turn && checkpoint) {
      turn.changes = checkpoint;
      projectFiles.get(runtime.projectForSession(s.id).id)?.changed(checkpoint);
    }
    s.status = 'completed';
    s.progress = undefined;
    s.updatedAt = new Date();
    persist(s);
    queues.get(s)?.finish(status === 'success');
    emit('session:updated', snapshot(s));
    if (failed || status === 'success') notifyLocalTask(s.id, failed ? 'error' : 'completed');
  };
  void task.then(
    (r) => finish(r.stopReason === 'cancelled' ? 'stop' : 'success'),
    (err) => {
      if (runtime === code) answer(s, String(err));
      finish('stop', true);
    },
  );
}
async function connect(session: IdentitySession) {
  const policy = await controlFetch(apiOrigin(origin) + '/api/code/v1/execution-placement', {
    credentials: 'omit',
    headers: { Authorization: 'Bearer ' + (await session.controlToken()) },
  });
  if (!policy.ok) throw Error('无法确认企业工作区授权');
  const placement = await policy.json();
  if (code || cloud) throw Error('工作区已连接');
  if (placement.mode === 'cloud') {
    if (!placement.workspaceId || !placement.hasCloudRuntime)
      throw Error(placement.reason || '未找到已分配的云端工作区');
    const remote = cloudWorkspace(origin, session, placement.workspaceId);
    cloud = remote;
    projectFiles.set(remote.project.id, new WorkspaceFiles(
      remote, data => emit('file:changed', data), data => emit('git:changed', data),
      (id, dir) => emit('git:branch-changed', id, dir),
    ));
    emit('project:created', project(remote.project));
    const refreshing = new Set<string>();
    remote.onEvent(({ sessionId, data }) => {
      if (cloud !== remote || !sessionId) return;
      if (data.event === 'agent_session_update') {
        const current = sessions.get(sessionId);
        if (current?.runKey !== data.payload.runId || refreshing.has(sessionId)) return;
        refreshing.add(sessionId);
        setTimeout(() => {
          refreshing.delete(sessionId);
          if (cloud === remote && current.runKey === data.payload.runId)
            emit('session:history-reset', remote.project.id, sessionId);
        }, 350);
        return;
      }
      if (data.event !== 'run_status_changed') return;
      const row = sessions.get(sessionId);
      if (row && data.payload.current === 'cancelled' && stoppedRuns.get(row) === data.payload.runId) {
        stoppedRuns.delete(row);
        emit('git:changed', { projectId: remote.project.id, workingPath: remote.project.path });
        if (!row.runKey && row.status === 'completed')
          emit('session:history-reset', remote.project.id, sessionId);
        return;
      }
      if (!row || row.runKey !== data.payload.runId ||
          !['completed', 'failed', 'cancelled'].includes(data.payload.current)) return;
      // Replaying old runs on login must not refresh Git for every historical turn.
      emit('git:changed', { projectId: remote.project.id, workingPath: remote.project.path });
      row.status = 'completed';
      delete row.runKey;
      queues.get(row)?.finish(data.payload.current === 'completed');
      emit('session:updated', snapshot(row));
      emit('session:history-reset', remote.project.id, sessionId);
    });
    void remote.openSidebar(rows => {
      if (cloud !== remote) return;
      for (const row of rows) {
        if (sessions.has(row.id)) continue;
        sessions.set(row.id, row);
        emit('session:created', snapshot(row));
      }
    }, row => {
      if (cloud !== remote) return;
      const current = sessions.get(row.id);
      if (row.status === 'completed')
        emit('git:changed', { projectId: remote.project.id, workingPath: remote.project.path });
      if (!current) {
        sessions.set(row.id, row);
        emit('session:created', snapshot(row));
        return;
      }
      if (current.status === 'submitting' || (current.runKey && current.runKey === row.runKey)) return;
      current.status = row.status;
      current.runKey = row.runKey;
      current.updatedAt = row.updatedAt;
      emit('session:updated', snapshot(current));
      emit('session:history-reset', remote.project.id, row.id);
    }).catch(() => {
      if (cloud === remote) console.warn('云端任务列表加载失败');
    });
    return identity();
  }
  if (placement.mode !== 'local' || placement.allowLocal !== true || placement.hasCloudRuntime !== false)
    throw Error(placement.reason || '企业未授权本机执行');
  const next = new LocalCodeRuntime(origin, session);
  try {
    await next.bootstrap();
    const store = await History.open(
      JSON.stringify([origin, session.tenantId, session.user.user_id, next.authorizedDirectory]),
      next,
    );
    await store.index();
    const page = await next.listSidebarSessions();
    history = store;
    sessions.clear();
    // Bound simultaneous Control authorizations and full transcript reads on a cold browser.
    for (let i = 0; i < page.sessions.length; i += 4) {
      const batch = page.sessions.slice(i, i + 4);
      const restored = await Promise.all(batch.map((row) => store.load(row.sessionId)));
      for (const [index, row] of batch.entries()) {
        const saved = restored[index];
        if (saved) sessions.set(saved.id, saved);
        else await next.deleteSession(row.sessionId);
      }
    }
    next.onApproval = (id, call, request) => {
      const task = sessions.get(id);
      if (!task || code !== next || task.status !== 'running') return false;
      notifyLocalTask(id, 'pending');
      if (call.native) {
        const { title, text, action } = codexApproval(call.tool, call.arguments, task.name, request);
        return confirmAction(title, text, action, '拒绝');
      }
      return confirmAction(
        '允许本次工具调用？',
        '任务 · ' +
          task.name +
          '\n服务器 · ' +
          call.server +
          '\n工具 · ' +
          JSON.stringify(call.tool) +
          '\n参数 · ' +
          JSON.stringify(call.arguments),
        '允许一次',
        '拒绝',
      );
    };
    next.onCheckpoint = (id, checkpoint) => {
      if (code === next && sessions.has(id)) pendingChanges.set(id, checkpoint);
    };
    next.onProgress = (id, progress) => {
      const s = sessions.get(id);
      if (!s || code !== next) return;
      s.progress = progress;
      persist(s);
    };
    next.onTextEvent = (id, event) => {
      const s = sessions.get(id);
      if (!s || code !== next) return;
      answer(s, event.text, s.turns.length + '-' + event.id, event.complete);
    };
    next.onToolEvent = (id, event) => {
      const s = sessions.get(id);
      if (!s || code !== next) return;
      const base = { timestamp: new Date().toISOString(), group_id: s.id + '-' + s.turns.length };
      const name =
        event.name === 'bash' ||
        event.name === 'read_file' ||
        event.name === 'apply_patch' ||
        event.name === 'web_search'
          ? event.name
          : event.name.startsWith('mcp_')
            ? (event.name as `mcp_${string}`)
            : (`mcp_local_${event.name}` as const);
      const common = { id: s.turns.length + '-' + event.id, name, parent_tool_use_id: null } as const;
      if (event.type === 'start') {
        stream(s, {
          type: 'agent-stream',
          message: {
            ...base,
            type: 'tool_use',
            body: { ...common, started: true, finished: true, streaming_field: '', tool_body: event.input },
          },
        });
      } else {
        stream(s, {
          type: 'agent-stream',
          message: {
            ...base,
            type: 'tool_result',
            body: { ...common, is_error: event.failed, tool_body: { content: event.content } },
          },
        });
      }
    };
    next.subscribe((e) => {
      if (code !== next) return;
      if (e.type !== 'session.update') return;
      const s = sessions.get(e.payload.sessionId);
      const u = e.payload.update;
      if (s && u.sessionUpdate === 'agent_message_chunk' && u.content.type === 'text' && u.content.text)
        answer(s, u.content.text);
    });
    code = next;
    mcp = !isDesktopShell() ? undefined : new DeckMcp(
      (body) => next.mcp(body),
      () => emit('mcp:changed'),
      (details) =>
        confirmAction(
          '启用 MCP 服务器？',
          '本地命令将以当前用户身份运行。请仅启用可信的服务器。\n' + details,
          '确认启用',
        ),
    );
    terminals?.close();
    terminals = !isDesktopShell() ? undefined : new DeckTerminals(
      () => next.deckProjects,
      (data) => emit('terminal:exit', data),
    );
    closeProjects();
    languages = new LocalLanguage(next, JSON.stringify([origin, session.tenantId, session.user.user_id]),
      localStorage, data => emit('lsp:diagnostics', data));
    for (const p of next.deckProjects) {
      installProject(next, p);
      emit('project:created', project(p));
    }
    for (const s of sessions.values()) {
      if (s.status !== 'running') continue;
      run(
        s,
        next,
        s.progress
          ? next.followTask(s.id, { resume: s.progress })
          : Promise.reject(Error('上次提交中断，未自动重复执行。')),
      );
    }
    return identity();
  } catch (e) {
    next.close();
    throw e;
  }
}
window.addEventListener('beforeunload', () => {
  languages?.close();
  terminals?.close();
  code?.close();
  cloud?.close();
});
let restoring = false;
type Confirm = (opts: {
  title: string;
  description: string;
  confirmText: string;
  cancelText: string;
}) => Promise<boolean>;
function confirmAction(title: string, description: string, confirmText: string, cancelText = '取消') {
  return (
    (window as Window & { verdentConfirm?: Confirm }).verdentConfirm?.({
      title,
      description,
      confirmText,
      cancelText,
    }) ?? false
  );
}
const catalogs = new WeakMap<LocalCodeRuntime, { expires: number; rows: Promise<ReturnType<typeof enterpriseSkills>> }>();

function enterpriseCatalog(runtime: LocalCodeRuntime) {
  const cached = catalogs.get(runtime);
  if (cached && cached.expires > Date.now()) return cached.rows;
  const rows = pluginCatalog(runtime.controlUrl, runtime.session, runtime.lifetime).then(data => {
    runtime.lifetime.throwIfAborted();
    return enterpriseSkills(data, runtime.session.tenantId);
  });
  catalogs.set(runtime, { expires: Date.now() + 15000, rows });
  void rows.catch(() => { if (catalogs.get(runtime)?.rows === rows) catalogs.delete(runtime); });
  return rows;
}

async function dispatch(channel: string, args: any[]) {
  const [a, b, images, timestamp, metadata] = args;
  if (channel.startsWith('messageQueue:')) {
    const session = sessions.get(a);
    if (!session) throw Error('任务不存在');
    let queue = queues.get(session);
    if (!queue) {
      queue = new DeckQueue(a, () => sessions.get(a) === session, () => session.status === 'completed',
        emit, row => {
          const { praxisPrepareQueuedCli } = window as Window & {
            praxisPrepareQueuedCli?: (id: string, message: UserMessageBody) => UserMessageBody;
          };
          if (!praxisPrepareQueuedCli) throw Error('无法核对排队消息权限');
          return dispatch('sessions:send', [a, praxisPrepareQueuedCli(a, row.message), row.images, Date.now(), row.metadata]);
        });
      queues.set(session, queue);
    }
    return queue.invoke(channel.slice('messageQueue:'.length), args.slice(1));
  }
  if (channel === 'file:readManagerPersonalization' || channel === 'file:readManagerPersonalizationForSession') {
    return {};
  }
  if (channel.startsWith('lsp:')) {
    if (languages) return languages.invoke(channel.slice(4), args);
    if (channel === 'lsp:getGlobalLspInfo') {
      return {
        embedded: true,
        configPath: cloud ? '云端工作区' : '未连接本机工作区',
        logPath: '当前会话',
        lspServerPath: '仅本机工作区支持内置语言服务',
        languages: [],
      };
    }
    if (channel === 'lsp:readRecentLogs') return '';
    return null;
  }
  const files = projectFiles.get(a);
  if (channel === 'file:openMultipleFilesDialog' && code &&
      a?.filters?.some((f: { extensions?: string[] }) => f.extensions?.includes('skill'))) {
    const runtime = code;
    const data = await pickSkillPackages(runtime, confirmAction);
    if (code !== runtime) throw Error('账号已变化');
    return { success: true, data };
  }
  if (channel === 'file:openMultipleDirectoriesDialog' && code) {
    const runtime = code;
    const paths = await runtime.pickProjects();
    if (code !== runtime) throw Error('账号已变化');
    return { success: true, data: paths };
  }
  if (channel.startsWith('terminal:')) {
    if (terminals) return terminals.invoke(channel.slice(9), args);
    if (channel === 'terminal:listByGroupId') return [];
  }
  if (files && (channel.startsWith('git:') || channel === 'gitRepo:getTree'))
    return files.git(channel.slice(channel.indexOf(':') + 1), args);
  if (
    channel.startsWith('mcp:') ||
    (a === 'mcp.json' && ['file:readVerdentFile', 'file:writeVerdentFile'].includes(channel))
  ) {
    if (mcp) return mcp.invoke(channel, args);
    if (channel === 'file:readVerdentFile') return { success: true, data: '{"mcpServers":{}}' };
    if (channel === 'mcp:getProbingServerNames') return [];
    if (channel === 'file:writeVerdentFile') throw Error(code ? '请在桌面端配置 MCP' : '请先登录');
    return {};
  }
  if (a === '.verdent_permissions.json') {
    if (channel === 'file:readVerdentFile')
      return code ? { success: true, data: await code.personalRules(undefined, 'claude-permissions') } : { success: false };
    if (channel === 'file:writeVerdentFile') {
      const runtime = code;
      if (!runtime || typeof b !== 'string') throw Error('本机权限设置不可用');
      const allow = JSON.parse(b).permissions.allow;
      if (allow.length && !(await confirmAction('允许 Claude Code 自动执行下列操作？', allow.join('\n'), '确认允许')))
        throw Error('已取消，原权限未更改');
      if (runtime !== code) throw Error('账号已变化');
      await runtime.personalRules(b, 'claude-permissions');
      return { success: true };
    }
  }
  // Settings loads optional personal instructions before reading the MCP configuration.
  if (a === 'AGENTS.md' && channel === 'file:readVerdentFile')
    return code ? { success: true, data: await code.personalRules() } : { success: false };
  if (a === 'AGENTS.md' && channel === 'file:writeVerdentFile') {
    if (!code || typeof b !== 'string') throw Error('本机用户规则不可用');
    await code.personalRules(b);
    return { success: true };
  }
  if (channel.startsWith('file:') && files) return files.invoke(channel.slice(5), args);
  switch (channel) {
    case 'fileExplorer:revealInFinder':
      if (!code) throw Error('请先登录');
      return code.revealInFinder(a);
    case 'fileExplorer:showContextMenu':
      return code ? showExplorerMenu(a) : null;
    case 'fileExplorer:confirmDelete': {
      if (!projectFiles.has(a?.projectId) || !Array.isArray(a.itemNames) || !a.itemNames.length) return false;
      const names: string[] = a.itemNames;
      const multiple = names.length > 1;
      const target = multiple ? names.length + ' 项' : '“' + names[0] + '”';
      const list = multiple ? names.slice(0, 10).join('、') + (names.length > 10 ? '…' : '') + '\n' : '';
      const detail = a.itemType === 'file' ? '' : '文件夹中的内容也会一起移走。';
      return confirmAction(
        '将' + target + '移到废纸篓？',
        list + detail + '可从系统废纸篓拖回原目录。',
        '移到废纸篓',
      );
    }
    case 'fileExplorer:confirmUndoCommit':
      return confirmAction(
        '撤销上次提交？',
        '当前分支将回到上一次提交之前。已提交的更改会留在暂存区，工作目录中的文件保持不变。',
        '撤销提交',
      );
    case 'fileExplorer:confirmDiscardChanges':
      const result = confirmAction(
        '放弃更改？',
        '将还原所选的 ' + a + ' 个文件。Git 面板中的已跟踪文件将恢复到暂存区版本，未跟踪文件将移到废纸篓。',
        '放弃更改',
      );
      await Promise.all([...projectFiles.values()].map((f) => f.confirmDiscard(() => result)));
      return result;
    case 'checkpoints:restoreCheckpoint': {
      const s = sessions.get(a);
      if (!s || !history || !code) throw Error('任务不存在');
      if (restoring || Array.from(sessions.values()).some((v) => v.status === 'running'))
        throw Error('请等待工作区任务结束');
      const plan = planDiscard(s, b, images, timestamp);
      const turn = s.turns[plan.index]!;
      const store = history;
      restoring = true;
      try {
        const target = code.projectForSession(s.id);
        await code.files('restoreFiles', '', { restore: plan.restore }, target.path);
        if (store !== history || sessions.get(a) !== s) throw Error('工作区发生变化，请刷新');
        turn.changes = plan.remaining;
        if (turn.metadata?.stepChangesCodeReview?.localReport) delete turn.metadata.stepChangesCodeReview;
        projectFiles.get(target.id)?.changed({ files: plan.inverse, truncated: false });
        // Deck's numeric message flow reads the previous metadata once, then
        // subtracts the discarded files. Persist the new state before replying.
        const turns = s.turns.slice();
        turns[plan.index] = { ...turn, metadata: { ...turn.metadata, checkpoint: summary(plan.remaining) } };
        await store.write({ ...s, turns }, false, plan.index);
      } finally {
        restoring = false;
      }
      return;
    }
    case 'messages:findMetadata':
    case 'messages:updateMetadata': {
      for (const s of sessions.values()) {
        const index = s.turns.findIndex((t) => t.statusMessageId === a);
        if (index < 0) continue;
        const turn = s.turns[index]!;
        if (channel === 'messages:findMetadata') return structuredClone(turn.metadata ?? null);
        const previous = turn.metadata;
        const review = previous?.stepChangesCodeReview;
        turn.metadata = turn.changes ? { ...b, checkpoint: summary(turn.changes) } : b;
        // Only a completed local review may publish a report. Metadata edits can carry stale snapshots.
        if (turn.metadata && review?.localReport) {
          turn.metadata.stepChangesCodeReview = b?.stepChangesCodeReview?.subSessionId === review.subSessionId
            ? { ...b.stepChangesCodeReview, localReport: review.localReport }
            : review;
        } else if (turn.metadata?.stepChangesCodeReview?.localReport) {
          delete turn.metadata.stepChangesCodeReview;
        }
        await history?.write(s, false, index);
        return;
      }
      if (channel === 'messages:updateMetadata') throw Error('找不到消息');
      return null;
    }
    case 'client:getProductCapabilities':
      return resolveProductCapabilities('enterprise');
    case 'enterprise:availableSkills':
    case 'skills:searchStoreSkills': {
      if (!code) {
        if (cloud) return [];
        throw Error('请先连接本机工作区');
      }
      const rows = await enterpriseCatalog(code);
      if (channel === 'enterprise:availableSkills') return structuredClone(rows);
      const query = String(a ?? '').trim().toLowerCase();
      return rows.filter(s => [s.name, s.displayName, s.description].some(v => v.toLowerCase().includes(query)))
        .map(s => ({ ...s, score: 1, highlights: [], sourcePath: '' }));
    }
    case 'skills:import':
      if (!code) throw Error('请先连接本机工作区');
      return importSkillPackages(code, a);
    case 'skills:delete': {
      const ref = managedId(a);
      if (!code || b?.isRemote || !ref) throw Error('只能删除当前账号从工作台导入的本机技能');
      await code.changeSkill({ action: 'delete', ...ref });
      return;
    }
    case 'skills:getSkills':
    case 'skills:search':
    case 'skills:getDetail': {
      if (!code) {
        if (cloud && channel !== 'skills:getDetail') return [];
        throw Error('请先连接本机工作区');
      }
      if (channel === 'skills:getDetail') {
        if (b) throw Error('未连接技能商店');
        return skillDetail(code, a, images);
      }
      if (channel === 'skills:getSkills') return installedSkills(code, a);
      return searchInstalled(await installedSkills(code, b), a);
    }
    case 'slashCommands:loadCustomCommands': {
      const p = code?.deckProjects.find((p) =>
        a?.projectId != null ? p.id === a.projectId : a?.projectPath ? p.path === a.projectPath : p.id === 1,
      );
      return code && p ? projectCommands(code.forProject(p), a ?? {}) : { commands: [] };
    }
    case 'client:showDialog': {
      if (
        !Array.isArray(a?.buttons) ||
        !Number.isInteger(a.cancelId) ||
        a.cancelId < 0 ||
        a.cancelId >= a.buttons.length
      )
        throw Error('确认操作缺少取消选项');
      const dialog = (
        window as Window & { verdentDialog?: (options: unknown) => Promise<{ response: number }> }
      ).verdentDialog;
      return dialog ? dialog(a) : { response: a.cancelId };
    }
    case 'client:getFullScreen':
      return Boolean(document.fullscreenElement);
    case 'client:getTheme':
      return preferences().current.theme;
    case 'client:setTheme':
      preferences().setAppearance({ theme: a });
      emit('client:theme-changed', a);
      return;
    case 'client:getAppChannel':
      return 'enterprise';
    case 'automations:getExecutionNotice':
      return null;
    case 'appConfig:getLatestQuickActions':
      return [];
    case 'subagents:getBuiltinStatus':
      // Built-in status flags indicate disabled features.
      return { Reviewer: !code || !!cloud, 'Multi-Model Planner': true };
    case 'subagents:getSubagents':
    case 'subagents:findByName':
    case 'subagents:search':
    case 'subagents:add':
    case 'subagents:update':
    case 'subagents:duplicate':
    case 'subagents:setDisabled':
    case 'subagents:delete':
      if (!code) {
        if (channel === 'subagents:search' || (cloud && channel === 'subagents:getSubagents')) return [];
        throw Error('请先连接本机工作区');
      }
      return subagents(code,channel.slice('subagents:'.length),args,()=>emit('subagents:update'));
    case 'appConfig:getReviewerConfig':
      return { defaultModels: [], userModels: [], multiModel:false, useDefault:true };
    case 'telemetry:show':
    case 'telemetry:bizLog':
    case 'telemetry:log':
    case 'performanceProfiles:reportEventLoopDelay':
    case 'client:setSidebarVibrancy':
    case 'client:showWindow':
    case 'rendererLog:write':
      return;
    case 'client:getLocale':
      return preferences().current.locale;
    case 'client:setLocale':
      preferences().setAppearance({ locale: a });
      return;
    case 'enterprise:state':
      return identity();
    case 'enterpriseKnowledge:prepare':
      if (!code && !cloud) throw Error('请先登录企业账号');
      return { ready: true, origin: knowledgeOrigin };
    case 'enterprise:configure': {
      if (code || cloud || signingIn) throw Error('请先退出账号');
      const url = new URL(a.origin);
      if (
        url.origin !== a.origin.replace(/\/$/, '') ||
        !(
          url.protocol === 'https:' ||
          (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))
        )
      )
        throw Error('企业服务地址无效');
      challenge = undefined;
      origin = url.origin;
      localStorage.setItem('deck.enterprise.origin', origin);
      if (typeof a.knowledgeOrigin === 'string') {
        const trimmedKnowledge = a.knowledgeOrigin.trim().replace(/\/$/, '');
        if (!trimmedKnowledge) {
          knowledgeOrigin = undefined;
          localStorage.removeItem('deck.enterprise.knowledgeOrigin');
        } else {
          const kUrl = new URL(trimmedKnowledge);
          if (
            kUrl.origin !== trimmedKnowledge ||
            !(kUrl.protocol === 'https:' || (kUrl.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(kUrl.hostname)))
          )
            throw Error('知识库服务地址无效');
          knowledgeOrigin = kUrl.origin;
          localStorage.setItem('deck.enterprise.knowledgeOrigin', knowledgeOrigin);
        }
      } else {
        knowledgeOrigin = localStorage.getItem('deck.enterprise.knowledgeOrigin') || defaultKnowledgeOrigin(origin);
      }
      return identity();
    }
    case 'enterprise:refresh': {
      if (code || cloud) return identity();
      const restored = await refresh(origin).catch(() => null);
      return restored ? connect(restored) : identity();
    }
    case 'enterprise:login':
      return identity();
    case 'enterprise:logout':
      if (cloud || code) {
        await logout(origin, (cloud ?? code)!.session);
        terminals?.close();
        terminals = undefined;
        closeProjects();
        mcp = undefined;

        cloud?.close();
        cloud = undefined;
        code?.close();
        code = undefined;
        history?.close();
        history = undefined;
        sessions.clear();
        location.reload();
      }
      return identity();
    case 'user:getLocalProfile':
      return { id: (cloud ?? code)?.session.user.user_id ?? 'desktop' };
    case 'appConfig:get':
    case 'appConfig:update': {
      const prefs = preferences();
      if (channel === 'appConfig:update') {
        if (code && a?.notificationSystemEnabled === true) {
          const runtime = code;
          await allowNotifications(window.Notification);
          if (runtime !== code) throw Error('工作区已切换');
        }
        prefs.update(a);
      }
      if (code && window.Notification?.permission !== 'granted') prefs.current.notificationSystemEnabled = false;
      return structuredClone({ ...prefs.current, permission_tier: 'default', agentModels: models });
    }
    case 'appConfig:getCachedAgentModels':
    case 'appConfig:getAgentModels':
      return models;
    case 'appConfig:getAvailableCliAgents':
      return models.map((m) => ({
        id: m.icon === 'codex' ? 'codex' : 'claude-code',
        label: m.label,
        icon: m.icon,
        description: m.label,
      }));
    case 'appConfig:getLatestModelCatalogPayload':
      return { models };
    case 'appConfig:refreshModelCatalog': {
      if (cloud) {
        await cloud.cliModels('codex').catch(() => []);
      }
      return { models };
    }
    case 'appConfig:getLegacyModelMigration':
      return null;
    case 'projects:getAllWithWorkspaces':
      return cloud ? [project(cloud.project)] : code ? code.deckProjects.map(project) : [];
    case 'projects:getOrCreateManager':
      return null;
    case 'projects:getDefaultProjectDir':
      return (await code?.projectDirectory())?.path;
    case 'projects:validateProjectName': {
      if (!code) throw Error('请先登录');
      const result = await code.projectDirectory(a);
      if (b && result.path !== b) throw Error('项目目录与当前账号不匹配');
      return result;
    }
    case 'projects:create': {
      const runtime = code;
      if (!runtime) throw Error('请先登录');
      let p = runtime.deckProjects.find((p) => p.path === a.path);
      if (!p && typeof a.path === 'string' && a.path) {
        const [path] = await runtime.pickProjects(a.path);
        if (runtime !== code) throw Error('账号已变化');
        p = runtime.deckProjects.find((p) => p.path === path);
      }
      if (!code || !p) throw Error('请先选择并授权项目目录');
      installProject(code, p);
      await history?.index([p]);
      const page = await code.listSidebarSessions();
      for (const row of page.sessions) {
        if (sessions.has(row.sessionId) || code.projectForSession(row.sessionId).id !== p.id) continue;
        const saved = await history?.load(row.sessionId);
        if (saved) sessions.set(saved.id, saved);
      }
      const created = project(p);
      emit('project:created', created);
      return created;
    }
    case 'projects:rename':
    case 'projects:updateSettings': {
      const p = code?.deckProjects.find(item => item.id === a);
      if (!p || !projectFiles.has(a)) throw Error('本机项目未授权');
      const prefs = localProjectPreferences(p);
      if (channel === 'projects:rename') prefs.rename(b);
      else prefs.update(b);
      return;
    }
    case 'projects:delete': {
      const p = code?.deckProjects.find((p) => p.id === a);
      if (!code || !p || a === 1) throw Error('不能移除默认工作区');
      const rows = [...sessions.values()].filter((s) => sessionProject(s.id).id === a);
      if (rows.some((s) => s.status === 'running')) throw Error('请先停止该项目正在运行的任务');
      await code.forgetProject(a);
      for (const row of rows) sessions.delete(row.id);
      projectFiles.get(a)?.close();
      projectFiles.delete(a);
      languages?.closeProject(a);
      terminals?.closeProject(p.path);
      return;
    }
    case 'projects:generateProjectName':
      return null;
    case 'projects:onProjectOpened':
    case 'appConfig:refreshModelCatalogIfStale':
      return;
    case 'disk:checkSpace':
      return { lowSpace: false };
    case 'sessions:fork': {
      const runtime = code;
      const store = history;
      const source = sessions.get(a);
      if (!runtime || !store || !source) throw Error('源任务不存在');
      const project = runtime.projectForSession(a);
      const { sessionId: id } = await runtime.createSession(workspacePathForId(project.workspaceId), [], { draft: true });
      try {
        const copy = forkHistory(source, b, id);
        if (code !== runtime || sessions.get(a) !== source) throw Error('源任务已关闭');
        runtime.promoteLocalSession(id, copy.name);
        const key = copy.turns.at(-1)?.userMessage?.agentModel;
        const model = models.find((m) => m.key === key);
        if (!model || !(await runtime.selectModel(id, model.label))) throw Error('复制任务的客户端不可用');
        await store.write(copy, false, 'all');
        sessions.set(id, copy);
        return snapshot(copy);
      } catch (error) {
        if (code === runtime) await runtime.deleteSession(id);
        throw error;
      }
    }
    case 'sessions:create': {
      let id: string;
      if (cloud) {
        const remote = cloud;
        if (a.workspaceId !== remote.project.workspaceId) throw Error('未授权的云端工作区');
        id = await remote.create(a.name, a.cloudCli);
        if (remote !== cloud) throw Error('账号已变化');
      } else {
        const runtime = code;
        if (!runtime || !runtime.deckProjects.some((p) => p.workspaceId === a.workspaceId))
          throw Error('本机工作区未授权');
        id = (await runtime.createSession(workspacePathForId(a.workspaceId), [], { draft: true })).sessionId;
        if (runtime !== code) throw Error('账号已变化');
      }
      const s = {
        id,
        name: a.name,
        status: 'completed',
        createdAt: new Date(),
        updatedAt: new Date(),
        seq: 0,
        turns: [],
      };
      sessions.set(id, s);
      return snapshot(s);
    }
    // One renderer owns the runtime. Events already flow through session:stream.
    case 'sessions:subscribeStream':
    case 'sessions:unsubscribeStream':
      if (!sessions.has(a)) throw Error('任务不存在');
      return;
    case 'sessions:getThreadTitles':
    case 'byok:listProviders':
    case 'byok:refreshProviders':
    case 'byok:getCatalog':
      return [];
    case 'appConfig:getReviewRules':
      // The settings editor loads its own revision and reports failures. An unavailable
      // preview must not prevent the CLI list and the other deferred settings loading.
      return code ? code.personalRules(undefined, 'review-rules').catch(() => '') : '';
    case 'appConfig:saveReviewRules':
      if (!code || typeof a !== 'string') throw Error('请先连接本机工作区');
      return code.personalRules(a,'review-rules');
    case 'sessions:getSessionFullDiff':
    case 'sessions:getCheckpointFileContent':
    case 'sessions:getCheckpointDiff':
    case 'sessions:getCheckpointDiffFileList':
    case 'sessions:getCheckpointDiffContents':
    case 'sessions:getTurnCheckpointIds':
    case 'sessions:getAndUpdateDiffStatus': {
      const s = sessions.get(a);
      if (!s) throw Error('任务不存在');
      return changes(s, channel, args.slice(1));
    }
    case 'sessions:rename':
    case 'sessions:setPinState':
    case 'sessions:setArchived':
    case 'sessions:markAsRead':
    case 'sessions:markAsUnread': {
      const s = sessions.get(a);
      if (!s || !history) throw Error('任务不存在');
      if (channel === 'sessions:rename') {
        if (typeof b !== 'string' || !b.trim()) throw Error('任务名称不能为空');
        s.name = b.trim();
      } else if (channel === 'sessions:setPinState') s.pinnedAt = b ? new Date() : null;
      else if (channel === 'sessions:setArchived') s.archived = !!b;
      else s.unread = channel === 'sessions:markAsUnread';
      await history.write(s);
      emit('session:updated', snapshot(s));
      return snapshot(s);
    }
    case 'sessions:delete': {
      const s = sessions.get(a);
      if (!s || !code || !history) throw Error('任务不存在');
      if (s.status === 'running') throw Error('请先停止任务');
      const runtime = code;
      await history.write(s, true);
      await runtime.deleteSession(a);
      sessions.delete(a);
      return;
    }
    case 'sessions:searchMessages': {
      if (cloud && a.trim()) {
        const remote = cloud;
        const rows = await Promise.all([...sessions.values()].map(async row =>
          ({ ...row, turns: await remote.turns(row.id) })));
        if (remote !== cloud) throw Error('账号已变化');
        return searchMessages(rows, () => remote.project, a, b);
      }
      const runtime = code;
      if (!runtime) return [];
      return searchMessages(sessions.values(), (id) => runtime.findSessionProject(id), a, b);
    }
    case 'sessions:getHistoryWindow': {
      const s = sessions.get(a);
      if (!s) throw Error('任务不存在');
      if (cloud) {
        const turns = await cloud.turns(a);
        if (sessions.get(a) !== s) throw Error('任务已变化');
        s.turns = turns;
      }
      return historyWindow(s, b);
    }
    case 'sessions:stop': {
      const s = sessions.get(a);
      if (cloud && s?.runKey) {
        const run = s.runKey;
        await cloud.stop(a, run);
        if (sessions.get(a) !== s || (s.runKey && s.runKey !== run)) throw Error('任务已变化');
        if (!s.runKey) return snapshot(s);
        stoppedRuns.set(s, run);
        queues.get(s)?.finish(false);
        // The verified stop receipt ends the active turn even if replay is delayed.
        const now = Date.now();
        stream(s, {
          type: 'agent-status', code: 'stop', msgId: now,
          assistantTimestamp: now, statusCheckpointId: null,
        });
        s.status = 'completed';
        delete s.runKey;
        emit('session:updated', snapshot(s));
        return snapshot(s);
      }
      if (!s || !code) throw Error('任务不存在');
      await code.cancel(a);
      return snapshot(s);
    }
    case 'sessions:send': {
      if (restoring) throw Error('正在恢复文件，请稍后重试');
      const runtime = code;
      const s = sessions.get(a);
      if (!s) throw Error('任务不存在');
      const steering = cloud && s.status === 'running' && s.runKey && args[5]?.expectedTurnId != null;
      if (!steering) checkDelivery(s.status, args[5]);
      const attachments = prepareImages(images);
      const reviewing = (b as UserMessageBody).content.some(block =>
        block.content.some(item => item.type === 'mention' && item.subtype === 'subagent' &&
          item.name === 'Reviewer' && (!item.agentType || item.agentType === 'reviewer')));
      const hasRole = (b as UserMessageBody).content.some(block =>
        block.content.some(item => item.type === 'mention' && item.subtype === 'subagent'));
      if (hasRole && (!runtime || cloud)) throw Error('请使用本机工作区调用个人子代理');
      const hasSkills = (b as UserMessageBody).content.some(block =>
        block.content.some(item => item.type === 'mention' && item.subtype === 'skill'));
      if (reviewing && (hasSkills || (b as UserMessageBody).content.some(block =>
        block.content.some(item => item.type === 'mention' && item.subtype === 'subagent' && item.name !== 'Reviewer'))))
        throw Error('只读审查请单独使用 Reviewer，不能同时调用技能或其他子代理');
      const text = (hasSkills && runtime ? '' : taskPrompt(b)) || (attachments.length ? '请分析所附图片。' : '');
      if (!text && !hasSkills) throw Error('请填写任务或添加图片');
      if (steering && cloud && s.runKey) {
        const remote = cloud;
        await remote.steer(a, s.runKey, args[5].expectedTurnId, { agent: b.agentModel, options: b.cliOptions }, [
          { type: 'text', text },
          ...attachments.map(item => ({ type: 'image' as const, mimeType: item.block.mimeType, data: item.encoded })),
        ]);
        if (remote === cloud && sessions.get(a) === s) emit('session:history-reset', remote.project.id, a);
        return;
      }
      // Claim this session before any async lookup can race a queued delivery.
      const previous = s.status;
      s.status = 'submitting';
      try {
        if (cloud) {
          const remote = cloud;
          const accepted = await remote.send(a, { agent: b.agentModel, options: b.cliOptions }, [
            { type: 'text', text },
            ...attachments.map(item => ({ type: 'image' as const, mimeType: item.block.mimeType, data: item.encoded })),
          ]);
          if (remote !== cloud || sessions.get(a) !== s) throw Error('任务已变化');
          const done = ['completed', 'failed', 'cancelled'].includes(accepted.status ?? '');
          s.status = done ? 'completed' : 'running';
          s.runKey = done ? undefined : accepted.runId;
          if (done) queues.get(s)?.finish(accepted.status === 'completed');
          s.updatedAt = new Date();
          emit('session:updated', snapshot(s));
          // Deck reconciles its optimistic turn on the live echo, before replay.
          const echo: Stream = {
            type: 'user-message', message: b, msgId: accepted.msgId ?? Date.now(),
            metadata, userMessageTimestamp: timestamp,
          };
          emit('session:stream', echo, remote.project.id, a, ++s.seq);
          emit('session:history-reset', remote.project.id, a);
          return;
        }
        const store = history;
        if (!runtime || !store) throw Error('任务不可用');
        await store.checkCurrent(a);
        if (runtime !== code || sessions.get(a) !== s) throw Error('任务已变化');
        const localText = hasSkills
          ? taskPrompt(b, await skillPrompts(runtime, runtime.projectForSession(a), b.agentModel))
          : text;
        if (runtime !== code || sessions.get(a) !== s) throw Error('任务已变化');
        const message = attachments.length
          ? {
              ...b,
              content: [...b.content, { type: 'paragraph', content: attachments.map((item) => item.block) }],
            }
          : b;
        const model = models.find((m) => m.key === b.agentModel);
        if (!model || !(await runtime.selectModel(a, model.label))) throw Error('请选择 Codex 或 Claude Code');
        const first = (b as UserMessageBody).content[0]?.content[0];
        const title = first?.type === 'command' ? '/' + first.command
          : hasRole || hasSkills ? (b as UserMessageBody).content.flatMap(block=>block.content.map(item=>
              item.type === 'text' ? item.text : item.type === 'mention' && 'name' in item ? '@' + item.name : ''
            )).join(' ').trim() || '新任务' : localText;
        const event: Stream = {
          type: 'user-message',
          userCheckpointId: crypto.randomUUID(),
          message,
          msgId: Date.now(),
          metadata,
          userMessageTimestamp: timestamp,
        };
        const runKey = crypto.randomUUID();
        const next = {
          ...s, runKey, status: 'running', updatedAt: new Date(), seq: s.seq + 1,
          name: s.turns.length ? s.name : title.slice(0, 60),
          turns: [...s.turns, machine.reduce(machine.getInitialState(String(event.msgId)), event)],
        };
        // Reserve the revision before sending any prompt to the CLI.
        await store.reserve(next);
        if (runtime !== code || sessions.get(a) !== s) throw Error('任务已变化');
        runtime.promoteLocalSession(a, title);
        Object.assign(s, next);
        emit('session:updated', snapshot(s));
        emit('session:stream', event, runtime.projectForSession(a).id, a, s.seq);
        persist(s);
        run(
          s,
          runtime,
          runtime.followTask(a, {
            text: localText, runKey,
            forkTaskId: !reviewing && cliKey(model.key) ? s.pendingForks?.[model.key] : undefined,
            cliOptions: reviewing
              ? { review:true, readOnly:true, model:b.cliOptions?.model, effort:b.cliOptions?.effort,
                  images:attachments.map(item=>item.encoded) }
              : { ...b.cliOptions, review:undefined, images: attachments.map((item) => item.encoded) },
          }),
        );
      } catch (error) {
        if (s.status === 'submitting') {
          s.status = previous;
          queues.get(s)?.finish(false);
          // A remote assignment may have won admission while this window was submitting.
          if (cloud && sessions.get(a) === s) {
            const activeRun = cloud.activeRun(a);
            if (activeRun) {
              s.runKey = activeRun;
              s.status = 'running';
              emit('session:updated', snapshot(s));
            }
            emit('session:history-reset', cloud.project.id, a);
          }
        }
        throw error;
      }
      return;
    }
    default:
      throw Error('本机暂不支持 ' + channel);
  }
}
// Credentials go directly to the native Praxis identity client, outside Deck IPC logging.
let challenge: IdentityProviderChallenge | undefined;
let signingIn = false;
type SignInInput =
  | { origin: string; account: string; password: string }
  | { origin: string; verificationCode: string };
async function praxisSignIn(input: SignInInput) {
  if (input.origin !== origin || signingIn || code || cloud) throw Error('登录状态已变化，请刷新后重试');
  signingIn = true;
  try {
    let session: IdentitySession;
    if ('verificationCode' in input) {
      if (!challenge) throw Error('请重新登录');
      session = await verifyProvider(origin, challenge.provider, challenge.state, input.verificationCode);
    } else {
      challenge = undefined;
      session = await login(origin, input.account, input.password);
    }
    challenge = undefined;
    await connect(session);
    return {};
  } catch (e) {
    if (typeof e === 'string') {
      if (e.startsWith('身份认证失败（401）') || e.includes('auth.invalid_credentials'))
        throw Error('verificationCode' in input ? '验证码无效或已过期' : '账号或密码错误，请重试');
      if (e.startsWith('身份认证失败（429）')) throw Error('登录过于频繁，请稍后重试');
      if (e.startsWith('身份认证失败')) throw Error('登录失败，请检查账号、密码和企业访问权限');
      throw Error('登录失败，请检查企业地址和连接后重试');
    }
    if (!(e instanceof IdentityChallengeRequired)) throw e;
    challenge = e.challenge;
    return {
      challenge: challenge.masked_destination ? '验证码 · ' + challenge.masked_destination : '验证码',
    };
  } finally {
    signingIn = false;
  }
}
Object.assign(window, {
  praxisReview: {
    available: () => Boolean(code && !cloud),
    rules: async (content?: string) => {
      if (!code || cloud) throw Error('请先连接本机工作区');
      return code.personalRules(content, 'review-rules');
    },
    start: async (id:string, user:string|number, status:string|number, signal:AbortSignal) => {
      const runtime = code;
      const session = sessions.get(id);
      if (!runtime || cloud || !session || !history) throw Error('找不到本机任务');
      return reviewTurn(runtime,history,session,user,status,signal,
        () => runtime === code && session === sessions.get(id) && !restoring);
    },
  },
  praxisSelectSkillPackages: async (files: File[]) => {
    if (!code) throw Error('请先连接本机工作区');
    return confirmSkillPackages(code, files, confirmAction);
  },
  praxisSignIn,
  praxisCloudCodex: () => cloud?.codexAuth,
  praxisCliUnavailableReason: (key: string) => cloud?.unavailableReason(key),
  praxisCloudBinding: async (id: string) => {
    const remote = cloud;
    const session = sessions.get(id);
    if (!remote || !session) throw Error('云端任务不存在');
    const binding = await remote.binding(id);
    if (remote !== cloud || sessions.get(id) !== session) throw Error('云端任务已变化');
    return binding;
  },
  praxisOpenDeviceLogin: async () => {
    if (!cloud) throw Error('未连接云端工作区');
    if ('__TAURI_INTERNALS__' in window) {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('desktop_open_codex_device_login');
    } else {
      window.open('https://auth.openai.com/codex/device', '_blank', 'noopener,noreferrer');
    }
  },
  praxisCliModels: async (key: string) => {
    if (key !== 'codex/default' && key !== 'claudecode/default') throw Error('未知 CLI');
    if (cloud) return cloud.cliModels(key === 'codex/default' ? 'codex' : 'claude');
    if (!code) throw Error('请先登录');
    return code.cliModels(key === 'codex/default' ? 'Codex' : 'Claude Code');
  },
  verdentEnv: {
    platform: navigator.platform.includes('Mac')
      ? 'darwin'
      : navigator.platform.includes('Win')
        ? 'win32'
        : 'linux',
  },
  verdentEvent: {
    on(name: string, fn: Listener) {
      const set = events.get(name) ?? new Set<Listener>();
      events.set(name, set);
      set.add(fn);
      return () => set.delete(fn);
    },
    removeAllListeners: (name: string) => events.delete(name),
    eventNames: () => Array.from(events.keys()),
  },
  verdentIPC: {
    async invoke(name: string, ...args: unknown[]) {
      try {
        return { success: true, data: await dispatch(name.replace(/^verdent:/, ''), args) };
      } catch (err) {
        return {
          success: false,
          errorCode: err instanceof DeliveryRejected ? err.code : 'unavailable',
          errorMessage: err instanceof Error ? err.message : String(err),
        };
      }
    },
    send(name: string, id: string) {
      if (id?.startsWith(name + '-'))
        queueMicrotask(() => emit(id + ':stream', { error: '本机不支持该操作', done: true }));
    },
  },
});
