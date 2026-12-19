import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { cn } from '@verdent/design';
import {
  ChannelsIcon,
  SidebarAutomationsIcon,
} from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';

import { automationStatusNoticeStore } from '../../AutomationsPage/automationStatusNoticeStore';
import type { MainRouteKind } from '../types';
import type { WorkbenchModel } from '../WorkbenchModel';
import { logSidebarClick } from './logSidebar';

interface Props {
  model: WorkbenchModel;
  catalog: 'managers' | 'projects';
}

type RoutedCapabilityKind = Extract<
  MainRouteKind,
  'automations' | 'im-channel-empty'
>;

interface CapabilityItem {
  kind: RoutedCapabilityKind;
  label: string;
  icon: ReactNode;
}

const projectItems = (): CapabilityItem[] => [];

const managerItems = (): CapabilityItem[] => [
  {
    kind: 'automations',
    label: t`Scheduled`,
    icon: <SidebarAutomationsIcon size={16} className='text-black-clear-85-v2' />,
  },
  {
    kind: 'im-channel-empty',
    label: t`Channels`,
    icon: <ChannelsIcon size={16} className='text-black-clear-85-v2' />,
  },
];

export const CapabilitiesSection = observer(function CapabilitiesSection({
  model,
  catalog,
}: Props) {
  useLingui();
  const activeRoute = model.activeMainRoute;
  const items = catalog === 'managers' ? managerItems() : projectItems();

  if (items.length === 0) return null;

  const automationStatus = automationStatusNoticeStore.status;
  const automationDotClass =
    automationStatus === 'failed' || automationStatus === 'miss'
      ? 'bg-status-error-error-v2'
      : automationStatus === 'done'
        ? 'bg-status-success-success-v2'
        : null;

  return (
    <section className='mb-[10px] flex flex-col gap-[1px]'>
      {items.map(({ kind, label, icon }) => (
        <button
          key={kind}
          type='button'
          className={cn(
            'flex h-[32px] w-full items-center gap-2 rounded-[8px] px-1.5 text-[14px] leading-5 text-black-clear-85-v2 transition-colors',
            activeRoute.kind === kind
              ? 'bg-background-deck-leftbutton-v2'
              : 'hover:bg-background-deck-leftbutton-v2',
          )}
          onClick={() => {
            logSidebarClick({ capabilities_item: kind });
            if (kind === 'automations') automationStatusNoticeStore.acknowledge();
            model.openMain(kind, {});
          }}
        >
          <span className='flex size-4 items-center justify-center'>{icon}</span>
          <span className='flex-1 text-left'>{label}</span>
          {kind === 'automations' && automationDotClass ? (
            <span className={cn('mr-1 size-1 rounded-full', automationDotClass)} />
          ) : null}
        </button>
      ))}
    </section>
  );
});
