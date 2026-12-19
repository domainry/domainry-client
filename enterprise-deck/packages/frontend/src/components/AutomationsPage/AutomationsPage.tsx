import { debounce } from 'lodash-es';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo } from 'react';
import { appController } from '../../models/AppController';
import { personalizationStore } from '../../models/PersonalizationStore';
import type { SessionModel } from '../../models/SessionModel';
import { ipcEvent, ipcService } from '../../services/IPCService';
import { appViewModel } from '../AppViewModel';
import { MainTitleBar } from '../Workbench/MainView/MainTitleBar';
import type { MainRouteView } from '../Workbench/types';
import { AutomationJobModal } from './AutomationJobModal';
import { AutomationsDetailPage } from './AutomationsDetailPage';
import { AutomationsJobList } from './AutomationsJobList';
import { AutomationsModel } from './AutomationsModel';
import { DeleteJobDialog } from './DeleteJobDialog';

export const AutomationsPage: MainRouteView<'automations'> = observer(function AutomationsPage({ model: workbench }) {
  const managerSessions = appController.managerSession.managerSessions;
  const managerSessionIds = managerSessions.map(session => session.id).join('|');
  const model = useMemo(
    () =>
      new AutomationsModel({
        ipc: ipcService,
        appView: appViewModel,
        workbench,
        managerSession: {
          get session() {
            return appController.managerSession.session;
          },
          get managerSessions() {
            return appController.managerSession.managerSessions.map(session => {
              const avatar = personalizationStore.getSessionAvatar(session.id);
              return {
                id: session.id,
                name: getManagerSessionDisplayName(session),
                avatar: avatar?.avatarColor,
                customAvatar: avatar?.customAvatar,
              };
            });
          },
          sendMessageToSession: (sessionId, content) => appController.managerSession.sendMessageToSession(sessionId, content),
        },
      }),
    [workbench],
  );

  useEffect(() => {
    for (const session of appController.managerSession.managerSessions) {
      if (personalizationStore.getSessionAvatar(session.id) && personalizationStore.sessionRoleNameMap.has(session.id)) continue;
      void personalizationStore.loadSessionPersonalization(session.id);
    }
  }, [managerSessionIds]);

  useEffect(() => {
    void model.load();
    const debouncedRefresh = debounce(() => void model.refresh(), 300);
    const off = ipcEvent.on('automations:jobs-changed', debouncedRefresh);
    return () => {
      off();
      debouncedRefresh.cancel();
    };
  }, [model]);

  return (
    <div className='flex h-full w-full flex-col overflow-hidden bg-background-manager-background-v2'>
      <MainTitleBar model={workbench} />
      {model.view === 'detail' ? <AutomationsDetailPage model={model} /> : <AutomationsJobList model={model} />}
      <AutomationJobModal model={model} />
      <DeleteJobDialog model={model} />
    </div>
  );
});

function getManagerSessionDisplayName(session: SessionModel): string {
  return personalizationStore.sessionRoleNameMap.has(session.id)
    ? personalizationStore.getSessionRoleName(session.id)
    : session.name;
}
