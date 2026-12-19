import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { cn, Tooltip } from '@verdent/design';
import {
  Chat1Icon,
  ClosureIcon,
  ConnectorsIcon,
  SidebarSkillsIcon,
} from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import type { CSSProperties, ReactNode } from 'react';

import { appController } from '../../../models/AppController';
import { useProductCapabilities } from '../../../contexts/ProductCapabilitiesContext';
import {
  getMainTabId,
  MAIN_TAB_ORIGIN_ID,
  type MainTabRoute,
} from '../mainRouteTabs';
import { routeProjectSource } from '../projectRouteRef';
import type { MainRoute } from '../types';
import type { WorkbenchModel } from '../WorkbenchModel';
import { ScrollableTabStrip } from '../DetailView/views/extension/ScrollableTabStrip';

function tabPresentation(route: MainTabRoute): { icon: ReactNode; label: string } {
  switch (route.kind) {
    case 'skills':
      return { icon: <SidebarSkillsIcon size={16} />, label: t`Skills` };
    case 'integration':
      return { icon: <ConnectorsIcon size={16} />, label: t`Connectors` };
  }
}

function originTabLabel(route: MainRoute): string {
  switch (route.kind) {
    case 'manager-session':
      return appController.managerSession.workspace?.findSessionById(route.id)?.name ?? t`Conversation`;
    case 'project-task': {
      const project = appController.getProjectByRef({
        source: routeProjectSource(route.projectSource),
        projectId: route.projectId,
      });
      return project?.findSessionById(route.taskId)?.name ?? t`Conversation`;
    }
    case 'new-task':
      return t`New task`;
    default:
      return t`Conversation`;
  }
}

export const MainRouteTabBar = observer(function MainRouteTabBar({
  model,
}: {
  model: WorkbenchModel;
}) {
  useLingui();
  const { hostedIntegrationService } = useProductCapabilities();
  const activeTabId = model.activeMainTabId;
  const originRoute = model.mainTabOriginRoute;

  return (
    <ScrollableTabStrip
      className='flex-1'
      contentClassName='gap-1'
      style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
      activeItemId={activeTabId}
      deferMeasurement={model.splitPanel.animating}
    >
      {originRoute && (
        <Tooltip content={originTabLabel(originRoute)} placement='bottom' delay={500}>
          <div
            data-tab-scroll-item-id={MAIN_TAB_ORIGIN_ID}
            className={cn(
              'group flex h-8 w-[120px] shrink-0 items-center rounded-[8px] pl-2 pr-1 text-[14px] font-normal leading-[22px] transition-colors',
              activeTabId === MAIN_TAB_ORIGIN_ID
                ? 'bg-background-deck-leftbutton-v2 text-black-clear-85-v2'
                : 'text-black-clear-65-v2 hover:bg-background-deck-leftbutton-v2 hover:text-black-clear-85-v2',
            )}
          >
            <button
              type='button'
              role='tab'
              aria-selected={activeTabId === MAIN_TAB_ORIGIN_ID}
              className='flex h-full min-w-0 flex-1 items-center gap-1.5'
              onClick={() => model.activateMainTab(MAIN_TAB_ORIGIN_ID)}
            >
              <span className='flex size-4 shrink-0 items-center justify-center'>
                <Chat1Icon size={16} />
              </span>
              <span className='min-w-0 flex-1 truncate text-left'>
                {originTabLabel(originRoute)}
              </span>
            </button>
            <span aria-hidden='true' className='size-4 shrink-0' />
          </div>
        </Tooltip>
      )}
      {model.mainTabs
        .filter(route => route.kind !== 'integration' || hostedIntegrationService)
        .map(route => {
        const tabId = getMainTabId(route);
        const presentation = tabPresentation(route);
        const active = activeTabId === tabId;
        return (
          <Tooltip key={tabId} content={presentation.label} placement='bottom' delay={500}>
            <div
              data-tab-scroll-item-id={tabId}
              className={cn(
                'group flex h-8 w-[120px] shrink-0 items-center rounded-[8px] pl-2 pr-1 text-[14px] font-normal leading-[22px] transition-colors',
                active
                  ? 'bg-background-deck-leftbutton-v2 text-black-clear-85-v2'
                  : 'text-black-clear-65-v2 hover:bg-background-deck-leftbutton-v2 hover:text-black-clear-85-v2',
              )}
            >
              <button
                type='button'
                role='tab'
                aria-selected={active}
                className='flex h-full min-w-0 flex-1 items-center gap-1.5'
                onClick={() => model.activateMainTab(tabId)}
              >
                <span className='flex size-4 shrink-0 items-center justify-center'>
                  {presentation.icon}
                </span>
                <span className='min-w-0 flex-1 truncate text-left'>{presentation.label}</span>
              </button>
              <button
                type='button'
                aria-label={t`Close`}
                className='flex size-4 shrink-0 items-center justify-center rounded-[4px] text-black-clear-35-v2 hover:bg-black-clear-6-v2 hover:text-black-clear-65-v2'
                onClick={event => {
                  event.stopPropagation();
                  model.closeMainTab(tabId);
                }}
              >
                <ClosureIcon size={12} />
              </button>
            </div>
          </Tooltip>
        );
        })}
    </ScrollableTabStrip>
  );
});
