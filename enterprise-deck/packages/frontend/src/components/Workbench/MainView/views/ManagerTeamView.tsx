import { Trans } from '@lingui/react/macro';
import { observer } from 'mobx-react-lite';
import { useEffect, useRef } from 'react';

import { appController } from '@/models/AppController';
import { personalizationStore } from '@/models/PersonalizationStore';
import { ipcService } from '@/services/IPCService';
import { LogEntry } from '@/services/LogEntry';
import { telemetryService } from '@/services/TelemetryService';

import { MainRouteHeader } from '../../../common/MainRouteHeader';
import type { MainRouteView } from '../../types';
import { MainTitleBar } from '../MainTitleBar';
import { ManagerTeamCard, NewManagerCard } from './ManagerTeamCard';

export const ManagerTeamView: MainRouteView<'manager-team'> = observer(({ model }) => {
  const managerSession = appController.managerSession;
  const managerItems = managerSession.sidebarSessionItems.filter(
    item => !item.session.gatewayChannelId,
  );
  const idsKey = managerItems.map(item => item.session.id).join(',');
  const managerCount = managerItems.length;

  const displayReportedRef = useRef(false);
  useEffect(() => {
    if (displayReportedRef.current) return;
    displayReportedRef.current = true;
    try {
      telemetryService.log(LogEntry.managerTeam, {
        from: 'manager',
        page: 'manager_team',
        type: 'display',
        ext: {
          manager_count: managerCount,
        },
      });
    } catch (error) {
      console.warn('Manager Team telemetry error:', error);
    }
  }, [managerCount]);

  useEffect(() => {
    for (const item of managerItems) {
      const id = item.session.id;
      void personalizationStore.loadSessionPersonalization(id);
    }
  }, [idsKey]);

  return (
    <>
      <MainTitleBar model={model} />
      <div className='mx-auto flex w-full max-w-[752px] flex-1 flex-col gap-3 overflow-hidden px-3 pt-2'>
        <MainRouteHeader
          title={<Trans>Manager Team</Trans>}
          description={
            <Trans>
              Create dedicated Managers for different goals. Each one can develop its own role,
              memory, and way of working.
            </Trans>
          }
        />
        <div className='grid grid-cols-2 gap-[8px] overflow-y-auto pb-4 pt-0.5'>
          <NewManagerCard model={model} />
          {managerItems.map(item => (
            <ManagerTeamCard
              key={item.session.id}
              model={model}
              session={item.session}
            />
          ))}
        </div>
      </div>
    </>
  );
});
