/**
 * File service interfaces and types
 * Defines the core abstraction for file system operations
 */

import type { Event } from './events';
import type { URI } from './uri';

// File types
export enum FileType {
  Unknown = 0,
  File = 1,
  Directory = 2,
  SymbolicLink = 64,
}

// File change types
export enum FileChangeType {
  UPDATED = 0,
  ADDED = 1,
  DELETED = 2,
}

// File operation types
export enum FileOperation {
  CREATE,
  DELETE,
  MOVE,
  COPY,
  WRITE,
}

// File system provider capabilities
export enum FileSystemProviderCapabilities {
  FileReadWrite = 1 << 1,
  FileOpenReadWriteClose = 1 << 2,
  FileReadStream = 1 << 4,
  FileFolderCopy = 1 << 3,
  PathCaseSensitive = 1 << 10,
  Readonly = 1 << 11,
  Trash = 1 << 12,
}

// File stat
export interface IStat {
  type: FileType;
  mtime: number;
  ctime?: number;
  size: number;
}

// File stat with resource
export interface IFileStat {
  resource: URI;
  name: string;
  isFile: boolean;
  isDirectory: boolean;
  isSymbolicLink: boolean;
  mtime: number;
  ctime?: number;
  size: number;
  readonly?: boolean;
  children?: IFileStat[];
}

// File change
export interface IFileChange {
  type: FileChangeType;
  resource: URI;
}

// File changes event
export interface IFileChangesEvent {
  changes: IFileChange[];

  contains(resource: URI, type?: FileChangeType): boolean;
  affects(resource: URI, type?: FileChangeType): boolean;
}

// File operation event
export interface IFileOperationEvent {
  operation: FileOperation;
  resource: URI;
  target?: URI;
}

// File operation options
export interface IFileDeleteOptions {
  useTrash?: boolean;
  recursive?: boolean;
}

export interface IFileOverwriteOptions {
  overwrite?: boolean;
}

export interface IFileReadOptions {
  position?: number;
  length?: number;
}

export interface IFileWriteOptions {
  create?: boolean;
  overwrite?: boolean;
}

// File system provider interface
export interface IFileSystemProvider {
  readonly capabilities: FileSystemProviderCapabilities;
  readonly onDidChangeFile: Event<IFileChange[]>;

  // Path conversion
  toPath?(resource: URI): string;

  // Basic operations
  stat(resource: URI): Promise<IStat>;
  batchStat(resources: URI[]): Promise<Map<string, IStat>>;
  readdir(resource: URI): Promise<[string, FileType][]>;

  // File operations
  createFile(resource: URI): Promise<void>;
  createDirectory(resource: URI): Promise<void>;
  delete(resource: URI, options: IFileDeleteOptions): Promise<void>;
  rename(from: URI, to: URI, options: IFileOverwriteOptions): Promise<void>;
  copy?(from: URI, to: URI, options: IFileOverwriteOptions): Promise<void>;

  // Watch (optional)
  watch?(resource: URI, options: { recursive: boolean; excludes: string[] }): IDisposable;
}

// IDisposable interface
export interface IDisposable {
  dispose(): void;
}

// File service interface
export interface IFileService {
  // Provider management
  registerProvider(scheme: string, provider: IFileSystemProvider): IDisposable;
  hasProvider(resource: URI): boolean;

  // File operations
  resolve(resource: URI, options?: { resolveChildren?: boolean }): Promise<IFileStat>;
  stat(resource: URI): Promise<IStat>;
  batchStat(resources: URI[]): Promise<Map<URI, IStat>>;
  exists(resource: URI): Promise<boolean>;
  readdir(resource: URI): Promise<[string, FileType][]>;

  // File management
  createFile(resource: URI, options?: IFileWriteOptions): Promise<IFileStat>;
  createFolder(resource: URI): Promise<IFileStat>;
  delete(resource: URI, options?: IFileDeleteOptions): Promise<void>;
  move(source: URI, target: URI, options?: IFileOverwriteOptions): Promise<IFileStat>;
  copy(source: URI, target: URI, options?: IFileOverwriteOptions): Promise<IFileStat>;

  // Events
  readonly onDidFilesChange: Event<IFileChangesEvent>;
  readonly onDidRunOperation: Event<IFileOperationEvent>;
}

// Helper class for file changes event
export class FileChangesEvent implements IFileChangesEvent {
  constructor(public readonly changes: IFileChange[]) {}

  contains(resource: URI, type?: FileChangeType): boolean {
    return this.changes.some(change => {
      if (type !== undefined && change.type !== type) {
        return false;
      }
      return change.resource.toString() === resource.toString();
    });
  }

  affects(resource: URI, type?: FileChangeType): boolean {
    const resourceStr = resource.toString();

    return this.changes.some(change => {
      if (type !== undefined && change.type !== type) {
        return false;
      }

      const changeStr = change.resource.toString();

      // Exact match
      if (changeStr === resourceStr) {
        return true;
      }

      // Parent directory changed
      if (resourceStr.startsWith(`${changeStr}/`)) {
        return true;
      }

      return false;
    });
  }
}

// Helper functions
export function hasReadWriteCapability(provider: IFileSystemProvider): boolean {
  return !!(provider.capabilities & FileSystemProviderCapabilities.FileReadWrite);
}

export function hasFileFolderCopyCapability(provider: IFileSystemProvider): boolean {
  return !!(provider.capabilities & FileSystemProviderCapabilities.FileFolderCopy);
}

export function isReadonly(provider: IFileSystemProvider): boolean {
  return !!(provider.capabilities & FileSystemProviderCapabilities.Readonly);
}

export function toFileStat(resource: URI, stat: IStat, children?: IFileStat[]): IFileStat {
  const isDirectory = stat.type === FileType.Directory;
  const isSymbolicLink = (stat.type & FileType.SymbolicLink) !== 0;

  return {
    resource,
    name: resource.path.split('/').pop() || resource.path,
    isFile: !isDirectory,
    isDirectory,
    isSymbolicLink,
    mtime: stat.mtime,
    ctime: stat.ctime,
    size: stat.size,
    children,
  };
}
