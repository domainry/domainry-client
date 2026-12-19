import { describe, expect, it } from 'vitest';
import { ProjectCollectionModel } from './ProjectCollectionModel';
import type { ProjectModel } from './ProjectModel';
import type { ProjectSourceKind } from './projectSource';

function project(identity: string, workspaceId: string, sourceKind: ProjectSourceKind = 'local'): ProjectModel {
  const workspace = { id: workspaceId };
  return {
    sourceKind,
    orchestratorProjectIdOrNull: identity,
    workspaces: [workspace],
    findWorkspaceById: (id: string) => id === workspaceId ? workspace : undefined,
  } as ProjectModel;
}

function collection(projects: ProjectModel[]) {
  return new ProjectCollectionModel({
    projectGroups: () => [projects],
    systemProjects: () => [],
    managerProject: () => null,
    managerSession: () => undefined,
  });
}

describe('deployment project identity', () => {
  it('isolates identical project and workspace IDs by source', () => {
    const local = project('42', 'workspace', 'local');
    const cloud = project('42', 'workspace', 'cloud');
    const catalog = collection([local, cloud]);
    expect(catalog.findDeploymentProjects('local', '42', 'workspace')).toEqual([local]);
    expect(catalog.findDeploymentProjects('cloud', '42', 'workspace')).toEqual([cloud]);
  });

  it('rejects unknown identities and mismatched workspaces without another lookup path', () => {
    const local = project('local-uuid', 'local-workspace');
    const catalog = collection([local]);
    expect(catalog.findDeploymentProjects('local', 'old-id', 'local-workspace')).toEqual([]);
    expect(catalog.findDeploymentProjects('cloud', 'local-uuid', 'local-workspace')).toEqual([]);
    expect(catalog.findDeploymentProjects('local', 'local-uuid', 'missing-workspace')).toEqual([]);
  });

  it('preserves ambiguity within the same source', () => {
    const first = project('shared-id', 'first-workspace');
    const second = project('shared-id', 'second-workspace');
    const catalog = collection([first, second]);
    expect(catalog.findDeploymentProjects('local', 'shared-id')).toEqual([first, second]);
    expect(catalog.findDeploymentProjects('local', 'shared-id', 'second-workspace')).toEqual([second]);
  });
});
