import type { ManagerTask } from '@/models/managerTaskUtils';

export type TaskRunStatus = 'pending' | 'running' | 'completed' | 'error';
export type TaskSourceKind = 'local' | 'cloud';

export type TaskCardArtifactKind = 'created' | 'referenced';

export type TaskCardViewScope = 'main' | 'channel';

export interface TaskCardArtifact {
  taskId: string;
  kind: TaskCardArtifactKind;
  order: number;
  sourceMessageId: string;
  taskSnapshot: ManagerTask;
  viewScope: TaskCardViewScope;
}

export interface TaskCardItem {
  task: ManagerTask;
  kind: TaskCardArtifactKind;
}
