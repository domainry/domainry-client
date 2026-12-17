import { validProjectPath } from '@domainry/client-core';
import type { IProjectService, ProjectTask, ProjectTree } from '@zcode/services';
import type { WorkspaceDirectoryListing } from '@praxis/protocol';
import { type GooseAcpRuntime, workspaceIdFromPath, workspacePathForId } from './praxisAcpRuntime.js';

type Project = ProjectTree['projects'][number];

export function workspaceProjects(runtime: GooseAcpRuntime, tasks: () => Promise<ProjectTask[]>,
  list: (id: string, path: string) => Promise<WorkspaceDirectoryListing>) {
  const local = (host?: string) => {
    if (host && host !== 'local') throw new Error('请选择当前工作区的文件夹');
  };
  const rows = () => runtime.workspaceProjects().map(({ workspaceId, roots, ...project }) => ({
    ...project, workspaceId, nameOverridden: true, hostId: 'local',
    roots: roots.map((rootPath, position) => ({ rootPath, position, isPrimary: position === 0 })),
  }));
  const find = (id: string, deleted = false) => {
    const project = rows().find(row => row.id === id && (deleted || !row.deleted));
    if (!project) throw new Error('项目不存在或已移除');
    return project;
  };
  const current = () => {
    const id = workspaceIdFromPath(runtime.primaryWorkspacePath());
    if (!id || !runtime.getWorkspaces().some(ws => ws.workspaceId === id && ws.status === 'ready')) {
      throw new Error('工作区尚未就绪');
    }
    return id;
  };
  const relative = (id: string, path: string) => {
    const prefix = workspacePathForId(id) + '/';
    if (!path.startsWith(prefix) || !validProjectPath(path.slice(prefix.length))) {
      throw new Error('请选择工作区内的子目录');
    }
    return path.slice(prefix.length);
  };
  const directories = (project: Project, path = project.roots[0]!.rootPath) => ({
    workspacePath: path, projectId: project.id,
    additionalDirectories: project.roots.map(root => root.rootPath).filter(root => root !== path),
  });
  const methods: IProjectService = {
    async readDirectory(params) {
      local(params?.hostId);
      const id = current();
      const root = workspacePathForId(id);
      const path = params?.path || root;
      if (!params?.path) return { path, entries: [] };
      const listing = await list(id, path === root ? '' : relative(id, path));
      return { path, entries: listing.entries.filter(entry =>
        entry.kind === 'directory' && validProjectPath(entry.path) && (params?.includeHidden || !entry.name.startsWith('.')),
      ).map(entry => ({ name: entry.name, path: root + '/' + entry.path, type: 'directory' as const, isSymbolicLink: false })) };
    },
    async readProjects(params) {
      local(params?.hostId);
      await runtime.listSessions();
      return rows().filter(row => params?.includeDeleted || !row.deleted);
    },
    async readTree(params) {
      local(params?.hostId);
      const items = await tasks();
      return { projects: rows().filter(row => params?.includeDeleted || !row.deleted), tasks: items };
    },
    async saveProject(input) {
      local(input.hostId);
      if (input.restoreProjectId) return methods.restoreProject(input.restoreProjectId);
      const previous = input.id ? find(input.id) : undefined;
      const ws = previous?.workspaceId ?? current();
      const roots = [...new Set(input.roots ?? previous?.roots.map(r => r.rootPath) ?? [])];
      if (input.primaryRoot) {
        const index = roots.indexOf(input.primaryRoot);
        if (index < 0) throw new Error('主目录必须在项目内');
        roots.unshift(...roots.splice(index, 1));
      }
      const matches = rows().find(row => !row.deleted && row.id !== input.id && row.roots[0]?.rootPath === roots[0]);
      if (matches && input.reuseExistingRoot) return matches;
      if (matches) throw new Error('该主目录已属于其他项目');
      if (!roots.length && previous) throw new Error('请至少保留一个源文件夹');
      const name = input.name?.trim() || previous?.name || roots[0]?.split('/').pop();
      if (!name) throw new Error('请填写项目名称或选择已有文件夹');
      if (!roots.length) {
        if (name.startsWith('.') || /[\\/\x00-\x1f\x7f]/.test(name) || new TextEncoder().encode(name).length > 255) {
          throw new Error('请填写有效的文件夹名称，不能以点开头或包含路径分隔符');
        }
        const path = workspacePathForId(ws) + '/' + name;
        if (rows().some(row => !row.deleted && row.roots[0]?.rootPath === path)) {
          throw new Error('该主目录已属于其他项目');
        }
      }
      const id = await runtime.changeProject(ws, { action: 'save', id: input.id, name,
        pinned: input.pinned ?? previous?.pinned ?? false, roots: roots.map(path => relative(ws, path)) });
      if (!id) throw new Error('项目未保存');
      return find(id);
    },
    async deleteProject(id, host) {
      local(host);
      await runtime.changeProject(find(id, true).workspaceId, { action: 'delete', id });
    },
    async restoreProject(id, host) {
      local(host);
      await runtime.changeProject(find(id, true).workspaceId, { action: 'restore', id });
      return find(id);
    },
    async reorderProjects(ids, host) {
      local(host);
      const groups = new Map<string, string[]>();
      for (const id of ids) {
        const ws = find(id).workspaceId;
        const group = groups.get(ws) ?? [];
        group.push(id);
        groups.set(ws, group);
      }
      await Promise.all([...groups].map(([ws, ids]) => runtime.changeProject(ws, { action: 'reorder', ids })));
    },
    async moveTask(input) {
      local(input.hostId);
      const project = find(input.projectId);
      await runtime.moveProjectTask(project.workspaceId, input.task.taskId, project.id, !!input.addMissingRoot);
    },
    async prepareSession(params) {
      local(params?.hostId);
      return params?.projectId ? directories(find(params.projectId)) :
        { workspacePath: workspacePathForId(current()), projectId: null, additionalDirectories: [] };
    },
    async resolveSessionDirectories(task, host) {
      local(host);
      // Drafts have a project before they appear in the visible task list.
      const project = runtime.sessionProject(task.taskId, task.workspacePath);
      return project ? { workspacePath: task.workspacePath, projectId: project.id,
        additionalDirectories: project.roots.filter(path => path !== task.workspacePath) } :
        { workspacePath: task.workspacePath, projectId: null, additionalDirectories: [] };
    },
    async measureProjectData() { throw new Error('工作区数据由运行时管理'); },
    async deleteProjectData() { throw new Error('不能从客户端清除工作区数据'); },
  };
  return methods;
}
