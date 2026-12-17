import { decodeBase64, encodeBase64 } from '@domainry/client-core';
import type { WorkspaceDirectoryListing } from '@praxis/protocol';
import type { WorkspaceFileEntry } from '@zcode/shared';
import { packWorkspaceFileEntries } from '@zcode/shared/workspaceFileEntriesCodec';
import { type GooseAcpRuntime, relativePathFromVirtual, workspaceIdFromPath, workspacePathForId } from './praxisAcpRuntime.js';

type ListDirectory = (workspaceId: string, path: string) => Promise<WorkspaceDirectoryListing>;
const excluded = new Set(['.git', '.praxis', 'node_modules', '.venv', 'target', 'dist']);

async function indexFiles(root: string, list: ListDirectory, seed?: WorkspaceDirectoryListing) {
  const workspaceId = workspaceIdFromPath(root);
  if (!workspaceId) throw new Error('工作区路径无效');
  const base = workspacePathForId(workspaceId);
  const prefix = relativePathFromVirtual(root, base);
  let directories = [prefix];
  const entries: WorkspaceFileEntry[] = [];
  while (directories.length) {
    // Keep sibling reads busy without letting completion order change search ranking.
    const paths = directories;
    directories = [];
    const pages: WorkspaceDirectoryListing[] = [];
    let next = 0;
    const worker = async () => {
      while (next < paths.length) {
        const index = next++;
        const path = paths[index]!;
        const page = path === prefix && seed ? seed : await list(workspaceId, path);
        if (page.path !== path) throw new Error('文件列表与目标目录不匹配');
        pages[index] = page;
      }
    };
    try {
      await Promise.all(Array.from({ length: Math.min(4, paths.length) }, worker));
    } finally {
      next = paths.length;
    }
    for (const page of pages) {
      for (const entry of page.entries) {
        if (entry.kind === 'symlink' || (entry.kind === 'directory' && excluded.has(entry.name))) continue;
        const expected = page.path ? page.path + '/' + entry.name : entry.name;
        if (entry.path !== expected || !entry.name || entry.name.includes('/') ||
            entry.name === '..' || entry.name === '.') throw new Error('工作区文件路径无效');
        const relativePath = prefix ? entry.path.slice(prefix.length + 1) : entry.path;
        entries.push({ path: base + '/' + entry.path, name: entry.name, relativePath, type: entry.kind });
        if (entry.kind === 'directory') directories.push(entry.path);
      }
    }
  }
  let packed: string | undefined;
  return {
    entries,
    searchPaths: entries.map(entry => entry.relativePath.toLowerCase()),
    get packed() { return packed ??= packWorkspaceFileEntries(entries); },
  };
}

export function workspaceSearch(list: ListDirectory, version: (id: string) => number = () => 0) {
  let recent: { root: string; version: number; until: number; listing: WorkspaceDirectoryListing } | undefined;
  const versions = new Map<string, number>();
  const cache = new Map<string, { until: number; value: ReturnType<typeof indexFiles> }>();
  const refreshes = new Map<string, ReturnType<typeof indexFiles>>();
  const read = (root: string, refresh = false) => {
    const id = workspaceIdFromPath(root);
    if (!id) throw new Error('工作区路径无效');
    const current = version(id);
    if (versions.get(root) !== current) {
      cache.delete(root);
      refreshes.delete(root);
      versions.set(root, current);
    }
    const scanFiles = async () => {
      const seed = !refresh && recent?.root === root && recent.version === current && recent.until > Date.now()
        ? recent.listing : undefined;
      const index = await indexFiles(root, list, seed);
      if (version(id) !== current) throw new Error('工作区内容已更新，请重新搜索');
      return index;
    };
    const hit = cache.get(root);
    if (hit && (hit.until === Infinity || (!refresh && hit.until > Date.now()))) return hit.value;
    const pending = refreshes.get(root);
    if (pending) return pending;
    if (refresh && hit) {
      // Multiple misses while typing share a rescan. Cached hits stay available.
      const scan = new Promise<void>(resolve => setTimeout(resolve, 180))
        .then(scanFiles)
        .then(index => {
          cache.set(root, { until: Date.now() + 30_000, value: Promise.resolve(index) });
          return index;
        })
        .finally(() => { if (refreshes.get(root) === scan) refreshes.delete(root); });
      refreshes.set(root, scan);
      return scan;
    }
    const item = { until: Infinity, value: scanFiles() };
    cache.set(root, item);
    item.value.then(() => { item.until = Date.now() + 30_000; }, () => { if (cache.get(root) === item) cache.delete(root); });
    return item.value;
  };
  return {
    async readTreeDirectory(id: string, path: string) {
      const stamp = version(id);
      const listing = await list(id, path);
      const root = path ? workspacePathForId(id) + '/' + path : workspacePathForId(id);
      if (stamp === version(id)) recent = { root, version: stamp, listing, until: Date.now() + 3000 };
      return listing;
    },
    async searchWorkspaceFiles(params: { rootPath: string; query: string; limit?: number; refresh?: boolean }) {
      const { entries, searchPaths } = await read(params.rootPath, params.refresh);
      const query = params.query.trim().toLowerCase();
      const result: WorkspaceFileEntry[] = [];
      for (const [i, entry] of entries.entries()) {
        if (result.length >= (params.limit ?? 100)) break;
        if (searchPaths[i]!.includes(query)) result.push(entry);
      }
      return result;
    },
    async listWorkspaceFilesLength({ rootPath }: { rootPath: string }) {
      return (await read(rootPath)).packed.length;
    },
    async listWorkspaceFilesRange(params: { rootPath: string; offset: number; length: number }) {
      const id = workspaceIdFromPath(params.rootPath);
      if (!id || (cache.has(params.rootPath) && versions.get(params.rootPath) !== version(id))) {
        throw new Error('工作区内容已更新，请重新加载文件列表');
      }
      const { packed } = await (cache.get(params.rootPath)?.value ?? read(params.rootPath));
      return packed.slice(params.offset, params.offset + params.length);
    },
  };
}

