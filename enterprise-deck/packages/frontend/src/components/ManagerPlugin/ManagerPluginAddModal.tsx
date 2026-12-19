import { Trans } from '@lingui/react/macro';
import { ClosureIcon } from '@verdent/design/icons';
import {
  ElectronModal as Modal,
  ElectronModalContent as ModalContent,
} from '@/components/ElectronModal';
import { getManagerPluginsModel } from '@/models/ManagerPluginsModel';
import type { SessionModel } from '@/models/SessionModel';
import { logManagerConfigClick } from '../ManagerConfig/logManagerConfig';
import { IntegrationSection } from '../SettingsPage/IntegrationSection';
import { getPluginDisplayName } from '../SettingsPage/pluginConstants';

interface ManagerPluginAddModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: SessionModel;
}

export function ManagerPluginAddModal({ isOpen, onClose, session }: ManagerPluginAddModalProps) {
  const pluginsModel = getManagerPluginsModel(session.id);

  return (
    <Modal isOpen={isOpen} onClose={onClose} hideCloseButton backdrop='opaque'>
      <ModalContent className='h-[768px] max-h-[calc(100vh-40px)] w-[80vw] max-w-[1244px] !my-0 sm:!my-0'>
        <div className='flex h-full min-h-0 flex-col'>
          <div className='flex flex-col px-5 pt-3'>
            <div className='flex items-start gap-4'>
              <div className='flex min-w-0 flex-1 flex-col gap-[2px]'>
                <p className='truncate text-[18px] font-semibold leading-7 text-black-clear-85-v2'>
                  <Trans>Connectors</Trans>
                </p>
                <p className='truncate text-[12px] font-normal leading-4 text-black-clear-45-v2'>
                  <Trans>Connect apps and services to extend Verdent</Trans>
                </p>
              </div>
              <button
                type='button'
                onClick={onClose}
                className='flex size-7 shrink-0 items-center justify-center rounded transition-colors hover:bg-black-clear-4-v2'
                aria-label='Close'
              >
                <ClosureIcon size={18} className='text-black-clear-65-v2' />
              </button>
            </div>
            <div className='mt-3 h-px w-full bg-black-clear-6-v2' />
          </div>

          <div className='min-h-0 flex-1 overflow-y-auto px-5 py-4'>
            <IntegrationSection
              showSearch
              onSearchFocus={() =>
                logManagerConfigClick('plugin_section', 'plugin_search', session)
              }
              onPluginInstall={plugin =>
                logManagerConfigClick('plugin_section', 'install_plugin', session, {
                  pluginId: plugin.toolkitSlug,
                  pluginName: getPluginDisplayName(plugin),
                })
              }
              onPluginInstalled={plugin => pluginsModel.toggle(plugin.toolkitSlug, true)}
              onPluginAuthorize={plugin => pluginsModel.toggle(plugin.toolkitSlug, true)}
              onPluginDelete={plugin =>
                logManagerConfigClick('plugin_section', 'delete_plugin', session, {
                  pluginId: plugin.toolkitSlug,
                  pluginName: getPluginDisplayName(plugin),
                })
              }
            />
          </div>
        </div>
      </ModalContent>
    </Modal>
  );
}
