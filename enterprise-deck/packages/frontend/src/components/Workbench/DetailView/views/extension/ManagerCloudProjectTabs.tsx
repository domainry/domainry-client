import { Folder2Icon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import { type ReactNode, useCallback, useState } from 'react';

import type { ProjectModel } from '../../../../../models/ProjectModel';
import { ProjectsSectionModel } from '../../../SidebarView/ProjectsSectionModel';
import { useManagerCloudProjectSelection } from '../../ManagerCloudProjectSelection';
import { ProjectTabContainer } from './ProjectTabContainer';

interface ManagerCloudProjectTabsProps {
  renderContent: (project: ProjectModel) => ReactNode;
  onClose: () => void;
}

const getProjectId = (project: ProjectModel) => project.key;
const getProjectName = (project: ProjectModel) => project.name;

const renderProjectIcon = (project: ProjectModel, _size: 'tab' | 'menu') => {
  const Icon = Folder2Icon;
  return (
    <span className='flex size-4 items-center justify-center'>
      <Icon size={16} className='text-black-clear-85-v2' />
    </span>
  );
};

export const ManagerCloudProjectTabs = observer(function ManagerCloudProjectTabs({
  renderContent,
  onClose,
}: ManagerCloudProjectTabsProps) {
  const [projectsSectionModel] = useState(() => new ProjectsSectionModel());
  const projects = projectsSectionModel.workspaceGroups.reduce<ProjectModel[]>((ordered, group) => {
    if (!ordered.some(project => project.key === group.project.key)) {
      ordered.push(group.project);
    }
    return ordered;
  }, []);
  const selection = useManagerCloudProjectSelection();
  const setActiveProjectKey = selection?.setActiveProjectKey;
  const handleActiveProjectChange = useCallback(
    (project: ProjectModel | null) => setActiveProjectKey?.(project?.key ?? null),
    [setActiveProjectKey],
  );
  const setOpenProjectKeys = selection?.setOpenProjectKeys;
  const handleOpenProjectIdsChange = useCallback(
    (projectKeys: readonly string[]) => {
      if (projectKeys.length === 0 && projects.length === 0) return;
      setOpenProjectKeys?.(projectKeys);
    },
    [projects.length, setOpenProjectKeys],
  );
  return (
    <ProjectTabContainer
      projects={projects}
      getProjectId={getProjectId}
      getProjectName={getProjectName}
      renderProjectIcon={renderProjectIcon}
      renderContent={renderContent}
      activeProjectId={
        selection ? selection.activeProjectKey : undefined
      }
      openProjectIds={selection?.openProjectKeys ?? undefined}
      onActiveProjectChange={handleActiveProjectChange}
      onOpenProjectIdsChange={handleOpenProjectIdsChange}
      onAllProjectsClosed={onClose}
    />
  );
});
