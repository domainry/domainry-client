import { Trans } from '@lingui/react/macro';
import { observer } from 'mobx-react-lite';

import { appController } from '../../../../models/AppController';
import { useProductCapabilities } from '../../../../contexts/ProductCapabilitiesContext';
import {
  AgentFactoryLayout,
  type AgentFactoryPage,
} from '../../../AgentFactory/AgentFactoryLayout';
import {
  AgentFactorySection,
  type AgentFactoryPageMode,
} from '../../../SettingsPage/AgentFactorySection';
import { APIKeysPage } from '../../../AgentFactory/APIKeysPage';
import { KnowledgeBasesPage } from '../../../AgentFactory/KnowledgeBasesPage';
import type { MainRouteView } from '../../types';
import { MainTitleBar } from '../MainTitleBar';

/** Maps sidebar page to the internal AgentFactorySection page mode */
function mapSidebarToPageMode(page: AgentFactoryPage): AgentFactoryPageMode | null {
  switch (page) {
    case 'create':
      return 'quickstart';
    case 'agents':
      return 'agents-list';
    case 'publish':
      return 'publish';
    default:
      return null;
  }
}

export const AgentFactoryView: MainRouteView<'agent-factory'> = observer(({ model }) => {
  const { hostedIntegrationService } = useProductCapabilities();
  if (!hostedIntegrationService) return null;
  if (!appController.user.canAccessAgentFactory) {
    return (
      <>
        <MainTitleBar model={model} />
        <div className='flex min-h-0 flex-1 items-center justify-center px-6 text-center'>
          <div className='max-w-sm rounded-2xl border border-border-clear-10-6-v2 bg-background-deck-background-v2 p-6'>
            <h1 className='text-base font-semibold text-black-clear-85-v2'>
              <Trans>Agent Factory is only available to internal users.</Trans>
            </h1>
            <p className='mt-2 text-xs text-black-clear-45-v2'>
              <Trans>Please contact Verdent team if you need access.</Trans>
            </p>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <MainTitleBar model={model} />
      <div className='flex min-h-0 flex-1 overflow-hidden'>
        <AgentFactoryLayout>
          {(page: AgentFactoryPage, navTick: number, publishAgentId: number | null) => {
            // API Keys page is a standalone component
            if (page === 'api-keys') {
              return <APIKeysPage />;
            }
            if (page === 'knowledge-bases') {
              return <KnowledgeBasesPage />;
            }

            const internalMode = mapSidebarToPageMode(page);
            if (!internalMode) {
              return <APIKeysPage />;
            }

            return (
              <div className='mx-auto w-full max-w-[980px] flex-1 overflow-y-auto px-3 pt-4'>
                <AgentFactorySection
                  key={`${page}-${navTick}`}
                  externalPageMode={internalMode}
                  externalPublishAgentId={page === 'publish' ? publishAgentId : null}
                />
              </div>
            );
          }}
        </AgentFactoryLayout>
      </div>
    </>
  );
});
