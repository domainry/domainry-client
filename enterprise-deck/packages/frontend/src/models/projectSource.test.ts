import { describe, expect, it } from 'vitest';
import {
  cloudProjectRef,
  localProjectRef,
  projectKey,
  projectSourceCapabilities,
  type ProjectRef,
  sessionKey,
  workspaceKey,
} from './projectSource';

describe('projectSource keys', () => {
  it('source-qualifies project keys so local and cloud ids never collide', () => {
    const local: ProjectRef = { source: 'local', projectId: 1 };
    const cloud: ProjectRef = { source: 'cloud', projectId: 1 };
    expect(projectKey(local)).toBe('local:project:1');
    expect(projectKey(cloud)).toBe('cloud:project:1');
    expect(projectKey(local)).not.toBe(projectKey(cloud));
  });

  it('source-qualifies session keys', () => {
    expect(sessionKey({ source: 'cloud', projectId: 7, sessionId: 'abc' })).toBe(
      'cloud:project:7:session:abc',
    );
    expect(sessionKey({ source: 'local', projectId: 7, sessionId: 'abc' })).not.toBe(
      sessionKey({ source: 'cloud', projectId: 7, sessionId: 'abc' }),
    );
  });

  it('source-qualifies workspace keys', () => {
    expect(workspaceKey({ source: 'cloud', projectId: 7, workspaceId: 'base' })).toBe(
      'cloud:project:7:workspace:base',
    );
    expect(workspaceKey({ source: 'local', projectId: 7, workspaceId: 'base' })).not.toBe(
      workspaceKey({ source: 'cloud', projectId: 7, workspaceId: 'base' }),
    );
  });

  it('ref helpers tag the source', () => {
    expect(localProjectRef(3)).toEqual({ source: 'local', projectId: 3 });
    expect(cloudProjectRef(3)).toEqual({ source: 'cloud', projectId: 3 });
  });

  it('keeps source capabilities in one profile', () => {
    expect(projectSourceCapabilities('local')).toMatchObject({
      detailPanes: true,
      multiModelTasks: true,
      externalAgents: true,
      projectPathSettings: true,
      workspaceSettings: true,
      duplicateToNewWorkspace: true,
    });
    expect(projectSourceCapabilities('cloud')).toMatchObject({
      detailPanes: false,
      multiModelTasks: false,
      externalAgents: false,
      projectPathSettings: false,
      workspaceSettings: false,
      duplicateToNewWorkspace: false,
    });
  });
});
