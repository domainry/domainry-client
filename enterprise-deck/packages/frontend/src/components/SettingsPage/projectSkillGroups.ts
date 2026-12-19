import type { SkillData, SkillDetail } from '@verdent/main/types';

import type { ProjectModel } from '../../models/ProjectModel';
import type { ProjectSourceKind } from '../../models/projectSource';

export interface ProjectSkillGroup {
  projectId: number;
  projectKey: string;
  projectName: string;
  projectSource: ProjectSourceKind;
  skills: SkillData[];
  getSkillDetail: (skillId: string) => Promise<SkillDetail>;
}

interface CachedProjectSkills {
  signature: string;
  skills: SkillData[];
}

const projectSkillsCache = new Map<string, CachedProjectSkills>();

export function isProjectSkill(skill: SkillData): boolean {
  return (
    (skill.source === 'project' || skill.source === 'projectAgents') &&
    !skill.isBuiltin &&
    !skill.isFromStore
  );
}

function getProjectSignature(project: ProjectModel): string {
  return [
    project.key,
    project.name,
    project.path,
    project.type,
  ].join(':');
}

function createProjectSkillGroup(
  project: ProjectModel,
  skills: SkillData[],
): ProjectSkillGroup {
  const context = {
    workspacePath: project.path,
    projectId: project.id,
  };

  return {
    projectId: project.id,
    projectKey: project.key,
    projectName: project.name,
    projectSource: project.sourceKind,
    skills,
    getSkillDetail: (skillId: string) =>
      project.transport.skills.getDetail(skillId, false, context),
  };
}

export function getCachedProjectSkillGroups(
  projects: readonly ProjectModel[],
): ProjectSkillGroup[] {
  return projects.flatMap(project => {
    const cached = projectSkillsCache.get(project.key);
    if (cached?.signature !== getProjectSignature(project) || cached.skills.length === 0) {
      return [];
    }
    return [createProjectSkillGroup(project, cached.skills)];
  });
}

export async function loadProjectSkillGroups(
  projects: readonly ProjectModel[],
  onProjectLoaded?: (projectKey: string, group: ProjectSkillGroup | null) => void,
): Promise<ProjectSkillGroup[]> {
  await Promise.allSettled(
    projects.map(async project => {
      const context = {
        workspacePath: project.path,
        projectId: project.id,
      };
      const skills = (await project.transport.skills.getSkills(context)).filter(isProjectSkill);
      projectSkillsCache.set(project.key, {
        signature: getProjectSignature(project),
        skills,
      });
      const group = skills.length > 0 ? createProjectSkillGroup(project, skills) : null;
      onProjectLoaded?.(project.key, group);

      return group;
    }),
  );

  return getCachedProjectSkillGroups(projects);
}