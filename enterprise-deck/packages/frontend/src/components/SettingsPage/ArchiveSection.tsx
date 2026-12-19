import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import {
  ArchiveIcon,
  CloudIcon,
  DeleteIcon,
  Document3Icon,
  Folder2Icon,
  MoreIcon,
  ReduceIcon,
  SearchIcon,
  UnarchiveIcon,
} from '@verdent/design/icons';
import { cn, IconButton, Input, OverlayScroll, Popover, PopoverTrigger, Tooltip } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useRef, useState } from 'react';

import { PresetAvatar, type AvatarColor } from '@/components/SettingsPage/PresetAvatar';
import { personalizationStore } from '@/models/PersonalizationStore';
import { ipcService } from '@/services/IPCService';
import { appController } from '../../models/AppController';
import type { ProjectModel } from '../../models/ProjectModel';
import type { SessionModel } from '../../models/SessionModel';
import type { WorkspaceModel } from '../../models/WorkspaceModel';
import { CatalogTabs } from '../Sidebar/CatalogTabs';
import { MenuItem, MenuPopoverContent } from '../Sidebar/MenuItem';
import { type ArchiveDetailTarget, ArchiveSessionDetail } from './ArchiveSessionDetail';
import {
  settingsCatalogTabsClassName,
  settingsSearchInputClassNames,
} from './SettingsComponents';
import './ArchiveSection.css';

const PROJECT_VISIBLE_LIMIT = 4;
type ArchiveTab = 'managers' | 'projects';

