import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import {
  ClosureIcon,
  CloudIcon,
  DeleteIcon,
  Document3Icon,
  Folder2Icon,
  MoreIcon,
  UnarchiveIcon,
} from '@verdent/design/icons';
import { cn, IconButton, Popover, PopoverTrigger } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { PresetAvatar, type AvatarColor } from '@/components/SettingsPage/PresetAvatar';
import { personalizationStore } from '@/models/PersonalizationStore';
import { ipcService } from '@/services/IPCService';
import { appController } from '../../models/AppController';
import type { ProjectModel } from '../../models/ProjectModel';
import type { SessionModel } from '../../models/SessionModel';
import type { WorkspaceModel } from '../../models/WorkspaceModel';
import { LogEntry } from '../../services/LogEntry';
import { telemetryService } from '../../services/TelemetryService';
import type { WorkbenchModel } from '../Workbench/WorkbenchModel';
import { CatalogTabs } from './CatalogTabs';
import { MenuItem, MenuPopoverContent } from './MenuItem';

const PROJECT_VISIBLE_LIMIT = 4;
type ArchiveTab = 'managers' | 'projects';

// Sidebar (119) click telemetry. Inlined here instead of importing the
// SidebarView helper to keep the Desktop Workbench import boundary clean.
function logSidebarUnarchive(target: 'manager_unarchive' | 'task_unarchive') {
  try {
    const managerSession = appController.managerSession;
    const session = managerSession.session;
    const selectedChannel = managerSession.selectedGatewayChannel;
    const activeProject = appController.activeProject;
    const activeWorkspace = activeProject?.activeWorkspace;
    const activeTaskSession = activeProject?.activeSession;
    telemetryService.log(LogEntry.sidebarPanel, {
      from: 'manager',
      page: 'left_sidebar',
      type: 'click',
      target,
      ext: {
        manager_info: {
          name: session?.name ?? '',
          session_id: session?.id ?? '',
          channel: selectedChannel?.channelType ?? 'manager',
        },
        project_info: {
          project_name: activeProject?.name ?? '',
          task_name: activeTaskSession?.name ?? '',
          session_id: activeTaskSession?.id ?? '',
          worktree_name: activeWorkspace?.name ?? '',
          worktree_id: activeWorkspace?.id ?? '',
        },
      },
    } as const);
  } catch (error) {
    console.warn('Sidebar panel telemetry error:', error);
  }
}

interface ArchivedSessionPanelProps {
  model?: WorkbenchModel;
  project?: ProjectModel;
  onClose: () => void;
  className?: string;
}

type ArchivedManagerItem = {
  kind: 'manager';
  session: SessionModel;
  project?: ProjectModel;
};

type ArchivedProjectItem = {
  kind: 'project';
  project: ProjectModel;
  workspace: WorkspaceModel;
  session: SessionModel;
};

type ArchivedItem = ArchivedManagerItem | ArchivedProjectItem;

type WorkspaceArchiveGroup = {
  key: string;
  project: ProjectModel;
  workspace: WorkspaceModel;
  displayName: string;
  items: ArchivedProjectItem[];
};

function getSessionTime(session: SessionModel) {
  return new Date(session.runStartedAt || session.createdAt).getTime();
}

function byRecentSession(a: { session: SessionModel }, b: { session: SessionModel }) {
  return getSessionTime(b.session) - getSessionTime(a.session);
}

function getArchiveGroupDisplayName(
  project: ProjectModel,
  workspace: WorkspaceModel,
  hasMultipleWorkspaces: boolean,
) {
  if (project.type === 'remote') return project.name;
  if (hasMultipleWorkspaces && workspace.type !== 'base')
    return `${project.name} · ${workspace.name}`;
  return project.name;
}

