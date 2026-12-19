import { bottomSheetService } from '@/components/BottomSheet/bottomSheetService';
import { openFileIntent } from '@/services/editor/openFileIntent';
import { viewportStore } from '@/utils/viewport';
import { t } from '@lingui/core/macro';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';

import { appController, type OpenSettingsOptions } from '../../models/AppController';
import { ipcEvent } from '../../services/IPCService';

import { ElectronModal as Modal, ElectronModalContent as ModalContent } from '../ElectronModal';
import { MobileSettingsSheetContent } from '../TabBar/MobileSettingsSheetContent';
import { SettingsPage } from './SettingsPage';

function shouldOpenMobileSettingsSheet(options?: OpenSettingsOptions): boolean {
  return viewportStore.isMobile && !options?.target && !options?.search && !options?.modelsTab;
}

export const GlobalSettingsModalHost = observer(function GlobalSettingsModalHost() {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsOptions, setSettingsOptions] = useState<OpenSettingsOptions | undefined>();
  const [modelsEntryToken, setModelsEntryToken] = useState(0);

  useEffect(() => {
    const handleSettingOpen = (options?: OpenSettingsOptions) => {
      if (shouldOpenMobileSettingsSheet(options)) {
        setIsSettingsOpen(false);
        setSettingsOptions(undefined);
        bottomSheetService.show({
          title: t`Settings`,
          content: <MobileSettingsSheetContent />,
        });
        return;
      }

      bottomSheetService.close();
      setSettingsOptions(options);
      setModelsEntryToken(current => current + 1);
      setIsSettingsOpen(true);
    };
    const handleSettingClose = () => {
      bottomSheetService.close();
      setIsSettingsOpen(false);
      setSettingsOptions(undefined);
    };

    appController.events.on('settings:open', handleSettingOpen);
    appController.events.on('settings:close', handleSettingClose);

    return () => {
      appController.events.off('settings:open', handleSettingOpen);
      appController.events.off('settings:close', handleSettingClose);
    };
  }, []);

  useEffect(() => {
    const cleanupSettingsListener = ipcEvent.on('open-settings', () => {
      appController.openSettings();
    });
    const cleanupFilePathListener = ipcEvent.on('open-file-path', (_event, filePath: string) => {
      const project = appController.activeProject;
      if (!project) return;
      const workspace = project.activeWorkspace;
      if (!workspace?.id) return;
      openFileIntent({
        workspaceId: workspace.id,
        projectId: project.id,
        projectSource: project.sourceKind,
        filePath,
        delegateSystemOpen: false,
      }).catch(() => {});
    });

    return () => {
      cleanupSettingsListener();
      cleanupFilePathListener();
    };
  }, []);

  const handleCloseSettings = () => {
    bottomSheetService.close();
    setIsSettingsOpen(false);
    setSettingsOptions(undefined);
  };

  if (!appController.settings) return null;

  return (
    <Modal
      backdrop='opaque'
      isOpen={isSettingsOpen}
      onClose={handleCloseSettings}
      classNames={{
        wrapper: 'z-[100000]',
        backdrop: 'z-[100000] bg-black/65',
        closeButton: 'top-[23px] right-5',
      }}
    >
      <ModalContent className='relative h-[90vh] w-[80vw] max-w-[1600px] overflow-hidden rounded-[12px] border-[0.5px] border-black-clear-6-v2 !my-0 sm:!my-0'>
        <SettingsPage settingsOptions={settingsOptions} modelsEntryToken={modelsEntryToken} />
      </ModalContent>
    </Modal>
  );
});
