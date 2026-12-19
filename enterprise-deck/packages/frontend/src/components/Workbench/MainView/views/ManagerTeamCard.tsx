import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { cn, Popover, PopoverTrigger } from '@verdent/design';
import { CopyIcon, DeleteIcon, IncreaseIcon, MoreIcon } from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { type MouseEvent, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import type { AvatarColor } from '@/components/SettingsPage/AnimatedAvatar';
import { PresetAvatar } from '@/components/SettingsPage/PresetAvatar';
import { MenuItem, MenuPopoverContent } from '@/components/Sidebar/MenuItem';
import { SettingsIcon } from '@/generated/icons';
import { appController } from '@/models/AppController';
import { personalizationStore } from '@/models/PersonalizationStore';
import type { SessionModel } from '@/models/SessionModel';
import { ipcService } from '@/services/IPCService';

import { appViewModel } from '../../../AppViewModel';
import { NewManagerMenu } from '../../NewManagerMenu';
import type { WorkbenchModel } from '../../WorkbenchModel';
import { logManagerTeamClick } from './logManagerTeam';
import { ManagerConfigureModal } from './ManagerConfigureModal';

const cardBaseClass =
  'flex h-[126px] cursor-pointer flex-col gap-3 rounded-[12px] p-4 text-left transition-[background-color,border-color,box-shadow,transform] duration-150 ease-out hover:shadow-[0px_4px_16px_0px_rgba(0,0,0,0.03)]';

export const NewManagerCard = observer(function NewManagerCard({
  model,
}: {
  model: WorkbenchModel;
}) {
  const iconRef = useRef<HTMLSpanElement>(null);
  const cardRef = useRef<HTMLButtonElement>(null);
  const [menuWidth, setMenuWidth] = useState<number>();

  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const update = () => {
      // 弹窗宽度完全等于卡片物理总外宽 clientWidth
      setMenuWidth(el.clientWidth);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <NewManagerMenu
      model={model}
      placement='bottom-start'
      contentWidth={menuWidth}
      triggerRef={iconRef}
      onOpenMenu={() => logManagerTeamClick('new_manager')}
      onManagerCreated={(created, source) =>
        source
          ? logManagerTeamClick('inherit_from_existing_manager', created, source)
          : logManagerTeamClick('new_blank_manager', created)
      }
    >
      <button
        ref={cardRef}
        type='button'
        className={cn(
          cardBaseClass,
          'group border border-dashed border-black/[0.08] bg-background-feed-AI-background-v2 hover:-translate-y-0.5 hover:border-black/[0.08] dark:border-white/[0.06] dark:hover:border-white/[0.06]',
        )}
      >
        <span
          ref={iconRef}
          className='flex size-10 items-center justify-center rounded-full bg-black-clear-4-v2 text-black-clear-85-v2 transition-colors duration-300'
        >
          <IncreaseIcon
            size={20}
            className='transition-transform duration-300 group-hover:rotate-90'
          />
        </span>
        <span className='flex w-full min-w-0 flex-col'>
          <span className='text-[14px] font-semibold leading-5 text-black-clear-85-v2'>
            <Trans>New manager</Trans>
          </span>
          <span className='w-full truncate text-[12px] font-normal leading-[18px] text-black-clear-45-v2'>
            <Trans>Start from scratch with a completely blank canvas</Trans>
          </span>
        </span>
      </button>
    </NewManagerMenu>
  );
});

export const ManagerTeamCard = observer(function ManagerTeamCard({
  model,
  session,
}: {
  model: WorkbenchModel;
  session: SessionModel;
}) {
  const description = personalizationStore.getSessionDescription(session.id);
  const displayName = personalizationStore.sessionRoleNameMap.has(session.id)
    ? personalizationStore.getSessionRoleName(session.id)
    : session.name;
  const sessionAvatar = personalizationStore.getSessionAvatar(session.id);
  const project = appController.managerSession.project;
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [dropdownPos, setDropdownPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [configureOpen, setConfigureOpen] = useState(false);

  const handleOpen = useCallback(() => {
    const ms = appController.managerSession;
    ms.setManagerManualUnread(session.id, false);
    void ms.switchSession(session.id, null);
    model.openMain('manager-session', { id: session.id });
    model.setSidebarCatalog('managers');
  }, [model, session.id]);

  const handleConfigure = useCallback(
    (e: MouseEvent) => {
      e.stopPropagation();
      logManagerTeamClick('configure', session);
      setConfigureOpen(true);
    },
    [session],
  );

  const handleMore = useCallback(
    (e: MouseEvent) => {
      e.stopPropagation();
      logManagerTeamClick('more_menu', session);
      const rect = e.currentTarget.getBoundingClientRect();
      setDropdownPos({ x: rect.right, y: rect.bottom });
      setDropdownOpen(true);
    },
    [session],
  );

  const handleDuplicate = useCallback(async () => {
    setDropdownOpen(false);
    logManagerTeamClick('duplicate_manager', session);
    const managerSession = appController.managerSession;
    const currentCount = managerSession.sidebarSessionItems.length;
    if (currentCount >= 20) {
      appViewModel.showErrorToast(
        t`Limit reached`,
        new Error(t`You have reached the maximum limit of 20 managers.`),
      );
      return;
    }
    const workspace = managerSession.workspace;
    if (!workspace) return;
    try {
      const userId = appController.user.userId;
      if (!userId) return;
      const newSession = workspace.addSession(
        await ipcService.projects.createManagerSession(userId, session.id),
      );
      if (!newSession) return;
      // Seed the per-session role name synchronously so the manager view does
      // not briefly show the stale global personalization role name (the
      // inherited source manager's name) before the async SOUL.md read resolves.
      personalizationStore.setSessionRoleName(newSession.id, newSession.name);
      // Seed the per-session avatar before opening the view, so the header
      // avatar does not briefly fall back to the global personalization avatar
      // before the async personalization read resolves. The avatar is assigned
      // (randomly) by the backend when the session workspace is materialized.
      try {
        const personalization = await ipcService.file.readManagerPersonalizationForSession(
          newSession.id,
        );
        personalizationStore.setSessionRoleName(
          newSession.id,
          personalization.roleName || newSession.name,
        );
        personalizationStore.setSessionAvatar(
          newSession.id,
          personalization.avatar || 'green',
          personalization.customAvatar ?? '',
        );
      } catch {
        // Keep the synchronous role-name seed above as the fallback.
      }
      workspace.selectSession(newSession.id);
      void managerSession.switchSession(newSession.id, null);
      model.setSidebarCatalog('managers');
      model.openMain('manager-session', { id: newSession.id });
    } catch (error) {
      appViewModel.showErrorToast(t`Failed to duplicate manager`, error);
    }
  }, [session, model]);

  const handleDelete = useCallback(async () => {
    setDropdownOpen(false);
    logManagerTeamClick('delete_manager', session);
    if (!project) return;
    await project.deleteSession(session.id);
  }, [project, session]);

  return (
    <>
      <div
        role='button'
        tabIndex={0}
        onClick={handleOpen}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') handleOpen();
        }}
        className={cn(
          cardBaseClass,
          'group border-[0.5px] border-black/[0.08] bg-background-feed-AI-background-v2 hover:-translate-y-0.5 hover:border-black/[0.08] dark:border-white/[0.06] dark:hover:border-white/[0.06]',
        )}
      >
        <div className='flex items-start justify-between'>
          <div className='flex size-10 shrink-0 items-center justify-center'>
            {sessionAvatar?.avatarColor === 'custom' && sessionAvatar?.customAvatar ? (
              <img
                src={sessionAvatar.customAvatar}
                alt='avatar'
                className='size-10 rounded-full object-cover'
              />
            ) : (
              <PresetAvatar avatar={sessionAvatar?.avatarColor as AvatarColor} size={40} />
            )}
          </div>
          <div className='flex items-center gap-1'>
            <IconButton
              icon={<SettingsIcon size={16} />}
              size={24}
              tooltip={t`Configure`}
              placement='top'
              onClick={handleConfigure}
            />
            <IconButton
              icon={<MoreIcon size={16} />}
              size={24}
              tooltip={`${t`Copy`} / ${t`Delete`}`}
              placement='top'
              aria-label={t`More`}
              onClick={handleMore}
            />
          </div>
        </div>
        <div className='flex min-w-0 flex-col'>
          <span className='truncate text-[14px] font-semibold leading-5 text-black-clear-85-v2'>
            {displayName}
          </span>
          <span className='w-full truncate text-[12px] font-normal leading-[18px] text-black-clear-45-v2'>
            {description ||
              t`I'm your personal Project Manager. Tell me your goal, and I'll handle the rest.`}
          </span>
        </div>
      </div>
      {createPortal(
        <Popover
          placement='bottom-end'
          isOpen={dropdownOpen}
          onOpenChange={setDropdownOpen}
          offset={3}
        >
          <PopoverTrigger>
            <div
              className='pointer-events-none fixed'
              style={{ width: 1, height: 1, left: dropdownPos.x, top: dropdownPos.y }}
            />
          </PopoverTrigger>
          <MenuPopoverContent>
            <MenuItem
              icon={<CopyIcon size={12} />}
              label={t`Duplicate Manager`}
              onClick={handleDuplicate}
            />
            <MenuItem
              icon={<DeleteIcon size={12} />}
              label={t`Delete`}
              onClick={handleDelete}
            />
          </MenuPopoverContent>
        </Popover>,
        document.body,
      )}
      <ManagerConfigureModal
        isOpen={configureOpen}
        onClose={() => setConfigureOpen(false)}
        session={session}
      />
    </>
  );
});
