import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { DocListIcon, HomeIcon, UserRulesIcon } from '@verdent/design/icons';
import { IconButton, type IconButtonProps } from '@verdent/design/v2';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import type { CSSProperties } from 'react';

import { logSidebarClick } from './SidebarView/logSidebar';
import { SidebarFooter } from './SidebarView/SidebarFooter';
import { useWorkbenchLayoutTransition } from './WorkbenchLayoutTransition';
import type { WorkbenchModel } from './WorkbenchModel';

interface RailItemProps {
  active: boolean;
  icon: IconButtonProps['icon'];
  label: string;
  onClick: () => void;
}

function RailItem({ active, icon, label, onClick }: RailItemProps) {
  return (
    <IconButton
      icon={icon}
      aria-label={label}
      aria-pressed={active}
      tooltip={label}
      placement='right'
      className={clsx(
        '!size-10 rounded-[10px] transition-[background-color,color,box-shadow]',
        active
          ? 'bg-black-clear-10-v2 text-black-clear-100-v2 shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
          : 'text-black-clear-100-v2 data-[hover=true]:bg-black-clear-6-v2',
      )}
      onClick={onClick}
    />
  );
}

export const WorkbenchNavigationRail = observer(function WorkbenchNavigationRail({
  model,
}: {
  model: WorkbenchModel;
}) {
  useLingui();
  const runLayoutTransition = useWorkbenchLayoutTransition();

  if (model.splitPanel.mode === 'stack') return null;

  const selectProjects = () => {
    const activeRoute = model.activeMainRoute.kind;
    const isCatalogUtilityRoute =
      activeRoute === 'knowledge-bases' || activeRoute === 'enterprise';
    if (model.sidebarCatalog === 'projects' && !isCatalogUtilityRoute) return;
    logSidebarClick({ target: 'projects_button' });
    runLayoutTransition(() => model.navigateToCatalog('projects'));
  };

  const openUtility = (kind: 'enterprise' | 'knowledge-bases') => {
    if (model.activeMainRoute.kind === kind) return;
    logSidebarClick({ capabilities_item: kind });
    runLayoutTransition(() => model.openMain(kind, {}));
  };

  const activeUtility =
    model.activeMainRoute.kind === 'knowledge-bases' || model.activeMainRoute.kind === 'enterprise';

  return (
    <aside
      aria-label={t`Workspace navigation`}
      className='relative flex h-full w-14 shrink-0 flex-col items-center bg-background-deck-nav-background-v2'
    >
      <div
        className='h-11 w-full shrink-0'
        style={{ WebkitAppRegion: 'drag' } as CSSProperties}
      />
      <nav className='flex flex-1 flex-col items-center gap-1 px-2 pt-1'>
        <RailItem
          active={!activeUtility && model.sidebarCatalog === 'projects'}
          icon={<HomeIcon size={22} />}
          label={t`Projects`}
          onClick={selectProjects}
        />
        <RailItem
          active={model.activeMainRoute.kind === 'knowledge-bases'}
          icon={<DocListIcon size={22} />}
          label={t`Knowledge Bases`}
          onClick={() => openUtility('knowledge-bases')}
        />
        <RailItem
          active={model.activeMainRoute.kind === 'enterprise'}
          icon={<UserRulesIcon size={22} />}
          label={t`Enterprise`}
          onClick={() => openUtility('enterprise')}
        />
      </nav>
      <SidebarFooter model={model} presentation='rail' />
    </aside>
  );
});
