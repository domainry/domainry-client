import type { ProjectRef, ProjectSourceKind, SessionRef, WorkspaceRef } from '@verdent/shared';

export type { ProjectRef, ProjectSourceKind, SessionRef, WorkspaceRef } from '@verdent/shared';

/**
 * Small source capability profile consumed by models/views. Keep this as the
 * user-facing behavior surface for source differences so UI code does not need
 * to grow scattered `source === ...` checks.
 */
export interface ProjectSourceCapabilities {
  /** Right-side editor/terminal/browser panes can attach to this project. */
  readonly detailPanes: boolean;
  /** Legacy local multi-model task creation is available for this source. */
  readonly multiModelTasks: boolean;
  /** External agent models can be selected for this source. */
  readonly externalAgents: boolean;
  /** Project path controls are available for this source. */
  readonly projectPathSettings: boolean;
  /** Git worktree and setup-script settings are available for this source. */
  readonly workspaceSettings: boolean;
  /** A duplicated conversation can create and target a new workspace. */
  readonly duplicateToNewWorkspace: boolean;
}

const SOURCE_CAPABILITIES: Record<ProjectSourceKind, ProjectSourceCapabilities> = {
  local: {
    detailPanes: true,
    multiModelTasks: true,
    externalAgents: true,
    projectPathSettings: true,
    workspaceSettings: true,
    duplicateToNewWorkspace: true,
  },
  cloud: {
    detailPanes: false,
    multiModelTasks: false,
    externalAgents: false,
    projectPathSettings: false,
    workspaceSettings: false,
    duplicateToNewWorkspace: false,
  },
};

export function projectSourceCapabilities(source: ProjectSourceKind): ProjectSourceCapabilities {
  return SOURCE_CAPABILITIES[source];
}

/**
 * Stable source-qualified project key, e.g. `local:project:1` /
 * `cloud:project:1`. Used wherever local and cloud rows share an id space
 * (route persistence, detail buckets, sidebar collapse state).
 */
export function projectKey(ref: ProjectRef): string {
  return `${ref.source}:project:${ref.projectId}`;
}

/** Stable source-qualified workspace key, e.g. `cloud:project:1:workspace:w1`. */
export function workspaceKey(ref: WorkspaceRef): string {
  return `${projectKey(ref)}:workspace:${ref.workspaceId}`;
}

/** Stable source-qualified session key, e.g. `cloud:project:1:session:abc`. */
export function sessionKey(ref: SessionRef): string {
  return `${ref.source}:project:${ref.projectId}:session:${ref.sessionId}`;
}

/** Wrap a raw numeric id as a local project ref (default source). */
export function localProjectRef(projectId: number): ProjectRef {
  return { source: 'local', projectId };
}

/** Wrap a raw numeric id as a cloud project ref. */
export function cloudProjectRef(projectId: number): ProjectRef {
  return { source: 'cloud', projectId };
}
