import type { LocalCodeRuntime } from '../zcode/localCodeRuntime.js';

const extensions = ['.ts', '.tsx', '.js', '.jsx', '.mts', '.cts', '.mjs', '.cjs'];
const supported = (path: string) => extensions.some((ext) => path.endsWith(ext));
const queries = new Set([
  'getHover',
  'getDefinition',
  'getReferences',
  'getCompletion',
  'getDocumentSymbols',
  'getDiagnostics',
]);
const limit = 1024 * 1024;

function valid(path: string) {
  return (
    !!path &&
    !/[\\:\0]/.test(path) &&
    path
      .split('/')
      .every(
        (segment) =>
          !!segment &&
          segment !== '.' &&
          segment !== '..' &&
          segment !== '.git' &&
          segment !== 'node_modules',
      )
  );
}

function resolveImport(from: string, name: string) {
  const parts = from.split('/').slice(0, -1);
  if (!/^\.{1,2}\//.test(name)) return;
  for (const segment of name.split('/')) {
    if (segment === '.') continue;
    if (segment === '..') {
      if (!parts.pop()) return;
    } else parts.push(segment);
  }
  const path = parts.join('/');
  return valid(path) ? path : undefined;
}

type Pending = {
  resolve: (result: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};
function fileUri(full: string) {
  const uri =
    'file://' +
    full
      .split('/')
      .map((segment) => encodeURIComponent(segment))
      .join('/');
  return /^[a-z]:\//i.test(full) ? uri.replace('file://', 'file:///') : uri;
}

class LanguageProject {
  private timer?: ReturnType<typeof setTimeout>;
  private revision = 0;
  readonly docs = new Map<string, string>();
  private synced = new Map<string, string>();
  private worker?: Worker;
  private serial = 0;
  private pending = new Map<number, Pending>();
  private queue = Promise.resolve();
  private epoch = 0;
  constructor(
    readonly root: string,
    private read: (action: string, path: string) => Promise<unknown>,
    private log: (msg: string) => void,
    private publish?: (uri: string, diagnostics: unknown[]) => void,
  ) {}
  scheduleDiagnostics() {
    if (!this.publish) return;
    const revision = ++this.revision;
    clearTimeout(this.timer);
    if (!this.docs.size) return;
    this.timer = setTimeout(async () => {
      for (const path of this.docs.keys()) {
        if (revision !== this.revision) return;
        const result = await this.invoke('getDiagnostics', path, undefined, undefined, true).catch(
          () => null,
        );
        if (revision === this.revision && Array.isArray(result))
          this.publish?.(fileUri(this.root + '/' + path), result);
      }
    }, 320);
  }
  stop() {
    ++this.revision;
    clearTimeout(this.timer);
    for (const path of this.docs.keys()) this.publish?.(fileUri(this.root + '/' + path), []);
    this.worker?.terminate();
    this.worker = undefined;
    this.synced.clear();
    this.epoch++;
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(Error('本机语言服务已停止'));
    }
    this.pending.clear();
  }
  invalidate(changes: { relativePath: string; type: string }[]) {
    if (
      changes.some(
        ({ relativePath: path, type }) =>
          !this.docs.has(path) &&
          (this.synced.has(path) || (type === 'add' && supported(path)) || type === 'unlinkDir'),
      )
    ) {
      this.stop();
      return true;
    }
    return false;
  }
  private rpc(action: string, path: string, data: Record<string, unknown> = {}) {
    if (!this.worker) {
      const worker = new Worker(new URL('./deck-language.js', document.baseURI));
      this.worker = worker;
      worker.onmessage = ({ data }) => {
        const pending = this.pending.get(data.id);
        if (!pending) return;
        clearTimeout(pending.timer);
        this.pending.delete(data.id);
        if (data.error) pending.reject(Error(data.error));
        else pending.resolve(data.result);
      };
      worker.onerror = () => {
        if (this.worker === worker) {
          this.log('语言服务启动失败');
          this.stop();
        }
      };
      this.log('启动 TypeScript / JavaScript 语言服务');
    }
    return new Promise<unknown>((resolve, reject) => {
      const id = ++this.serial;
      const timer = setTimeout(() => {
        this.log('语言服务响应超时');
        this.stop();
      }, 15000);
      this.pending.set(id, { resolve, reject, timer });
      this.worker!.postMessage({ id, action, path, ...data });
    });
  }
  private async dependency(base: string, epoch: number, directories: Map<string, Set<string>>) {
    const stem = base.replace(/\.[cm]?jsx?$/, '');
    const candidates = [
      ...extensions.map((ext) => stem + ext),
      stem + '.d.ts',
      base,
      ...extensions.map((ext) => base + '/index' + ext),
    ];
    for (const path of candidates) if (this.docs.has(path) || this.synced.has(path)) return;
    for (const dir of new Set([base.split('/').slice(0, -1).join('/'), base])) {
      if (this.epoch !== epoch) return;
      let names = directories.get(dir);
      if (!names) {
        const entries = await this.read('listDirectory', dir).catch(() => null);
        names = new Set<string>();
        if (Array.isArray(entries)) {
          for (const item of entries) {
            if (!item.isDirectory && item.size <= limit) names.add((dir ? dir + '/' : '') + item.name);
          }
        }
        directories.set(dir, names);
      }
      const path = candidates.find((name) => supported(name) && names.has(name));
      if (path && this.epoch === epoch) {
        const content = await this.read('readFile', path).catch(() => null);
        if (typeof content === 'string' && content.length <= limit && !this.docs.has(path))
          return { path, content };
      }
    }
  }
  private async sync(epoch: number) {
    const work = Array.from(this.docs, ([path, content]) => ({ path, content }));
    const visited = new Set<string>();
    const directories = new Map<string, Set<string>>();
    let remaining = 32;
    for (const { path, content } of work) {
      if (epoch !== this.epoch) return;
      if (this.synced.get(path) === content) continue;
      const imports = (await this.rpc('sync', path, { content })) as string[];
      if (epoch !== this.epoch) return;
      this.synced.set(path, content);
      for (const name of imports) {
        if (remaining <= 0 || this.synced.size >= 96 || epoch !== this.epoch) break;
        const base = resolveImport(path, name);
        if (!base || visited.has(base)) continue;
        visited.add(base);
        remaining--;
        const result = await this.dependency(base, epoch, directories);
        if (result) work.push(result);
      }
    }
  }
  async invoke(action: string, raw: string, value: unknown, column: unknown, enabled: boolean) {
    const full = raw.replaceAll('\\', '/');
    const path = full.startsWith(this.root + '/') ? full.slice(this.root.length + 1) : full;
    if (!valid(path) || !supported(path)) return null;
    if (action === 'documentClosed') {
      if (this.docs.has(path)) {
        this.stop();
        this.docs.delete(path);
        if (enabled) this.scheduleDiagnostics();
      }
      return;
    }
    if (action === 'documentOpened' || action === 'documentChanged') {
      if (typeof value === 'string' && value.length <= limit) this.docs.set(path, value);
      else {
        this.stop();
        this.docs.delete(path);
      }
      if (enabled) this.scheduleDiagnostics();
      return;
    }
    if (!enabled || !queries.has(action) || !this.docs.has(path)) return null;
    const epoch = this.epoch;
    const original = this.docs.get(path);
    const task = this.queue.then(async () => {
      if (epoch !== this.epoch || this.docs.get(path) !== original) return null;
      await this.sync(epoch);
      if (epoch !== this.epoch || this.docs.get(path) !== original) return null;
      const result = await this.rpc(action, path, { line: value, column });
      if (epoch !== this.epoch || this.docs.get(path) !== original) return null;
      if ((action === 'getDefinition' || action === 'getReferences') && Array.isArray(result)) {
        return result
          .filter((item) => this.synced.has(item.relativePath))
          .map((item) => {
            return { ...item, uri: fileUri(this.root + '/' + item.relativePath) };
          });
      }
      return result;
    });
    this.queue = task.then(
      () => {},
      () => this.log('语言服务查询失败'),
    );
    return task;
  }
}

export class LocalLanguage {
  private projects = new Map<number, LanguageProject>();
  private logs: string[] = [];
  private key: string;
  private enabled: boolean;
  constructor(
    private runtime: Pick<LocalCodeRuntime, 'deckProjects' | 'forProject'>,
    scope: string,
    private storage: Pick<Storage, 'getItem' | 'setItem'>,
    private publish?: (data: { projectId: number; uri: string; diagnostics: unknown[] }) => void,
  ) {
    this.key = 'deck.lsp.typescript.' + scope;
    this.enabled = storage.getItem(this.key) !== 'off';
    this.log(this.enabled ? '已启用 TypeScript / JavaScript，按需启动' : '已关闭 TypeScript / JavaScript');
  }
  private log = (msg: string) => {
    this.logs.push(new Date().toISOString() + ' ' + msg);
    if (this.logs.length > 100) this.logs.shift();
  };
  changed(id: number, changes: { relativePath: string; type: string }[]) {
    const service = this.projects.get(id);
    if (this.enabled && service?.invalidate(changes)) service.scheduleDiagnostics();
  }
  closeProject(id: number) {
    this.projects.get(id)?.stop();
    this.projects.delete(id);
  }
  close() {
    for (const id of this.projects.keys()) this.closeProject(id);
  }
  async invoke(action: string, args: unknown[]) {
    const [id, path, value, column] = args;
    if (action === 'getGlobalLspInfo')
      return {
        embedded: true,
        configPath: '本机账号偏好',
        logPath: '当前会话',
        lspServerPath: 'Verdent 内置 Worker',
        languages: [
          {
            language: 'typescript',
            languageName: 'TypeScript / JavaScript',
            fileExtensions: extensions,
            command: 'TypeScript Language Service',
            installed: true,
            autoInstall: this.enabled,
          },
        ],
      };
    if (action === 'readRecentLogs') return this.logs.slice(-Math.min(100, Number(id) || 100)).join('\n');
    if (action === 'setLanguageAutoInstall') {
      if (id !== 'typescript' || typeof path !== 'boolean') return { success: false, error: '未知语言服务' };
      this.storage.setItem(this.key, path ? 'on' : 'off');
      this.enabled = path;
      for (const project of this.projects.values()) path ? project.scheduleDiagnostics() : project.stop();
      this.log(path ? '已启用 TypeScript / JavaScript' : '已关闭 TypeScript / JavaScript');
      return { success: true };
    }
    const project = this.runtime.deckProjects.find((p) => p.id === id);
    if (!project || typeof path !== 'string') return null;
    const root = project.path.replaceAll('\\', '/').replace(/\/$/, '');
    let service = this.projects.get(project.id);
    if (!service && action !== 'documentOpened' && action !== 'documentChanged') return null;
    if (!service || service.root !== root) {
      service?.stop();
      service = new LanguageProject(
        root,
        this.runtime.forProject(project).files,
        this.log,
        this.publish
          ? (uri, diagnostics) => this.publish?.({ projectId: project.id, uri, diagnostics })
          : undefined,
      );
      this.projects.set(project.id, service);
    }
    return service.invoke(action, path, value, column, this.enabled);
  }
}
