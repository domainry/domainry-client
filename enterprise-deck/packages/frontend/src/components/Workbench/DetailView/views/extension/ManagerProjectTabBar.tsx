import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { cn, Popover, PopoverContent, PopoverTrigger } from '@verdent/design';
import {
  ClosureIcon,
  Document3Icon,
  Folder2Icon,
  MoreIcon,
  RepositoryIcon,
  SshLinkIcon,
  SshLinkOffIcon,
} from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { appController } from '../../../../../models/AppController';
import { personalizationStore } from '../../../../../models/PersonalizationStore';
import type { ProjectModel } from '../../../../../models/ProjectModel';
import { motionVariants } from '../../../../../utils/motionVariants';
import { AssistantAvatar } from '../../../../ChatMessage/components/MessageList/assistant-message/AssistantAvatar';
import type { AvatarColor } from '../../../../SettingsPage/AnimatedAvatar';
import type { WorkbenchModel } from '../../../WorkbenchModel';

function ProjectTabIcon({ project }: { project: ProjectModel }) {
  if (project.type === 'remote') {
    return <RepositoryIcon className='size-4 shrink-0 text-black-clear-85-v2' />;
  }
  if (project.activeWorkspace?.type && project.activeWorkspace.type !== 'base') {
    return <Document3Icon className='size-4 shrink-0 text-black-clear-85-v2' />;
  }
  return <Folder2Icon size={16} className='shrink-0 text-black-clear-85-v2' />;
}

function ProjectTabRemoteStatus({ project }: { project: ProjectModel }) {
  if (project.type !== 'remote') return null;
  return (
    <SshLinkOffIcon className='size-4 shrink-0 text-status-error-error-v2' />
  );
}

function ProjectTabLabel({ project }: { project: ProjectModel }) {
  const workspace = project.activeWorkspace;
  if (workspace?.type && workspace.type !== 'base') {
    return (
      <span className='flex min-w-0 max-w-[160px] items-center gap-1 text-[14px] font-normal leading-[22px]'>
        <span className='min-w-0 max-w-fit flex-1 truncate'>{project.name}</span>
        <span className='flex-none'>·</span>
        <span className='min-w-0 max-w-fit flex-1 truncate'>{workspace.name}</span>
      </span>
    );
  }
  return <span className='max-w-[140px] truncate text-[14px] font-normal leading-[22px]'>{project.name}</span>;
}

interface ManagerProjectTabBarProps {
  model: WorkbenchModel;
}

