import { Trans } from '@lingui/react/macro';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';

import { appController } from '../../../../models/AppController';
import { useProductCapabilities } from '../../../../contexts/ProductCapabilitiesContext';
import { MainRouteHeader } from '../../../common/MainRouteHeader';
import { IntegrationSection } from '../../../SettingsPage/IntegrationSection';
import { createIntegrationApi } from '../../../SettingsPage/pluginConstants';
import type { MainRouteView } from '../../types';
import { MainTitleBar } from '../MainTitleBar';

export const IntegrationView: MainRouteView<'integration'> = observer(({ model, route }) => {
  const { hostedIntegrationService } = useProductCapabilities();
  const userId = appController.user.userId ?? 'anonymous';
  const dataSource = useMemo(() => {
    const project = route.projectRef
      ? appController.getProjectByRef(route.projectRef)
      : undefined;
    if (!project) return undefined;
    return {
      api: createIntegrationApi(project.transport.integration, {
        projectSource: project.sourceKind,
      }),
      cacheScope: userId,
      eventSource: project.eventSource,
    };
  }, [route.projectRef?.projectId, route.projectRef?.source, userId]);

  if (!hostedIntegrationService) return null;

  return (
    <>
      <MainTitleBar model={model} />
      <div className='flex min-h-0 w-full flex-1 flex-col gap-3 overflow-hidden pt-2'>
        <div className='mx-auto w-full max-w-[752px] px-3'>
          <MainRouteHeader
            title={<Trans>Connectors</Trans>}
            description={
              <Trans>Connect apps and services to extend Verdent</Trans>
            }
          />
        </div>
        <div className='min-h-0 flex-1 overflow-hidden'>
          <IntegrationSection
            dataSource={dataSource}
            showStatusTabs
            showSearch
            showCategory
            emptyStateVariant='centered'
            initialCatalogTab={route.catalogTab}
            contentClassName='mx-auto w-full max-w-[752px] px-3'
          />
        </div>
      </div>
    </>
  );
});
