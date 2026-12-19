/**
 * File service implementation
 * Central service for all file operations, delegates to registered providers
 */

import { BaseService, Injectable } from '@verdent/service-store-sdk';
import debug from 'debug';
import { FILE_SERVICE } from '../../constants/fileExplorerTokens';
import { DisposableStore, Emitter } from '../common/events';
import type {
  IDisposable,
  IFileChangesEvent,
  IFileDeleteOptions,
  IFileOperationEvent,
  IFileOverwriteOptions,
  IFileService,
  IFileStat,
  IFileSystemProvider,
  IFileWriteOptions,
  IStat,
} from '../common/files';
import {
  FileChangesEvent,
  FileOperation,
  FileType,
  hasFileFolderCopyCapability,
  toFileStat,
} from '../common/files';
import type { URI } from '../common/uri';

const log = debug('verdent:FileService');

@Injectable({ identifier: FILE_SERVICE })
export class FileService extends BaseService implements IFileService {
  private static _instanceCounter = 0;

  // 用于调试的实例 ID
  public readonly __instanceId: string;

  private providers = new Map<string, IFileSystemProvider>();
  private providerDisposables = new Map<string, DisposableStore>();

  private readonly _onDidFilesChange = new Emitter<IFileChangesEvent>();
  private readonly _onDidRunOperation = new Emitter<IFileOperationEvent>();

  readonly onDidFilesChange = this._onDidFilesChange.event;
  readonly onDidRunOperation = this._onDidRunOperation.event;

  constructor() {
    super();
    this.__instanceId = `FileService-${++FileService._instanceCounter}`;
  }

  registerProvider(scheme: string, provider: IFileSystemProvider): IDisposable {
    if (this.providers.has(scheme)) {
      throw new Error(`File system provider for scheme '${scheme}' already registered`);
    }

    this.providers.set(scheme, provider);

    // Listen to provider's file change events
    const disposables = new DisposableStore();
    disposables.add(
      provider.onDidChangeFile(changes => {
        this._onDidFilesChange.fire(new FileChangesEvent(changes));
      }),
    );

    this.providerDisposables.set(scheme, disposables);

    return {
      dispose: () => {
        this.providers.delete(scheme);
        const disposables = this.providerDisposables.get(scheme);
        if (disposables) {
          disposables.dispose();
          this.providerDisposables.delete(scheme);
        }
      },
    };
  }

  hasProvider(resource: URI): boolean {
    return this.providers.has(resource.scheme);
  }

  private getProvider(resource: URI): IFileSystemProvider {
    const provider = this.providers.get(resource.scheme);
    if (!provider) {
      throw new Error(`No file system provider for scheme '${resource.scheme}'`);
    }
    return provider;
  }

  async stat(resource: URI): Promise<IStat> {
    const provider = this.getProvider(resource);
    return provider.stat(resource);
  }

  async batchStat(resources: URI[]): Promise<Map<URI, IStat>> {
    if (resources.length === 0) {
      return new Map();
    }

    // 按 scheme 分组
    const groupedByScheme = new Map<string, URI[]>();
    for (const resource of resources) {
      const scheme = resource.scheme;
      if (!groupedByScheme.has(scheme)) {
        groupedByScheme.set(scheme, []);
      }
      groupedByScheme.get(scheme)!.push(resource);
    }

    const results = new Map<URI, IStat>();

    // 对每个 scheme 的资源进行批量处理
    for (const [scheme, uris] of groupedByScheme) {
      const provider = this.getProvider(uris[0]);
      const batchResults = await provider.batchStat(uris);

      // batchResults 是 Map<string, IStat>,需要转换为 Map<URI, IStat>
      // 建立路径到 URI 的映射,避免 O(n²) 查找
      const pathToUri = new Map<string, URI>();
      for (const uri of uris) {
        const providerPath = provider.toPath ? provider.toPath(uri) : uri.path;
        pathToUri.set(providerPath, uri);
      }

      for (const [pathStr, stat] of batchResults.entries()) {
        const matchedUri = pathToUri.get(pathStr);
        if (matchedUri) {
          results.set(matchedUri, stat);
        }
      }
    }

    return results;
  }

  async exists(resource: URI): Promise<boolean> {
    try {
      const stat = await this.stat(resource);
      return stat.type !== FileType.Unknown;
    } catch {
      return false;
    }
  }

  async readdir(resource: URI): Promise<[string, FileType][]> {
    const provider = this.getProvider(resource);
    return provider.readdir(resource);
  }

