type ProjectChannelProvider = 'slack' | 'feishu' | 'telegram' | 'whatsapp' | 'dingtalk';
import { useWorkspaceCollapseSync } from './useWorkspaceCollapseSync';
/** Sidebar project and workspace section rendering. */
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Popover, PopoverContent, PopoverTrigger } from '@verdent/design';
import {
  ArchiveIcon,
  ArrowDownAIcon,
  CheckIcon,
  DeleteIcon,
  DiagonalCollapseIcon,
  DiagonalExpandIcon,
  EditPlanWindowIcon,
  Folder2Icon,
  Folder3Icon,
  ForkIcon,
  IncreaseIcon,
  MoreIcon,
  PinIconOutline,
  ReduceIcon,
  SetUpIcon,
  SshLinkOffIcon,
  UnpinIcon,
  UnreadMessagesIcon,
} from '@verdent/design/icons';
import { IconButton, Tooltip } from '@verdent/design/v2';
import clsx from 'clsx';
import { ChevronDown, ChevronRight, LoaderCircle } from 'lucide-react';
import { comparer, computed } from 'mobx';
import { observer } from 'mobx-react-lite';
import {
  forwardRef,
  type HTMLAttributes,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { FixedSizeList, type ListChildComponentProps } from 'react-window';
import { DND_MIME_TYPES, type ProjectDragData } from '../../../constants/dndPolicy';
import {
  FeishuColorIcon,
  SlackColorIcon,
  TelegramColorIcon,
  WhatsappColorIcon,
} from '../../../generated/icons';
import { appController } from '../../../models/AppController';
import type { ProjectModel } from '../../../models/ProjectModel';
import type { SessionModel } from '../../../models/SessionModel';
import type { SidebarSessionHierarchyRow } from '../../../models/workspaceSessionHierarchy';
import { ipcService } from '../../../services/IPCService';
import { isMac } from '../../../utils/platform';
import { appViewModel } from '../../AppViewModel';
import { DingTalkColorIcon } from '../../common/DingTalkColorIcon';
import { MenuDivider, MenuItem, MenuPopoverContent } from '../../common/PopoverMenu';
import { ProjectListIcon } from '../../common/ProjectListIcon';
import { ProjectSettingsModal } from '../../ProjectPage/ProjectSettingsModal';
import { showArchiveSuccessMessage } from '../../showArchiveSuccessMessage';
import { useWorkbenchLayoutTransition } from '../WorkbenchLayoutTransition';
import type { WorkbenchModel } from '../WorkbenchModel';
import { logSidebarClick } from './logSidebar';
import type { Grouping, ListView, SortBy, WorkspaceGroup } from './ProjectsSectionModel';
import {
  MAX_VISIBLE_SESSIONS,
  ProjectsSectionModel,
} from './ProjectsSectionModel';
import { useSidebarProjectReveal } from './useSidebarProjectReveal';

async function archiveTaskWithFeedback(project: ProjectModel, sessionId: string): Promise<void> {
  try {
    await project.archiveSession(sessionId);
    showArchiveSuccessMessage('task');
  } catch (error) {
    appViewModel.showErrorToast(t`Failed to archive task`, error);
  }
}

export interface StickyProjectInfo {
  name: string;
  workspaceName?: string;
  type: 'remote' | 'local' | 'cloud';
  workspaceType: string;
  group: WorkspaceGroup;
  projectPinned: boolean;
  onProjectPinnedChange: (pinned: boolean) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}

interface Props {
  model: WorkbenchModel;
  onStickyChange?: (info: StickyProjectInfo | null) => void;
  onDeleteWorkspace: (group: WorkspaceGroup) => Promise<void>;
  onDeleteProject?: (group: WorkspaceGroup) => void;
  onArchiveProject?: (group: WorkspaceGroup) => void;
}

type BoundChannel = {
  provider: ProjectChannelProvider;
  label: string;
  gatewayChannelId: string;
  icon: React.FC<{ className?: string }>;
};

type LinkedChannelSession = {
  id: string;
  gatewayChannelId: string;
  workspaceId: string;
  latestActivityAt: number;
};

type SessionContextMenuState = {
  session: SessionModel;
  x: number;
  y: number;
  isLongRunChild: boolean;
};

type SidebarMenuOwner = {
  groupKey: string;
  type: 'project' | 'session';
};

const SIDEBAR_MENU_OPEN_EVENT = 'verdent:sidebar-menu-open';

function dispatchSidebarMenuOpen(owner: SidebarMenuOwner): void {
  window.dispatchEvent(new CustomEvent<SidebarMenuOwner>(SIDEBAR_MENU_OPEN_EVENT, { detail: owner }));
}

const SESSION_ROW_HEIGHT = 32;
const SESSION_ROW_VIRTUAL_GAP = 3;
const SESSION_ROW_VIRTUAL_SIZE = SESSION_ROW_HEIGHT + SESSION_ROW_VIRTUAL_GAP;
const SESSION_PAGE_SIZE = 10;
const touchStartYByElement = new WeakMap<HTMLDivElement, number>();

function canScrollVertically(element: HTMLDivElement, deltaY: number): boolean {
  if (deltaY === 0) return false;
  const { scrollTop, scrollHeight, clientHeight } = element;
  if (scrollHeight <= clientHeight) return false;
  if (deltaY < 0) return scrollTop > 0;
  return scrollTop + clientHeight < scrollHeight - 1;
}

const VirtualSessionListOuter = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  function VirtualSessionListOuter({ onWheel, onTouchStart, onTouchMove, ...props }, ref) {
    return (
      <div
        {...props}
        ref={ref}
        onWheel={event => {
          if (canScrollVertically(event.currentTarget, event.deltaY)) {
            event.stopPropagation();
          }
          onWheel?.(event);
        }}
        onTouchStart={event => {
          const touch = event.touches[0];
          if (touch) {
            touchStartYByElement.set(event.currentTarget, touch.clientY);
          }
          onTouchStart?.(event);
        }}
        onTouchMove={event => {
          const touch = event.touches[0];
          const startY = touchStartYByElement.get(event.currentTarget);
          if (touch && startY !== undefined) {
            const deltaY = startY - touch.clientY;
            if (canScrollVertically(event.currentTarget, deltaY)) {
              event.stopPropagation();
            }
            touchStartYByElement.set(event.currentTarget, touch.clientY);
          }
          onTouchMove?.(event);
        }}
      />
    );
  },
);

const PROJECT_CHANNEL_META: Record<
  ProjectChannelProvider,
  { label: string; icon: React.FC<{ className?: string }> }
> = {
  slack: { label: 'Link Slack', icon: SlackColorIcon },
  feishu: { label: 'Link Lark', icon: FeishuColorIcon },
  telegram: { label: 'Link Telegram', icon: TelegramColorIcon },
  dingtalk: { label: 'Link DingTalk', icon: DingTalkColorIcon },
  whatsapp: { label: 'Link WhatsApp', icon: WhatsappColorIcon },
};

function getProjectChannelGatewayId(provider: ProjectChannelProvider, projectId: number): string {
  return `${provider}:project:${projectId}`;
}

function getLinkedChannelMatchRank(
  sessionGatewayChannelId: string | null | undefined,
  channelGatewayChannelId: string,
): number {
  if (!sessionGatewayChannelId) return 0;
  if (sessionGatewayChannelId === channelGatewayChannelId) return 1;
  if (sessionGatewayChannelId.startsWith(`${channelGatewayChannelId}:`)) return 2;
  return 0;
}

function toTimestamp(value: Date | string | number | null | undefined): number {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  return new Date(value).getTime() || 0;
}

function getLinkedChannelSessionActivityAt(session: SessionModel): number {
  return (
    toTimestamp(session.runStartedAt) ||
    toTimestamp(session.updatedAt) ||
    toTimestamp(session.createdAt)
  );
}

function findLinkedChannelSession(
  projectId: number,
  gatewayChannelId: string,
  cachedSessions: Map<number, LinkedChannelSession[]>,
): LinkedChannelSession | undefined {
  return cachedSessions
    .get(projectId)
    ?.filter(session => getLinkedChannelMatchRank(session.gatewayChannelId, gatewayChannelId) > 0)
    .sort((left, right) => {
      const rankDiff =
        getLinkedChannelMatchRank(right.gatewayChannelId, gatewayChannelId) -
        getLinkedChannelMatchRank(left.gatewayChannelId, gatewayChannelId);
      if (rankDiff !== 0) return rankDiff;
      return right.latestActivityAt - left.latestActivityAt;
    })[0];
}

