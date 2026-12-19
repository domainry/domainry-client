import { observer } from 'mobx-react-lite';

import { appController, type OpenSettingsOptions } from '../../models/AppController';

import { ProjectGroupedSkillSection } from './ProjectGroupedSkillSection';

interface SkillSectionProps {
  settingsOptions?: OpenSettingsOptions;

}

export const SkillSection = observer(function SkillSection({
  settingsOptions,
}: SkillSectionProps) {
  const project = appController.activeProject;

  const handleClose = () => {
    appController.events.emit('settings:close');
  };

  return (
    <ProjectGroupedSkillSection

      initialCatalogTab={settingsOptions?.skillsTab}
      addToChatController={settingsOptions?.addToChatController}
      onClose={handleClose}
    />
  );
});
