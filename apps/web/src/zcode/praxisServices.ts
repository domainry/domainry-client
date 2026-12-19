import { retryWorkspaceRead } from './workspaceTarget.js';
import { workspaceProjects } from './workspaceProjects.js';
import { readPreferences, savePreferences } from './desktopPreferences.js';
import { indexWorkspaceDiff } from './workspaceDiff.js';
import { workspaceFileReader, workspaceSearch } from './workspaceFiles.js';
import type { WorkspaceDirectoryListing } from '@praxis/protocol';
import type {
  IProjectService,
  IServiceAccessor,
  IZCodeAgentService,
  IZCodeTaskService,
  ModelSelectionView,
  ProjectTask,
  ProviderSettingsView,
  ZCodeTaskListQuery,
} from '@zcode/services';
import type { GitDiffResult, GitFileChange, GitLocalBranchListResult, GitWorkspaceRepositoryInfo, ZCodeTaskMeta } from '@zcode/shared';
import {
  DEFAULT_GOOSE_MODEL,
  DEFAULT_GOOSE_THINKING_EFFORT,
  GooseAcpRuntime,
  isTransientRelayError,
  relativePathFromVirtual,
  workspaceIdFromPath,
  workspacePathForId,
} from './praxisAcpRuntime.js';
import { logout as consoleLogout } from '../console_auth.js';

type ServiceMethod = (...args: any[]) => unknown;

const noop = () => {};
const emptyDisposable = () => ({ dispose: noop });
const credentials = new Map<string, string>();

function emptyService<T extends object>(handlers: Record<string, ServiceMethod> = {}): T {
  return new Proxy(handlers, {
    get(target, property) {
      if (typeof property !== 'string') return undefined;
      if (property in target) return target[property];
      if (/^onDynamic[A-Z]/.test(property)) return () => emptyDisposable;
      if (/^on[A-Z]/.test(property)) return emptyDisposable;
      return async () => undefined;
    },
  }) as T;
}

type SessionInfo = Awaited<ReturnType<GooseAcpRuntime['listSessions']>>['sessions'][number];

function sessionTimestamp(session: SessionInfo): number {
  const timestamp = session.updatedAt ? Date.parse(session.updatedAt) : Date.now();
  return Number.isFinite(timestamp) ? timestamp : Date.now();
}

function sessionTaskMeta(session: SessionInfo): ZCodeTaskMeta {
  const timestamp = sessionTimestamp(session);
  return {
    taskId: session.sessionId,
    traceId: session.sessionId,
    title: session.title?.trim() || (session.updatedAt ? '同步中 · ' + new Date(timestamp).toLocaleString() : '新任务'),
    workspacePath: session.cwd,
    workspacePurpose: 'project',
    createdAt: timestamp,
    updatedAt: timestamp,
    mode: 'build',
    model: DEFAULT_GOOSE_MODEL,
    thoughtLevel: DEFAULT_GOOSE_THINKING_EFFORT,

  };
}

function isWithinProjectRoot(workspace: string, root: string): boolean {
  return workspace === root || workspace.startsWith(`${root.replace(/\/$/, '')}/`);
}