function collectLinkedChannelSessions(
  projects: readonly ProjectModel[],
): Map<number, LinkedChannelSession[]> {
  const linkedSessions = new Map<number, LinkedChannelSession[]>();
  for (const project of projects) {
    const sessions: LinkedChannelSession[] = [];
    for (const workspace of project.workspaces) {
      for (const session of workspace.projectSidebar.getLinkedSessions()) {
        if (!session.gatewayChannelId) continue;
        sessions.push({
          id: session.id,
          gatewayChannelId: session.gatewayChannelId,
          workspaceId: workspace.id,
          latestActivityAt: getLinkedChannelSessionActivityAt(session),
        });
      }
    }
    if (sessions.length > 0) {
      linkedSessions.set(project.id, sessions);
    }
  }
  return linkedSessions;
}

const SessionStatusIcon = observer(function SessionStatusIcon({
  session,
}: {
  session: SessionModel;
}) {
  const { status, unread } = session;

  if (status === 'running') {
    return <LoaderCircle className='size-3 shrink-0 animate-spin-slow text-default-500' />;
  }
  if (status === 'pending') {
    return <div className='mx-0.5 size-1 shrink-0 rounded-full bg-warning-500' />;
  }
  if (status === 'error' && unread) {
    return <div className='mx-0.5 size-1 shrink-0 rounded-full bg-danger-500' />;
  }
  if (status === 'completed' && unread) {
    return <div className='mx-0.5 size-1 shrink-0 rounded-full bg-success-500' />;
  }
  return null;
});

function formatCompactTime(date: Date | string | number | null | undefined): string {
  if (!date) return '';
  const now = Date.now();
  const target =
    typeof date === 'number'
      ? date
      : typeof date === 'string'
        ? new Date(date).getTime()
        : date.getTime();
  if (Number.isNaN(target)) return '';
  const diffMs = now - target;
  const minutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (minutes < 1) return t`now`;
  if (minutes < 60) return `${minutes}m`;
  if (hours < 24) return `${hours}h`;
  if (days < 30) return `${days}d`;
  return `${Math.floor(days / 30)}mo`;
}

