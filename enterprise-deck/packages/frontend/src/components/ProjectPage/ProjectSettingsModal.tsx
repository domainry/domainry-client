import type { ProjectModel } from '../../models/ProjectModel';
import type { WorkspaceModel } from '../../models/WorkspaceModel';
import type { ChatboxController } from '../Chatbox/ChatboxController';
import { ElectronModal as Modal, ElectronModalContent as ModalContent } from '../ElectronModal';
import { ProjectSettingsContent, type ProjectSettingsSection } from './ProjectSettingsContent';

export interface ProjectSettingsModalProps {
  project: ProjectModel;
  isOpen: boolean;
  onClose: () => void;
  initialSection?: ProjectSettingsSection;
  initialSkillsTab?: 'recommended' | 'installed';
  addToChatController?: ChatboxController | null;
  workspace?: WorkspaceModel;
}

export const ProjectSettingsModal = (props: ProjectSettingsModalProps) => {
  const {
    project,
    isOpen,
    onClose,
    initialSection,
    initialSkillsTab,
    addToChatController,
    workspace,
  } = props;
  return (
    <Modal
      backdrop='opaque'
      isOpen={isOpen}
      onClose={onClose}
      classNames={{
        wrapper: 'z-[100000]',
        backdrop: 'z-[100000] bg-black/65',
        closeButton: 'top-[23px] right-5',
      }}
    >
      <ModalContent className='h-[90vh] w-[80vw] max-w-[1600px] !my-0 overflow-hidden rounded-[12px] border-[0.5px] border-black-clear-6-v2 sm:!my-0'>
        <ProjectSettingsContent
          project={project}
          onClose={onClose}
          initialSection={initialSection}
          initialSkillsTab={initialSkillsTab}
          addToChatController={addToChatController}
          workspace={workspace}
        />
      </ModalContent>
    </Modal>
  );
};
