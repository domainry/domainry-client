import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Popover, PopoverContent, PopoverTrigger } from '@verdent/design';
import { observer } from 'mobx-react-lite';
import { ChevronRight } from 'lucide-react';
import {
  type ComponentProps,
  type ReactNode,
  type RefObject,
  useCallback,
  useState,
} from 'react';

import type { AvatarColor } from '@/components/SettingsPage/AnimatedAvatar';
import { PresetAvatar } from '@/components/SettingsPage/PresetAvatar';
import { appController } from '@/models/AppController';
import { personalizationStore } from '@/models/PersonalizationStore';
import type { SessionModel } from '@/models/SessionModel';
import { ipcService } from '@/services/IPCService';

import { appViewModel } from '../AppViewModel';
import { logSidebarClick } from './SidebarView/logSidebar';
import type { WorkbenchModel } from './WorkbenchModel';

type PopoverPlacement = ComponentProps<typeof Popover>['placement'];
type PopoverTriggerRef = ComponentProps<typeof Popover>['triggerRef'];

interface NewManagerMenuProps {
  model: WorkbenchModel;
  children: ReactNode;
  placement?: PopoverPlacement;
  contentWidth?: number;
  triggerRef?: RefObject<HTMLElement | null>;
  /**
   * Optional callbacks so callers (e.g. the Manager Team page) can attach
   * their own telemetry without polluting the shared sidebar usage.
   * `onManagerCreated` fires after the new manager session is created, so the
   * caller can report the freshly created manager id/name. `source` is the
   * inherited-from manager when the user chose "Inherit from existing Manager".
   */
  onOpenMenu?: () => void;
  onManagerCreated?: (created: SessionModel, source?: SessionModel) => void;
}

/**
 * Shared "New Manager" dropdown menu used by the sidebar manager list and the
 * Manager Team page card. Offers two ways to create a manager: a blank one or
 * one that inherits memory from an existing manager.
 */
