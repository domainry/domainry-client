import type { UserMessageBody } from '../../../../enterprise-deck/packages/shared/src/types/message.js';
import type { LocalCodeRuntime } from '../zcode/localCodeRuntime.js';
import type { Checkpoint } from './changes.js';

type Entry = { name: string; isDirectory: boolean; mtime: number; size: number };
type Change = { relativePath: string; type: 'add' | 'addDir' | 'change' | 'unlink' | 'unlinkDir' };

export class WorkspaceFiles {
  private readonly directories = new Map<string, Map<string, Entry>>();
  // Deck dispatches multi-selection deletes concurrently. Code holds one
  // workspace mutation permit at a time, so submit them in selection order.
  private deletes = Promise.resolve();
  private watchers = 0;
  private timer?: number;
  private refreshing = false;
  private closed = false;
  private branchTimers = new Map<string, number>();
  private gitVersions = new Map<string, Map<string, string>>();
  private discardVersions?: Map<string, Map<string, string>>;
  private stashHashes = new Map<string, string[]>();
  constructor(
    private runtime: Pick<LocalCodeRuntime, 'authorizedDirectory' | 'files' | 'generateCommitMessage'> & {
      projectId?: number;
    },
    private notify: (data: { projectId: number; workingPath: string; changes: Change[] }) => void,
    private notifyGit?: (data: { projectId: number; workingPath: string }) => void,
    private notifyBranch?: (projectId: number, dir: string) => void,
  ) {}
  private relative(value: string) {
    if (typeof value !== 'string') throw Error('文件路径无效');
    const path = value.replaceAll('\\', '/');
    const root = this.runtime.authorizedDirectory.replaceAll('\\', '/');
    if (path === root || path === '.') return '';
    if (path.startsWith(root + '/')) return path.slice(root.length + 1);
    if (path.startsWith('/') || /^[A-Za-z]:/.test(path)) throw Error('文件不在当前工作区');
    return path;
  }
  private publish(changes: Change[]) {
    if (!this.closed && changes.length)
      this.notify({
        projectId: this.runtime.projectId ?? 1,
        workingPath: this.runtime.authorizedDirectory,
        changes,
      });
  }
  changed(checkpoint: Checkpoint) {
    this.publish(
      checkpoint.files.map((f) => ({
        relativePath: f.path,
        type: f.status === 'A' ? 'add' : f.status === 'D' ? 'unlink' : 'change',
      })),
    );
  }
  private async list(path: string, watch = false) {
    const items = (await this.runtime.files('listDirectory', path)) as Entry[];
    const old = this.directories.get(path);
    const entries = new Map(items.map((i) => [i.name, i]));
    this.directories.set(path, entries);
    if (this.directories.size > 32) this.directories.delete(this.directories.keys().next().value!);
    if (watch && old) {
      const changes: Change[] = [];
      for (const name of new Set([...old.keys(), ...entries.keys()])) {
        const a = old.get(name),
          b = entries.get(name);
        const relativePath = path ? path + '/' + name : name;
        if (!b) changes.push({ relativePath, type: a?.isDirectory ? 'unlinkDir' : 'unlink' });
        else if (!a) changes.push({ relativePath, type: b.isDirectory ? 'addDir' : 'add' });
        else if (!b.isDirectory && (b.mtime !== a.mtime || b.size !== a.size))
          changes.push({ relativePath, type: 'change' });
      }
      this.publish(changes);
    }
    return items;
  }
  private async refresh() {
    if (this.refreshing || this.closed || !this.watchers || document.hidden) return;
    this.refreshing = true;
    try {
      for (const path of [...this.directories.keys()]) {
        if (this.closed || !this.watchers) break;
        try {
          await this.list(path, true);
        } catch {
          if (path) this.directories.delete(path);
        }
      }
    } finally {
      this.refreshing = false;
    }
  }
  private watchBranch(path: string, dir: string) {
    if (this.branchTimers.has(path)) return;
    let previous: string | undefined;
    let pending = false;
    const check = async () => {
      if (pending || document.hidden || this.closed) return;
      pending = true;
      try {
        const next = JSON.stringify(
          await this.runtime.files('git:listBranches', path, { content: 'remote' }),
        );
        if (this.branchTimers.get(path) !== timer) return;
        if (previous !== undefined && next !== previous)
          this.notifyBranch?.(this.runtime.projectId ?? 1, dir);
        previous = next;
      } catch {
        // Retry on the next tick if Git is temporarily unavailable.
      } finally {
        pending = false;
      }
    };
    const timer = window.setInterval(check, 5000);
    this.branchTimers.set(path, timer);
    void check();
  }
  async confirmDiscard(confirm: () => boolean | Promise<boolean>) {
    // Status may refresh while the confirmation is open. Retain the versions
    // from before the dialog, not the ones displayed after the user answers.
    const versions = new Map(this.gitVersions);
    this.discardVersions = undefined;
    const accepted = await confirm();
    if (accepted && !this.closed) this.discardVersions = versions;
    return accepted;
  }
  close() {
    this.gitVersions.clear();
    this.discardVersions = undefined;
    for (const timer of this.branchTimers.values()) window.clearInterval(timer);
    this.branchTimers.clear();
    this.stashHashes.clear();
    this.closed = true;
    window.clearInterval(this.timer);
    this.directories.clear();
  }
  async git(action: string, [projectId, dir, value, option, originalPath]: any[]): Promise<unknown> {
    if (this.closed || projectId !== (this.runtime.projectId ?? 1)) throw Error('项目未授权');
    const path = this.relative(dir);
    const run = (options: Record<string, unknown> = {}) => this.runtime.files('git:' + action, path, options);
    const mutate = async (options: Record<string, unknown> = {}) => {
      const result = await run(options);
      if (!this.closed) this.notifyGit?.({ projectId, workingPath: this.runtime.authorizedDirectory });
      return result;
    };
    switch (action) {
      case 'listBranches':
        return run({ content: value?.includeRemote ? 'remote' : 'local' });
      case 'watchBranch':
        return this.watchBranch(path, dir);
      case 'stopWatchBranch':
        window.clearInterval(this.branchTimers.get(path));
        this.branchTimers.delete(path);
        return;
      case 'stashList': {
        const rows = (await run()) as { hash: string }[];
        this.stashHashes.set(
          path,
          rows.map((row) => row.hash),
        );
        return rows;
      }
      case 'stash':
      case 'stashStaged':
      case 'stashIncludeUntracked':
        return mutate({ content: value });
      case 'stashApply':
      case 'stashPop':
      case 'stashDrop':
      case 'stashDropAll': {
        const hashes = this.stashHashes.get(path);
        if (!hashes || (action !== 'stashDropAll' && (!Number.isInteger(value) || !hashes[value])))
          throw Error('请刷新储藏列表');
        return mutate({
          content: JSON.stringify(action === 'stashDropAll' ? hashes : [value, hashes[value]]),
        });
      }
      case 'getGitStatus': {
        type Change = { path: string; version?: string };
        const status = (await run()) as { unstaged: Change[]; untracked: Change[] } | null;
        const versions = new Map<string, string>();
        if (status) {
          for (const file of [...status.unstaged, ...status.untracked]) {
            if (file.version) versions.set(file.path, file.version);
          }
        }
        this.gitVersions.set(path, versions);
        return status;
      }
      case 'discardChanges': {
        const versions = this.discardVersions?.get(path);
        this.discardVersions = undefined;
        if (!versions || !Array.isArray(value) || !value.length || !value.every((p) => versions.has(p)))
          throw Error('文件已变化或无法安全还原，请刷新后重试');
        return mutate({ paths: value, content: JSON.stringify(value.map((p) => versions.get(p))) });
      }
      case 'getTree':
      case 'getCurrentBranchName':
      case 'getHeadCommit':
        return run();
      case 'ensureGitRepo':
      case 'undoLastCommit':
        return mutate();
      case 'generateSessionCommitMessage':
        return this.runtime.generateCommitMessage(path, value?.model);
      case 'commitChanges':
        return mutate({ content: value });
      case 'setGitConfig':
        return run({ content: JSON.stringify([value, option, originalPath ?? 'local']) });
      case 'show': {
        // Deck's virtual documents ask for :./path (index) and HEAD:./path separately.
        const ref = /^(HEAD)?:(?:\.\/)?(.+)$/.exec(value);
        if (!ref) throw Error('无法读取此 Git 版本');
        const diff = (await this.runtime.files('git:getFileDiff', path, {
          target: ref[2],
          content: 'staged',
        })) as { before: string; after: string; isBinary: boolean };
        if (diff.isBinary) throw Error('无法显示二进制文件');
        return ref[1] ? diff.before : diff.after;
      }
      case 'getFileDiff':
        return run({ target: value, content: option ? 'staged' : 'unstaged' });
      case 'stageFiles':
      case 'unstageFiles':
        return mutate({ paths: value });
      case 'getCommitFileList':
        return run({ content: value });
      case 'getCommitFileDiff':
        return run({ content: value, target: option, paths: originalPath ? [originalPath] : [] });
      case 'getCommitDiff':
      case 'getCommitFileDiffBatch': {
        const entries: { path: string; originalPath?: string }[] =
          action === 'getCommitDiff'
            ? ((await this.git('getCommitFileList', [projectId, dir, value])) as {
                path: string;
                originalPath?: string;
              }[])
            : option;
        const results: unknown[] = [];
        for (let i = 0; i < entries.length; i += 5) {
          results.push(
            ...(await Promise.all(
              entries
                .slice(i, i + 5)
                .map((file) =>
                  this.git('getCommitFileDiff', [projectId, dir, value, file.path, file.originalPath]),
                ),
            )),
          );
        }
        return results;
      }
      case 'getCommitHistory':
        return run({ content: JSON.stringify([value ?? 20, option ?? 0]) });
      case 'getGitCommands':
        return [];
      default:
        throw Error('本机暂不支持 Git 操作 ' + action);
    }
  }
  private projectRules?: string | null;

