export type ProjectCreationLocation = 'local' | 'cloud';

interface ProjectCreators<T> {
  createLocalProject: () => Promise<T>;
}

export function createProjectForLocation<T>(
  location: ProjectCreationLocation,
  creators: ProjectCreators<T>,
): Promise<T> {
  if (location !== 'local') throw new Error('Cloud projects are no longer supported');
  return creators.createLocalProject();
}
