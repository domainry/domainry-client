import type { TabContext } from '../components/FileEditor/registry/types';
import type { ProjectModel } from '../models/ProjectModel';

/**
 * 创建一个 TabContext，包含标签所需的上下文信息
 */
export function createTabContextFromProject(project: ProjectModel): TabContext {
  return {
    projectId: project.id,
    workingDir: project.activeWorkspace?.path ?? project.path,
    transport: project.transport,
  };
}
