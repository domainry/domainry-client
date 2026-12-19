import { Trans } from '@lingui/react/macro';
import { observer } from 'mobx-react-lite';

import { MainRouteHeader } from '../../../common/MainRouteHeader';
import { ProjectGroupedSkillSection } from '../../../SettingsPage/ProjectGroupedSkillSection';
import type { MainRouteView } from '../../types';
import { MainTitleBar } from '../MainTitleBar';

export const SkillsView: MainRouteView<'skills'> = observer(({ model, route }) => {
  return (
    <>
      <MainTitleBar model={model} />
      <div className='flex min-h-0 w-full flex-1 flex-col gap-3 overflow-hidden pt-2'>
        <div className='mx-auto w-full max-w-[752px] px-3'>
          <MainRouteHeader
            title={<Trans>Skills</Trans>}
            description={
              <Trans>
                Turn best practices into reusable capabilities for consistent automated execution
              </Trans>
            }
          />
        </div>
        <div className='min-h-0 flex-1 overflow-hidden'>
          <ProjectGroupedSkillSection
            variant='full'
            initialCatalogTab={route.catalogTab}
            contentClassName='mx-auto w-full max-w-[752px] px-3'
          />
        </div>
      </div>
    </>
  );
});
