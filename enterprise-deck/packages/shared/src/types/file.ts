export interface FileOpResult {
  success: boolean;
  data: string | null;
  error?: string;
}

export interface FileSearchParams {
  projectPath: string;
  query: string;
  limit?: number;
  includeDirectories?: boolean;
  fileExtensions?: string[];
}

export interface FileSearchResult {
  path: string;
  name: string;
  isDirectory: boolean;
  score: number;
  highlights: [number, number][];
}

export interface FileItem {
  key: string;
  title: string;
  filename: string;
  filepath: string;
  isDirectory?: boolean;
  highlights?: [number, number][];
  score?: number;
}

export interface SymlinkCheckResult {
  isSymlink: boolean;
  target?: string;
}

export interface DirectoryEntry {
  name: string;
  isDirectory: boolean;
  isSymlink?: boolean;
  symlinkTarget?: string;
  mtime?: number;
  size?: number;
  ctime?: number;
}

export interface BatchStatResult {
  path: string;
  type: 'file' | 'directory' | null;
  mtime?: number;
  size?: number;
  ctime?: number;
}

export type WorkspaceFileCategory =
  | 'image'
  | 'document'
  | 'spreadsheet'
  | 'archive'
  | 'other';

export type WorkspaceFilePreviewKind =
  | 'image'
  | 'text'
  | 'markdown'
  | 'csv'
  | 'pdf'
  | 'document'
  | 'spreadsheet'
  | 'none';

export interface WorkspaceFileItem {
  id: string;
  name: string;
  path: string;
  relativePath: string;
  extension: string;
  category: WorkspaceFileCategory;
  previewKind: WorkspaceFilePreviewKind;
  previewable: boolean;
  downloadable: boolean;
  size?: number;
  mtime?: number;
  ctime?: number;
}

export interface WorkspaceFileGroup {
  category: WorkspaceFileCategory;
  count: number;
  items: WorkspaceFileItem[];
}

export interface WorkspaceFilesListRequest {
  projectId: number;
  workspaceId?: string;
  query?: string;
  maxFiles?: number;
  maxPerGroup?: number;
}

export interface WorkspaceFilesListResult {
  projectId: number;
  workspaceId?: string;
  rootPath: string;
  query: string;
  totalCount: number;
  capped: boolean;
  maxFiles: number;
  maxPerGroup: number;
  recent: WorkspaceFileItem[];
  groups: WorkspaceFileGroup[];
}

export interface WorkspaceFilePreviewRequest {
  projectId: number;
  workspaceId?: string;
  path: string;
}

export interface WorkspaceFilePreviewResult {
  path: string;
  previewKind: WorkspaceFilePreviewKind;
  mimeType: string;
  text?: string;
  base64?: string;
  previewUrl?: string;
  size?: number;
}