const SessionItem = observer(function SessionItem({
  session,
  pinned,
  project,
  model,
  renaming,
  onRenameComplete,
  isLongRunParent = false,
  isLongRunChild = false,
  expanded = false,
  onToggleExpand,
}: {
  session: SessionModel;
  pinned: boolean;
  project: ProjectModel;
  model: WorkbenchModel;
  renaming?: boolean;
  onRenameComplete?: () => void;
  isLongRunParent?: boolean;
  isLongRunChild?: boolean;
  expanded?: boolean;
  onToggleExpand?: () => void;
}) {
  useLingui();
  const renameInputRef = useRef<HTMLInputElement>(null);
  const sessionNameRef = useRef(session.name);
  sessionNameRef.current = session.name;
  const [renameValue, setRenameValue] = useState(session.name);

  useEffect(() => {
    if (renaming) {
      setRenameValue(sessionNameRef.current);
      if (renameInputRef.current) {
        renameInputRef.current.focus();
        renameInputRef.current.select();
      }
    }
  }, [renaming]);

  const handleRenameSubmit = useCallback(async () => {
    const trimmed = renameValue.trim();
    if (trimmed && trimmed !== session.name) {
      await session.updateName(trimmed);
    }
    onRenameComplete?.();
  }, [renameValue, session, onRenameComplete]);

  const { status, unread } = session;
  const hasStatus =
    status === 'running' ||
    status === 'pending' ||
    (status === 'error' && unread) ||
    (status === 'completed' && unread);
  const canPin = !isLongRunChild;
  const pinButton = pinned ? (
    <Tooltip content={t`Unpin`} placement='top'>
      <span
        className='flex size-4 cursor-pointer items-center justify-center text-black-clear-45-v2 hover:text-black-clear-85-v2'
        onClick={e => {
          e.stopPropagation();
          session.setPinState(false);
        }}
      >
        <PinIconOutline className='size-4 shrink-0 group-hover:hidden' />
        <UnpinIcon className='hidden size-4 shrink-0 group-hover:block' />
      </span>
    </Tooltip>
  ) : (
    <Tooltip content={t`Pin`} placement='top'>
      <span
        className='hidden size-4 cursor-pointer items-center justify-center text-black-clear-45-v2 hover:text-black-clear-85-v2 group-hover:flex'
        onClick={e => {
          e.stopPropagation();
          session.setPinState(true);
        }}
      >
        <PinIconOutline className='size-4 shrink-0 -rotate-45 [span:hover>&]:rotate-0' />
      </span>
    </Tooltip>
  );

  return (
    <div className='flex w-full items-center gap-2'>
      {/* Leading slot: pin icon or placeholder */}
      <div className='flex size-4 shrink-0 items-center justify-center'>
        {canPin ? (
          pinButton
        ) : isLongRunChild ? (
          <span
            className='size-1 rounded-full bg-black-clear-25-v2 group-hover:bg-black-clear-45-v2'
            aria-hidden='true'
          />
        ) : null}
      </div>

      {/* Session name */}
      {renaming ? (
        <input
          ref={renameInputRef}
          className='flex-1 min-w-0 h-[18px] rounded-[2px] border-[0.5px] border-black-clear-6-v2 bg-transparent px-1 text-[13px] leading-5 text-black-clear-85-v2 outline-none'
          value={renameValue}
          onChange={e => setRenameValue(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') renameInputRef.current?.blur();
            if (e.key === 'Escape') {
              setRenameValue(session.name);
              // defer blur to next tick so state update is applied first
              setTimeout(() => renameInputRef.current?.blur(), 0);
            }
          }}
          onBlur={handleRenameSubmit}
          onClick={e => e.stopPropagation()}
        />
      ) : (
        // TODO: drag-task-disabled — task drag-to-chatbox is temporarily disabled.
        <div className='flex min-w-0 flex-1 items-center gap-1.5'>
          <span className='min-w-0 flex-1 truncate text-[14px] leading-[22px]'>{session.name}</span>
          {isLongRunParent && (
            <Tooltip
              content={expanded ? t`Collapse Goal mode tasks` : t`Expand Goal mode tasks`}
              placement='top'
            >
              <button
                type='button'
                className='flex shrink-0 items-center gap-0.5 rounded-[3px] border border-[rgba(168,85,247,0.18)] bg-[rgba(168,85,247,0.12)] px-1 text-[10px] font-medium leading-4 text-purple-500 hover:bg-[rgba(168,85,247,0.2)] dark:text-purple-300'
                onClick={e => {
                  e.stopPropagation();
                  onToggleExpand?.();
                }}
              >
                <Trans>Deep</Trans>
                {expanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
              </button>
            </Tooltip>
          )}
        </div>
      )}

      {/* Right: time + fork + archive, visible on hover (hidden while loading) */}
      {!renaming && status !== 'running' && (
        <div className='hidden shrink-0 items-center gap-2 group-hover:flex'>
          <span className='text-[13px] leading-5 text-black-clear-45-v2'>
            {formatCompactTime(session.runStartedAt || session.createdAt)}
          </span>
          {session.parentSessionId && (
            <ForkIcon className='size-4 shrink-0 text-black-clear-45-v2' />
          )}
          <Tooltip content={t`Archive`} placement='top'>
            <span
              className='flex size-4 cursor-pointer items-center justify-center text-black-clear-45-v2 hover:text-black-clear-85-v2'
              onClick={e => {
                e.stopPropagation();
                const currentRoute = model.explicitActiveRoute;
                logSidebarClick({ target: 'task_archive' });
                void archiveTaskWithFeedback(project, session.id);
                if (
                  currentRoute?.kind === 'project-task' &&
                  (currentRoute.projectSource ?? 'local') === project.sourceKind &&
                  currentRoute.taskId === session.id
                ) {
                  model.openMain('new-task', {});
                }
              }}
            >
              <ArchiveIcon className='size-4' />
            </span>
          </Tooltip>
        </div>
      )}

      {/* Status icon (end of row) */}
      {hasStatus && (
        <div className='flex size-4 shrink-0 items-center justify-center'>
          <SessionStatusIcon session={session} />
        </div>
      )}
    </div>
  );
});

const SessionContextMenu = observer(function SessionContextMenu({
  session,
  project,
  model,
  position,
  isLongRunChild = false,
  onClose,
  onRename,
}: {
  session: SessionModel;
  project: ProjectModel;
  model: WorkbenchModel;
  position: { x: number; y: number };
  isLongRunChild?: boolean;
  onClose: () => void;
  onRename: () => void;
}) {
  useLingui();

  useEffect(() => {
    const handleScroll = () => onClose();
    document.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', handleScroll, true);
  }, [onClose]);

  return createPortal(
    <Popover
      placement='bottom-start'
      offset={0}
      shouldFlip
      isOpen
      onOpenChange={open => {
        if (!open) onClose();
      }}
    >
      <PopoverTrigger>
        <div
          className='pointer-events-none fixed size-px'
          style={{ left: position.x, top: position.y }}
        />
      </PopoverTrigger>
      <MenuPopoverContent className='min-w-[200px]'>
        {/* LongRun child rows hide the inline pin affordance, so hide the
            corresponding right-click entry too to keep the two surfaces
            consistent (a pinned child would otherwise sort above its
            parent with no visible way to unpin it). */}
        {!isLongRunChild && (
          <MenuItem
            icon={
              session.pinned ? (
                <UnpinIcon className='size-3.5 shrink-0' />
              ) : (
                <PinIconOutline className='size-3.5 shrink-0' />
              )
            }
            label={session.pinned ? t`Unpin` : t`Pin`}
            onClick={() => {
              session.setPinState(!session.pinned);
              onClose();
            }}
          />
        )}
        <MenuItem
          icon={<UnreadMessagesIcon className='size-3.5 shrink-0' />}
          label={session.unread ? t`Mark as Read` : t`Mark as Unread`}
          onClick={() => {
            if (session.unread) {
              session.markAsRead({ manual: true });
            } else {
              session.markAsUnread();
            }
            onClose();
          }}
        />
        <MenuDivider />
        <MenuItem
          icon={<EditPlanWindowIcon className='size-3.5 shrink-0' />}
          label={t`Rename`}
          onClick={() => {
            onClose();
            onRename();
          }}
        />
        <MenuItem
          icon={<ArchiveIcon className='size-3.5 shrink-0' />}
          label={t`Archive`}
          onClick={() => {
            const currentRoute = model.explicitActiveRoute;
            logSidebarClick({ target: 'task_archive' });
            void archiveTaskWithFeedback(project, session.id);
            onClose();
            if (
              currentRoute?.kind === 'project-task' &&
              (currentRoute.projectSource ?? 'local') === project.sourceKind &&
              currentRoute.taskId === session.id
            ) {
              model.openMain('new-task', {});
            }
          }}
        />
        <MenuItem
          icon={<DeleteIcon className='size-3.5 shrink-0' />}
          label={t`Delete`}
          onClick={async () => {
            onClose();
            const result = await ipcService.client.showDialog({
              type: 'warning',
              title: t`Delete task`,
              message: t`Delete task` + ` "${session.name}"?`,
              detail: t`This will permanently delete this task and all its chat history.`,
              buttons: [t`Delete`, t`Cancel`],
              cancelId: 1,
            });
            if (result.response === 0) {
              logSidebarClick({ target: 'task_delete' });
              project.deleteSession(session.id);
            }
          }}
        />
      </MenuPopoverContent>
    </Popover>,
    document.body,
  );
});

type SessionRowViewProps = {
  row: SidebarSessionHierarchyRow<SessionModel>;
  group: WorkspaceGroup;
  model: WorkbenchModel;
  activeSessionId?: string;
  renamingSessionId: string | null;
  expandedLongRunSessionIds: ReadonlySet<string>;
  onToggleLongRun: (sessionId: string) => void;
  onSelectSession: (session: SessionModel) => void;
  onOpenContextMenu: (state: SessionContextMenuState) => void;
  onRenameComplete: () => void;
  height?: number;
};

const SessionRowView = observer(function SessionRowView({
  row,
  group,
  model,
  activeSessionId,
  renamingSessionId,
  expandedLongRunSessionIds,
  onToggleLongRun,
  onSelectSession,
  onOpenContextMenu,
  onRenameComplete,
}: SessionRowViewProps) {
  const session = row.session;
  const isActive = activeSessionId === session.id;
  const isLongRunParent = row.kind === 'session' && row.isLongRunParent;
  const isChildSession = row.kind === 'longrun-child';

  return (
    <Tooltip
      content={
        <div className='flex flex-col'>
          <span>{session.name}</span>
          <span className='text-black-clear-45-v2'>{group.workspace.path}</span>
        </div>
      }
      placement='right'
      triggerClassName='block w-full'
      classNames={{ base: 'max-w-none' }}
      isDisabled={renamingSessionId === session.id}
    >
      <div
        className={`group relative box-border flex h-[32px] w-full cursor-pointer items-center rounded-[8px] py-1.5 pr-1.5 text-black-clear-85-v2 ${
          isChildSession
            ? "pl-6 before:absolute before:left-[14px] before:top-0 before:bottom-0 before:border-l before:border-black-clear-10-v2 before:content-['']"
            : 'pl-1.5'
        } ${isActive ? 'bg-background-deck-leftbutton-v2' : 'hover:bg-background-deck-leftbutton-v2'}`}
        onMouseEnter={() => void group.workspace.prefetchSessionHistory(session.id)}
        onClick={() => onSelectSession(session)}
        onContextMenu={e => {
          e.preventDefault();
          onOpenContextMenu({
            session,
            x: e.clientX,
            y: e.clientY,
            isLongRunChild: isChildSession,
          });
        }}
      >
        <div className='min-w-0 flex-1'>
          <SessionItem
            session={session}
            pinned={session.pinned}
            project={group.project}
            model={model}
            renaming={renamingSessionId === session.id}
            onRenameComplete={onRenameComplete}
            isLongRunParent={isLongRunParent}
            isLongRunChild={isChildSession}
            expanded={isLongRunParent && expandedLongRunSessionIds.has(session.id)}
            onToggleExpand={isLongRunParent ? () => onToggleLongRun(session.id) : undefined}
          />
        </div>
      </div>
    </Tooltip>
  );
});

type VirtualSessionRowsData = {
  rows: SidebarSessionHierarchyRow<SessionModel>[];
  group: WorkspaceGroup;
  model: WorkbenchModel;
  activeSessionId?: string;
  renamingSessionId: string | null;
  expandedLongRunSessionIds: ReadonlySet<string>;
  onToggleLongRun: (sessionId: string) => void;
  onSelectSession: (session: SessionModel) => void;
  onOpenContextMenu: (state: SessionContextMenuState) => void;
  onRenameComplete: () => void;
  height?: number;
};

const VirtualSessionRow = observer(function VirtualSessionRow({
  index,
  style,
  data,
}: ListChildComponentProps<VirtualSessionRowsData>) {
  const row = data.rows[index];
  if (!row) return null;
  return (
    <div style={{ ...style, boxSizing: 'border-box', width: '100%' }}>
      <SessionRowView
        row={row}
        group={data.group}
        model={data.model}
        activeSessionId={data.activeSessionId}
        renamingSessionId={data.renamingSessionId}
        expandedLongRunSessionIds={data.expandedLongRunSessionIds}
        onToggleLongRun={data.onToggleLongRun}
        onSelectSession={data.onSelectSession}
        onOpenContextMenu={data.onOpenContextMenu}
        onRenameComplete={data.onRenameComplete}
      />
    </div>
  );
});

const VirtualizedSessionRows = observer(function VirtualizedSessionRows({
  rows,
  group,
  model,
  activeSessionId,
  renamingSessionId,
  expandedLongRunSessionIds,
  onToggleLongRun,
  onSelectSession,
  onOpenContextMenu,
  onRenameComplete,
  height: heightProp,
}: VirtualSessionRowsData) {
  const height = heightProp ?? rows.length * SESSION_ROW_VIRTUAL_SIZE;

  const itemData = useMemo<VirtualSessionRowsData>(
    () => ({
      rows,
      group,
      model,
      activeSessionId,
      renamingSessionId,
      expandedLongRunSessionIds,
      onToggleLongRun,
      onSelectSession,
      onOpenContextMenu,
      onRenameComplete,
    }),
    [
      rows,
      group,
      model,
      activeSessionId,
      renamingSessionId,
      expandedLongRunSessionIds,
      onToggleLongRun,
      onSelectSession,
      onOpenContextMenu,
      onRenameComplete,
    ],
  );

  return (
    <FixedSizeList<VirtualSessionRowsData>
      height={height}
      itemCount={rows.length}
      itemSize={SESSION_ROW_VIRTUAL_SIZE}
      itemData={itemData}
      itemKey={(index, data) => data.rows[index]?.session.id ?? index}
      overscanCount={8}
      outerElementType={VirtualSessionListOuter}
      width='100%'
      className='[scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
      style={{ outline: 'none', overflowX: 'hidden', width: '100%' }}
    >
      {VirtualSessionRow}
    </FixedSizeList>
  );
});

function WorkspaceProjectMenu({
  group,
  projectPinned,
  isOpen,
  onOpenChange,
  onProjectPinnedChange,
  onOpenSettings,
  onDeleteWorkspace,
  onDeleteProject,
  onArchiveProject,
}: {
  group: WorkspaceGroup;
  projectPinned: boolean;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onProjectPinnedChange: (pinned: boolean) => void;
  onOpenSettings: () => void;
  onDeleteWorkspace: (group: WorkspaceGroup) => Promise<void>;
  onDeleteProject?: (group: WorkspaceGroup) => void;
  onArchiveProject?: (group: WorkspaceGroup) => void;
}) {
  useLingui();
  const projectSource = group.project.sourceKind;
  const isLocalProject = true;

  return (
    <div
      className={`shrink-0 items-center gap-0.5 ${isOpen ? 'flex' : 'hidden group-hover/header:flex'}`}
    >
      <Popover
        placement='bottom-start'
        offset={4}
        triggerScaleOnOpen={false}
        isOpen={isOpen}
        onOpenChange={onOpenChange}
      >
        <PopoverTrigger>
          <div className='flex size-[16px] cursor-pointer items-center justify-center rounded-[4px] text-black-clear-45-v2 hover:text-black-clear-85-v2'>
            <Tooltip content={t`More`} placement='top'>
              <MoreIcon className='size-4' />
            </Tooltip>
          </div>
        </PopoverTrigger>
        <MenuPopoverContent className='min-w-[200px]'>
          <MenuItem
            icon={
              projectPinned ? (
                <UnpinIcon className='size-3.5 shrink-0' />
              ) : (
                <PinIconOutline className='size-3.5 shrink-0' />
              )
            }
            label={projectPinned ? t`Unpin` : t`Pin`}
            onClick={() => {
              logSidebarClick({
                target: projectPinned ? 'project_unpin' : 'project_pin',
                project_info: {
                  project_name: group.project.name,
                  worktree_name: group.workspace.name,
                  worktree_id: group.workspace.id,
                },
              });
              onProjectPinnedChange(!projectPinned);
              onOpenChange(false);
            }}
          />
          {group.project.type !== 'remote' && (
            <MenuItem
              icon={<Folder2Icon className='size-3.5 shrink-0' />}
              label={isMac() ? t`Open in Finder` : t`Open in File Explorer`}
              onClick={() => {
                logSidebarClick({ target: 'open_in_finder' });
                ipcService.fileExplorer.revealInFinder(group.workspace.path);
                onOpenChange(false);
              }}
            />
          )}
          <MenuItem
            icon={<SetUpIcon className='size-3.5 shrink-0' />}
            label={t`Project setting`}
            onClick={() => {
              logSidebarClick({ target: 'project_settings' });
              onOpenChange(false);
              onOpenSettings();
            }}
          />
          <MenuDivider />
          {(
            <MenuItem
              icon={<ArchiveIcon className='size-3.5 shrink-0' />}
              label={t`Archive chats`}
              onClick={() => {
                onOpenChange(false);
                onArchiveProject?.(group);
              }}
            />
          )}
          {(group.workspace.type !== 'base' || group.project.id !== 1) && (
            <MenuItem
              icon={<DeleteIcon className='size-3.5 shrink-0' />}
              label={group.workspace.type === 'base' ? t`Remove` : t`Delete`}
              onClick={async () => {
                onOpenChange(false);
                if (group.workspace.type === 'base' && onDeleteProject) {
                  onDeleteProject(group);
                  return;
                }
                logSidebarClick({ target: 'workspace_delete' });
                await onDeleteWorkspace(group);
              }}
            />
          )}
        </MenuPopoverContent>
      </Popover>
    </div>
  );
}

const WorkspaceGroupView = observer(function WorkspaceGroupView({
  group,
  projectPinned,
  onProjectPinnedChange,
  model,
  boundChannels,
  linkedChannelSessions,
  onDeleteWorkspace,
  onDeleteProject,
  onArchiveProject,
  globalCollapsed,
  listView,
  sortBy,
  initialCollapsed,
  initialExpanded,
  onHeaderRef,
  onCollapseChange,
  onExpandedChange,
  onSetCollapseReady,
  reserveSectionEndSpacing = false,
}: {
  group: WorkspaceGroup;
  projectPinned: boolean;
  onProjectPinnedChange: (pinned: boolean) => void;
  model: WorkbenchModel;
  boundChannels: BoundChannel[];
  linkedChannelSessions: Map<number, LinkedChannelSession[]>;
  onDeleteWorkspace: (group: WorkspaceGroup) => Promise<void>;
  onDeleteProject?: (group: WorkspaceGroup) => void;
  onArchiveProject?: (group: WorkspaceGroup) => void;
  globalCollapsed: boolean;
  listView: ListView;
  sortBy: SortBy;
  /** Per-workspace persisted collapse state. Takes precedence over `listView` on initial mount. */
  initialCollapsed?: boolean;
  initialExpanded?: boolean;
  onHeaderRef?: (el: HTMLDivElement | null) => void;
  onCollapseChange?: (collapsed: boolean) => void;
  onExpandedChange?: (expanded: boolean) => void;
  onSetCollapseReady?: (setter: (v: boolean) => void) => void;
  reserveSectionEndSpacing?: boolean;
}) {
  const runLayoutTransition = useWorkbenchLayoutTransition();
  useLingui();
  const projectSource = group.project.sourceKind;
  const isLocalProject = true;
  const isRemoteDisconnected = false;
  const isCloudDisconnected =
    false;
  const showDisconnectedHint = isCloudDisconnected;
  const [menuOpen, setMenuOpen] = useState(false);
  const [projectSettingsOpen, setProjectSettingsOpen] = useState(false);
  const [visibleSessionCount, setVisibleSessionCount] = useState(MAX_VISIBLE_SESSIONS);
  const [collapsed, setCollapsed] = useState(initialCollapsed ?? listView === 'collapse');
  const [contextMenu, setContextMenu] = useState<SessionContextMenuState | null>(null);
  const [renamingSessionId, setRenamingSessionId] = useState<string | null>(null);
  const [creatingChannelIds, setCreatingChannelIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const handleSidebarMenuOpen = (event: Event) => {
      const owner = (event as CustomEvent<SidebarMenuOwner>).detail;
      if (owner.groupKey !== group.key || owner.type !== 'project') setMenuOpen(false);
      if (owner.groupKey !== group.key || owner.type !== 'session') setContextMenu(null);
    };
    window.addEventListener(SIDEBAR_MENU_OPEN_EVENT, handleSidebarMenuOpen);
    return () => window.removeEventListener(SIDEBAR_MENU_OPEN_EVENT, handleSidebarMenuOpen);
  }, [group.key]);

  const handleProjectMenuOpenChange = useCallback(
    (open: boolean) => {
      if (open) {
        dispatchSidebarMenuOpen({ groupKey: group.key, type: 'project' });
        setContextMenu(null);
      }
      setMenuOpen(open);
    },
    [group.key],
  );
  const handleSessionContextMenuOpen = useCallback(
    (state: SessionContextMenuState) => {
      dispatchSidebarMenuOpen({ groupKey: group.key, type: 'session' });
      setMenuOpen(false);
      setContextMenu(state);
    },
    [group.key],
  );
  const handleSessionContextMenuClose = useCallback(() => {
    setContextMenu(null);
  }, []);

  const onCollapseChangeRef = useRef(onCollapseChange);
  onCollapseChangeRef.current = onCollapseChange;
  useEffect(() => {
    onCollapseChangeRef.current?.(collapsed);
  }, [collapsed]);

  const onExpandedChangeRef = useRef(onExpandedChange);
  onExpandedChangeRef.current = onExpandedChange;
  useEffect(() => {
    onExpandedChangeRef.current?.(visibleSessionCount > MAX_VISIBLE_SESSIONS);
  }, [visibleSessionCount]);

  useEffect(() => {
    if (collapsed) {
      setVisibleSessionCount(MAX_VISIBLE_SESSIONS);
    }
  }, [collapsed]);

  const onSetCollapseReadyRef = useRef(onSetCollapseReady);
  onSetCollapseReadyRef.current = onSetCollapseReady;
  useEffect(() => {
    onSetCollapseReadyRef.current?.(setCollapsed);
  }, []);

  useWorkspaceCollapseSync(globalCollapsed, listView, setCollapsed);

  // Auto-expand this group when the active main route points to a task that
  // belongs to it (e.g. after restoring the persisted route on app launch).
  const routeState = useMemo(
    () => computed(() => {
      const route = model.activeMainRoute;
      const matchesSource =
        route.kind === 'project-task' &&
        (route.projectSource ?? 'local') === projectSource;
      const matchesProject = matchesSource && route.projectId === group.project.id;
      return {
        containsActiveTask:
          matchesProject &&
          (route.workspaceId == null || route.workspaceId === group.workspace.id),
        activeSessionId: matchesProject ? route.taskId : undefined,
        activeChannelSessionId:
          matchesSource && boundChannels.some(channel =>
            findLinkedChannelSession(
              group.project.id,
              channel.gatewayChannelId,
              linkedChannelSessions,
            )?.id === route.taskId,
          ) ? route.taskId : undefined,
      };
    }, { equals: comparer.structural }),
    [model, projectSource, group.project.id, group.workspace.id, boundChannels, linkedChannelSessions],
  );
  const { containsActiveTask, activeSessionId, activeChannelSessionId } = routeState.get();
  useEffect(() => {
    if (containsActiveTask) setCollapsed(false);
  }, [containsActiveTask]);
  const [expandedLongRunSessionIdsByUser, setExpandedLongRunSessionIdsByUser] = useState<
    Set<string>
  >(() => new Set());
  const handleToggleLongRun = useCallback((sessionId: string) => {
    setExpandedLongRunSessionIdsByUser(prev => {
      const next = new Set(prev);
      if (next.has(sessionId)) {
        next.delete(sessionId);
      } else {
        next.add(sessionId);
      }
      return next;
    });
  }, []);
  const sidebarWindow = group.workspace.projectSidebar.getWindow({
    sort: sortBy,
    limit: visibleSessionCount,
    activeSessionId,
    expandedLongRunSessionIds: expandedLongRunSessionIdsByUser,
    boundGatewayChannelIds: boundChannels.map(channel => channel.gatewayChannelId),
  });
  const sessionRows = sidebarWindow.rows;
  const totalSessionCount = sidebarWindow.totalCount;
  const hasMoreSessions = visibleSessionCount < totalSessionCount;
  const canToggleSessionCount = totalSessionCount > MAX_VISIBLE_SESSIONS;
  const handleSelectSession = useCallback(
    (session: SessionModel) => {
      logSidebarClick({
        target: 'project',
        project_info: {
          project_name: group.project.name,
          task_name: session.name ?? '',
          session_id: session.id,
          worktree_name: group.workspace.name,
          worktree_id: group.workspace.id,
        },
      });
      runLayoutTransition(() => {
        if (model.openProjectTask(group.project, session.id, group.workspace.id)) {
          session.markAsRead({ manual: true });
        }
      });
    },
    [group.project, group.workspace, model, runLayoutTransition],
  );
  const openProjectTaskRoute = useCallback(
    (sessionId: string, workspaceId: string) => {
      runLayoutTransition(() => {
        const opened = model.openProjectTaskRoute({
          projectId: group.project.id,
          projectSource,
          taskId: sessionId,
          workspaceId,
        });
        if (opened) group.project.findSessionById(sessionId)?.markAsRead({ manual: true });
      });
    },
    [group.project, model, projectSource, runLayoutTransition],
  );
  const handleOpenBoundChannel = useCallback(
    async (channel: BoundChannel, linkedSession?: LinkedChannelSession) => {
      if (linkedSession) {
        openProjectTaskRoute(linkedSession.id, linkedSession.workspaceId);
        return;
      }

      if (creatingChannelIds.has(channel.gatewayChannelId)) return;

      setCreatingChannelIds(prev => {
        const next = new Set(prev);
        next.add(channel.gatewayChannelId);
        return next;
      });
      try {
        const session = await group.workspace.createSession({
          name: channel.label,
          initialStatus: 'completed',
          gatewayChannelId: channel.gatewayChannelId,
        });
        openProjectTaskRoute(session.id, group.workspace.id);
      } catch (error) {
        appViewModel.showErrorToast(t`Failed to open channel`, error);
      } finally {
        setCreatingChannelIds(prev => {
          const next = new Set(prev);
          next.delete(channel.gatewayChannelId);
          return next;
        });
      }
    },
    [creatingChannelIds, group.allSessions, group.workspace, openProjectTaskRoute],
  );
  const handleRenameComplete = useCallback(() => setRenamingSessionId(null), []);
  return (
    <div
      className={clsx(
        'flex flex-col gap-0.5',
        !collapsed || reserveSectionEndSpacing ? 'mb-3' : 'mb-[2px]',
      )}
    >
      {/* Group header */}
      <div ref={onHeaderRef}>
        <div className='group/header flex w-full items-center gap-2 rounded-lg p-1.5 pt-[0px]'>
          <ProjectListIcon
            sourceKind={projectSource}
            projectType={group.project.type}
            workspaceType={group.workspace.type}
            className='group-hover/header:text-black-clear-65-v2'
          />
          <div
            className='flex flex-1 min-w-0 cursor-pointer items-center gap-1'
            data-testid={`sidebar-project-${projectSource}-${group.project.id}-workspace-${group.workspace.id}`}
            data-project-id={group.project.id}
            data-project-source={projectSource}
            data-workspace-id={group.workspace.id}
            onClick={() => {
              if (group.allSessions.length === 0) {
                logSidebarClick({ target: 'new_task' });
                model.openMain('new-task', {
                  projectId: group.project.id,
                  workspaceId: group.workspace.id,
                  projectSource,
                });
              }
              logSidebarClick({ target: collapsed ? 'task_expand' : 'task_collapse' });
              setCollapsed(prev => !prev);
            }}
          >
            <Tooltip
              content={
                <div className='flex flex-col'>
                  <span>{group.workspace.path}</span>

                </div>
              }
              placement='right'
              triggerClassName='min-w-0 overflow-hidden'
              classNames={{ base: 'max-w-[280px] whitespace-normal break-all' }}
            >
              <span
                className='flex min-w-0 items-center gap-1 truncate text-[14px] leading-[22px] text-black-clear-55-v2 group-hover/header:text-black-clear-65-v2'
                draggable
                onDragStart={e => {
                  e.stopPropagation();
                  const dragData: ProjectDragData = {
                    projectId: group.project.id,
                    name: group.project.name,
                    path: group.workspace.path,
                    workspaceId: group.workspace.id,
                    workspaceName: group.workspace.name,
                    workspaceType: group.workspace.type,
                    branch: group.workspace.currentBranch?.name,
                  };
                  e.dataTransfer.setData(DND_MIME_TYPES.PROJECT, JSON.stringify(dragData));
                  e.dataTransfer.effectAllowed = 'copy';
                }}
              >
                {group.workspace?.type && group.workspace.type !== 'base' ? (
                  <>
                    <span className='min-w-0 max-w-fit flex-1 truncate'>{group.project.name}</span>
                    <span className='flex-none'>·</span>
                    <span className='min-w-0 max-w-fit flex-1 truncate'>
                      {group.workspace.name}
                    </span>
                  </>
                ) : (
                  <span className='min-w-0 truncate'>{group.project.name}</span>
                )}
                {group.project.type === 'remote' &&
                  ((
                    <SshLinkOffIcon className='size-3.5 shrink-0 text-status-error-error-v2' />
                  ))}

              </span>
            </Tooltip>

            <ArrowDownAIcon className={`hidden size-4 shrink-0 text-black-clear-45-v2 transition-transform group-hover/header:block ${collapsed ? '-rotate-90' : ''}`}
            />
          </div>
          {collapsed && group.runningCount > 0 && (
            <div className={`shrink-0 ${menuOpen ? 'hidden' : 'flex group-hover/header:hidden'}`}>
              <LoaderCircle className='size-3.5 animate-spin text-black-clear-45-v2' />
            </div>
          )}
          <WorkspaceProjectMenu
            group={group}
            projectPinned={projectPinned}
            isOpen={menuOpen}
            onOpenChange={handleProjectMenuOpenChange}
            onProjectPinnedChange={onProjectPinnedChange}
            onOpenSettings={() => setProjectSettingsOpen(true)}
            onDeleteWorkspace={onDeleteWorkspace}
            onDeleteProject={onDeleteProject}
            onArchiveProject={onArchiveProject}
          />
          <Tooltip
            content={t`New task`}
            placement='top'
            triggerClassName={!collapsed ? 'inline-flex' : 'hidden group-hover/header:inline-flex'}
          >
            <div
              className='flex shrink-0 size-[16px] cursor-pointer items-center justify-center rounded-[4px] text-black-clear-45-v2 hover:text-black-clear-85-v2'
              onClick={() => {
                logSidebarClick({ target: 'new_task' });
                model.openMain('new-task', {
                  projectId: group.project.id,
                  workspaceId: group.workspace.id,
                  projectSource,
                });
              }}
            >
              <IncreaseIcon className='size-4' />
            </div>
          </Tooltip>
        </div>
      </div>

      {/* Session list */}
      {!collapsed &&
        (boundChannels.length > 0 || sessionRows.length > 0 ? (
          <>
            {boundChannels.map(channel => {
              const Icon = channel.icon;
              const linkedSession = findLinkedChannelSession(
                group.project.id,
                channel.gatewayChannelId,
                linkedChannelSessions,
              );
              const isActive =
                !!linkedSession &&
                activeChannelSessionId === linkedSession.id;
              const isCreating = creatingChannelIds.has(channel.gatewayChannelId);

              return (
                <div
                  key={channel.provider}
                  className={`group relative flex h-[30px] w-full cursor-pointer items-center gap-2 rounded px-1.5 py-1.5 text-black-clear-85-v2 ${
                    isActive ? 'bg-black-clear-6-v2' : 'hover:bg-black-clear-6-v2'
                  }`}
                  onClick={() => void handleOpenBoundChannel(channel, linkedSession)}
                >
                  <div className='flex size-3.5 shrink-0 items-center justify-center'>
                    {isCreating ? (
                      <LoaderCircle className='size-3 animate-spin-slow text-black-clear-45-v2' />
                    ) : null}
                  </div>
                  <div className='flex min-w-0 flex-1 items-center gap-1.5'>
                    <Icon className='size-3.5 shrink-0' />
                    <span className='min-w-0 flex-1 truncate text-[13px] leading-5'>
                      {channel.label}
                    </span>
                  </div>
                </div>
              );
            })}
            <VirtualizedSessionRows
              rows={sessionRows}
              group={group}
              model={model}
              activeSessionId={activeSessionId}
              renamingSessionId={renamingSessionId}
              expandedLongRunSessionIds={sidebarWindow.expandedLongRunSessionIds}
              onToggleLongRun={handleToggleLongRun}
              onSelectSession={handleSelectSession}
              onOpenContextMenu={handleSessionContextMenuOpen}
              onRenameComplete={handleRenameComplete}
            />
            {canToggleSessionCount && (
              <div
                className='flex cursor-pointer items-center rounded-lg p-1.5 text-black-clear-45-v2 hover:text-black-clear-65-v2'
                onClick={() => {
                  if (hasMoreSessions) {
                    logSidebarClick({ target: 'task_more' });
                    logSidebarClick({ target: 'task_expand' });
                    setVisibleSessionCount(prev =>
                      Math.min(prev + SESSION_PAGE_SIZE, totalSessionCount),
                    );
                  } else {
                    logSidebarClick({ target: 'task_collapse' });
                    setVisibleSessionCount(MAX_VISIBLE_SESSIONS);
                  }
                }}
              >
                <span className='ml-[22px] text-[13px] leading-5'>
                  {hasMoreSessions ? <Trans>More</Trans> : <Trans>Show less</Trans>}
                </span>
              </div>
            )}
          </>
        ) : (
          <div
            className='flex cursor-pointer items-center rounded-lg p-1.5'
            onClick={() => {
              logSidebarClick({ target: 'new_task' });
              model.openMain('new-task', {
                projectId: group.project.id,
                workspaceId: group.workspace.id,
                projectSource,
              });
            }}
          >
            <span className='ml-[22px] text-[13px] leading-5 text-black-clear-45-v2'>
              <Trans>No task yet</Trans>
            </span>
          </div>
        ))}

      <ProjectSettingsModal
        project={group.project}
        isOpen={projectSettingsOpen}
        onClose={() => setProjectSettingsOpen(false)}
        workspace={group.workspace}
      />
      {contextMenu && (
        <SessionContextMenu
          session={contextMenu.session}
          project={group.project}
          model={model}
          position={{ x: contextMenu.x, y: contextMenu.y }}
          isLongRunChild={contextMenu.isLongRunChild}
          onClose={handleSessionContextMenuClose}
          onRename={() => setRenamingSessionId(contextMenu.session.id)}
        />
      )}
    </div>
  );
});