  private async readRules() {
    const type = await this.runtime.files('checkPathType', 'AGENTS.md');
    if (type === null) return null;
    if (type !== 'file') throw Error('项目规则必须是普通文件');
    const text = await this.runtime.files('readFile', 'AGENTS.md');
    if (typeof text !== 'string') throw Error('无法读取项目规则');
    return text;
  }

  async invoke(action: string, [projectId, value, extra, content]: any[]) {
    if (this.closed || projectId !== (this.runtime.projectId ?? 1)) throw Error('项目未授权');
    switch (action) {
      case 'readProjectVerdentFile':
      case 'writeProjectVerdentFile': {
        if (value !== this.runtime.authorizedDirectory) throw Error('项目目录不匹配');
        if (extra !== 'AGENTS.md') throw Error('项目规则文件无效');
        if (action === 'readProjectVerdentFile') {
          this.projectRules = undefined;
          this.projectRules = await this.readRules();
          return { success: true, data: this.projectRules };
        }
        const original = this.projectRules;
        if (typeof content !== 'string' || original === undefined || original !== await this.readRules())
          throw Error('项目规则已经变化，请重新打开项目设置');
        if (this.closed) throw Error('项目未授权');
        await this.runtime.files(original === null ? 'createFile' : 'writeFile', extra, { content });
        this.projectRules = content;
        this.publish([{ relativePath: extra, type: original === null ? 'add' : 'change' }]);
        return { success: true };
      }
      case 'startWatching':
        if (!this.watchers++) this.timer = window.setInterval(() => void this.refresh(), 3000);
        return;
      case 'stopWatching':
        if (this.watchers && !--this.watchers) window.clearInterval(this.timer);
        return;
      case 'grepSearch':
      case 'searchFiles': {
        const { projectPath, searchPath, ...search } = value;
        return this.runtime.files(action, this.relative(action === 'grepSearch' ? searchPath : projectPath), {
          search,
        });
      }
      case 'batchCheckPathType':
        return this.runtime.files(action, '', { paths: value.map((v: string) => this.relative(v)) });
      case 'listDirectory':
        if (this.relative(value) !== '') throw Error('工作区路径不匹配');
        return this.list(this.relative(extra));
    }
    const path = this.relative(value);
    switch (action) {
      case 'readFileBuffer': {
        const data = (await this.runtime.files(action, path)) as string;
        return Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer;
      }
      case 'getFileStat':
      case 'checkPathType':
      case 'readFile':
        return this.runtime.files(action, path);
      case 'deleteItem': {
        if (!path || path.split('/').some((part) => !part || part === '.' || part === '..'))
          throw Error('不能删除工作区根目录或非法路径');
        const pending = this.deletes.then(async () => {
          if (this.closed) throw Error('项目未授权');
          await this.runtime.files(action, path);
        });
        this.deletes = pending.catch(() => {});
        return pending;
      }
      case 'createDirectory':
        return this.runtime.files(action, path);
      case 'createFile':
      case 'writeFile':
        return this.runtime.files(action, path, { content: extra });
      case 'renameItem':
      case 'copyItem':
        return this.runtime.files(action, path, { target: this.relative(extra) });
      default:
        throw Error('本机暂不支持文件操作 ' + action);
    }
  }
}

