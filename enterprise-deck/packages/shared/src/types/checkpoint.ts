export interface Checkpoint {
  hash: string;
  metadata: CheckpointCommitMetadata;
}

/**
 * Metadata structure stored in git commit messages
 */
export interface CheckpointCommitMetadata {
  checkpointId: string;
  createdAt: number;
  metadata?: Partial<CheckpointMetadata>;
}

export interface CheckpointMetadata {
  userMessage?: string;
  createdAt: string;
  tags?: string[];
  importance?: 'low' | 'medium' | 'high';
  sizeInBytes?: number;
  [key: string]: unknown;
}

export interface CheckpointStats {
  totalSize: number;
  checkpointCount: number;
  oldestCheckpoint: Date;
  averageSize: number;
}

export interface CheckpointInfo {
  id: string;
  createdAt: Date;
  metadata?: Record<string, unknown>;
}

export type CheckpointWriteBackend = 'workspace-snapshot' | 'legacy-shadow-git';

export const WORKSPACE_SNAPSHOT_ID_PREFIX = 'wsnap_';
const WORKSPACE_SNAPSHOT_ID_PATTERN = /^wsnap_\d+_[0-9a-f]{12}$/;

export function isWorkspaceSnapshotId(checkpointId: string): boolean {
  return WORKSPACE_SNAPSHOT_ID_PATTERN.test(checkpointId);
}

export interface WorkspaceMutationOwner {
  sessionId: string;
  runId: string;
  parentRunId?: string;
  toolCallId: string;
}

export interface CheckpointDiffScope {
  sessionId: string;
  runId?: string;
}

export interface CheckpointRestoreOptions {
  mode: 'selected-files';
  expectedCheckpointId: string;
  filePaths: string[];
  scope: CheckpointDiffScope;
}

export type SessionCheckpointRestoreOptions =
  | { mode?: never; skipWorkspaceRestore?: boolean }
  | {
      mode: 'selected-files';
      expectedCheckpointId: string;
      filePaths: string[];
    };

export interface CheckpointDiff {
  relativePath: string;
  absolutePath: string;
  before: string;
  after: string;
  mixedOwnership?: boolean;
}