export const ArchivedSessionPanel = observer(
  ({ model, project: legacyProject, onClose, className }: ArchivedSessionPanelProps) => {
    useLingui();
    const [expandedGroupKeys, setExpandedGroupKeys] = useState<Set<string>>(() => new Set());
    const [activeTab, setActiveTab] = useState<ArchiveTab>('managers');

    const managerItems: ArchivedManagerItem[] = (() => {
      const project = appController.managerSession.project ?? undefined;
      return (appController.managerSession.workspace?.archivedSessions ?? []).map(session => ({
        kind: 'manager',
        project,
        session,
      }));
    })();

    const workspaceGroups: WorkspaceArchiveGroup[] = (
      legacyProject
        ? [legacyProject]
        : [...appController.projects,]
    )
      .flatMap(project => {
        const nonVirtualWorkspaces = project.workspaces.filter(workspace => !workspace.isVirtual);
        const workspaceCount = nonVirtualWorkspaces.length;
        return nonVirtualWorkspaces.map(workspace => {
          const items = workspace.archivedSessions
            .map(session => ({
              kind: 'project' as const,
              project,
              workspace,
              session,
            }))
            .sort(byRecentSession);
          return {
            key: workspace.key,
            project,
            workspace,
            displayName: getArchiveGroupDisplayName(project, workspace, workspaceCount > 1),
            items,
          };
        });
      })
      .filter(group => group.items.length > 0)
      .sort((a, b) => getSessionTime(b.items[0].session) - getSessionTime(a.items[0].session));

    const hasArchivedItems = managerItems.length > 0 || workspaceGroups.length > 0;
    const hasActiveTabItems =
      activeTab === 'managers' ? managerItems.length > 0 : workspaceGroups.length > 0;

    const toggleGroup = useCallback((key: string) => {
      setExpandedGroupKeys(prev => {
        const next = new Set(prev);
        if (next.has(key)) {
          next.delete(key);
        } else {
          next.add(key);
        }
        return next;
      });
    }, []);

    return (
      <div
        className={cn(
          'flex h-[420px] w-[220px] flex-col overflow-hidden text-black-clear-85-v2',
          className,
        )}
      >
        <div className='flex h-[36px] shrink-0 items-center gap-2 px-[6px]'>
          <span className='min-w-0 flex-1 truncate text-[14px] font-medium leading-[22px] text-black-clear-85-v2'>
            <Trans>Archived</Trans>
          </span>
          <IconButton
            size='sm'
            className='h-[24px] min-w-[24px] rounded-[6px] p-0 data-[hover=true]:bg-black-clear-4-v2'
            icon={<ClosureIcon size={14} className='text-black-clear-65-v2' />}
            onPress={onClose}
          />
        </div>

        <div className='flex min-h-0 flex-1 flex-col gap-[6px] overflow-hidden pt-[6px]'>
          <CatalogTabs
            tabs={['managers', 'projects'] as const}
            active={activeTab}
            onChange={setActiveTab}
            labels={{
              managers: <Trans>Managers</Trans>,
              projects: <Trans>Projects</Trans>,
            }}
            className='mr-[6px] shrink-0 rounded-[8px] [&>div:first-child]:rounded-[6px]'
          />

          <div className='min-h-0 flex-1 overflow-y-auto pb-[6px] pr-[6px]'>
            {!hasArchivedItems || !hasActiveTabItems ? (
              <div className='flex min-h-[48px] items-center justify-center px-[6px] text-center text-[12px] leading-[18px] text-black-clear-45-v2'>
                <Trans>No archived tasks</Trans>
              </div>
            ) : (
              <>
                {activeTab === 'managers' && (
                  <div className='flex flex-col gap-[6px]'>
                    {managerItems.map(item => (
                      <ArchivedSessionItem
                        key={item.session.id}
                        item={item}
                        model={model}
                        onClose={onClose}
                      />
                    ))}
                  </div>
                )}

                {activeTab === 'projects' && (
                  <div className='flex flex-col gap-[6px]'>
                    {workspaceGroups.map(group => {
                      const expanded = expandedGroupKeys.has(group.key);
                      const visibleItems = expanded
                        ? group.items
                        : group.items.slice(0, PROJECT_VISIBLE_LIMIT);
                      const hiddenCount = group.items.length - visibleItems.length;

                      return (
                        <div key={group.key} className='flex flex-col'>
                          <ArchiveGroupHeader group={group} />
                          {visibleItems.map(item => (
                            <ArchivedSessionItem
                              key={item.session.id}
                              item={item}
                              model={model}
                              onClose={onClose}
                            />
                          ))}
                          {hiddenCount > 0 && !expanded && (
                            <button
                              type='button'
                              className='flex h-[30px] items-center gap-2 rounded-lg px-1.5 text-left text-black-clear-45-v2 hover:bg-black-clear-4-v2 hover:text-black-clear-65-v2'
                              onClick={() => toggleGroup(group.key)}
                            >
                              <MoreIcon className='size-3.5 shrink-0' />
                              <span className='text-xs leading-[18px]'>
                                <Trans>More</Trans>
                              </span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    );
  },
);

const ArchiveGroupIcon = observer(function ArchiveGroupIcon({
  project,
  workspace,
}: {
  project: ProjectModel;
  workspace: WorkspaceModel;
}) {
  const className = 'size-3.5 shrink-0';
  if (project.type === 'remote') {
    return <CloudIcon className={className} />;
  }
  if (workspace.type === 'base') {
    return <Folder2Icon className={className} />;
  }
  return <Document3Icon className={className} />;
});

const ArchivedSessionItem = observer(function ArchivedSessionItem({
  item,
  model,
  onClose,
  indented = false,
}: {
  item: ArchivedItem;
  model?: WorkbenchModel;
  onClose: () => void;
  indented?: boolean;
}) {
  useLingui();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState<{ x: number; y: number } | null>(null);
  const isMenuOpen = menuPosition !== null;
  const { session } = item;
  const sessionAvatar = personalizationStore.getSessionAvatar(session.id);
  const displayName =
    item.kind === 'manager' && session.gatewayChannelId
      ? appController.managerSession.getGatewayTargetForSession(session.id) || session.name
      : session.name;
  const subtitle =
    item.kind === 'manager'
      ? session.sidebarPreviewText || t`Hey! I'm your personal project manager.`
      : `${item.project.name}${item.workspace.type !== 'base' ? ` · ${item.workspace.name}` : ''}`;

  useEffect(() => {
    if (item.kind !== 'manager') return;
    let cancelled = false;
    void ipcService.file.readManagerPersonalizationForSession(session.id).then(snapshot => {
      if (cancelled) return;
      personalizationStore.setSessionAvatar(
        session.id,
        snapshot.avatar || 'green',
        snapshot.customAvatar,
      );
    });
    return () => {
      cancelled = true;
    };
  }, [item.kind, session.id]);

  const openSession = useCallback(() => {
    if (item.kind === 'manager') {
      model?.openMain('manager-session', { id: session.id });
    } else if (model) {
      model.openProjectTaskRoute({
        projectId: item.project.id,
        projectSource: item.project.sourceKind,
        workspaceId: item.workspace.id,
        taskId: session.id,
      });
    } else {
      item.project.selectSession(session.id);
    }
  }, [item, model, session.id]);

  const handleUnarchive = useCallback(() => {
    setMenuPosition(null);
    logSidebarUnarchive(item.kind === 'manager' ? 'manager_unarchive' : 'task_unarchive');
    if (item.kind === 'project') {
      void item.project.unarchiveSession(session.id);
      return;
    }
    void item.project?.unarchiveSession(session.id);
  }, [item, session.id]);

  const handleDelete = useCallback(() => {
    setMenuPosition(null);
    if (item.kind === 'project') {
      void item.project.deleteSession(session.id);
      return;
    }
    void item.project?.deleteSession(session.id);
  }, [item, session.id]);

  return (
    <div
      className={cn(
        'group flex cursor-pointer items-center gap-2 rounded-[8px] px-[6px] text-black-clear-85-v2 hover:bg-black-clear-4-v2',
        item.kind === 'manager' ? 'h-[48px]' : 'h-[32px] py-[4px] pl-[26px]',
        indented && 'pl-1.5',
        isMenuOpen && 'bg-black-clear-6-v2',
      )}
      onClick={openSession}
      onMouseEnter={() => setMenuOpen(true)}
      onMouseLeave={() => {
        if (!isMenuOpen) {
          setMenuOpen(false);
        }
      }}
    >
      {item.kind === 'manager' ? (
        <div className='flex size-7 shrink-0 items-center justify-center'>
          {sessionAvatar?.avatarColor === 'custom' && sessionAvatar?.customAvatar ? (
            <img
              src={sessionAvatar.customAvatar}
              alt='avatar'
              className='size-7 rounded-full object-cover'
            />
          ) : (
            <PresetAvatar
              avatar={(sessionAvatar?.avatarColor || 'green') as AvatarColor}
              size={28}
            />
          )}
        </div>
      ) : null}
      <div className='flex min-w-0 flex-1 flex-col justify-center'>
        <span className='min-w-0 truncate text-[13px] leading-5 text-black-clear-85-v2'>
          {displayName}
        </span>
        {item.kind === 'manager' ? (
          <span className='min-w-0 truncate text-[12px] leading-[18px] text-black-clear-45-v2'>
            {subtitle}
          </span>
        ) : null}
      </div>
      <div className={cn('shrink-0 items-center', menuOpen || isMenuOpen ? 'flex' : 'hidden')}>
        <button
          type='button'
          className='flex size-5 items-center justify-center rounded-[3px] hover:bg-black-clear-6-v2'
          onClick={e => {
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            setMenuPosition(prev => (prev ? null : { x: rect.right + 6, y: rect.top }));
          }}
        >
          <MoreIcon size={14} className='text-black-clear-85-v2' />
        </button>
        <ArchivedItemMenu
          isOpen={isMenuOpen}
          position={menuPosition}
          onOpenChange={open => {
            if (!open) setMenuPosition(null);
          }}
          onUnarchive={handleUnarchive}
          onDelete={handleDelete}
        />
      </div>
    </div>
  );
});

const ArchivedItemMenu = observer(function ArchivedItemMenu({
  isOpen,
  position,
  onOpenChange,
  onUnarchive,
  onDelete,
  unarchiveLabel,
  deleteLabel,
}: {
  isOpen: boolean;
  position: { x: number; y: number } | null;
  onOpenChange: (open: boolean) => void;
  onUnarchive: (e: React.MouseEvent) => void;
  onDelete: (e: React.MouseEvent) => void;
  unarchiveLabel?: string;
  deleteLabel?: string;
}) {
  if (!position) return null;

  return createPortal(
    <Popover placement='right-start' offset={6} isOpen={isOpen} onOpenChange={onOpenChange}>
      <PopoverTrigger>
        <div
          className='fixed pointer-events-none'
          style={{ left: position.x, top: position.y, width: 1, height: 1 }}
        />
      </PopoverTrigger>
      <MenuPopoverContent>
        <MenuItem
          icon={<UnarchiveIcon size={14} />}
          label={unarchiveLabel ?? t`Unarchive`}
          onClick={onUnarchive}
        />
        <MenuItem
          icon={<DeleteIcon size={14} />}
          label={deleteLabel ?? t`Delete`}
          onClick={onDelete}
        />
      </MenuPopoverContent>
    </Popover>,
    document.body,
  );
});

const ArchiveGroupHeader = observer(function ArchiveGroupHeader({
  group,
}: {
  group: WorkspaceArchiveGroup;
}) {
  useLingui();
  const [menuHovered, setMenuHovered] = useState(false);
  const [menuPosition, setMenuPosition] = useState<{ x: number; y: number } | null>(null);
  const isMenuOpen = menuPosition !== null;

  const handleUnarchiveAll = useCallback(() => {
    setMenuPosition(null);
    logSidebarUnarchive('task_unarchive');
    for (const item of group.items) {
      void group.project.unarchiveSession(item.session.id);
    }
  }, [group]);

  const handleDeleteAll = useCallback(() => {
    setMenuPosition(null);
    for (const item of group.items) {
      void group.project.deleteSession(item.session.id);
    }
  }, [group]);

  return (
    <div
      className={cn(
        'group flex h-[20px] items-center gap-2 px-[6px] rounded-lg text-black-clear-45-v2',
        isMenuOpen && 'bg-black-clear-6-v2',
      )}
      onMouseEnter={() => setMenuHovered(true)}
      onMouseLeave={() => {
        if (!isMenuOpen) {
          setMenuHovered(false);
        }
      }}
    >
      <ArchiveGroupIcon project={group.project} workspace={group.workspace} />
      <span className='min-w-0 flex-1 truncate text-[13px] leading-[18px]'>
        {group.displayName}
      </span>
      <div className={cn('shrink-0 items-center', menuHovered || isMenuOpen ? 'flex' : 'hidden')}>
        <button
          type='button'
          className='flex size-5 items-center justify-center rounded-[3px] hover:bg-black-clear-6-v2'
          onClick={e => {
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            setMenuPosition(prev => (prev ? null : { x: rect.right + 6, y: rect.top }));
          }}
        >
          <MoreIcon size={14} className='text-black-clear-85-v2' />
        </button>
        <ArchivedItemMenu
          isOpen={isMenuOpen}
          position={menuPosition}
          onOpenChange={open => {
            if (!open) setMenuPosition(null);
          }}
          onUnarchive={handleUnarchiveAll}
          onDelete={handleDeleteAll}
          unarchiveLabel={t`Unarchive All`}
          deleteLabel={t`Delete all`}
        />
      </div>
    </div>
  );
});
