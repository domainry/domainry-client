import { observer } from 'mobx-react-lite';
import type { ByokProviderConfig } from '@verdent/main/types';
import { appController } from '../../../models/AppController';
import type { ModelSettingsTab } from '../../../utils/modelSettingsTab';
import { ApiKeySection } from './ApiKeySection';
import { CliAgentSection } from './CliAgentSection';

interface ConfigureModelsTabProps {
  activeTab: ModelSettingsTab;
  onOpenEditModal: (provider: ByokProviderConfig, modelKey: string) => void;
  onDeleteProvider: (providerId: string) => Promise<void>;
  onDeleteModel: (providerId: string, modelKey: string) => Promise<void>;
  cliAgentFocusToken?: number;
  onOpenTeamApiKeyModal?: () => void;
}

export const ConfigureModelsTab = observer(
  ({
    activeTab,
    onOpenEditModal,
    onDeleteProvider,
    onDeleteModel,
    cliAgentFocusToken,
  }: ConfigureModelsTabProps) => {
    const isTeamContext = appController.user.currentContext.type === 'team';
    return (
      <div className='flex min-h-0 flex-1 flex-col'>

        {activeTab === 'api-keys' && !isTeamContext && (
          <div id='api-key-section' className='space-y-3'>
            <ApiKeySection
              catalog={appController.byokCatalog}
              providers={appController.byokProviders}
              onEdit={onOpenEditModal}
              onDelete={onDeleteProvider}
              onDeleteModel={onDeleteModel}
              onToggleProvider={appController.toggleByokProvider}
              onToggleModel={appController.toggleByokModel}
              isDisabled={false}
            />
          </div>
        )}
        {activeTab === 'cli-agents' && <CliAgentSection focusToken={cliAgentFocusToken} />}
      </div>
    );
  },
);
