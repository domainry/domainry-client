import type { TaskRunStatus } from '@/components/ChatMessage/components/cards/TaskGroupCard/types';
import { appController } from '@/models/AppController';
import type { ProjectSourceKind } from './projectSource';

export interface ManagerTask {
  taskId: string;
  title: string;
  projectName: string;
  projectPath: string;
  projectId?: number;
  projectSource?: ProjectSourceKind;
  status: TaskRunStatus;
}

export function findManagerTaskProject(task: ManagerTask) {
  if (task.projectSource && task.projectId !== undefined) {
    const byRef = appController.projectCollection.getProject({
      source: task.projectSource,
      projectId: task.projectId,
    });
    if (byRef) return byRef;
  }

  if (task.projectId !== undefined) {
    const byId = appController.projectByIdMap.get(task.projectId);
    if (byId) return byId;
  }

  if (task.projectPath) {
    const byPath = appController.projectByPathMap.get(task.projectPath);
    if (byPath) return byPath;
  }

  if (task.projectName) {
    return appController.projectByNameMap.get(task.projectName);
  }

  return undefined;
}

export function findManagerTaskWorkspace(task: ManagerTask) {
  const project = findManagerTaskProject(task);
  if (!project || !task.taskId || task.taskId.startsWith('pending-')) return undefined;
  return project.findWorkspaceBySessionId(task.taskId);
}

export function resolveManagerTaskSnapshot(taskId: string): ManagerTask | null {
  for (const project of [...appController.projects,]) {
    const session = project.findSessionById(taskId);
    if (!session) continue;

    return {
      taskId: session.id,
      title: session.name,
      projectName: project.name,
      projectPath: project.path,
      projectId: session.projectId,
      projectSource: project.sourceKind,
      status: session.status,
    };
  }

  return null;
}

export function resolveManagerTaskForDisplay(task: ManagerTask): ManagerTask {
  return resolveManagerTaskSnapshot(task.taskId) ?? task;
}
