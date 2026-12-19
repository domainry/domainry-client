/** Source-qualified identities prevent local and remote numeric ids from colliding. */
export type ProjectSourceKind = 'local' | 'cloud';

export interface ProjectRef {
  source: ProjectSourceKind;
  projectId: number;
}

export interface SessionRef extends ProjectRef {
  sessionId: string;
}

export interface WorkspaceRef extends ProjectRef {
  workspaceId: string;
}
