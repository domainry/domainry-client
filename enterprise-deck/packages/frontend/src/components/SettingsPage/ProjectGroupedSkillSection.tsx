import { observer } from 'mobx-react-lite';
import { type ComponentProps, useEffect, useMemo, useState } from 'react';

import { appController } from '../../models/AppController';
import { isManagerProjectCandidate } from '../../models/managerProject';
import type { ProjectModel } from '../../models/ProjectModel';
import { SkillSectionBase } from './SkillSectionBase';
import {
  getCachedProjectSkillGroups,
  loadProjectSkillGroups,
  type ProjectSkillGroup,
} from './projectSkillGroups';

type ProjectGroupedSkillSectionProps = Omit<
  ComponentProps<typeof SkillSectionBase>,
  'projectSkillGroups' | 'projectSkillGroupsLoading' | 'groupInstalledSkillsByProject'
> & {
  project?: ProjectModel | null;
};

export const ProjectGroupedSkillSection = observer(function ProjectGroupedSkillSection(
  { project: explicitProject, ...props }: ProjectGroupedSkillSectionProps,
) {
  const projects = useMemo(() => {
    if (explicitProject !== undefined) {
      return explicitProject ? [explicitProject] : [];
    }

    const managerProjectId = appController.managerProject?.id;
    const localProjects = appController.projects.filter(
      project => !isManagerProjectCandidate(project, managerProjectId),
    );
    return [...localProjects,];
  }, [
    appController.managerProject?.id,
    appController.projects,
    explicitProject,
  ]);
  const projectsSignature = projects
    .map(project =>
      [
        project.key,
        project.name,
        project.path,
        project.type,
      ].join(':'),
    )
    .join('|');
  const [projectSkillGroups, setProjectSkillGroups] = useState<ProjectSkillGroup[]>(() =>
    getCachedProjectSkillGroups(projects),
  );
  const [projectSkillGroupsLoading, setProjectSkillGroupsLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const projectOrder = new Map(projects.map((project, index) => [project.key, index]));
    setProjectSkillGroups(getCachedProjectSkillGroups(projects));
    setProjectSkillGroupsLoading(true);

    void loadProjectSkillGroups(projects, (projectKey, group) => {
      if (!active) return;
      setProjectSkillGroups(currentGroups => {
        const nextGroups = currentGroups.filter(
          currentGroup => currentGroup.projectKey !== projectKey,
        );
        if (group) {
          nextGroups.push(group);
        }
        return nextGroups.sort(
          (left, right) =>
            (projectOrder.get(left.projectKey) ?? 0) -
            (projectOrder.get(right.projectKey) ?? 0),
        );
      });
    }).then(groups => {
      if (!active) return;
      setProjectSkillGroups(groups);
      setProjectSkillGroupsLoading(false);
    });

    return () => {
      active = false;
    };
  }, [projectsSignature]);

  return (
    <SkillSectionBase
      {...props}
      projectSkillGroups={projectSkillGroups}
      projectSkillGroupsLoading={projectSkillGroupsLoading}
      groupInstalledSkillsByProject
    />
  );
});
