export type NewTaskProjectRuntime = 'local';

export function availableProjectRuntimes(): NewTaskProjectRuntime[] {
  return ['local'];
}

export function normalizeProjectRuntime(
  runtime: string,
): NewTaskProjectRuntime {
  return 'local';
}

export function projectPickerLocationForRuntime(
  runtime: NewTaskProjectRuntime,
): 'local' | 'cloud' | undefined {
  return runtime;
}

interface RuntimeProject {
  sourceKind: string;
  type: string;
}

export function projectRuntimeLocation(project: RuntimeProject): NewTaskProjectRuntime {

  return 'local';
}

export function shouldClearSelectedProjectOnRuntimeChange(
  selectedProject: RuntimeProject | undefined,
  runtime: NewTaskProjectRuntime,
): boolean {
  return selectedProject !== undefined && (selectedProject.type === 'remote' || selectedProject.sourceKind !== 'local' || projectRuntimeLocation(selectedProject) !== runtime);
}

export function filterProjectItemsByRuntime<T extends { project: RuntimeProject }>(
  items: T[],
  runtime: NewTaskProjectRuntime,
): T[] {
  return items.filter(item => item.project.sourceKind === 'local' && item.project.type !== 'remote' && projectRuntimeLocation(item.project) === runtime);
}