export const NewManagerMenu = observer(function NewManagerMenu({
  model,
  children,
  placement = 'bottom-start',
  contentWidth = 323,
  triggerRef,
  onOpenMenu,
  onManagerCreated,
}: NewManagerMenuProps) {
  const managerSession = appController.managerSession;
  const managerSessions = managerSession.managerSessions;
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [showInheritManagers, setShowInheritManagers] = useState(false);

  const createManager = useCallback(
    async (source?: SessionModel) => {
      setIsMenuOpen(false);
      setShowInheritManagers(false);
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
        const createdData = userId
          ? await ipcService.projects.createManagerSession(userId, source?.id)
          : undefined;
        const session = createdData
          ? workspace.addSession(createdData)
          : await workspace.createSession({ initialStatus: 'completed' });
        if (!session) return;
        // Seed the per-session role name synchronously so the manager view does
        // not briefly fall back to the stale global personalization role name
        // (e.g. the inherited source manager's name) before the async SOUL.md
        // read resolves. session.name already equals the freshly written SOUL
        // role name for a newly created/inherited manager.
        personalizationStore.setSessionRoleName(session.id, session.name);
        // Seed the per-session avatar synchronously from the create response so
        // the sidebar/list item and header never render the default 'green'
        // fallback before the async personalization read resolves. The avatar is
        // assigned (randomly) by the backend when the session workspace is
        // materialized and returned inline by createManagerSession.
        if (createdData?.avatar) {
          personalizationStore.setSessionAvatar(
            session.id,
            createdData.avatar,
            createdData.customAvatar ?? '',
          );
        }
        try {
          const personalization = await ipcService.file.readManagerPersonalizationForSession(
            session.id,
          );
          personalizationStore.setSessionRoleName(
            session.id,
            personalization.roleName || session.name,
          );
          // Only overwrite with the read-back avatar when it is this session's
          // own explicit avatar. A fallback avatar (global default, often
          // 'green') must not clobber the authoritative random avatar seeded
          // synchronously above from the create response.
          if (!personalization.avatarFromFallback) {
            personalizationStore.setSessionAvatar(
              session.id,
              personalization.avatar || 'green',
              personalization.customAvatar ?? '',
            );
          }
        } catch {
          // Keep the synchronous role-name/avatar seeds above as the fallback.
        }
        workspace.selectSession(session.id);
        managerSession.selectGatewayChannel(null);
        model.openMain('manager-session', { id: session.id });
        model.setSidebarCatalog('managers');
        onManagerCreated?.(session, source);
      } catch (error) {
        appViewModel.showErrorToast(t`Failed to create manager`, error);
      }
    },
    [managerSession, model, onManagerCreated],
  );

  const handleCreateBlankManager = useCallback(() => {
    logSidebarClick({ target: 'new_blank_manager' });
    void createManager();
  }, [createManager]);

  const handleInheritFromManager = useCallback(
    (source: SessionModel) => {
      logSidebarClick({ target: 'inherit_from_exist_manager' });
      void createManager(source);
    },
    [createManager],
  );

  const handleSetMenuOpen = useCallback(
    (open: boolean) => {
      if (open) {
        logSidebarClick({ target: 'new_manager_button' });
        onOpenMenu?.();
      }
      setIsMenuOpen(open);
      if (!open) setShowInheritManagers(false);
    },
    [onOpenMenu],
  );

  return (
    <Popover
      triggerScaleOnOpen={false}
      isOpen={isMenuOpen}
      onOpenChange={handleSetMenuOpen}
      placement={placement}
      // HeroUI's React 19-compatible runtime still publishes the pre-19
      // non-null RefObject signature. Keep the nullable truth in our API and
      // narrow only at this third-party boundary.
      triggerRef={triggerRef as PopoverTriggerRef}
    >
      {triggerRef ? (
        <span
          style={{ display: 'contents' }}
          onClick={() => handleSetMenuOpen(!isMenuOpen)}
          onKeyDown={event => {
            if (event.key === 'Enter' || event.key === ' ') handleSetMenuOpen(!isMenuOpen);
          }}
        >
          {children}
        </span>
      ) : (
        <PopoverTrigger>{children}</PopoverTrigger>
      )}
      <PopoverContent className='border-0 bg-transparent p-0 shadow-none'>
        <div
          style={{
            width: contentWidth,
            minWidth: contentWidth,
            maxWidth: contentWidth,
            ...(triggerRef ? { marginLeft: -16 } : {}),
          }}
          className='popover-dropdown flex flex-col gap-[2px] rounded-[12px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-user-background-v2 p-[6px] shadow-[0px_4px_8px_0px_rgba(0,0,0,0.05)]'
        >
          <button
            type='button'
            className='flex w-full min-w-0 max-w-full flex-col items-start rounded-[8px] p-[6px] text-left transition-colors hover:bg-black-clear-4-v2'
            onMouseDown={event => event.preventDefault()}
            onClick={handleCreateBlankManager}
          >
            <span className='text-[13px] leading-5 text-black-clear-85-v2'>
              <Trans>New blank Manager</Trans>
            </span>
            <span className='whitespace-normal break-words text-[11px] leading-[16px] text-black-clear-45-v2'>
              <Trans>Start fresh with no inherited memory</Trans>
            </span>
          </button>
          <Popover
            isOpen={showInheritManagers}
            onOpenChange={open => {
              if (!open) setShowInheritManagers(false);
            }}
            placement='right-start'
            triggerScaleOnOpen={false}
            offset={10}
          >
            <PopoverTrigger>
              <button
                type='button'
                className='flex w-full min-w-0 max-w-full items-center gap-[6px] rounded-[8px] p-[6px] text-left transition-colors hover:bg-black-clear-4-v2'
                onMouseDown={event => event.preventDefault()}
                onClick={() => setShowInheritManagers(prev => !prev)}
              >
                <span className='flex min-w-0 flex-1 flex-col'>
                  <span className='text-[12px] leading-[18px] text-black-clear-85-v2'>
                    <Trans>Inherit from existing Manager</Trans>
                  </span>
                  <span className='whitespace-normal break-words text-[11px] leading-[16px] text-black-clear-45-v2'>
                    <Trans>Memory can be inherited while context stays isolated</Trans>
                  </span>
                </span>
                <ChevronRight
                  size={14}
                  className='text-clear-600 flex-none'
                />
              </button>
            </PopoverTrigger>
            <PopoverContent className='border-0 bg-transparent p-0 shadow-none'>
              <div className='flex max-h-[300px] w-[180px] flex-col overflow-y-auto rounded-[10px] border-[0.5px] border-border-clear-10-6-v2 bg-background-deck-overlay-modal-v2 p-[6px] shadow-[0px_4px_8px_0px_rgba(0,0,0,0.1)]'>
                {managerSessions.length > 0 ? (
                  managerSessions.map(session => {
                    const sa = personalizationStore.getSessionAvatar(session.id);
                    const color = sa?.avatarColor || 'green';
                    const custom = sa?.customAvatar || '';
                    const displayName = personalizationStore.sessionRoleNameMap.has(session.id)
                      ? personalizationStore.getSessionRoleName(session.id)
                      : session.name;
                    return (
                      <button
                        key={session.id}
                        type='button'
                        className='flex h-[32px] w-full items-center gap-[8px] rounded-[4px] px-[6px] py-[3px] text-left text-[12px] leading-[18px] text-black-clear-85-v2 hover:bg-black-clear-4-v2'
                        onClick={() => handleInheritFromManager(session)}
                      >
                        <div className='flex size-4 shrink-0 items-center justify-center'>
                          {color === 'custom' && custom ? (
                            <img
                              src={custom}
                              alt='avatar'
                              className='size-4 rounded-full object-cover'
                            />
                          ) : (
                            <PresetAvatar avatar={color as AvatarColor} size={16} />
                          )}
                        </div>
                        <span className='min-w-0 flex-1 truncate'>{displayName}</span>
                      </button>
                    );
                  })
                ) : (
                  <div className='px-[6px] py-[5px] text-[11px] leading-[16px] text-black-clear-45-v2'>
                    <Trans>No managers available</Trans>
                  </div>
                )}
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </PopoverContent>
    </Popover>
  );
});
