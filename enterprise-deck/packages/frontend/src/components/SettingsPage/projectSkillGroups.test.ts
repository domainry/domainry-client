import type { SkillData, SkillDetail } from '@verdent/main/types';
import { describe, expect, it, vi } from 'vitest';

import type { ProjectModel } from '../../models/ProjectModel';
import {
  getCachedProjectSkillGroups,
  isProjectSkill,
  loadProjectSkillGroups,
} from './projectSkillGroups';

function createSkill(overrides: Partial<SkillData> = {}): SkillData {
  return {
    id: 'skill-id',
    name: 'skill-name',
    displayName: 'Skill Name',
    description: 'Skill description',
    path: '/skills/skill-name',
    source: 'verdent',
    level: 'global',
    ...overrides,
  };
}

function createProject({
  id,
  name,
  skills,
  getSkillsError,
}: {
  id: number;
  name: string;
  skills: SkillData[];
  getSkillsError?: Error;
}): ProjectModel {
  const getSkills = getSkillsError
    ? vi.fn().mockRejectedValue(getSkillsError)
    : vi.fn().mockResolvedValue(skills);
  const getDetail = vi.fn((skillId: string) =>
    Promise.resolve({
      ...skills.find(skill => skill.id === skillId),
      id: skillId,
      markdown: '# Detail',
      isInstalled: true,
    } as SkillDetail),
  );

  return {
    id,
    key: `local:${id}`,
    name,
    path: `/projects/${name}`,
    type: 'local',
    sourceKind: 'local',
    transport: {
      skills: {
        getSkills,
        getDetail,
      },
    },
  } as unknown as ProjectModel;
}

describe('projectSkillGroups', () => {
  it('recognizes project sources without treating personal skills as project skills', () => {
    expect(isProjectSkill(createSkill({ level: 'project' }))).toBe(false);
    expect(
      isProjectSkill(createSkill({ source: 'verdent', level: 'project', isBuiltin: true })),
    ).toBe(false);
    expect(isProjectSkill(createSkill({ source: 'project', isBuiltin: true }))).toBe(false);
    expect(isProjectSkill(createSkill({ source: 'project', isFromStore: true }))).toBe(false);
    expect(isProjectSkill(createSkill({ source: 'project' }))).toBe(true);
    expect(isProjectSkill(createSkill({ source: 'projectAgents' }))).toBe(true);
    expect(isProjectSkill(createSkill())).toBe(false);
  });

  it('keeps sidebar order, excludes empty projects, and tolerates one failed project', async () => {
    const projectSkill = createSkill({
      id: 'project-skill',
      source: 'project',
      level: 'project',
    });
    const projects = [
      createProject({
        id: 1,
        name: 'alpha',
        skills: [createSkill({ id: 'personal' }), projectSkill],
      }),
      createProject({ id: 2, name: 'empty', skills: [createSkill()] }),
      createProject({
        id: 3,
        name: 'offline',
        skills: [],
        getSkillsError: new Error('offline'),
      }),
    ];

    const groups = await loadProjectSkillGroups(projects);

    expect(groups.map(group => group.projectName)).toEqual(['alpha']);
    expect(groups[0]?.skills.map(skill => skill.id)).toEqual(['project-skill']);
    await expect(groups[0]?.getSkillDetail('project-skill')).resolves.toMatchObject({
      id: 'project-skill',
      markdown: '# Detail',
    });
  });

  it('publishes each project as it finishes and reuses the cached result', async () => {
    let resolveSlowProject: ((skills: SkillData[]) => void) | undefined;
    const fastSkill = createSkill({
      id: 'fast-skill',
      source: 'project',
      level: 'project',
    });
    const slowSkill = createSkill({
      id: 'slow-skill',
      source: 'project',
      level: 'project',
    });
    const fastProject = createProject({
      id: 4,
      name: 'fast',
      skills: [fastSkill],
    });
    const slowProject = createProject({
      id: 5,
      name: 'slow',
      skills: [],
    });
    slowProject.transport.skills.getSkills = vi.fn(
      () =>
        new Promise<SkillData[]>(resolve => {
          resolveSlowProject = resolve;
        }),
    );
    const projects = [fastProject, slowProject];
    const loadedProjectNames: string[] = [];

    const request = loadProjectSkillGroups(projects, (_projectKey, group) => {
      if (group) {
        loadedProjectNames.push(group.projectName);
      }
    });

    await vi.waitFor(() => {
      expect(loadedProjectNames).toEqual(['fast']);
    });
    expect(getCachedProjectSkillGroups(projects).map(group => group.projectName)).toEqual([
      'fast',
    ]);

    resolveSlowProject?.([slowSkill]);
    await expect(request).resolves.toMatchObject([
      { projectName: 'fast' },
      { projectName: 'slow' },
    ]);
    expect(loadedProjectNames).toEqual(['fast', 'slow']);
  });
});