export function taskPrompt(message: Pick<UserMessageBody, 'content'>, skills?: ReadonlyMap<string, string>) {
  return message.content
    .map((block) =>
      block.content
        .map((item) => {
          if (item.type === 'text') return item.text;
          if (item.type === 'mention' && item.subtype === 'subagent') {
            if (item.name === 'Reviewer' && (!item.agentType || item.agentType === 'reviewer'))
              return '请只读审查当前项目的代码变更，优先关注本次请求指定的范围。\n';
            if (!item.agentType || !/^[a-f0-9-]{36}$/.test(item.agentType)) throw Error('请重新选择本机子代理');
            return '[[deck-agent:' + item.agentType + ']]\n';
          }
          if (item.type === 'mention' && item.subtype === 'skill') {
            const prompt = skills?.get(item.skillId);
            if (!prompt) throw Error('技能不在当前 CLI 或项目中，请重新选择');
            return prompt + '\n';
          }
          if (item.type === 'command') {
            if (!item.content?.trim()) throw Error('找不到命令 /' + item.command + '，请重新选择');
            return item.content.trim() + '\n';
          }
          if (item.type === 'mention' && (!item.subtype || item.subtype === 'fs')) {
            const range = item.startLine
              ? ':' + item.startLine + (item.endLine ? '-' + item.endLine : '')
              : '';
            return ' @' + JSON.stringify(item.path) + range + ' ';
          }
          return '';
        })
        .join(''),
    )
    .join('\n')
    .trim();
}