interface ArchiveSectionProps {
  initialTab?: ArchiveTab;
  initialDetail?: { workspaceKey: string; sessionId?: string };
  managersVisible?: boolean;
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

function formatCompactTime(ms: number): string {
  const diff = Math.max(Date.now() - ms, 0);
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return `${Math.max(seconds, 1)}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo`;
  return `${Math.floor(months / 12)}y`;
}

function matchesQuery(text: string, query: string) {
  return text.toLowerCase().includes(query.toLowerCase());
}

/**
 * Settings section for managing archived managers and project tasks.
 * Shares the archive data source with the sidebar archived panel.
 */
export const ArchiveSection = observer(function ArchiveSection({
  initialTab,
  initialDetail,
  managersVisible = true,
}: ArchiveSectionProps) {
  useLingui();
  const normalizeTab = useCallback(
    (tab: ArchiveTab | undefined): ArchiveTab =>
      managersVisible && tab !== 'projects' ? 'managers' : 'projects',
    [managersVisible],
  );
  const [activeTab, setActiveTab] = useState<ArchiveTab>(() => normalizeTab(initialTab));
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedGroupKeys, setExpandedGroupKeys] = useState<Set<string>>(() => new Set());
  const [detailTarget, setDetailTarget] = useState<ArchiveDetailTarget | null>(null);

  useEffect(() => {
    if (!initialDetail) return;
    setActiveTab('projects');
    setSearchQuery('');
    setExpandedGroupKeys(new Set([initialDetail.workspaceKey]));
    const project = [...appController.projects,].find(
      candidate => candidate.workspaces.some(workspace => workspace.key === initialDetail.workspaceKey),
    );
    const workspace = project?.workspaces.find(candidate => candidate.key === initialDetail.workspaceKey);
    const session = workspace?.archivedSessions.find(candidate => candidate.id === initialDetail.sessionId);
    setDetailTarget(project && workspace && session
      ? { project, workspace, session, title: session.name }
      : null);
  }, [initialDetail]);

  useEffect(() => {
    if (!managersVisible && activeTab === 'managers') {
      setActiveTab('projects');
    }
  }, [activeTab, managersVisible]);

  const query = searchQuery.trim();

  const managerItems: ArchivedManagerItem[] = (() => {
    const project = appController.managerSession.project ?? undefined;
    const items: ArchivedManagerItem[] = (
      appController.managerSession.workspace?.archivedSessions ?? []
    ).map(session => ({
      kind: 'manager',
      project,
      session,
    }));
    items.sort(byRecentSession);
    if (!query) return items;
    return items.filter(item => {
      const displayName =
        item.kind === 'manager' && item.session.gatewayChannelId
          ? appController.managerSession.getGatewayTargetForSession(item.session.id) ||
            item.session.name
          : item.session.name;
      return matchesQuery(displayName, query);
    });
  })();

  const workspaceGroups: WorkspaceArchiveGroup[] = [
    ...appController.projects,
  ]
    .flatMap(project => {
      const nonVirtualWorkspaces = project.workspaces.filter(workspace => !workspace.isVirtual);
      const workspaceCount = nonVirtualWorkspaces.length;
      return nonVirtualWorkspaces.map(workspace => {
        const displayName = getArchiveGroupDisplayName(project, workspace, workspaceCount > 1);
        let items = workspace.archivedSessions
          .map(session => ({
            kind: 'project' as const,
            project,
            workspace,
            session,
          }))
          .sort(byRecentSession);
        if (query && !matchesQuery(displayName, query)) {
          items = items.filter(item => matchesQuery(item.session.name, query));
        }
        return {
          key: workspace.key,
          project,
          workspace,
          displayName,
          items,
        };
      });
    })
    .filter(group => group.items.length > 0)
    .sort((a, b) => getSessionTime(b.items[0].session) - getSessionTime(a.items[0].session));

  const hasActiveTabItems =
    activeTab === 'managers' ? managerItems.length > 0 : workspaceGroups.length > 0;

  /** On first load, land on the first tab that actually has archived items. */
  const didAutoSelectTabRef = useRef(false);
  useEffect(() => {
    if (!initialTab) return;
    didAutoSelectTabRef.current = true;
    setActiveTab(normalizeTab(initialTab));
  }, [initialTab, normalizeTab]);

  useEffect(() => {
    if (didAutoSelectTabRef.current || query) return;
    if ((managersVisible ? managerItems.length : 0) === 0 && workspaceGroups.length === 0) return;
    didAutoSelectTabRef.current = true;
    if (!managersVisible || managerItems.length === 0) {
      setActiveTab('projects');
    }
  }, [managerItems.length, managersVisible, workspaceGroups.length, query]);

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

  const handleCloseDetail = useCallback(() => setDetailTarget(null), []);

  const handleUnarchiveFromDetail = useCallback(() => {
    if (!detailTarget) return;
    void detailTarget.project.unarchiveSession(detailTarget.session.id);
    setDetailTarget(null);
  }, [detailTarget]);

  if (detailTarget) {
    return (
      <ArchiveSessionDetail
        target={detailTarget}
        onBack={handleCloseDetail}
        onUnarchive={handleUnarchiveFromDetail}
      />
    );
  }

  return (
    <div className='flex h-full min-h-0 min-w-0 flex-col gap-6'>
      {/* Toolbar: tabs + search */}
      <div className='archive-settings-toolbar min-w-0 shrink-0'>
        <div className='archive-settings-toolbar-row'>
          <CatalogTabs
            tabs={managersVisible ? (['managers', 'projects'] as const) : (['projects'] as const)}
            active={activeTab}
            onChange={setActiveTab}
            labels={{
              managers: <Trans>Managers</Trans>,
              projects: <Trans>Projects</Trans>,
            }}
            className={cn('archive-settings-toolbar-tabs', settingsCatalogTabsClassName)}
          />
          <Input
            placeholder={t`Search`}
            data-testid='archive-section-search'
            value={searchQuery}
            onValueChange={setSearchQuery}
            startContent={<SearchIcon className='w-4 h-4 text-black-clear-45-v2' />}
            className='archive-settings-toolbar-search min-w-[120px] w-full'
            classNames={settingsSearchInputClassNames}
          />
        </div>
      </div>

      <OverlayScroll mode='thin' className='min-h-0 flex-1 pb-5'>
      {!hasActiveTabItems ? (
        <div
          className='flex flex-col items-center justify-center px-4 text-center'
          style={{ minHeight: 'calc((74px + 8px) * 5 - 8px)' }}
        >
          {query ? (
            <SearchIcon size={24} className='mb-3 text-black-clear-25-v2' />
          ) : (
            <ArchiveIcon size={24} className='mb-3 text-black-clear-25-v2' />
          )}
          <p className='text-[13px] leading-5 text-black-clear-45-v2'>
            {query ? <Trans>No results</Trans> : <Trans>No archived tasks</Trans>}
          </p>
          <p className='mt-1 text-[12px] leading-[18px] text-black-clear-35-v2'>
            {query ? (
              <Trans>Try adjusting your search or scope filters</Trans>
            ) : (
              managersVisible ? (
                <Trans>Archived managers and tasks will appear here</Trans>
              ) : (
                <Trans>Archived project tasks will appear here</Trans>
              )
            )}
          </p>
        </div>
      ) : activeTab === 'managers' ? (
        <div className='flex flex-col overflow-hidden rounded-[12px] border-[0.5px] border-black-clear-8-v2 bg-white dark:bg-black-clear-4-v2'>
          {managerItems.map((item, index) => (
            <div key={item.session.id}>
              {index > 0 && <div className='mx-3 h-0 border-t-[0.5px] border-black-clear-8-v2' />}
              <ArchivedManagerRow item={item} onViewDetail={setDetailTarget} />
            </div>
          ))}
        </div>
      ) : (
        <div className='flex flex-col gap-6'>
          {workspaceGroups.map(group => {
            const expanded = expandedGroupKeys.has(group.key);
            const visibleItems = expanded
              ? group.items
              : group.items.slice(0, PROJECT_VISIBLE_LIMIT);
            const hiddenCount = group.items.length - visibleItems.length;

            return (
              <div key={group.key} className='group/archive-group flex flex-col gap-2.5'>
                <div className='flex items-center gap-2 text-black-clear-85-v2'>
                  <ArchiveGroupIcon project={group.project} workspace={group.workspace} />
                  <span className='min-w-0 flex-1 truncate text-sm font-semibold leading-[22px]'>
                    {group.displayName}
                  </span>
                  <ArchiveGroupMenu group={group} />
                </div>
                <div className='flex flex-col overflow-hidden rounded-[12px] border-[0.5px] border-black-clear-8-v2 bg-white dark:bg-black-clear-4-v2'>
                  {visibleItems.map((item, index) => (
                    <div key={item.session.id}>
                      {index > 0 && <div className='mx-3 h-0 border-t-[0.5px] border-black-clear-8-v2' />}
                      <ArchivedTaskRow item={item} onViewDetail={setDetailTarget} />
                    </div>
                  ))}
                  {group.items.length > PROJECT_VISIBLE_LIMIT && (
                    <>
                      <div className='mx-3 h-0 border-t-[0.5px] border-black-clear-8-v2' />
                      <button
                        type='button'
                        className='flex h-10 items-center gap-2 rounded-b-[12px] px-3 text-left text-black-clear-45-v2 hover:bg-black-clear-4-v2 hover:text-black-clear-65-v2'
                        onClick={() => toggleGroup(group.key)}
                      >
                        {hiddenCount > 0 ? (
                          <MoreIcon className='size-3.5 shrink-0' />
                        ) : (
                          <ReduceIcon className='size-3.5 shrink-0' />
                        )}
                        <span className='text-xs leading-[18px]'>
                          {hiddenCount > 0 ? <Trans>More</Trans> : <Trans>Show less</Trans>}
                        </span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      </OverlayScroll>
    </div>
  );
});

const ArchiveGroupIcon = observer(function ArchiveGroupIcon({
  project,
  workspace,
}: {
  project: ProjectModel;
  workspace: WorkspaceModel;
}) {
  const className = 'size-4 shrink-0';
  if (project.type === 'remote') {
    return <CloudIcon className={className} />;
  }
  if (workspace.type === 'base') {
    return <Folder2Icon className={className} />;
  }
  return <Document3Icon className={className} />;
});

const ArchiveGroupMenu = observer(function ArchiveGroupMenu({
  group,
}: {
  group: WorkspaceArchiveGroup;
}) {
  useLingui();
  const [isOpen, setIsOpen] = useState(false);

  const handleUnarchiveAll = useCallback(() => {
    setIsOpen(false);
    for (const item of group.items) {
      void group.project.unarchiveSession(item.session.id);
    }
  }, [group]);

  const handleDeleteAll = useCallback(() => {
    setIsOpen(false);
    for (const item of group.items) {
      void group.project.deleteSession(item.session.id);
    }
  }, [group]);

  return (
    <Popover placement='bottom-end' offset={6} isOpen={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger>
        <IconButton
          size='sm'
          data-testid={`archive-group-more-${group.key}`}
          className='h-6 min-w-6 shrink-0 rounded-[6px] p-0 data-[hover=true]:bg-black-clear-6-v2'
          icon={<MoreIcon size={16} className='text-black-clear-65-v2' />}
        />
      </PopoverTrigger>
      <MenuPopoverContent>
        <MenuItem
          icon={<UnarchiveIcon size={14} />}
          label={t`Unarchive All`}
          onClick={handleUnarchiveAll}
        />
        <MenuItem
          icon={<DeleteIcon size={14} />}
          label={t`Delete all`}
          onClick={handleDeleteAll}
        />
      </MenuPopoverContent>
    </Popover>
  );
});

const RowActions = observer(function RowActions({
  session,
  onUnarchive,
  onDelete,
}: {
  session: SessionModel;
  onUnarchive: () => void;
  onDelete: () => void;
}) {
  useLingui();
  return (
    <div className='flex h-6 shrink-0 items-center'>
      <span className='text-xs leading-[18px] text-black-clear-45-v2 group-hover:hidden'>
        {formatCompactTime(getSessionTime(session))}
      </span>
      <div
        className='hidden items-center gap-1 group-hover:flex'
        onClick={event => event.stopPropagation()}
      >
        <Tooltip content={t`Unarchive`} placement='top'>
          <IconButton
            size='sm'
            className='h-6 min-w-6 rounded-[6px] p-0 data-[hover=true]:bg-black-clear-6-v2'
            icon={<UnarchiveIcon size={14} className='text-black-clear-65-v2' />}
            onPress={onUnarchive}
          />
        </Tooltip>
        <Tooltip content={t`Cannot be recovered after deletion`} placement='top'>
          <IconButton
            size='sm'
            className='h-6 min-w-6 rounded-[6px] p-0 data-[hover=true]:bg-black-clear-6-v2'
            icon={<DeleteIcon size={14} className='text-black-clear-65-v2' />}
            onPress={onDelete}
          />
        </Tooltip>
      </div>
    </div>
  );
});

const ArchivedManagerRow = observer(function ArchivedManagerRow({
  item,
  onViewDetail,
}: {
  item: ArchivedManagerItem;
  onViewDetail: (target: ArchiveDetailTarget) => void;
}) {
  useLingui();
  const { session } = item;
  const sessionAvatar = personalizationStore.getSessionAvatar(session.id);
  const displayName = session.gatewayChannelId
    ? appController.managerSession.getGatewayTargetForSession(session.id) || session.name
    : session.name;
  const subtitle = session.sidebarPreviewText || t`Hey! I'm your personal project manager.`;

  useEffect(() => {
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
  }, [session.id]);

  const handleUnarchive = useCallback(() => {
    void item.project?.unarchiveSession(session.id);
  }, [item, session.id]);

  const handleDelete = useCallback(() => {
    void item.project?.deleteSession(session.id);
  }, [item, session.id]);

  const workspace = appController.managerSession.workspace;
  const handleViewDetail =
    item.project && workspace
      ? () =>
          onViewDetail({
            session,
            project: item.project as ProjectModel,
            workspace,
            title: displayName,
          })
      : undefined;

  return (
    <div
      className={cn(
        'group flex items-center gap-3 p-3 transition-colors hover:bg-black-clear-2-v2',
        handleViewDetail && 'cursor-pointer',
      )}
      onClick={handleViewDetail}
      onKeyDown={event => {
        if (!handleViewDetail || event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handleViewDetail();
        }
      }}
      role={handleViewDetail ? 'button' : undefined}
      tabIndex={handleViewDetail ? 0 : undefined}
      aria-label={handleViewDetail ? t`View ${displayName}` : undefined}
    >
      <div className='flex size-7 shrink-0 items-center justify-center'>
        {sessionAvatar?.avatarColor === 'custom' && sessionAvatar?.customAvatar ? (
          <img
            src={sessionAvatar.customAvatar}
            alt='avatar'
            className='size-7 rounded-full object-cover'
          />
        ) : (
          <PresetAvatar avatar={(sessionAvatar?.avatarColor || 'green') as AvatarColor} size={28} />
        )}
      </div>
      <div className='flex min-w-0 flex-1 flex-col justify-center gap-0.5'>
        <span className='min-w-0 truncate text-sm font-semibold leading-[22px] text-black-clear-85-v2'>
          {displayName}
        </span>
        <span className='min-w-0 truncate text-xs leading-[18px] text-black-clear-45-v2'>
          {subtitle}
        </span>
      </div>
      <RowActions
        session={session}
        onUnarchive={handleUnarchive}
        onDelete={handleDelete}
      />
    </div>
  );
});

const ArchivedTaskRow = observer(function ArchivedTaskRow({
  item,
  onViewDetail,
}: {
  item: ArchivedProjectItem;
  onViewDetail: (target: ArchiveDetailTarget) => void;
}) {
  useLingui();
  const { session } = item;

  const handleUnarchive = useCallback(() => {
    void item.project.unarchiveSession(session.id);
  }, [item, session.id]);

  const handleDelete = useCallback(() => {
    void item.project.deleteSession(session.id);
  }, [item, session.id]);

  const handleViewDetail = useCallback(() => {
    onViewDetail({
      session,
      project: item.project,
      workspace: item.workspace,
      title: session.name,
    });
  }, [item, session, onViewDetail]);

  return (
    <div
      className='group flex cursor-pointer items-center gap-3 px-3 py-3 transition-colors hover:bg-black-clear-2-v2'
      onClick={handleViewDetail}
      onKeyDown={event => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handleViewDetail();
        }
      }}
      role='button'
      tabIndex={0}
      aria-label={t`View ${session.name}`}
    >
      <span className='min-w-0 flex-1 truncate text-sm leading-[22px] text-black-clear-85-v2'>
        {session.name}
      </span>
      <RowActions
        session={session}
        onUnarchive={handleUnarchive}
        onDelete={handleDelete}
      />
    </div>
  );
});
