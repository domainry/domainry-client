import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';
import {
  appController,
  type OpenProjectSettingsOptions,
} from '../../models/AppController';
import type { ProjectModel } from '../../models/ProjectModel';
import { ProjectSettingsModal } from './ProjectSettingsModal';

interface ProjectSettingsModalState extends OpenProjectSettingsOptions {
  project: ProjectModel;
}

export const ProjectSettingsModalHost = observer(function ProjectSettingsModalHost() {
  const [state, setState] = useState<ProjectSettingsModalState | null>(null);

  useEffect(() => {
    const handleOpen = (options: OpenProjectSettingsOptions) => {
      const project = options.projectRef
        ? appController.getProjectByRef(options.projectRef)
        : appController.activeProject;
      if (!project) return;
      setState({ ...options, project });
    };
    const handleClose = () => setState(null);

    appController.events.on('project-settings:open', handleOpen);
    appController.events.on('project-settings:close', handleClose);

    return () => {
      appController.events.off('project-settings:open', handleOpen);
      appController.events.off('project-settings:close', handleClose);
    };
  }, []);

  if (!state) return null;

  return (
    <ProjectSettingsModal
      project={state.project}
      workspace={state.project.activeWorkspace ?? state.project.baseWorkspace}
      isOpen
      initialSection={state.section}
      initialSkillsTab={state.skillsTab}
      addToChatController={state.addToChatController}
      onClose={() => setState(null)}
    />
  );
});