type FileRequest = { path: string; offset?: number; length?: number; maxBytes?: number };
const mimeTypes: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif', ico: 'image/x-icon',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mp3: 'audio/mpeg',
  wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4',
};

export function workspaceFileReader(runtime: GooseAcpRuntime, list: ListDirectory) {
  const stat = async ({ path }: { path: string }) => {
    const id = workspaceIdFromPath(path);
    if (!id) throw new Error('工作区路径无效');
    const relative = relativePathFromVirtual(path, workspacePathForId(id));
    if (!relative) {
      if (!runtime.getWorkspaces().some(w => w.workspaceId === id)) throw new Error('工作区不存在');
      return { path, type: 'directory' };
    }
    const parent = relative.slice(0, Math.max(0, relative.lastIndexOf('/')));
    const entry = (await list(id, parent)).entries.find(e => e.path === relative);
    if (!entry) throw new Error('文件不存在');
    return { path, type: entry.kind, size: entry.sizeBytes, mtimeMs: entry.modifiedAt ?? undefined };
  };
  const fetchFile = async (path: string) => {
    const id = workspaceIdFromPath(path);
    if (!id) throw new Error('工作区路径无效');
    const transport = await runtime.getTransport(id);
    if (!transport) throw new Error('工作区尚未就绪');
    const file = await transport.readFile(id, relativePathFromVirtual(path, workspacePathForId(id)));
    let decoded: Uint8Array | undefined;
    return {
      file,
      get bytes() {
        return decoded ??= file.encoding === 'utf8'
          ? new TextEncoder().encode(file.content)
          : decodeBase64(file.content);
      },
    };
  };
  const pending = new Map<string, ReturnType<typeof fetchFile>>();
  const read = (path: string) => {
    const id = workspaceIdFromPath(path);
    const version = id && runtime.workspaceFileVersion?.(id);
    const key = JSON.stringify([path, version]);
    const existing = pending.get(key);
    if (existing) return existing;
    const flight = fetchFile(path).then(result => {
      if (id && version !== runtime.workspaceFileVersion?.(id)) throw new Error('工作区内容已更新，请重新打开文件');
      return result;
    }).finally(() => pending.delete(key));
    pending.set(key, flight);
    return flight;
  };
  const preview = async ({ path, maxBytes }: FileRequest) => {
    const result = await read(path);
    const { file } = result;
    if (file.truncated || (maxBytes !== undefined && file.sizeBytes > maxBytes)) {
      throw new Error('文件超过当前工作区的预览大小限制');
    }
    return { path, totalBytes: file.sizeBytes, dataBase64: file.encoding === 'base64' ? file.content : encodeBase64(result.bytes) };
  };
  return {
    stat,
    async checkFilesExist({ paths }: { paths: string[] }) {
      return Promise.all(paths.map(async path => {
        try {
          await stat({ path });
          return { path, exists: true };
        } catch (error) {
          if (error instanceof Error && /文件不存在|工作区不存在|路径无效|\(404\)/.test(error.message)) return { path, exists: false };
          throw error;
        }
      }));
    },
    async readTextFile(request: FileRequest | string) {
      const { path, offset = 0, length } = typeof request === 'string' ? { path: request } : request;
      const { file, bytes } = await read(path);
      if (file.truncated && offset >= bytes.length) throw new Error('超出 Runtime 的文件读取范围');
      const chunk = bytes.subarray(offset, length === undefined ? bytes.length : offset + length);
      const isBinary = file.encoding === 'base64' || bytes.includes(0);
      return {
        path, offset, bytesRead: chunk.length, totalBytes: file.sizeBytes,
        content: isBinary ? '' : new TextDecoder().decode(chunk),
        truncated: offset + chunk.length < file.sizeBytes, isBinary,
      };
    },
    async readFileRange({ path, offset = 0, length }: FileRequest) {
      const { file, bytes } = await read(path);
      if (file.truncated && offset + (length ?? file.sizeBytes) > bytes.length) throw new Error('超出 Runtime 的文件读取范围');
      return bytes.slice(offset, length === undefined ? bytes.length : offset + length);
    },
    readBinaryPreview: preview,
    async readMediaPreview(request: FileRequest) {
      const ext = request.path.split('.').at(-1)?.toLowerCase() ?? '';
      return { ...await preview(request), mediaType: mimeTypes[ext] ?? 'application/octet-stream' };
    },
  };
}