function createPraxisTaskDirectory(runtime: GooseAcpRuntime) {
  type Flags = { pinned: boolean; archived: boolean; title?: string; unreadAt?: number };
  type Task = ZCodeTaskMeta & Flags & { projectId: string | null };
  type Target = Pick<ZCodeTaskMeta, 'taskId' | 'workspacePath'>;
  const key = (task: Target) => 'praxis:task:' + JSON.stringify([
    runtime.controlUrl, runtime.session.tenantId, runtime.session.user.user_id,
    task.workspacePath, runtime.resolveRemoteSessionId(task.taskId),
  ]);
  const readFlags = (task: Target): Flags => {
    const raw = localStorage.getItem(key(task));
    const flags = raw ? JSON.parse(raw) : {};
    return {
      pinned: flags.pinned === true,
      archived: flags.archived === true,
      ...(typeof flags.title === 'string' && flags.title ? { title: flags.title } : {}),
      ...(typeof flags.unreadAt === 'number' ? { unreadAt: flags.unreadAt } : {}),
    };
  };
  const project = (session: SessionInfo): Task => {
    const task = sessionTaskMeta(session);
    const flags = readFlags(task);
    return { ...task, ...flags, projectId: session.projectId ?? null, titleOverridden: !!flags.title };
  };
  let readFlight: Promise<Task[]> | null = null;
  const listeners = new Set<() => void>();
  let notifyTimer: number | undefined;

  const notify = () => {
    if (notifyTimer !== undefined) return;
    notifyTimer = window.setTimeout(() => {
      notifyTimer = undefined;
      for (const listener of listeners) listener();
    }, 16);
  };

  runtime.onWorkspacesChanged(notify);
  runtime.onSessionsChanged(notify);

  const read = async (): Promise<Task[]> => {
    if (readFlight) return readFlight;
    readFlight = runtime
      .listSidebarSessions()
      .then(page => page.sessions.map(project))
      .finally(() => {
        readFlight = null;
      });
    return readFlight;
  };

  return {
    read,
    async update(target: Target, patch: Partial<Flags>, expectedUnreadAt?: number) {
      const task = (await read()).find(t => t.taskId === target.taskId && t.workspacePath === target.workspacePath);
      if (!task) throw new Error('当前工作区中找不到这个任务');
      const flags = readFlags(task);
      if (expectedUnreadAt !== undefined && flags.unreadAt !== expectedUnreadAt) return task;
      if (patch.title !== undefined && !patch.title) throw new Error('任务名称不能为空');
      localStorage.setItem(key(task), JSON.stringify({ ...flags, ...patch }));
      notify();
      return { ...task, ...patch, titleOverridden: !!(patch.title ?? flags.title) };
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// Control binds the execution route to a workspace. The run API has no model override.
function modelSelectionView(runtime: GooseAcpRuntime, input?: {
  selection: {
    providerId: string;
    modelId: string;
    options?: { reasoningLevel?: string };
  } | null;
}): ModelSelectionView {
  const catalog = runtime.catalog;
  const current = catalog?.currentModelId ?? DEFAULT_GOOSE_MODEL;
  const praxisModels = (catalog?.models ?? [current]).map(modelId => ({
    modelId, reasoningLevels: [DEFAULT_GOOSE_THINKING_EFFORT],
  }));
  const baseModelSelectionView = {
    revision: runtime.modelRevision ?? 1,
    preferredSelection: {
      providerId: 'goose',
      modelId: current,
      options: { reasoningLevel: DEFAULT_GOOSE_THINKING_EFFORT },
    },
    providers: [
      {
        providerId: 'goose',
        providerName: catalog?.provider === 'local-cli' ? '客户端' : runtime.catalogNeedsCodexAuth ? 'Codex · 发送消息时授权' : 'Praxis Code',
        templateId: 'goose-acp',
        config: {
          group: 'standard-personal',
          access: { type: 'api-key', apiKey: 'managed-by-workspace' },
          api: { type: 'openai-responses', baseUrl: 'http://127.0.0.1:31800' },
          builtinModelIds: praxisModels.map(({ modelId }) => modelId),
          modelOrder: praxisModels.map(({ modelId }) => modelId),
          visibility: 'visible',
        },
        models: praxisModels.map(({ modelId, reasoningLevels }) => ({
          modelId,
          config: {
            enabled: true,
            properties: {
              requiresMfjsToolSchema: false,
              contextWindow: 400_000,
              inputFormat: {
                supportsText: true,
                supportsImage: true,
                supportsVideo: false,
                supportsAudio: false,
                supportsPdf: false,
              },
              outputFormat: { supportsText: true },
              supportsToolCall: true,
              supportsJsonSchemaOutput: false,
              supportsNativeWebSearch: false,
              supportsMidConversationSystem: false,
            },
            optionSpecs: {
              reasoningLevel: { values: [...reasoningLevels], map: '{}' },
              maxOutputTokens: { max: 128_000, map: '{}' },
            },
          },
        })),
      },
    ],
  } as unknown as ModelSelectionView;
  const selection = input?.selection;
  if (!selection) return baseModelSelectionView;
  // Before Codex login the workspace default is the only way to start authorization.
  // Keep the saved selection intact so a later catalog can resolve it again.
  if (selection.providerId === 'goose' &&
      ((catalog && selection.modelId === DEFAULT_GOOSE_MODEL) || (!catalog && runtime.catalogNeedsCodexAuth))) {
    return { ...baseModelSelectionView, effectiveSelection: baseModelSelectionView.preferredSelection };
  }
  if (runtime.catalogLoading && selection.providerId === 'goose' && selection.modelId !== DEFAULT_GOOSE_MODEL) {
    return { ...baseModelSelectionView, effectiveSelection: null };
  }
  const model = praxisModels.find(({ modelId }) => modelId === selection.modelId);
  const reasoningLevel = selection.options?.reasoningLevel;
  const selectionIssue =
    selection.providerId !== 'goose'
      ? 'provider-not-found'
      : !model
        ? 'model-not-found'
        : !reasoningLevel
          ? 'reasoning-level-missing'
          : !model.reasoningLevels.some(level => level === reasoningLevel)
            ? 'reasoning-level-not-supported'
            : undefined;
  return {
    ...baseModelSelectionView,
    effectiveSelection: selectionIssue ? null : selection,
    ...(selectionIssue ? { selectionIssue } : {}),
  } as ModelSelectionView;
}

const providerSettingsView = {
  revision: 1,
  providerTemplates: [],
  providerOrder: [],
  providers: [],
} as unknown as ProviderSettingsView;

export function createPraxisServices(
  runtime: GooseAcpRuntime,
  agentService: IZCodeAgentService,
  onSignedOut: () => void,
): IServiceAccessor {
  const primaryWorkspacePath = runtime.primaryWorkspacePath();
  const taskDirectory = createPraxisTaskDirectory(runtime);
  const savedTheme = localStorage.getItem('zcode-theme') ?? 'zai-dark';
  const settings: Record<string, unknown> = {
    ...readPreferences(runtime),
    locale: localStorage.getItem('zcode-locale') ?? 'zh-CN',
    theme: savedTheme,
    providerFamilyDomain: 'zai',
    providerFamilyDomainMigrated: true,
    onboardingOccupation: 'developer',
    interfaceMode: 'coding',
    recentProjects: [],
  };

  const user = runtime.session.user;
  const userId = user.user_id || 'praxis-user';
  const username = user.email || user.name || userId;
  const displayName = user.name || user.email || 'Engineer';

  const projectService = emptyService<IProjectService>({
    ...workspaceProjects(runtime, async (): Promise<ProjectTask[]> =>
      (await taskDirectory.read()).map(task => ({ ...task, hostId: 'local' })),
      (id, path) => listDirectory(id, path)),
    onTreeChanged: (listener: () => void) => {
      const offWs = runtime.onWorkspacesChanged(listener);
      const offTasks = taskDirectory.subscribe(listener);
      return {
        dispose: () => {
          offWs();
          offTasks();
        },
      };
    },
  });

  const zcodeTaskService = emptyService<IZCodeTaskService>({
    initialize: async () => ({ available: true, version: 'praxis-acp' }),
    releaseWorkspacePreparation: async () => {},
    checkCodexConnectivity: async () => {
      const id = workspaceIdFromPath(runtime.primaryWorkspacePath());
      const target = '工作区 Codex';
      try {
        const transport = id && await runtime.getTransport(id);
        if (!id || !transport) return { target, reachable: false, error: '工作区尚未就绪' };
        const auth = await transport.codingAgentAuthentication(id);
        return auth.state === 'authenticated'
          ? { target, reachable: true }
          : { target, reachable: false, error: 'Codex 尚未完成授权' };
      } catch {
        return { target, reachable: false, error: '无法确认工作区 Codex 连接' };
      }
    },
    listTasks: async (params?: { workspacePath?: string }) => {
      const tasks = await taskDirectory.read();
      return tasks.filter(t => !t.archived && !t.pinned && (!params?.workspacePath || t.workspacePath === params.workspacePath));
    },
    listPinnedTaskIds: async () => (await taskDirectory.read()).filter(t => t.pinned && !t.archived).map(t => t.taskId),
    listPinnedTasks: async ({ workspacePath }) =>
      (await taskDirectory.read()).filter(t => t.pinned && !t.archived && t.workspacePath === workspacePath),
    renameTask: async target => taskDirectory.update(target, { title: target.title.trim() }),
    setTaskPinned: async target => taskDirectory.update(target, { pinned: target.pinned }),
    setTaskUnread: async target => taskDirectory.update(target, {
      unreadAt: target.unread ? Date.now() : undefined,
    }, target.unread ? undefined : target.expectedUnreadAt),
    archiveTask: async target => taskDirectory.update(target, { archived: true, pinned: false }),
    unarchiveTask: async target => taskDirectory.update(target, { archived: false }),
    listDeletedTaskIds: async () => [],
    listPermanentlyDeletedTaskIds: async () => [],
    listActiveTaskIds: async () => [],
    listTaskList: async (query: ZCodeTaskListQuery) => {
      let tasks = await taskDirectory.read();
      const workspaceScopes = query.workspaceScopes;
      if (Array.isArray(workspaceScopes)) {
        tasks = tasks.filter(task =>
          workspaceScopes.some(scope =>
            isWithinProjectRoot(task.workspacePath, scope.workspacePath),
          ),
        );
      }
      if (query.taskIds) {
        const ids = new Set(query.taskIds);
        tasks = tasks.filter(task => ids.has(task.taskId));
      }
      if (query.kind === 'archived') tasks = tasks.filter(t => t.archived);
      else if (query.kind === 'pinned') tasks = tasks.filter(t => t.pinned && !t.archived);
      else if (query.kind !== 'all') tasks = tasks.filter(t => !t.archived);
      if (query.search?.trim()) {
        const keyword = query.search.trim().toLowerCase();
        tasks = tasks.filter(task => task.title.toLowerCase().includes(keyword));
      }
      tasks.sort((a, b) =>
        query.sortBy === 'created' ? b.createdAt - a.createdAt : b.updatedAt - a.updatedAt,
      );
      const total = tasks.length;
      const limit = query.limit ?? total;
      return { items: tasks.slice(0, limit), total, hasMore: total > limit };
    },
    listArchivedTasks: async ({ workspacePath }) =>
      (await taskDirectory.read()).filter(t => t.archived && t.workspacePath === workspacePath),
    getTaskMeta: async (params: { taskId: string; workspacePath?: string }) => {
      const tasks = await taskDirectory.read();
      return (
        tasks.find(
          task =>
            task.taskId === params.taskId &&
            (!params.workspacePath || task.workspacePath === params.workspacePath),
        ) ?? null
      );
    },
    getTaskSessionFilePath: async () => ({ path: '', exists: false }),
    getTaskNativeSessionLogFile: async () => ({ provider: null, path: null, exists: false }),
    getWorkspaceProviderConfigFile: async () => ({ path: null, exists: false }),
    onDynamicWorkspaceEvent:
      (scope: string | { workspacePath: string; workspaceIdentity?: string }) =>
      (listener: (event: Record<string, unknown>) => void) => {
        const workspace =
          typeof scope === 'string'
            ? { workspacePath: scope }
            : {
                workspacePath: scope.workspacePath,
                ...(scope.workspaceIdentity ? { workspaceIdentity: scope.workspaceIdentity } : {}),
              };
        const dispose = taskDirectory.subscribe(() =>
          listener({ type: 'workspace_task_list_changed', ...workspace }),
        );
        return { dispose };
      },
  });

  const extractPath = (input: unknown, fallback = ''): string => {
    if (typeof input === 'string') return input;
    if (input && typeof input === 'object') {
      const obj = input as Record<string, unknown>;
      if (typeof obj.path === 'string') return obj.path;
      if (typeof obj.rootPath === 'string') return obj.rootPath;
      if (typeof obj.workspacePath === 'string') return obj.workspacePath;
    }
    return fallback;
  };

  const version = (id: string) => runtime.workspaceFileVersion?.(id) ?? 0;
  const directoryReads = new Map<string, Promise<WorkspaceDirectoryListing>>();
  const listDirectory = (wsId: string, relative: string) => {
    const stamp = version(wsId);
    const key = JSON.stringify([wsId, relative, stamp]);
    const pending = directoryReads.get(key);
    if (pending) return pending;
    const request = retryWorkspaceRead(async () => {
      if (stamp !== version(wsId)) throw new Error('工作区内容已更新，请刷新目录');
      const transport = await runtime.getTransport(wsId);
      if (!transport) throw new Error('工作区尚未就绪');
      return transport.listFiles(wsId, relative).then(listing => {
        if (stamp !== version(wsId)) throw new Error('工作区内容已更新，请刷新目录');
        return listing;
      });
    }).finally(() => directoryReads.delete(key));
    directoryReads.set(key, request);
    return request;
  };

  const { readTreeDirectory, ...search } = workspaceSearch(listDirectory, version);
  const fileService = emptyService({
    ensureConversationWorkspace: async (params?: { workspacePath?: string }) => ({
      path: params?.workspacePath || primaryWorkspacePath,
      created: false,
      workspacePurpose: 'conversation' as const,
    }),
    createDefaultWorkspace: async () => ({ path: primaryWorkspacePath }),
    createScratchWorkspace: async () => ({ path: primaryWorkspacePath }),
    resolvePath: async (params: { path: string } | string) =>
      extractPath(params, primaryWorkspacePath),
    readdir: async (params: { path: string; includeHidden?: boolean } | string) => {
      const targetPath = extractPath(params);
      const wsId = workspaceIdFromPath(targetPath);
      if (!wsId) throw new Error('工作区路径无效');
      const rel = relativePathFromVirtual(targetPath, workspacePathForId(wsId));
      const includeHidden =
        typeof params === 'object' && params !== null ? Boolean(params.includeHidden) : false;
      const listing = await readTreeDirectory(wsId, rel);
      return listing.entries
        .filter(entry => includeHidden || !entry.name.startsWith('.'))
        .map(entry => ({
          name: entry.name,
          path: `${workspacePathForId(wsId)}/${entry.path}`,
          type: entry.kind === 'directory' ? ('directory' as const) : ('file' as const),
          isSymbolicLink: entry.kind === 'symlink',
        }));
    },
    ...workspaceFileReader(runtime, listDirectory),
    ...search,
    readWorkspaceFileSearchIgnore: async () => ({ content: '', source: 'template' as const }),
  });

  const gitStatusCache = new Map<
    string,
    {
      expiresAt: number;
      stamp: number;
      status: { stamp: number; branch: string; head: string; changes: Array<{ path: string; status: string }> } | null;
    }
  >();

  const gitScope = (path: string): [string, string?] => {
    const id = workspaceIdFromPath(path)!;
    const dir = relativePathFromVirtual(path, workspacePathForId(id));
    return dir ? [id, dir] : [id];
  };
  const fetchGitStatus = async (scope: string, stamp: number, force = false) => {
    const cached = gitStatusCache.get(scope);
    if (!force && cached?.stamp === stamp && Date.now() < cached.expiresAt) {
      return cached.status;
    }
    const transport = await runtime.getTransport(workspaceIdFromPath(scope)!);
    if (!transport) return null;
    try {
      const status = await transport.gitStatus(...gitScope(scope));
      const normalized = status === null ? null : {
        stamp,
        branch: status.branch || '',
        head: status.head || '',
        changes: status.changes,
      };
      if (version(workspaceIdFromPath(scope)!) !== stamp) return null;
      gitStatusCache.set(scope, { stamp, expiresAt: Date.now() + 30_000, status: normalized });
      return normalized;
    } catch {
      if (version(workspaceIdFromPath(scope)!) !== stamp) return null;
      gitStatusCache.set(scope, { stamp, expiresAt: Date.now() + 1500, status: null });
      return null;
    }
  };

  const gitReads = new Map<string, ReturnType<typeof fetchGitStatus>>();
  const readCachedGitStatus = (scope: string, force = false) => {
    const stamp = version(workspaceIdFromPath(scope)!);
    const key = JSON.stringify([scope, stamp]);
    const pending = gitReads.get(key);
    if (pending) return pending;
    const request = fetchGitStatus(scope, stamp, force).finally(() => gitReads.delete(key));
    gitReads.set(key, request);
    return request;
  };

  const diffs = new WeakMap<object, Promise<ReturnType<typeof indexWorkspaceDiff> | null>>();
  const readDiff = (scope: string, status: { stamp: number }) => {
    const cached = diffs.get(status);
    if (cached) return cached;
    const pending = runtime.getTransport(workspaceIdFromPath(scope)!).then(async transport => {
      if (!transport) throw new Error('工作区尚未就绪');
      const diff = await transport.diff(...gitScope(scope));
      if (version(workspaceIdFromPath(scope)!) !== status.stamp) return null;
      return indexWorkspaceDiff(diff);
    }).catch(error => {
      diffs.delete(status);
      throw error;
    });
    diffs.set(status, pending);
    return pending;
  };

  type GitStatus = Awaited<ReturnType<typeof fetchGitStatus>>;
  const repositorySummary = (wsPath: string, status: GitStatus) => {
    const fallback = {
      workspacePath: wsPath,
      repoRoot: wsPath,
      workspaceInRepoPath: '.',
      autoRefreshWatchPaths: [],
      branchName: null,
      trackingBranchName: null,
      headRefType: 'branch' as const,
      ahead: 0,
      behind: 0,
      isDirty: false,
      isGitAvailable: true,
      isRepository: false,
    };
    if (!status) return fallback;
    return {
      ...fallback,
      branchName: status.branch || null,
      headRefType: !status.branch && status.head ? 'detached' : 'branch',
      isDirty: status.changes.length > 0,
      isRepository: true,
    };
  };

  const readSnapshot = async (scope: string, force: boolean, path?: string) => {
    for (let attempt = 0; ; attempt++) {
      const stamp = version(workspaceIdFromPath(scope)!);
      const status = await readCachedGitStatus(scope, force && attempt === 0);
      try {
        const needsPatch = path === undefined ? status?.changes.length : status?.changes.some(
          change => change.path === path && (change.status === '??' || change.status.trim().length === 1),
        );
        const files = status && needsPatch ? await readDiff(scope, status) : null;
        if (version(workspaceIdFromPath(scope)!) === stamp) return { status, files };
      } catch (error) {
        if (attempt || !isTransientRelayError(error)) {
          throw new Error('读取 Git 差异失败，请刷新后重试');
        }
      }
      if (attempt) throw new Error('工作区内容已更新，请刷新变更');
    }
  };

  type GitSnapshot = Awaited<ReturnType<typeof readSnapshot>>;
  const refreshes = new Map<string, Promise<GitSnapshot>>();
  const snapshot = (scope: string, force = false, path?: string) => {
    const key = JSON.stringify([scope, version(workspaceIdFromPath(scope)!), force, path]);
    const pending = refreshes.get(key);
    if (pending) return pending;
    const request = readSnapshot(scope, force, path).finally(() => refreshes.delete(key));
    refreshes.set(key, request);
    return request;
  };

  const fileChanges = (wsPath: string, { status, files }: GitSnapshot, sourceId?: string): GitFileChange[] => {
    if (!status || !files) return [];
    return status.changes.flatMap((c): GitFileChange[] => {
      const [x = ' ', y = ' '] = c.status;
      const isUntracked = c.status === '??';
      const isConflicted = c.status === 'UU';
      const isStaged = x !== ' ' && !isUntracked && !isConflicted;
      const mixed = isStaged && y !== ' ';
      const stagedOnly = isStaged && !mixed;
      if (sourceId === 'staged' ? !isStaged : sourceId && stagedOnly) return [];
      const staged = sourceId ? sourceId === 'staged' : stagedOnly;
      const code = staged ? x : y;
      // Runtime returns one HEAD-to-worktree patch, never a per-stage patch.
      const file = mixed ? undefined : files.get(c.path);
      return [{
        path: `${wsPath}/${c.path}`,
        repoRelativePath: c.path,
        workspaceRelativePath: c.path,
        x, y,
        kind: isUntracked || code === 'A' ? 'added' : code === 'D' ? 'deleted' : code === 'R' ? 'renamed' : 'modified',
        section: isConflicted ? 'conflicted' : isUntracked ? 'untracked' : staged ? 'staged' : 'unstaged',
        added: file?.added ?? 0,
        removed: file?.removed ?? 0,
        isStaged: staged, isUntracked, isConflicted,
      }];
    });
  };

  const gitService = emptyService({
    getRepositorySummary: async (params?: { workspacePath?: string } | string) => {
      const wsPath = extractPath(params, primaryWorkspacePath);
      const wsId = workspaceIdFromPath(wsPath);
      return repositorySummary(wsPath, wsId ? await readCachedGitStatus(wsPath) : null);
    },
    getWorkspaceRepositoryInfo: async (params: { workspacePath: string }): Promise<GitWorkspaceRepositoryInfo> => {
      const id = workspaceIdFromPath(params.workspacePath);
      const status = id && await readCachedGitStatus(params.workspacePath);
      return {
        workspacePath: params.workspacePath,
        kind: status ? 'main-tree' : 'not-repository',
        isGitAvailable: true,
      };
    },
    getLocalBranches: async (params: { workspacePath: string }): Promise<GitLocalBranchListResult> => {
      const id = workspaceIdFromPath(params.workspacePath);
      const status = id ? await readCachedGitStatus(params.workspacePath) : null;
      return {
        headRefType: !status?.branch && status?.head ? 'detached' : 'branch',
        currentBranchName: status?.branch || null,
        branches: status?.branch ? [{
          name: status.branch, isCurrent: true, commitHash: status.head || null,
          upstreamName: null, commitTimestampMs: null,
        }] : [],
      };
    },
    getChanges: async (params: { workspacePath: string; sourceId?: string }): Promise<GitFileChange[]> => {
      const wsPath = extractPath(params, primaryWorkspacePath);
      const wsId = workspaceIdFromPath(wsPath);
      return wsId ? fileChanges(wsPath, await snapshot(wsPath), params.sourceId) : [];
    },
    getDiff: async (params: { workspacePath: string; path: string }): Promise<GitDiffResult> => {
      const wsId = workspaceIdFromPath(params.workspacePath);
      const path = relativePathFromVirtual(params.path, params.workspacePath);
      const file = wsId ? (await snapshot(params.workspacePath, false, path)).files?.get(path) : undefined;
      return {
        path: params.path,
        availability: file ? 'patch' : 'unavailable',
        patch: file?.patch ?? null,
        beforeContent: null,
        afterContent: null,
      };
    },
    getIdentity: async () => ({
      userName: displayName,
      userEmail: username,
      nameSource: 'praxis-identity',
      emailSource: 'praxis-identity',
    }),
    getIgnoredPaths: async () => [],
    getBranchComparison: async () => null,
    refresh: async (params?: { workspacePath?: string } | string) => {
      const wsPath = extractPath(params, primaryWorkspacePath);
      const wsId = workspaceIdFromPath(wsPath);
      const result = wsId ? await snapshot(wsPath, true) : { status: null, files: null };
      return {
        summary: repositorySummary(wsPath, result.status),
        identity: {
          userName: displayName,
          userEmail: username,
          nameSource: 'praxis-identity',
          emailSource: 'praxis-identity',
        },
        unstagedChanges: fileChanges(wsPath, result, 'unstaged'),
        stagedChanges: fileChanges(wsPath, result, 'staged'),
        branchComparison: null,
      };
    },
  });

  const known: Record<string, unknown> = {
    terminalService: emptyService({
      create: async () => {
        throw new Error('当前 Praxis Runtime 未开放交互式终端。');
      },
      listTerminalIdsUnderPath: async () => [],
    }),
    settingService: emptyService({
      get: async () => ({ ...settings }),
      update: async (patch: Record<string, unknown>) => {
        savePreferences(runtime, settings, patch);
        Object.assign(settings, patch);
        if (typeof patch.theme === 'string') {
          localStorage.setItem('zcode-theme', patch.theme);
        }
        if (typeof patch.locale === 'string') {
          localStorage.setItem('zcode-locale', patch.locale);
        }
        return { ...settings };
      },
      updateDataBaseDir: async () => {},
      getUserInstructions: async () => '',
      saveUserInstructions: async () => {},
    }),
    credentialService: emptyService({
      inspectStore: async () => ({ status: 'healthy' as const }),
      recoverStore: async () => ({ status: 'changed' as const }),
      load: async (key: string) => credentials.get(key) ?? null,
      save: async (key: string, value: string) => {
        credentials.set(key, value);
      },
      delete: async (key: string) => {
        credentials.delete(key);
      },
    }),
    broadcastService: emptyService({
      send: async () => {},
      onMessage: emptyDisposable,
    }),
    projectService,
    windowProjectDirectory: undefined,
    windowControllerService: undefined,
    sourceServerManagementService: undefined,
    remoteProjectService: emptyService({
      readDirectory: async () => ({ hosts: [], entries: [] }),
    }),
    systemService: emptyService({
      info: async () => ({
        homedir: '/praxis/workspaces',
        platform: navigator.userAgent.includes('Mac') ? 'darwin' : 'linux',
      }),
      listIntegratedTerminalShells: async () => [],
    }),
    fileService,
    gitService,
    oauthService: emptyService({
      getAccountAvailability: async () => ({
        loginProvider: 'zai',
        userId,
        sessionRevision: runtime.session.tenantId,
        families: [],
      }),
      getWebsiteSession: async () => null,
      getProviders: async () => [],
      getActiveProvider: async () => 'zai',
      restoreCachedSessionState: async () => ({
        status: 'authenticated',
        userInfo: { id: userId, username, displayName },
      }),
      restoreCachedSession: async () => ({ id: userId, username, displayName }),
      refreshAccountProfile: async () => ({
        loginProvider: 'zai',
        userId,
        sessionRevision: runtime.session.tenantId,
        families: [],
      }),
      refreshToken: async () => {},
      logout: async () => {
        await consoleLogout(runtime.controlUrl, runtime.session).catch(() => undefined);
        onSignedOut();
      },
      logoutAll: async () => {
        await consoleLogout(runtime.controlUrl, runtime.session).catch(() => undefined);
        onSignedOut();
      },
      cancelPending: async () => {},
    }),
    modelSelectionService: emptyService({
      getView: async input => modelSelectionView(runtime, input),
      onDidChange: listener => runtime.onModelsChanged(() => listener(modelSelectionView(runtime))),
    }),
    providerSettingsService: emptyService({
      getView: async () => providerSettingsView,
      refresh: async () => providerSettingsView,
      testModelConnectivity: async () => ({ success: false, error: '请在工作区内发送消息验证模型连接' }),
    }),
    zcodeAgentService: agentService,
    zcodeSessionService: emptyService({
      initializeWorkspace: async (params?: { workspacePath?: string }) => ({
        available: true,
        workspaceKey: params?.workspacePath || primaryWorkspacePath,
        protocolName: 'Praxis ACP',
        protocolVersion: 1,
        transportKind: 'relay',
      }),
      listSessions: async () => [],
      readWorkspacePresentation: async (params: {
        workspacePath: string;
        workspaceIdentity?: string;
      }) => ({
        workspace: {
          workspacePath: params.workspacePath,
          workspaceKey: params.workspaceIdentity ?? params.workspacePath,
          ...(params.workspaceIdentity ? { workspaceIdentity: params.workspaceIdentity } : {}),
        },
        mode: 'build',
        slashCommands: [],
      }),
    }),
    zcodeTaskService,
    taskGroupService: emptyService({
      read: async () => ({ groups: [], members: [], order: [] }),
      admit: async () => {},
    }),
    fileWatcherService: emptyService({
      watch: async () => ({ id: 'praxis-noop-watcher' }),
      unwatch: async () => {},
    }),
    settingsSyncService: emptyService({
      getFirstRunPromptState: async () => ({ handled: true }),
      markFirstRunPromptHandled: async () => {},
      detect: async () => ({ agents: [] }),
      importSelected: async () => ({
        successCount: 0,
        skippedCount: 0,
        failedCount: 0,
        taskResults: [],
      }),
    }),
    highspeedCardService: emptyService({
      prepareTurn: async () => ({ kind: 'fallback', reason: 'unavailable', nextDrawAt: null }),
      getSnapshot: async () => ({ card: null, nextDrawAt: null, drawing: false }),
      invalidateCard: async () => false,
      getCurrentOwnerKey: async () => null,
      healthy: async () => null,
    }),
    offPeakTaskService: emptyService({ list: async () => [], get: async () => null }),
    skillsService: emptyService({ list: async () => ({ skills: [], diagnostics: [] }) }),
    subagentsService: emptyService({
      list: async () => ({ agents: [], userAgents: [], pluginAgents: [], capability: { userScopeAvailable: false } }),
    }),
    commandsService: emptyService({
      list: async () => ({ commands: [], userCommands: [], pluginCommands: [] }),
    }),
    hooksService: emptyService({ loadHooks: async () => ({ hooks: [], hooksEnabled: false }) }),
    memoryService: emptyService({
      loadMemory: async () => ({ memory: null }),
      listProjectMemories: async () => [],
    }),
    outputStyleService: emptyService({
      listStyles: async () => ({ styles: [] }),
      getUserStylesDirectory: async () => ({ path: '' }),
    }),
    clientConfigService: emptyService({
      getSnapshot: async () => ({ pluginStoreOrder: null, uiPluginRecommendations: [] }),
    }),
    clientScenesService: emptyService({ list: async () => ({ code: 0, msg: '', data: [] }) }),
    pluginsService: emptyService({ list: async () => [] }),
    pluginManagementService: emptyService({
      listPlugins: async () => ({ plugins: [], diagnostics: [] }),
      getPluginReferenceCatalog: async (params: { sessionId?: string }) => ({
        authority: params.sessionId ? 'session' : 'workspace',
        plugins: [],
      }),
      getPluginsOverview: async () => ({
        marketplaces: [],
        availablePlugins: [],
        installedPlugins: [],
        restorableBuiltins: [],
        diagnostics: [],
        capability: { supported: false, reason: '由企业控制台统一管理插件策略' },
      }),
    }),
    botsService: emptyService({ getBotStates: async () => [], syncAppRuntimePreferences: async () => {} }),
    marketingTouchService: emptyService({
      query: async ({ locale }: { locale: string }) => ({
        serverTime: Date.now(),
        language: locale,
        deliveries: [],
        rejectedCount: 0,
        scope: 'praxis-enterprise',
      }),
      report: async () => {},
    }),
    feedbackService: emptyService(),
    codingPlanSubscriptionService: emptyService({ getDynamicWorkflowClientConfig: async () => ({ enabled: false }) }),
  };

  return known as unknown as IServiceAccessor;
}