const SORT_OPTIONS: { value: SortBy }[] = [{ value: 'updated' }, { value: 'created' }];

const LIST_VIEW_OPTIONS: { value: ListView }[] = [{ value: 'expand' }, { value: 'collapse' }];

const GROUPING_OPTIONS: { value: Grouping }[] = [{ value: 'flat' }, { value: 'by-project' }];

function getSortLabel(value: SortBy): string {
  switch (value) {
    case 'updated':
      return t`Updated`;
    case 'created':
      return t`Created`;
  }
}

function getListViewLabel(value: ListView): string {
  switch (value) {
    case 'expand':
      return t`Expand`;
    case 'collapse':
      return t`Collapse`;
  }
}

function getGroupingLabel(value: Grouping): string {
  switch (value) {
    case 'flat':
      return t`Flat`;
    case 'by-project':
      return t`Group by project`;
  }
}

const ProjectsSettingsPanel = observer(function ProjectsSettingsPanel({
  vm,
  onClose,
}: {
  vm: ProjectsSectionModel;
  onClose: () => void;
}) {
  useLingui();

  return (
    <div className='flex w-[200px] flex-col gap-1 rounded-[12px] border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 p-[6px] shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] backdrop-blur-[15px]'>
      {/* Sort section */}
      <div className='flex flex-col gap-[2px]'>
        <div className='flex h-6 items-center px-[6px] py-1'>
          <span className='flex-1 text-[11px] leading-4 text-black-clear-45-v2'>
            <Trans>Sort</Trans>
          </span>
        </div>
        {SORT_OPTIONS.map(opt => (
          <div
            key={opt.value}
            className={`flex h-[30px] cursor-pointer items-center gap-1 rounded-[8px] px-[6px] py-[3px] text-[12px] leading-[18px] text-black-clear-85-v2 hover:bg-black-clear-4-v2 ${vm.sortBy === opt.value ? 'bg-black-clear-4-v2' : ''}`}
            onClick={() => {
              if (opt.value === 'updated') logSidebarClick({ target: 'project_sort_by_updated' });
              if (opt.value === 'created') logSidebarClick({ target: 'project_sort_by_created' });
              vm.setSortBy(opt.value);
              onClose();
            }}
          >
            <span className='flex-1 min-w-0'>{getSortLabel(opt.value)}</span>
            {vm.sortBy === opt.value && <CheckIcon className='size-3.5 shrink-0' />}
          </div>
        ))}
      </div>

      {/* Divider */}
      <div className='border-t-[0.5px] border-black-clear-6-v2' />

      {/* List View section */}
      <div className='flex flex-col gap-[2px]'>
        <div className='flex h-6 items-center px-[6px] py-1'>
          <span className='flex-1 text-[11px] leading-4 text-black-clear-45-v2'>
            <Trans>List View</Trans>
          </span>
        </div>
        {LIST_VIEW_OPTIONS.map(opt => (
          <div
            key={opt.value}
            className={`flex h-[30px] cursor-pointer items-center gap-1 rounded-[8px] px-[6px] py-[3px] text-[12px] leading-[18px] text-black-clear-85-v2 hover:bg-black-clear-4-v2 ${vm.listView === opt.value ? 'bg-black-clear-4-v2' : ''}`}
            onClick={() => {
              if (opt.value === 'expand') logSidebarClick({ target: 'project_listview_expand' });
              if (opt.value === 'collapse')
                logSidebarClick({ target: 'project_listview_collapse' });
              vm.setListView(opt.value);
              onClose();
            }}
          >
            <span className='flex-1 min-w-0'>{getListViewLabel(opt.value)}</span>
            {vm.listView === opt.value && <CheckIcon className='size-3.5 shrink-0' />}
          </div>
        ))}
      </div>

      {/* Divider */}
      <div className='border-t-[0.5px] border-black-clear-6-v2' />

      {/* Grouping section */}
      <div className='flex flex-col gap-[2px]'>
        <div className='flex h-6 items-center px-[6px] py-1'>
          <span className='flex-1 text-[11px] leading-4 text-black-clear-45-v2'>
            <Trans>Grouping</Trans>
          </span>
        </div>
        {GROUPING_OPTIONS.map(opt => (
          <div
            key={opt.value}
            className={`flex h-[30px] cursor-pointer items-center gap-1 rounded-[8px] px-[6px] py-[3px] text-[12px] leading-[18px] text-black-clear-85-v2 hover:bg-black-clear-4-v2 ${vm.grouping === opt.value ? 'bg-black-clear-4-v2' : ''}`}
            onClick={() => {
              if (opt.value === 'flat') logSidebarClick({ target: 'project_groupby_flat' });
              if (opt.value === 'by-project')
                logSidebarClick({ target: 'project_groupby_project' });
              vm.setGrouping(opt.value);
              onClose();
            }}
          >
            <span className='flex-1 min-w-0'>{getGroupingLabel(opt.value)}</span>
            {vm.grouping === opt.value && <CheckIcon className='size-3.5 shrink-0' />}
          </div>
        ))}
      </div>
    </div>
  );
});

