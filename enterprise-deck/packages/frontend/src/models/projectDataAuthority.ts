export type ProjectDataAuthority = 'authoritative' | 'snapshot';

export interface ProjectDataUpdateOptions {
  authority?: ProjectDataAuthority;
}

export function isSnapshotData(options: ProjectDataUpdateOptions): boolean {
  return options.authority === 'snapshot';
}
