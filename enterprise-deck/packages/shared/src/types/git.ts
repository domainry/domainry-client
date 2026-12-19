export type ConflictType = 'UU' | 'AA' | 'DD' | 'AU' | 'UA' | 'DU' | 'UD';

export interface GitFileChange {
  path: string;
  status: 'added' | 'modified' | 'deleted' | 'renamed' | 'untracked' | 'conflicted';
  staged: boolean;
  oldPath?: string; // for renamed files
  conflictType?: ConflictType; // for conflicted files
}

export type SubmoduleStatus = 'yes' | 'no' | 'unknown';

export interface GitCommandsResult {
  rebase: string[];
  squash: string[];
  mainBranch?: string;
  currentBranch: string | null;
}

export interface SyncChangesResult {
  stashed: boolean;
  fetched: boolean;
  pulled: boolean;
  pushed: boolean;
  stashRestored: boolean;
  output: string;
}

export interface CommitFileContentDiff {
  path: string;
  original: string;
  modified: string;
  language?: string;
  isBinary?: boolean;
  submoduleStatus?: SubmoduleStatus;
}

export interface GitCommitFileSummary {
  path: string;
  originalPath?: string;
  additions: number;
  deletions: number;
  language?: string;
  isBinary?: boolean;
  submoduleStatus?: SubmoduleStatus;
}

export interface MergeToMainOptions {
  mode?: 'merge' | 'rebase' | 'squash';
  autoStash?: boolean;
  deleteBranch?: boolean;
  removeWorktree?: boolean;
  noFF?: boolean;
  generateForSquash?: (
    diffStat: { additions: number; deletions: number; filesChanged: number },
    files: string[],
    commitMessages: string[],
    originalPrompt?: string,
    workingDirectory?: string,
  ) => Promise<string | null>;
}

export interface GitStatusResult {
  branch: string;
  ahead: number;
  behind: number;
  upstream: string | null; // Remote tracking branch (e.g., "origin/main")
  hasRemote: boolean;
  staged: GitFileChange[];
  unstaged: GitFileChange[];
  untracked: GitFileChange[];
  conflicted: GitFileChange[];
  isMergeInProgress: boolean;
  isRebaseInProgress: boolean;
  mergeMessage?: string;
}

export interface GitCommit {
  hash: string;
  shortHash: string;
  author: string;
  email: string;
  date: string;
  message: string;
  body?: string;
}

export interface GitFileDiff {
  path: string;
  before: string;
  after: string;
  language?: string;
  isBinary?: boolean;
  submoduleStatus?: SubmoduleStatus;
}

export type GitBranchRefType = 'local' | 'remote';

export interface GitBranchInfo {
  name: string;
  refType: GitBranchRefType;
  isCurrent: boolean;
  hasWorktree: boolean;
  lastCommitMessage?: string;
  lastCommitAuthor?: string;
  lastCommitDate?: string;
  lastCommitRelative?: string;
}

export interface ListBranchesOptions {
  includeRemote?: boolean;
}

export interface GitStashEntry {
  index: number;
  message: string;
  date: string;
  hash: string;
}

export interface GitBranchesResult {
  branches: GitBranchInfo[];
  detached: boolean;
  head?: {
    shortHash: string;
    fullHash: string;
    lastCommitMessage?: string;
    lastCommitAuthor?: string;
    lastCommitDate?: string;
    lastCommitRelative?: string;
  };
}

export interface BlameLineInfo {
  sha: string;
  author: string;
  authorEmail: string;
  authorTime: number;
  summary: string;
  isUncommitted: boolean;
  originalLineNumber: number;
  filename: string;
}

export interface FileBlameResult {
  filePath: string;
  lines: Record<number, BlameLineInfo>;
}

export interface GitDiffHunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  content: string;
}

export interface PreviousRevisionResult {
  sha: string;
  filePath: string;
}

export interface RepoNode {
  readonly gitRepoPath: string;
  readonly name: string;
  readonly parentGitRepoPath: string | null;
  readonly isSubmodule: boolean;
  readonly submodulePath: string | null;
  readonly children: readonly RepoNode[];
}

export interface RepoTree {
  readonly version: number;
  readonly generatedAt: number;
  readonly roots: readonly RepoNode[];
}

export interface RepoEvent {
  readonly tree: RepoTree;
  readonly projectId: number;
  readonly workingPath: string;
}