export const ProjectsSection = observer(function ProjectsSection({
  model,
  onStickyChange,
  onDeleteWorkspace,
  onDeleteProject,
  onArchiveProject,
}: Props) {
  useLingui();
  const [vm] = useState(() => new ProjectsSectionModel());
  const [pinnedWorkspacesCollapsed, setPinnedWorkspacesCollapsed] = useState(false);
  const [projectListWorkspacesCollapsed, setProjectListWorkspacesCollapsed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [addProjectOpen, setAddProjectOpen] = useState(false);
  const [addProjectView, setAddProjectView] = useState<'root' | 'local'>('root');
  const showAllProjects = vm.showAllProjects;
  const MAX_VISIBLE_PROJECTS = 5;
  const workspaceGroups = vm.workspaceGroups;
  const pinnedWorkspaceGroups = workspaceGroups.filter(group =>
    vm.isProjectPinned(group.project),
  );
  const regularWorkspaceGroups = workspaceGroups.filter(
    group => !vm.isProjectPinned(group.project),
  );
  const visibleRegularWorkspaceGroups = showAllProjects
    ? regularWorkspaceGroups
    : regularWorkspaceGroups.slice(0, MAX_VISIBLE_PROJECTS);
  const visibleWorkspaceGroups = [
    ...pinnedWorkspaceGroups,
    ...visibleRegularWorkspaceGroups,
  ];
  const pinnedProjectCount = vm.pinnedProjectKeys.size;
  const boundChannelsByProjectId = new Map<number, BoundChannel[]>();

  const headerRefsMap = useRef<Map<string, HTMLDivElement>>(new Map());
  const cachedHeaderRefs = useRef<Map<string, (el: HTMLDivElement | null) => void>>(new Map());
  const collapseStateMap = useRef<Map<string, boolean>>(new Map());
  const setCollapseMap = useRef<Map<string, (v: boolean) => void>>(new Map());
  const onStickyChangeRef = useRef(onStickyChange);
  onStickyChangeRef.current = onStickyChange;
  const workspaceGroupsRef = useRef(visibleWorkspaceGroups);
  workspaceGroupsRef.current = visibleWorkspaceGroups;

  const linkedChannelSessions = collectLinkedChannelSessions(appController.projects);

  const handleHeaderRef = useCallback((workspaceId: string) => {
    let fn = cachedHeaderRefs.current.get(workspaceId);
    if (!fn) {
      fn = (el: HTMLDivElement | null) => {
        if (el) {
          headerRefsMap.current.set(workspaceId, el);
        } else {
          headerRefsMap.current.delete(workspaceId);
        }
      };
      cachedHeaderRefs.current.set(workspaceId, fn);
    }
    return fn;
  }, []);

  const cachedCollapseCallbacks = useRef<Map<string, (v: boolean) => void>>(new Map());
  const handleCollapseChange = useCallback(
    (workspaceId: string) => {
      let fn = cachedCollapseCallbacks.current.get(workspaceId);
      if (!fn) {
        fn = (v: boolean) => {
          collapseStateMap.current.set(workspaceId, v);
          vm.setWorkspaceCollapsed(workspaceId, v);
          checkStickyRef.current?.();
        };
        cachedCollapseCallbacks.current.set(workspaceId, fn);
      }
      return fn;
    },
    [vm],
  );

  const checkStickyRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const scrollContainer = document.querySelector('.sidebar-scroll-container');
    if (!(scrollContainer instanceof HTMLElement)) return;

    let previousInfo: StickyProjectInfo | null = null;
    const checkSticky = () => {
      const containerTop = scrollContainer.getBoundingClientRect().top;
      const groups = workspaceGroupsRef.current;

      let candidate: WorkspaceGroup | null = null;
      for (const group of groups) {
        const el = headerRefsMap.current.get(group.key);
        if (!el) continue;
        if (el.getBoundingClientRect().top < containerTop) {
          candidate = group;
        } else {
          break;
        }
      }

      if (!candidate) {
        if (previousInfo !== null) {
          previousInfo = null;
          onStickyChangeRef.current?.(null);
        }
        return;
      }

      const name = candidate.project.name;
      const workspaceName =
        candidate.workspace.type !== 'base' ? candidate.workspace.name : undefined;
      const type = candidate.project.type === 'remote' ? 'remote' : 'local';
      const workspaceType = candidate.workspace.type;
      const projectPinned = vm.isProjectPinned(candidate.project);
      const collapsed = collapseStateMap.current.get(candidate.key) ?? false;

      // Compare the full group identity as well as presentation values so actions
      // receive refreshed session data even when the header looks unchanged.
      if (previousInfo?.group === candidate && previousInfo.name === name &&
        previousInfo.workspaceName === workspaceName && previousInfo.type === type &&
        previousInfo.workspaceType === workspaceType &&
        previousInfo.projectPinned === projectPinned && previousInfo.collapsed === collapsed) {
        return;
      }

      previousInfo = {
        name,
        workspaceName,
        type,
        workspaceType,
        group: candidate,
        projectPinned,
        collapsed,
        onProjectPinnedChange: pinned => vm.setProjectPinned(candidate.project, pinned),
        onToggleCollapsed: () => {
          const setter = setCollapseMap.current.get(candidate.key);
          const cur = collapseStateMap.current.get(candidate.key) ?? false;
          setter?.(!cur);
        },
      };
      onStickyChangeRef.current?.(previousInfo);
    };

    checkStickyRef.current = checkSticky;
    scrollContainer.addEventListener('scroll', checkSticky, { passive: true });
    return () => {
      scrollContainer.removeEventListener('scroll', checkSticky);
      checkStickyRef.current = null;
    };
  }, []);

  useEffect(() => {
    checkStickyRef.current?.();
  }, [pinnedProjectCount, showAllProjects, workspaceGroups]);

  useEffect(() => {
    return () => {
      onStickyChangeRef.current?.(null);
    };
  }, []);

  useSidebarProjectReveal(vm, workspaceGroups, showAllProjects, headerRefsMap, setCollapseMap);

  const handleAddProjectOpenChange = (isOpen: boolean) => {
    setAddProjectOpen(isOpen);
    if (!isOpen) setAddProjectView('root');
  };

  const handleCreateLocalProject = () => {
    logSidebarClick({ target: 'new_project' });
    setAddProjectOpen(false);
    setAddProjectView('root');
    appViewModel.openCreateProject('local', project => {
      const workspace = project?.activeWorkspace;
      if (!project || !workspace) return;
      model.openMain('new-task', {
        projectId: project.id,
        workspaceId: workspace.id,
        projectSource: 'local',
      });
    });
  };

  const handleOpenLocalProject = async () => {
    logSidebarClick({ target: 'open_project' });
    setAddProjectOpen(false);
    setAddProjectView('root');
    const result = await appController.addProject();
    if (result && !Array.isArray(result) && 'success' in result) {
      appViewModel.showErrorToast(t`Failed to open project`, new Error(result.error));
      return;
    }
    const project = Array.isArray(result) ? result[0] : result;
    const workspace = project?.activeWorkspace;
    if (!project || !workspace) return;
    model.openMain('new-task', {
      projectId: project.id,
      workspaceId: workspace.id,
      projectSource: 'local',
    });
  };

  return (
    <div className='flex min-h-0 flex-1 flex-col gap-[6px]'>
      {pinnedWorkspaceGroups.length > 0 && (
        <div className='flex shrink-0 flex-col'>
          <div className='group/pinned-section mb-[10px] flex h-[28px] items-center gap-1 rounded-[8px] pl-[6px] pr-0'>
            <span className='flex-1 min-w-0 truncate text-[14px] leading-[22px] text-black-clear-35-v2'>
              <Trans>Pinned</Trans>
            </span>
            <div className='hidden shrink-0 items-center group-hover/pinned-section:flex'>
              <Tooltip
                content={pinnedWorkspacesCollapsed ? t`Expand all` : t`Collapse all`}
                placement='top'
              >
                <IconButton
                  icon={
                    pinnedWorkspacesCollapsed ? (
                      <DiagonalExpandIcon className='text-black-clear-35-v2' />
                    ) : (
                      <DiagonalCollapseIcon className='text-black-clear-35-v2' />
                    )
                  }
                  size='md'
                  className='rounded-[6px] data-[hover=true]:bg-background-deck-leftbutton-v2'
                  onClick={() => {
                    logSidebarClick({
                      target: pinnedWorkspacesCollapsed
                        ? 'pinned_project_expand_all'
                        : 'pinned_project_collapse_all',
                    });
                    setPinnedWorkspacesCollapsed(prev => !prev);
                  }}
                />
              </Tooltip>
            </div>
          </div>
          {pinnedWorkspaceGroups.map((group, index) => (
            <WorkspaceGroupView
              key={group.key}
              group={group}
              projectPinned
              onProjectPinnedChange={pinned => vm.setProjectPinned(group.project, pinned)}
              model={model}
              boundChannels={
                (boundChannelsByProjectId.get(group.project.id) ?? [])
              }
              linkedChannelSessions={linkedChannelSessions}
              onDeleteWorkspace={onDeleteWorkspace}
              onDeleteProject={onDeleteProject}
              onArchiveProject={onArchiveProject}
              globalCollapsed={pinnedWorkspacesCollapsed}
              listView={vm.listView}
              sortBy={vm.sortBy}
              initialCollapsed={vm.collapsedWorkspaceIds.has(group.key)}
              initialExpanded={vm.expandedWorkspaceIds.has(group.key)}
              onHeaderRef={handleHeaderRef(group.key)}
              onCollapseChange={handleCollapseChange(group.key)}
              onExpandedChange={expanded => vm.setWorkspaceExpanded(group.key, expanded)}
              onSetCollapseReady={setter => {
                setCollapseMap.current.set(group.key, setter);
              }}
              reserveSectionEndSpacing={index === pinnedWorkspaceGroups.length - 1}
            />
          ))}
        </div>
      )}

      {/* Section header */}
      <div className='group/section mb-[4px] flex h-[28px] items-center gap-1 rounded-[8px] pl-[6px] pr-0'>
        <span className='flex-1 min-w-0 truncate text-[14px] leading-[22px] text-black-clear-35-v2'>
          <Trans>Project List</Trans>
        </span>
        <div
          className={`shrink-0 items-center gap-1 ${settingsOpen ? 'flex' : 'hidden group-hover/section:flex'}`}
        >
          <Tooltip
            content={projectListWorkspacesCollapsed ? t`Expand all` : t`Collapse all`}
            placement='top'
          >
            <IconButton
              icon={
                projectListWorkspacesCollapsed ? (
                  <DiagonalExpandIcon className='text-black-clear-35-v2' />
                ) : (
                  <DiagonalCollapseIcon className='text-black-clear-35-v2' />
                )
              }
              size='md'
              className='rounded-[6px] data-[hover=true]:bg-background-deck-leftbutton-v2'
              onClick={() => {
                logSidebarClick({
                  target: projectListWorkspacesCollapsed
                    ? 'project_expand_all'
                    : 'project_collapse_all',
                });
                setProjectListWorkspacesCollapsed(prev => !prev);
              }}
            />
          </Tooltip>
          <Popover
            placement='bottom-start'
            offset={4}
            triggerScaleOnOpen={false}
            isOpen={settingsOpen}
            onOpenChange={setSettingsOpen}
          >
            <PopoverTrigger>
              <IconButton
                icon={<MoreIcon className='text-black-clear-35-v2' />}
                size='md'
                className='rounded-[6px] data-[hover=true]:bg-background-deck-leftbutton-v2'
                tooltip={t`Sort and list view`}
                placement='top'
              />
            </PopoverTrigger>
            <PopoverContent className='rounded-[12px] border-0 bg-transparent p-0 shadow-none backdrop-blur-none'>
              <ProjectsSettingsPanel vm={vm} onClose={() => setSettingsOpen(false)} />
            </PopoverContent>
          </Popover>
        </div>
        <Popover
          placement='bottom-start'
          offset={4}
          triggerScaleOnOpen={false}
          isOpen={addProjectOpen}
          onOpenChange={handleAddProjectOpenChange}
        >
          <PopoverTrigger>
            <IconButton
              icon={<Folder3Icon className='text-black-clear-35-v2' />}
              data-testid='sidebar-new-project'
              size='md'
              className='rounded-[6px] data-[hover=true]:bg-background-deck-leftbutton-v2'
              tooltip={t`New project`}
              placement='top'
            />
          </PopoverTrigger>
          <PopoverContent className='rounded-[12px] border-0 bg-transparent p-0 shadow-none backdrop-blur-none'>
            <div className='relative flex w-[280px] flex-col gap-[2px] rounded-[12px] border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 p-[6px] shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] backdrop-blur-[15px]'>

              <button
                type='button'
                aria-haspopup='menu'
                aria-expanded={addProjectView === 'local'}
                data-testid='sidebar-open-local-project'
                className={`flex items-center gap-[6px] rounded-[8px] p-[6px] text-left hover:bg-black-clear-4-v2 ${
                  addProjectView === 'local' ? 'bg-black-clear-4-v2' : ''
                }`}
                onMouseEnter={() => setAddProjectView('local')}
                onClick={() => setAddProjectView('local')}
              >
                <Folder2Icon size={16} className='shrink-0 text-black-clear-85-v2' />
                <span className='min-w-0 flex-1 whitespace-nowrap text-[13px] font-medium leading-5 text-black-clear-85-v2'>
                  <Trans>Create or open local project</Trans>
                </span>
                <ChevronRight size={14} className='shrink-0 text-black-clear-45-v2' />
              </button>

              {addProjectView === 'local' && (
                <div
                  role='menu'
                  data-testid='sidebar-local-project-submenu'
                  className={`absolute left-[calc(100%+4px)] z-10 flex w-[220px] flex-col gap-[2px] rounded-[12px] border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 p-[6px] shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] backdrop-blur-[15px] ${
                    'top-[6px]'
                  }`}
                >
                  <button
                    type='button'
                    role='menuitem'
                    data-testid='sidebar-create-local-project'
                    onClick={handleCreateLocalProject}
                    className='flex items-center gap-[6px] rounded-[8px] p-[6px] text-left hover:bg-black-clear-4-v2'
                  >
                    <Folder3Icon size={16} className='shrink-0 text-black-clear-85-v2' />
                    <span className='whitespace-nowrap text-[13px] font-medium leading-5 text-black-clear-85-v2'>
                      <Trans>Start from scratch</Trans>
                    </span>
                  </button>
                  <button
                    type='button'
                    role='menuitem'
                    data-testid='sidebar-use-existing-folder'
                    onClick={() => void handleOpenLocalProject()}
                    className='flex items-center gap-[6px] rounded-[8px] p-[6px] text-left hover:bg-black-clear-4-v2'
                  >
                    <Folder2Icon size={16} className='shrink-0 text-black-clear-85-v2' />
                    <span className='whitespace-nowrap text-[13px] font-medium leading-5 text-black-clear-85-v2'>
                      <Trans>Use an existing folder</Trans>
                    </span>
                  </button>
                </div>
              )}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {/* Workspace groups */}
      {vm.isEmpty ? (
        <div key='empty-projects' className='flex h-[30px] items-center rounded-lg p-1.5'>
          <span className='flex-1 min-w-0 truncate text-[13px] leading-5 text-black-clear-45-v2'>
            No projects
          </span>
        </div>
      ) : (
        <div
          key='project-list'
          className='flex min-h-0 flex-1 flex-col overflow-y-auto'
        >
          {visibleRegularWorkspaceGroups.map(group => (
            <WorkspaceGroupView
              key={group.key}
              group={group}
              projectPinned={false}
              onProjectPinnedChange={pinned => vm.setProjectPinned(group.project, pinned)}
              model={model}
              boundChannels={
                (boundChannelsByProjectId.get(group.project.id) ?? [])
              }
              linkedChannelSessions={linkedChannelSessions}
              onDeleteWorkspace={onDeleteWorkspace}
              onDeleteProject={onDeleteProject}
              onArchiveProject={onArchiveProject}
              globalCollapsed={projectListWorkspacesCollapsed}
              listView={vm.listView}
              sortBy={vm.sortBy}
              initialCollapsed={vm.collapsedWorkspaceIds.has(group.key)}
              initialExpanded={vm.expandedWorkspaceIds.has(group.key)}
              onHeaderRef={handleHeaderRef(group.key)}
              onCollapseChange={handleCollapseChange(group.key)}
              onExpandedChange={expanded => vm.setWorkspaceExpanded(group.key, expanded)}
              onSetCollapseReady={setter => {
                setCollapseMap.current.set(group.key, setter);
              }}
            />
          ))}
          {regularWorkspaceGroups.length > MAX_VISIBLE_PROJECTS && (
            <div
              className='group/more flex h-[32px] cursor-pointer items-center gap-2 rounded-lg p-1.5'
              onClick={() => {
                logSidebarClick({ target: 'project_more' });
                vm.setShowAllProjects(!showAllProjects);
              }}
            >
              {showAllProjects ? (
                <ReduceIcon className='size-3.5 shrink-0 text-black-clear-35-v2 group-hover/more:text-black-clear-65-v2' />
              ) : (
                <MoreIcon className='size-3.5 shrink-0 text-black-clear-35-v2 group-hover/more:text-black-clear-65-v2' />
              )}
              <span className='flex-1 min-w-0 truncate text-[14px] leading-[22px] text-black-clear-35-v2 group-hover/more:text-black-clear-65-v2'>
                {showAllProjects ? <Trans>Show less</Trans> : <Trans>More projects</Trans>}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
