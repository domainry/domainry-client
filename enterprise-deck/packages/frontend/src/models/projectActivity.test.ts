import { describe, expect, it } from 'vitest';

import type { ProjectModel } from './ProjectModel';
import { getProjectLatestActivityTime, sortProjectsByLatestActivity } from './projectActivity';
import type { SessionModel } from './SessionModel';

function createSession(updatedAt: number): SessionModel {
  return {
    runStartedAt: null,
    updatedAt,
    createdAt: 1,
  } as unknown as SessionModel;
}

function createProject(id: number, activityTimes: number[]): ProjectModel {
  return {
    id,
    visibleWorkspaces: [
      {
        isVirtual: false,
        createdAt: 1,
        sessions: activityTimes.map(createSession),
      },
    ],
  } as unknown as ProjectModel;
}

describe('projectActivity', () => {
  it('uses the newest session activity across a project workspaces', () => {
    const project = {
      id: 1,
      visibleWorkspaces: [
        { isVirtual: false, createdAt: 1, sessions: [createSession(10)] },
        { isVirtual: false, createdAt: 1, sessions: [createSession(30), createSession(20)] },
        { isVirtual: true, createdAt: 1, sessions: [createSession(100)] },
      ],
    } as unknown as ProjectModel;

    expect(getProjectLatestActivityTime(project)).toBe(30);
  });

  it('sorts projects from most recently active to least recently active', () => {
    const older = createProject(1, [10]);
    const newer = createProject(2, [30]);

    expect(sortProjectsByLatestActivity([older, newer])).toEqual([newer, older]);
  });
});
