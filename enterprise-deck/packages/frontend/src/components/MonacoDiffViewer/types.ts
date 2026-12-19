import { SubmoduleStatus } from '@verdent/shared';

export interface DiffEntry {
  path: string;
  originalPath?: string; // 重命名前的路径（可选）
  original: string; // 懒加载时可能为空字符串
  modified: string; // 懒加载时可能为空字符串
  language?: string;
  additions?: number;
  deletions?: number;
  isExpanded?: boolean;
  isBinary?: boolean;
  submoduleStatus?: SubmoduleStatus; // Git submodule / worktree

  // 懒加载状态
  contentLoaded?: boolean; // 内容是否已加载
  contentLoading?: boolean; // 是否正在加载中
  loadError?: string; // 加载错误信息
}

// export interface DiffEntry extends DiffEntry {
//   isExpanded: boolean;
// }

export type FileTreeNode = {
  type: 'dir' | 'file';
  name: string;
  path: string; // full path for file or dir (dir path is joined by '/')
  children?: FileTreeNode[];
  additions?: number;
  deletions?: number;
};

export type DiffViewMode = 'side-by-side' | 'inline';

export interface DiffChange {
  type: 'added' | 'removed' | 'modified';
  startLine: number;
  endLine: number;
  content?: string;
}

export interface DiffSession {
  id: number;
  files: DiffEntry[];
  timestamp?: Date;
  message?: string;
}
