import { observer } from 'mobx-react-lite';
import { useProductCapabilities } from '../../../../contexts/ProductCapabilitiesContext';

import { SaasIntegrationsSection } from '../../../SettingsPage/SaasIntegrationsSection';
import type { MainRouteView } from '../../types';
import { MainTitleBar } from '../MainTitleBar';

export const SaasIntegrationsView: MainRouteView<'saas-integrations'> = observer(({ model }) => {
  const { hostedIntegrationService } = useProductCapabilities();
  if (!hostedIntegrationService) return null;
  return (
    <>
      <MainTitleBar model={model} />
      <div className='mx-auto flex min-h-0 w-full max-w-[980px] flex-1 flex-col overflow-hidden px-3 pt-2'>
        <div className='min-h-0 flex-1 overflow-y-auto'>
          <SaasIntegrationsSection />
        </div>
      </div>
    </>
  );
});