export const ManagerProjectTabBar = observer(({ model }: ManagerProjectTabBarProps) => {
  useLingui();
  const tabs = model.managerEditorProjectTabs;
  const orderedTabs = model.managerEditorTabOrder.length > 0 ? model.managerEditorTabOrder : tabs;
  const [isOpen, setIsOpen] = useState(false);
  // Keep the manager tab aligned with the sidebar: use the active manager
  // session's name and avatar instead of the global personalization values.
  const standaloneManagerSession = model.managerStandaloneSessionId
    ? appController.managerSession.managerSessions.find(
        session => session.id === model.managerStandaloneSessionId,
      )
    : undefined;
  const activeManagerSession = standaloneManagerSession || appController.managerSession.session;
  const managerSessionAvatar = activeManagerSession
    ? personalizationStore.getSessionAvatar(activeManagerSession.id)
    : undefined;
  const managerLabel = activeManagerSession?.name || personalizationStore.roleName;
  const managerAvatarColor = (managerSessionAvatar?.avatarColor ||
    personalizationStore.avatarColor) as AvatarColor | 'custom';
  const managerCustomAvatar =
    managerSessionAvatar?.customAvatar || personalizationStore.customAvatar;

  // No tabs: don't render the empty bar at all.
  if (orderedTabs.length === 0) return null;

  const handleCloseOthers = () => {
    const activeId = model.activeManagerEditorProjectId;
    if (activeId) {
      const tabsToClose = tabs.filter(id => id !== activeId);
      tabsToClose.forEach(id => model.closeManagerProjectTab(id));
    }
    setIsOpen(false);
  };

  const handleCloseAll = () => {
    model.closeAllManagerEditorTabs();
    setIsOpen(false);
  };

  const renderMenuItems = () => {
    return (
      <>
        <button
          className={cn('popover-dropdown-item', tabs.length <= 1 && 'opacity-50 cursor-not-allowed')}
          disabled={tabs.length <= 1}
          onClick={handleCloseOthers}
        >
          <Trans>Close other tabs</Trans>
        </button>
        <button
          className={cn('popover-dropdown-item', tabs.length === 0 && 'opacity-50 cursor-not-allowed')}
          disabled={tabs.length === 0}
          onClick={handleCloseAll}
        >
          <Trans>Close all</Trans>
        </button>
      </>
    );
  };

  return (
    <div className='flex items-center justify-between border-b-[0.5px] border-black-clear-10-v2 px-2 py-[6px]'>
      <div className='flex items-center gap-1 overflow-x-auto min-w-0 flex-1'>
        {orderedTabs.map(tab => {
          if (tab === 'manager') {
            return (
              <div
                key='manager'
                className={cn(
                  'group flex h-8 shrink-0 items-center gap-1 rounded-[8px] pl-2 pr-1 transition-colors',
                  model.activeManagerEditorProjectId === null
                    ? 'bg-background-deck-leftbutton-v2'
                    : 'hover:bg-background-deck-leftbutton-v2',
                )}
              >
                <button
                  type='button'
                  className='flex items-center gap-[6px]'
                  onClick={() => model.openManagerStandaloneEditor()}
                >
                  <AssistantAvatar
                    name={managerLabel}
                    avatarColor={managerAvatarColor}
                    customAvatar={managerCustomAvatar}
                    size={16}
                    showName={false}
                    useWebp
                  />
                  <span
                    className={cn(
                      'max-w-[140px] truncate text-[14px] font-normal leading-[22px]',
                      model.activeManagerEditorProjectId === null
                        ? 'text-black-clear-85-v2'
                        : 'text-black-clear-65-v2',
                    )}
                  >
                    {managerLabel}
                  </span>
                </button>
                <button
                  type='button'
                  className='flex h-[18px] w-0 items-center justify-center overflow-hidden rounded-[4px] text-black-clear-45-v2 opacity-0 transition-[width,opacity] hover:bg-black-clear-6-v2 group-hover:w-[18px] group-hover:opacity-100'
                  onClick={() => model.closeManagerStandaloneEditor()}
                >
                  <ClosureIcon size={12} />
                </button>
              </div>
            );
          }
          const projectId = tab;
          const project = appController.projectByIdMap.get(projectId);
          if (!project) return null;
          const active = model.activeManagerEditorProjectId === projectId;
          return (
            <div
              key={projectId}
              className={cn(
                'group flex h-8 shrink-0 items-center gap-1 rounded-[8px] pl-2 pr-1 transition-colors',
                active
                  ? 'bg-background-deck-leftbutton-v2'
                  : 'hover:bg-background-deck-leftbutton-v2',
              )}
            >
              <button
                type='button'
                className='flex items-center gap-[6px]'
                onClick={() =>
                  model.setActiveManagerProjectTab(projectId, project.activeWorkspace?.id)
                }
              >
                <ProjectTabIcon project={project} />
                <span
                  className={cn(
                    'flex min-w-0 text-black-clear-85-v2',
                    active ? 'text-black-clear-85-v2' : 'text-black-clear-65-v2',
                  )}
                >
                  <ProjectTabLabel project={project} />
                </span>
                <ProjectTabRemoteStatus project={project} />
              </button>
              <button
                type='button'
                className='flex h-[18px] w-0 items-center justify-center overflow-hidden rounded-[4px] text-black-clear-45-v2 opacity-0 transition-[width,opacity] hover:bg-black-clear-6-v2 group-hover:w-[18px] group-hover:opacity-100'
                onClick={() => model.closeManagerProjectTab(projectId)}
              >
                <ClosureIcon size={12} />
              </button>
            </div>
          );
        })}
      </div>

      <div className='flex items-center gap-1 pl-1 shrink-0'>
        {/* Menu button */}
        <Popover
          isOpen={isOpen}
          onOpenChange={setIsOpen}
          triggerScaleOnOpen={false}
          motionProps={{
            variants: motionVariants.springScale,
          }}
        >
          <PopoverTrigger>
            <button
              className='p-1 rounded hover:bg-black-clear-6-v2 text-black-clear-65-v2 hover:text-black-clear-85-v2'
              title={t`More Actions`}
            >
              <MoreIcon size={12} />
            </button>
          </PopoverTrigger>
          <PopoverContent className='popover-dropdown' aria-label={t`Project Actions`}>
            {renderMenuItems()}
          </PopoverContent>
        </Popover>

        {/* Close button */}
        <button
          className='p-1 rounded hover:bg-black-clear-6-v2 text-black-clear-65-v2 hover:text-black-clear-85-v2'
          onClick={e => {
            e.stopPropagation();
            handleCloseAll();
          }}
          title={t`Close all`}
        >
          <ClosureIcon size={12} />
        </button>
      </div>
    </div>
  );
});