  async resolve(resource: URI, options?: { resolveChildren?: boolean }): Promise<IFileStat> {
    const provider = this.getProvider(resource);
    const stat = await provider.stat(resource);

    let children: IFileStat[] | undefined;

    if (options?.resolveChildren && stat.type === FileType.Directory) {
      const entries = await provider.readdir(resource);
      children = await Promise.all(
        entries.map(async ([name, type]) => {
          const childResource = resource.with({ path: `${resource.path}/${name}` });
          const childStat = await provider.stat(childResource);
          return toFileStat(childResource, childStat);
        }),
      );
    }

    return toFileStat(resource, stat, children);
  }

  async createFile(resource: URI, options?: IFileWriteOptions): Promise<IFileStat> {
    log('[FileService] createFile called:', {
      uri: resource.toString(),
      path: resource.path,
      scheme: resource.scheme,
      options,
    });

    const provider = this.getProvider(resource);

    // Check if file exists
    const exists = await this.exists(resource);
    log('[FileService] File exists check:', { exists });

    if (exists && !options?.overwrite) {
      throw new Error(`File already exists: ${resource.toString()}`);
    }

    // Create file
    log('[FileService] Calling provider.createFile');
    await provider.createFile(resource);

    // Fire operation event
    this._onDidRunOperation.fire({
      operation: FileOperation.CREATE,
      resource,
    });

    // Return file stat
    log('[FileService] Resolving file stat after creation');
    return this.resolve(resource);
  }

  async createFolder(resource: URI): Promise<IFileStat> {
    const provider = this.getProvider(resource);

    // Check if folder exists
    const exists = await this.exists(resource);
    if (exists) {
      throw new Error(`Folder already exists: ${resource.toString()}`);
    }

    // Create directory
    await provider.createDirectory(resource);

    // Fire operation event
    this._onDidRunOperation.fire({
      operation: FileOperation.CREATE,
      resource,
    });

    // Return file stat
    return this.resolve(resource);
  }

  async delete(resource: URI, options?: IFileDeleteOptions): Promise<void> {
    const provider = this.getProvider(resource);

    // Delete
    await provider.delete(resource, options || {});

    // Fire operation event
    this._onDidRunOperation.fire({
      operation: FileOperation.DELETE,
      resource,
    });
  }

  async move(source: URI, target: URI, options?: IFileOverwriteOptions): Promise<IFileStat> {
    const provider = this.getProvider(source);

    // Check if target exists
    if (!options?.overwrite) {
      const exists = await this.exists(target);
      if (exists) {
        throw new Error(`Target already exists: ${target.toString()}`);
      }
    }

    // Rename/move
    await provider.rename(source, target, options || {});

    // Fire operation event
    this._onDidRunOperation.fire({
      operation: FileOperation.MOVE,
      resource: source,
      target,
    });
    // Return target file stat
    return this.resolve(target);
  }

  async copy(source: URI, target: URI, options?: IFileOverwriteOptions): Promise<IFileStat> {
    const provider = this.getProvider(source);

    // Check if target exists
    if (!options?.overwrite) {
      const exists = await this.exists(target);
      if (exists) {
        throw new Error(`Target already exists: ${target.toString()}`);
      }
    }

    // Copy (if provider supports it)
    if (hasFileFolderCopyCapability(provider) && provider.copy) {
      await provider.copy(source, target, options || {});
    } else {
      // Fallback: manual copy
      await this.manualCopy(source, target, options);
    }

    // Fire operation event
    this._onDidRunOperation.fire({
      operation: FileOperation.COPY,
      resource: source,
      target,
    });

    // Return target file stat
    return this.resolve(target);
  }

  private async manualCopy(
    source: URI,
    target: URI,
    options?: IFileOverwriteOptions,
  ): Promise<void> {
    const provider = this.getProvider(source);
    const sourceStat = await provider.stat(source);

    if (sourceStat.type === FileType.Directory) {
      // Create target directory
      await provider.createDirectory(target);

      // Copy children
      const entries = await provider.readdir(source);
      for (const [name, _type] of entries) {
        const childSource = source.with({ path: `${source.path}/${name}` });
        const childTarget = target.with({ path: `${target.path}/${name}` });
        await this.manualCopy(childSource, childTarget, options);
      }
    } else {
      // For files, we would need read/write operations
      // This is a simplified version - real implementation would handle file content
      await provider.createFile(target);
    }
  }

  dispose(): void {
    this.providerDisposables.forEach(disposables => disposables.dispose());
    this.providerDisposables.clear();
    this.providers.clear();
    this._onDidFilesChange.dispose();
    this._onDidRunOperation.dispose();
  }
}
