import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { LoaderCircle } from 'lucide-react';
import { Spinner } from '@verdent/design';
import {
  ArrowDownAIcon,
  ArrowRightIcon,
  ChatInprogressLineIcon,
  Document3Icon,
  ExpandLargeWindowIcon,
  Folder2Icon,
  Folder3Icon,
  MoreIcon,
  RepositoryIcon,
  TerminalCompleteFillingIcon,
  TerminalFailureFillingIcon,
  TimeIcon,
  TodoIcon,
} from '@verdent/design/icons';
import {
  Button,
  Checkbox,
  IconButton,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Tooltip,
} from '@verdent/design/v2';

import type { ManagerTask } from '@/models/managerTaskUtils';
import { resolveManagerTaskSnapshot } from '@/models/managerTaskUtils';
import { personalizationStore } from '@/models/PersonalizationStore';
import { threadKey, topicStore } from '@/models/TopicStore';
import { getReplyMessageCount } from '@/components/ManagerTabs/PendingRepliesBanner';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DND_MIME_TYPES, type ProjectDragData } from '../../constants/dndPolicy';
import { appController } from '../../models/AppController';
import type { ProjectModel } from '../../models/ProjectModel';
import { openProjectTarget } from '../../services/WindowNavigationService';
import {
  TaskflowBlankState,
  TaskflowRenderHost,
  taskflowRenderStore,
} from '../../verdent-json-render/taskflow';
import { appViewModel } from '../AppViewModel';
import { collectTaskCardArtifacts } from '../ChatMessage/components/cards/TaskGroupCard/taskArtifacts';
import type { ChatboxController } from '../Chatbox/ChatboxController';
import { FileIcon } from '../FileIcon';
import { ListFilterIcon } from '../icons';
import { openArtifact } from '../ManagerTabs/artifactOpen';
import {
  collectSessionArtifacts,
  getArtifactFileName,
  type ArtifactItem,
} from '../ManagerTabs/artifactUtils';
import { showLocalProjectDeleteConfirmation } from '../ProjectDeletion/showLocalProjectDeleteConfirmation';
import { ProjectSettingsModal } from '../ProjectPage/ProjectSettingsModal';
import { MenuItem, MenuPopoverContent } from '../Sidebar/MenuItem';
import {
  NewStyleCard,
  OutputStyleButton,
  OutputStyleMenu,
} from '../Workbench/DetailView/views/extension/ExtensionPulseView';
import { workbenchModel } from '../Workbench/WorkbenchModel';
import { logHomeProjectClick, logManagerPanelDisplay } from './logHome';
import { LogEntry } from '../../services/LogEntry';
import { telemetryService } from '../../services/TelemetryService';
import { ManagerEmbeddedSessionPane } from './ManagerEmbeddedSessionPane';
import { collectManagerSummaryScope } from './managerSummaryProjection';
import { ColumnTaskItem } from './TaskKanbanView';
import { DeferredMount } from '../common/DeferredMount';
import {
  ManagerSummaryDetailView,
  type SummaryDetailItemSource,
  type SummaryItem,
  type SummaryItemStatus,
  type SummaryItemType,
} from './ManagerSummaryDetailView';

const SIDE_PANEL_MIN_WIDTH_CLASS = 'min-w-[320px]';
const MANAGER_SUMMARY_DEFER_ANIMATION = {
  direction: 'from-right',
  distancePx: 6,
  durationMs: 140,
  fade: true,
} as const;

type SummaryPage = 'manager' | 'task' | 'worker' | 'reply';
type SummarySectionKey = 'progress' | 'projects' | 'deliverables';
/**
 * 概览浮层打开时只展示 `initialItems`（一般是时间最近的 5 条）；浮层保持打开期间，
 * `fullItems` 里新出现的条目（open 时不存在的 key）会被 push 进来：
 * 打开后的新增条目会持续保留，因此列表可超过 5 条并滚动。
 * 组件在每次打开浮层时重新挂载，因此 ref 会在打开瞬间捕获一次初始快照。
 *
 * @param fullItems  完整候选列表（最新在前，不被「补齐到 5」截断），用于检测新增条目
 * @param initialItems 打开时实际要展示的集合（时间最近的 5 条）
 */
function useOpenSnapshotLimit<T>(
  fullItems: T[],
  initialItems: T[],
  getKey: (item: T) => string,
): T[] {
  const snapshotRef = useRef<{ all: Set<string>; top: Set<string> } | null>(null);
  if (snapshotRef.current === null) {
    snapshotRef.current = {
      all: new Set(fullItems.map(getKey)),
      top: new Set(initialItems.map(getKey)),
    };
  }
  const { all, top } = snapshotRef.current;
  return fullItems.filter(item => {
    const key = getKey(item);
    return top.has(key) || !all.has(key);
  });
}

// 与侧边栏 ProjectsSection / ManagerSection 的相对时间格式保持一致。
function formatCompactTime(date: Date | string | number | null | undefined): string {
  if (date == null) return '';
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
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  if (hours < 24) return `${hours}h`;
  if (days < 30) return `${days}d`;
  return `${Math.floor(days / 30)}mo`;
}

type SummarySection = {
  key: SummarySectionKey;
  title: React.ReactNode;
  items: SummaryItem[];
  empty?: boolean;
};

const SUMMARY_SECTION_TARGET_PREFIX: Record<SummarySectionKey, string> = {
  progress: 'recent_progress',
  projects: 'working_projects',
  deliverables: 'recent_deliver',
};

export function logManagerSummaryDisplay(page: SummaryPage) {
  try {
    const payload = {
      from: 'manager',
      page,
      type: 'display',
    } as const;
    telemetryService.log(LogEntry.managerSummaryPanel, payload);
  } catch (error) {
    console.warn('[ManagerSummaryPanel] failed to log display', error);
  }
}

function logManagerSummaryClick(
  page: SummaryPage,
  target: string,
  itemStatus?: SummaryItemStatus,
  itemType?: SummaryItemType,
) {
  try {
    const ext: { item_status?: SummaryItemStatus; item_type?: SummaryItemType } = {};
    if (itemStatus) ext.item_status = itemStatus;
    if (itemType) ext.item_type = itemType;
    const payload = {
      from: 'manager',
      page,
      type: 'click',
      target,
      ...(itemStatus || itemType ? { ext } : {}),
    } as const;
    telemetryService.log(LogEntry.managerSummaryPanel, payload);
  } catch (error) {
    console.warn('[ManagerSummaryPanel] failed to log click', error);
  }
}

function getProjectTypeIcon(project: ProjectModel): React.ReactNode {
  if (project.type === 'remote') {
    return <RepositoryIcon className='size-[14px] text-black-clear-85-v2' />;
  }
  if (project.activeWorkspace?.type && project.activeWorkspace.type !== 'base') {
    return <Document3Icon className='size-[14px] text-black-clear-85-v2' />;
  }
  return <Folder2Icon size={14} className='text-black-clear-85-v2' />;
}

function getRemoteConnectionIcon(project: ProjectModel): React.ReactNode { return null; }

function getProjectDisplayLabel(project: ProjectModel): React.ReactNode {
  const workspace = project.activeWorkspace;
  if (workspace?.type && workspace.type !== 'base') {
    return (
      <span className='flex min-w-0 items-center gap-1'>
        <span className='min-w-0 max-w-fit flex-1 truncate'>{project.name}</span>
        <span className='flex-none'>·</span>
        <span className='min-w-0 max-w-fit flex-1 truncate'>{workspace.name}</span>
      </span>
    );
  }
  return <span className='block min-w-0 truncate'>{project.name}</span>;
}

export const HomeRightToolbar = observer(function HomeRightToolbar({
  panelPosition,
}: {
  panelPosition?: 'right';
}) {
  const activePanel = appViewModel.activeRightPanel;
  const containerClass =
    panelPosition === 'right' ? RIGHT_PANEL_CONTAINER_CLASS : PANEL_CONTAINER_CLASS;
  const showEmbeddedPanel = activePanel === 'embedded';
  const showTaskPanel = activePanel === 'task';
  const managerSummaryDeferKey = appController.managerSession.session?.id ?? 'none';

  return (
    <div className='flex h-full w-full justify-end'>
      {showEmbeddedPanel ? (
        <EmbeddedTaskPanel containerClass={containerClass} />
      ) : showTaskPanel ? (
        <TaskListPanel kanbanMode containerClass={containerClass} />
      ) : (
        <DeferredMount
          deferKey={managerSummaryDeferKey}
          strategy='idle'
          idleTimeoutMs={200}
          animation={MANAGER_SUMMARY_DEFER_ANIMATION}
        >
          <ManagerSummaryPanel mode='managers' containerClass={containerClass} />
        </DeferredMount>
      )}
    </div>
  );
});

const PANEL_CONTAINER_CLASS =
  'rounded-[16px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-user-background-v2 shadow-[0_4px_8px_0_rgba(13,13,13,0.04)]';

const RIGHT_PANEL_CONTAINER_CLASS =
  'my-[44px] mr-[12px] h-auto max-h-[calc(100%-88px)] rounded-[16px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-user-background-v2 shadow-[0_4px_8px_0_rgba(13,13,13,0.04)]';

export const ManagerSummaryPanel = observer(function ManagerSummaryPanel({
  mode = 'managers',
  page = 'manager',
  containerClass,
  compact = false,
  onDetailOpenChange,
  detailSection: controlledDetailSection,
  onDetailSectionChange,
  collapsedSections: controlledCollapsedSections,
  onCollapsedSectionsChange,
  hideWhenEmpty = true,
  onEmptyStateChange,
  fixedHeight,
  onHeightCapture,
  style,
}: {
  mode?: 'managers' | 'projects';
  page?: SummaryPage;
  containerClass?: string;
  compact?: boolean;
  onDetailOpenChange?: (open: boolean) => void;
  detailSection?: 'progress' | 'projects' | 'deliverables' | null;
  onDetailSectionChange?: (section: 'progress' | 'projects' | 'deliverables' | null) => void;
  collapsedSections?: Set<string>;
  onCollapsedSectionsChange?: (sections: Set<string>) => void;
  /** 所有区块为空时是否隐藏面板；用户主动点击展开时传 false 以强制展示空态。 */
  hideWhenEmpty?: boolean;
  /** 概览内容是否为空的变更通知，供外部决定按钮高亮 / 自动显隐。 */
  onEmptyStateChange?: (empty: boolean) => void;
  fixedHeight?: number | null;
  onHeightCapture?: (height: number) => void;
  style?: React.CSSProperties;
}) {
  useLingui();
  const [internalDetailSection, setInternalDetailSection] = useState<
    'progress' | 'projects' | 'deliverables' | null
  >(null);
  const [internalCollapsedSections, setInternalCollapsedSections] = useState<Set<string>>(
    () => new Set(),
  );
  const [internalPanelHeight, setInternalPanelHeight] = useState<number | null>(null);
  const panelHeight = fixedHeight !== undefined ? fixedHeight : internalPanelHeight;
  const asideRef = useRef<HTMLElement>(null);
  const detailSection =
    controlledDetailSection !== undefined ? controlledDetailSection : internalDetailSection;
  const collapsedSections = controlledCollapsedSections ?? internalCollapsedSections;
  const updateDetailSection = (section: 'progress' | 'projects' | 'deliverables' | null) => {
    setInternalDetailSection(section);
    onDetailSectionChange?.(section);
  };
  const updateCollapsedSections = (sections: Set<string>) => {
    setInternalCollapsedSections(sections);
    onCollapsedSectionsChange?.(sections);
  };
  const toggleSectionCollapsed = (sectionKey: string) => {
    const next = new Set(collapsedSections);
    if (next.has(sectionKey)) {
      next.delete(sectionKey);
    } else {
      next.add(sectionKey);
    }
    updateCollapsedSections(next);
  };
  const formatCount = (count: number) => (count > 99 ? '99+' : String(count));

  const projects = appController.projects;
  const managerSession = appController.managerSession;
  const session = managerSession.session;
  const managerTaskSessions = session
    ? (appController.sessionsByOrchestratorId.get(session.id) ?? [])
    : [];
  const { taskSessions, taskSessionIdByName } = collectManagerSummaryScope({
    managerTaskSessions,
    managerSessionId: session?.id ?? '',
    getProjectName: projectId => appController.getProject(projectId)?.name ?? '',
  });
  const projectActivity = appController.latestSessionActivityByProjectId;
  // A topic (reply thread) counts as unread when it has a pending reply
  // notification with new replies since the last snapshot — same logic as the
  // PendingRepliesBanner tip above the manager input box.
  const openTopicThreadKey = topicStore.replyPanelMessage
    ? threadKey(topicStore.replyPanelMessage)
    : null;
  const unreadTopicParentMsgIds = new Set<number>();
  for (const notification of topicStore.pendingReplyNotifications) {
    const { quotedMessage, snapshotTurnCount } = notification;
    if (quotedMessage.parentMsgId == null) continue;
    if (threadKey(quotedMessage) === openTopicThreadKey) continue;
    if (getReplyMessageCount(session, quotedMessage) > snapshotTurnCount) {
      unreadTopicParentMsgIds.add(quotedMessage.parentMsgId);
    }
  }
  // Recent Progress prioritises in-progress (running) or unread tasks; read tasks
  // are kept only as back-fill when there are fewer than MIN_PROGRESS_ITEMS active
  // entries (see the progressEntries assembly below).
  const isTaskActive = (item: (typeof taskSessions)[number]) =>
    item.session.status === 'running' || item.session.unread;

  const fullArtifacts = session
    ? collectSessionArtifacts(session, managerSession.project?.name ?? '', taskSessions).filter(
        item => !item.isDirectory && getArtifactFileName(item.filePath).includes('.'),
      )
    : [];

  const getProjectActivity = (project: (typeof projects)[number]): number =>
    projectActivity.get(project.id) ??
    (project.lastOpenedAt ?? project.createdAt)?.getTime() ??
    0;

  // Working Projects 与 Recent Progress 同构：打开时严格取「时间最近的 5 条」。
  const MIN_PROGRESS_ITEMS = 5;
  // 按 manager 隔离：仅展示当前 manager 调度过任务的项目（taskSessions 已按
  // orchestratorSessionId === session.id 过滤，与 Recent Progress 同源）。没有激活的
  // manager session 时回退到全部项目，兼容历史/单 manager 场景。
  const managerProjectIds = new Set(
    taskSessions
      .map(item => item.session.projectId)
      .filter((projectId): projectId is number => projectId != null),
  );
  const managerScopedProjects = session
    ? projects.filter(project => managerProjectIds.has(project.id))
    : projects;
  const sortedProjects = managerScopedProjects
    .slice()
    .sort((left, right) => getProjectActivity(right) - getProjectActivity(left));
  const fullProjects = sortedProjects.slice(0, MIN_PROGRESS_ITEMS);

  const sortedTaskSessions = [...taskSessions].sort((a, b) => {
    const timeA = new Date(a.session.runStartedAt || a.session.createdAt).getTime();
    const timeB = new Date(b.session.runStartedAt || b.session.createdAt).getTime();
    return timeB - timeA;
  });

  // Manager 主对话渲染的是 mainChatTurns（历史快照 + live tail 合并），而 live 的
  // session.chatTurns 可能只剩空 tail。话题（reply thread 父消息）会沉到历史快照里，
  // 因此推导话题必须以合并后的 turns 为源，否则话题会随 live tail 清空而从 Recent
  // Progress 消失。这里取 mainChatTurns 并并入 live 里多出的 turn（去重）。
  const liveTopicTurns = session?.chatTurns;
  const mainTopicTurns = managerSession.mainChatTurns;
  const topicSourceTurns = useMemo(() => {
    const liveTurns = liveTopicTurns ?? [];
    const mainTurns = mainTopicTurns ?? [];
    if (mainTurns.length === 0) return liveTurns;
    const seen = new Set(mainTurns.map(turn => String(turn.userMessageId ?? turn.statusMessageId)));
    const extraLive = liveTurns.filter(
      turn => !seen.has(String(turn.userMessageId ?? turn.statusMessageId)),
    );
    return extraLive.length > 0 ? [...mainTurns, ...extraLive] : mainTurns;
  }, [liveTopicTurns, mainTopicTurns]);

  const taskCardViewScope = session?.gatewayChannelId ? 'channel' : 'main';
  const taskContextByParentMsgId = useMemo(() => {
    const contextByParentMsgId = new Map<
      number,
      { taskId: string; messageId: string; alsoMatchMessageId?: string }
    >();
    for (const turn of topicSourceTurns) {
      if (turn.statusMessageId == null) continue;
      const artifacts = collectTaskCardArtifacts(turn.agentWorkingTree.messages, {
        resolveTaskSnapshot: resolveManagerTaskSnapshot,
        viewScope: taskCardViewScope,
      });
      const taskId = artifacts[0]?.taskId;
      if (!taskId) continue;
      contextByParentMsgId.set(Number(turn.statusMessageId), {
        taskId,
        messageId: String(turn.statusMessageId),
        alsoMatchMessageId:
          turn.userMessageId != null ? String(turn.userMessageId) : undefined,
      });
    }
    return contextByParentMsgId;
  }, [taskCardViewScope, topicSourceTurns]);

  const taskReplyTopicByTaskId = (() => {
    const items = new Map<
      string,
      {
        parentMsgId: number;
        label: string;
        timestamp: number;
        messageId: string;
        alsoMatchMessageId?: string;
        assistantMessageId?: string;
      }
    >();
    for (const turn of topicSourceTurns) {
      const parentMsgId = turn.metadata?.parentMsgId;
      if (parentMsgId == null) continue;
      const isTaskReplyTopic =
        turn.metadata?.parentMsgKind === 'task' || turn.metadata?.parentMsgTaskId != null;
      if (!isTaskReplyTopic) continue;
      const taskContext = taskContextByParentMsgId.get(parentMsgId);
      const taskId =
        turn.metadata?.parentMsgTaskId ??
        taskContext?.taskId ??
        (turn.metadata?.parentMsgText
          ? taskSessionIdByName.get(turn.metadata.parentMsgText)
          : undefined);
      if (!taskId) continue;
      const timestamp = new Date(
        turn.userMessageTimestamp ?? turn.assistantTimestamp ?? session?.createdAt ?? Date.now(),
      ).getTime();
      const text =
        turn.metadata?.parentMsgText ||
        turn.userMessage?.content
          .flatMap(block =>
            block.content
              .filter(node => node.type === 'text')
              .map(node => ('text' in node ? node.text : '')),
          )
          .join('') ||
        '';
      const existing = items.get(taskId);
      if (existing && existing.timestamp >= timestamp) continue;
      items.set(taskId, {
        parentMsgId,
        label: text || 'Topic',
        timestamp,
        messageId: taskContext?.messageId ?? String(parentMsgId),
        alsoMatchMessageId: taskContext?.alsoMatchMessageId,
        assistantMessageId: turn.metadata?.parentAssistantMsgId ?? undefined,
      });
    }
    return items;
  })();

  const parentMsgTopicItems = (() => {
    const items = new Map<
      string,
      {
        key: string;
        parentMsgId: number;
        label: string;
        text: string;
        timestamp: number;
        messageId: string;
        alsoMatchMessageId?: string;
        assistantMessageId?: string;
      }
    >();
    for (const turn of topicSourceTurns) {
      const parentMsgId = turn.metadata?.parentMsgId;
      if (parentMsgId == null) continue;
      if (turn.metadata?.parentMsgKind === 'task' || turn.metadata?.parentMsgTaskId) continue;
      const parentAssistantMsgId = turn.metadata?.parentAssistantMsgId ?? undefined;
      const itemKey =
        parentAssistantMsgId != null
          ? `parent-topic-${parentMsgId}:msg:${parentAssistantMsgId}`
          : `parent-topic-${parentMsgId}`;
      const timestamp = new Date(
        turn.userMessageTimestamp ?? turn.assistantTimestamp ?? session?.createdAt ?? Date.now(),
      ).getTime();
      const text =
        turn.metadata?.parentMsgText ||
        turn.userMessage?.content
          .flatMap(block =>
            block.content
              .filter(node => node.type === 'text')
              .map(node => ('text' in node ? node.text : '')),
          )
          .join('') ||
        '';
      const existing = items.get(itemKey);
      if (existing && existing.timestamp >= timestamp) continue;
      const threadTitle = topicStore.getThreadTitle({
        parentMsgId,
        parentAssistantMsgId,
      });
      items.set(itemKey, {
        key: itemKey,
        parentMsgId,
        label: threadTitle || text || 'Topic',
        text,
        timestamp,
        messageId: String(parentMsgId),
        alsoMatchMessageId:
          turn.userMessageId != null ? String(turn.userMessageId) : undefined,
        assistantMessageId: parentAssistantMsgId,
      });
    }
    return [...items.values()];
  })();

  const openProgressTask = (taskSessionId: string) => {
    const task = resolveManagerTaskSnapshot(taskSessionId);
    if (!task) return;
    topicStore.closeReplyPanel();
    appController.managerSession.embeddedSessionPane.openTask(task);
    appViewModel.setActiveRightPanel('embedded', { persist: false });
  };

  const openParentMsgTopic = (
    parentMsgId: number,
    text: string,
    options?: {
      kind?: 'task';
      taskId?: string;
      messageId?: string;
      alsoMatchMessageId?: string;
      assistantMessageId?: string;
    },
  ) => {
    topicStore.openReplyPanel({
      messageId: options?.messageId ?? String(parentMsgId),
      alsoMatchMessageId: options?.alsoMatchMessageId,
      author: personalizationStore.roleName || 'Manager',
      text,
      parentMsgId,
      kind: options?.kind,
      taskId: options?.taskId,
      ...(options?.assistantMessageId != null
        ? { assistantMessageId: options.assistantMessageId }
        : {}),
    });
    // Opening marks the topic as read. Clear by parentMsgId because the summary's
    // messageId can differ from the feed notification's, so the messageId-based
    // removal inside openReplyPanel may not match.
    topicStore.removePendingReplyNotificationByParentMsgId(parentMsgId);
    appController.managerSession.embeddedSessionPane.close();
    appViewModel.setActiveRightPanel(null, { persist: false });
  };

  const renderHoverTime = (time?: string) =>
    time ? (
      <span className='hidden shrink-0 text-[12px] leading-[18px] text-black-clear-35-v2 group-hover/summary-row:inline'>
        {time}
      </span>
    ) : null;

  const mapParentMsgTopic = (item: (typeof parentMsgTopicItems)[number]): SummaryItem => ({
    key: item.key,
    label: item.label,
    itemType: 'reply',
    icon: <ChatInprogressLineIcon size={14} className='text-black-clear-85-v2' />,
    time: formatCompactTime(item.timestamp),
    // hover tooltip：展示话题标题全文，位置在上方。
    tooltip: (
      <div className='flex max-h-[216px] max-w-[260px] flex-col gap-[2px] overflow-y-auto'>
        <span className='break-words text-[13px] leading-[18px] text-black-clear-85-v2'>
          {item.label}
        </span>
      </div>
    ),
    // 时间在图标左侧；只有未读话题才展示绿点。固定行最右侧。
    trailingElement: (
      <div className='flex items-center gap-[6px]'>
        {renderHoverTime(formatCompactTime(item.timestamp))}
        {unreadTopicParentMsgIds.has(item.parentMsgId) ? (
          <div className='flex size-[14px] shrink-0 items-center justify-center'>
            <div className='size-[4px] rounded-full bg-success-500' />
          </div>
        ) : null}
      </div>
    ),
    onClick: () => {
      openParentMsgTopic(item.parentMsgId, item.text, {
        messageId: item.messageId,
        alsoMatchMessageId: item.alsoMatchMessageId,
        assistantMessageId: item.assistantMessageId,
      });
    },
  });

  const mapProgress = (task: {
    session: (typeof taskSessions)[number]['session'];
    projectName: string;
  }): SummaryItem => {
    const { status, unread } = task.session;
    // Match the sidebar SessionStatusIcon display logic so the two surfaces stay
    // consistent: running -> spinner, pending -> warning dot, error+unread -> danger
    // dot, completed+unread -> success dot, otherwise nothing.
    let statusIndicator: React.ReactNode = null;
    if (status === 'running') {
      statusIndicator = (
        <LoaderCircle className='size-3 shrink-0 animate-spin-slow text-default-500' />
      );
    } else if (status === 'pending') {
      statusIndicator = (
        <div className='flex size-[14px] items-center justify-center'>
          <div className='size-[4px] rounded-full bg-warning-500' />
        </div>
      );
    } else if (status === 'error' && unread) {
      statusIndicator = (
        <div className='flex size-[14px] items-center justify-center'>
          <div className='size-[4px] rounded-full bg-danger-500' />
        </div>
      );
    } else if (status === 'completed' && unread) {
      statusIndicator = (
        <div className='flex size-[14px] items-center justify-center'>
          <div className='size-[4px] rounded-full bg-success-500' />
        </div>
      );
    }
    const taskReplyTopic = taskReplyTopicByTaskId.get(task.session.id);
    const isTopic = !!taskReplyTopic;
    const icon = isTopic ? (
      <ChatInprogressLineIcon size={14} className='text-black-clear-85-v2' />
    ) : <TodoIcon size={14} className='text-black-clear-85-v2' />
    return {
      key: task.session.id,
      label: task.session.name,
      icon,
      completed: false,
      itemType: isTopic ? 'reply' : 'task',
      time: formatCompactTime(task.session.runStartedAt || task.session.createdAt),
      itemStatus:
        status === 'running' || status === 'pending'
          ? 'running'
          : status === 'completed'
            ? 'success'
            : status === 'error'
              ? 'fail'
              : 'history',
      // 项目名不再行内展示，改为 hover tooltip：第一行项目名，第二行标题全文。
      tooltip: (
        <div className='flex max-h-[216px] max-w-[260px] flex-col gap-[2px] overflow-y-auto'>
          {task.projectName ? (
            <span className='truncate text-[12px] leading-[16px] text-black-clear-45-v2'>
              {task.projectName}
            </span>
          ) : null}
          <span className='break-words text-[13px] leading-[18px] text-black-clear-85-v2'>
            {task.session.name}
          </span>
        </div>
      ),
      trailingElement: (
        <div className='flex items-center gap-[6px]'>
          {renderHoverTime(formatCompactTime(task.session.runStartedAt || task.session.createdAt))}
          {statusIndicator}
        </div>
      ),
      onClick: () => {
        if (taskReplyTopic) {
          openParentMsgTopic(taskReplyTopic.parentMsgId, taskReplyTopic.label, {
            kind: 'task',
            taskId: task.session.id,
            messageId: taskReplyTopic.messageId,
            alsoMatchMessageId: taskReplyTopic.alsoMatchMessageId,
            assistantMessageId: taskReplyTopic.assistantMessageId,
          });
        } else {
          openProgressTask(task.session.id);
        }
      },
    };
  };

  const mapProject = (project: ProjectModel): SummaryItem => {
    const workspace = project.activeWorkspace;
    const searchText =
      workspace?.type && workspace.type !== 'base'
        ? `${project.name} ${workspace.name}`
        : project.name;
    return {
      key: String(project.id),
      label: getProjectDisplayLabel(project),
      searchText,
      itemType: 'project',
      icon: getProjectTypeIcon(project),
      rightElement: getRemoteConnectionIcon(project),
      itemStatus: project.runningSessionCount > 0 ? 'running' : 'history',
      onClick: () =>
        workbenchModel.openManagerProjectEditor(project.id, project.activeWorkspace?.id),
    };
  };

  const handleArtifactClick = (item: ArtifactItem) => {
    void openArtifact({
      item,
      fallbackWorkspace: managerSession.workspace ?? null,
      openDetail: workbenchModel.openDetail.bind(workbenchModel),
    });
  };

  const mapArtifact = (item: ArtifactItem): SummaryItem => ({
    key: `${item.taskSessionId}:${item.filePath}`,
    label: getArtifactFileName(item.filePath),
    icon: <FileIcon path={item.filePath} isDirectory={false} size={14} />,
    onClick: () => handleArtifactClick(item),
  });

  const sessionProgressParentMsgIds = new Set(
    sortedTaskSessions
      .map(item => taskReplyTopicByTaskId.get(item.session.id)?.parentMsgId)
      .filter((parentMsgId): parentMsgId is number => parentMsgId != null),
  );
  type ProgressEntry = {
    time: number;
    isActive: boolean;
  } & (
    | {
        kind: 'task';
        task: (typeof taskSessions)[number];
      }
    | {
        kind: 'parent-topic';
        topic: (typeof parentMsgTopicItems)[number];
      }
  );
  const progressEntries: ProgressEntry[] = [
    ...sortedTaskSessions.map(item => ({
      kind: 'task' as const,
      time: new Date(item.session.runStartedAt || item.session.createdAt).getTime(),
      isActive: isTaskActive(item),
      task: item,
    })),
    ...parentMsgTopicItems
      .filter(item => !sessionProgressParentMsgIds.has(item.parentMsgId))
      .map(item => ({
        kind: 'parent-topic' as const,
        time: new Date(item.timestamp).getTime(),
        isActive: unreadTopicParentMsgIds.has(item.parentMsgId),
        topic: item,
      })),
  ];
  const sortedProgressEntries = [...progressEntries].sort((a, b) => b.time - a.time);
  const getProgressEntryKey = (entry: ProgressEntry) =>
    entry.kind === 'task' ? entry.task.session.id : entry.topic.key;
  const getProgressEntrySearchText = (entry: ProgressEntry) =>
    entry.kind === 'task' ? entry.task.session.name : entry.topic.label;
  const mapProgressEntry = (entry: ProgressEntry): SummaryItem =>
    entry.kind === 'task' ? mapProgress(entry.task) : mapParentMsgTopic(entry.topic);
  // 打开时严格取「时间最近的 5 条」。
  const initialProgressEntries: ProgressEntry[] = sortedProgressEntries.slice(
    0,
    MIN_PROGRESS_ITEMS,
  );
  const initialProjects = fullProjects;
  const limitedProgressEntries = useOpenSnapshotLimit(
    sortedProgressEntries,
    initialProgressEntries,
    getProgressEntryKey,
  );
  const limitedProjects = useOpenSnapshotLimit(
    sortedProjects,
    initialProjects,
    project => String(project.id),
  );
  const limitedProgressItems = limitedProgressEntries.map(mapProgressEntry);
  const limitedProjectItems = limitedProjects.map(mapProject);
  const fullDeliverableItems = fullArtifacts.map(mapArtifact);

  const progressItemCount = sortedProgressEntries.length;
  const projectItemCount = sortedProjects.length;
  const allProjectItems =
    detailSection === 'projects' ? sortedProjects.map(mapProject) : limitedProjectItems;

  // 概览整体是否为空：managers 需进度与项目均空，其余页只看进度。
  const isSummaryEmpty =
    mode === 'managers'
      ? progressItemCount === 0 && projectItemCount === 0
      : progressItemCount === 0;
  useEffect(() => {
    onEmptyStateChange?.(isSummaryEmpty);
  }, [isSummaryEmpty, onEmptyStateChange]);

  const emptyProgress: SummaryItem[] = [
    {
      key: 'empty-progress',
      label: <Trans>No recent updates yet</Trans>,
      muted: true,
      emptyState: true,
    },
  ];

  const emptyProjects: SummaryItem[] = [
    {
      key: 'empty-projects',
      label: <Trans>No projects are active</Trans>,
      muted: true,
      emptyState: true,
    },
  ];

  const emptyDeliverables: SummaryItem[] = [
    {
      key: 'empty-deliverables',
      label: <Trans>No recent deliverables</Trans>,
      muted: true,
      emptyState: true,
    },
  ];

  const handleDetailItemClick = useCallback(
    (item: SummaryItem) => {
      if (!detailSection) return;
      logManagerSummaryClick(
        page,
        `${SUMMARY_SECTION_TARGET_PREFIX[detailSection]}_item`,
        item.itemStatus,
        item.itemType,
      );
      item.onClick?.();
    },
    [detailSection, page],
  );
  const handleDetailSearch = useCallback(() => {
    if (!detailSection) return;
    logManagerSummaryClick(page, `${SUMMARY_SECTION_TARGET_PREFIX[detailSection]}_search`);
  }, [detailSection, page]);

  if (detailSection) {
    let detailTitle: React.ReactNode;
    let detailItems: SummaryItem[] = [];
    let detailItemSource: SummaryDetailItemSource | undefined;
    if (detailSection === 'progress') {
      detailTitle = <Trans>Progress</Trans>;
      if (sortedProgressEntries.length > 0) {
        detailItemSource = {
          count: sortedProgressEntries.length,
          getItem: index => mapProgressEntry(sortedProgressEntries[index]),
          getKey: index => getProgressEntryKey(sortedProgressEntries[index]),
          getSearchText: index => getProgressEntrySearchText(sortedProgressEntries[index]),
        };
      } else {
        detailItems = emptyProgress;
      }
    } else if (detailSection === 'projects') {
      detailTitle = <Trans>Projects</Trans>;
      detailItems = allProjectItems.length > 0 ? allProjectItems : emptyProjects;
    }

    return (
      <ManagerSummaryDetailView
        title={detailTitle}
        items={detailItems}
        itemSource={detailItemSource}
        onItemClick={handleDetailItemClick}
        onSearch={handleDetailSearch}
        onBack={() => {
          if (onHeightCapture) onHeightCapture(0);
          else setInternalPanelHeight(null);
          updateDetailSection(null);
          onDetailOpenChange?.(false);
        }}
        containerClass={containerClass || PANEL_CONTAINER_CLASS}
        compact={compact}
        fixedHeight={panelHeight}
      />
    );
  }

  // inline 列表用「打开时快照」限制：初始最多 5 条，打开期间新数据可追加并滚动。
  const progressItems =
    limitedProgressItems.length > 0 ? limitedProgressItems : emptyProgress;
  const projectItems =
    limitedProjectItems.length > 0 ? limitedProjectItems : emptyProjects;
  const sections: SummarySection[] =
    mode === 'managers'
      ? [
          {
            key: 'progress',
            title: <Trans>Recent Progress</Trans>,
            items: progressItems,
            empty: progressItemCount === 0,
          },
          {
            key: 'projects',
            title: <Trans>Working Projects</Trans>,
            items: projectItems,
            empty: projectItemCount === 0,
          },
        ]
      : [
          {
            key: 'progress',
            title: <Trans>Recent Progress</Trans>,
            items: progressItems,
            empty: progressItemCount === 0,
          },
        ];

  // 所有区块均为空时默认不展示该面板（如新建 Manager 后还没有任何进度/项目）；
  // 用户主动点击概览按钮展开时传 hideWhenEmpty=false，强制展示空态。
  if (hideWhenEmpty && isSummaryEmpty) {
    return null;
  }

  return (
    <aside
      ref={asideRef}
      data-manager-summary-panel
      className={`${compact ? 'w-[320px] min-w-[320px]' : `w-[320px] ${SIDE_PANEL_MIN_WIDTH_CLASS}`} max-h-full self-start flex flex-col overflow-hidden p-[12px] ${containerClass || PANEL_CONTAINER_CLASS}`}
      style={
        {
          ...style,
          WebkitAppRegion: 'no-drag',
          height: 'fit-content',
        } as React.CSSProperties
      }
    >
      {sections.map((section, index) => (
        <div key={section.key} className='flex flex-col'>
          <div className='group/section-header flex h-[26px] items-center justify-between px-[6px] py-[4px] text-[13px] leading-[20px] text-black-clear-45-v2'>
            <button
              type='button'
              className='flex min-w-0 items-center gap-[4px] rounded-[4px] pr-[4px] text-left'
              onClick={() => toggleSectionCollapsed(section.key)}
            >
              <span className='min-w-0 truncate'>{section.title}</span>
              {collapsedSections.has(section.key) && (
                <span className='shrink-0'>{formatCount(section.items.length)}</span>
              )}
              <span className='flex size-[16px] shrink-0 items-center justify-center opacity-0 transition-opacity group-hover/section-header:opacity-100'>
                {collapsedSections.has(section.key) ? (
                  <ArrowRightIcon size={12} />
                ) : (
                  <ArrowDownAIcon size={12} />
                )}
              </span>
            </button>
            {!section.empty && (
              <button
                type='button'
                className='rounded-[4px] px-[2px] hover:text-black-clear-65-v2'
                onClick={() => {
                  logManagerSummaryClick(
                    page,
                    `${SUMMARY_SECTION_TARGET_PREFIX[section.key]}_more`,
                  );
                  if (asideRef.current) {
                    const h = asideRef.current.getBoundingClientRect().height;
                    if (onHeightCapture) onHeightCapture(h);
                    else setInternalPanelHeight(h);
                  }
                  updateDetailSection(section.key);
                  onDetailOpenChange?.(true);
                }}
              >
                <Trans>More</Trans>
              </button>
            )}
          </div>
          {!collapsedSections.has(section.key) && (
            <div
              className='flex flex-col overflow-y-auto [&::-webkit-scrollbar]:w-[4px] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-black-clear-15-v2 [&::-webkit-scrollbar-track]:bg-transparent pb-[6px] rounded-[6px]'
              style={{ maxHeight: Math.min(section.items.length * 32 + 6, 176) }}
            >
              {section.items.map(item => {
                if (item.emptyState) {
                  return (
                    <div
                      key={item.key}
                      className='flex h-[32px] w-full items-center px-[6px] text-left text-[13px] leading-[20px] text-black-clear-35-v2'
                    >
                      <span className='min-w-0 truncate'>{item.label}</span>
                    </div>
                  );
                }
                const rowButton = (
                  <button
                    key={item.key}
                    type='button'
                    disabled={!item.onClick}
                    className='group/summary-row flex h-[32px] w-full items-center gap-[8px] rounded-[4px] p-[6px] text-left text-[13px] leading-[20px] text-black-clear-85-v2 hover:bg-black-clear-4-v2 disabled:cursor-default'
                    onClick={() => {
                      logManagerSummaryClick(
                        page,
                        `${SUMMARY_SECTION_TARGET_PREFIX[section.key]}_item`,
                        item.itemStatus,
                        item.itemType,
                      );
                      item.onClick?.();
                    }}
                  >
                    <span className='flex size-[14px] shrink-0 items-center justify-center'>
                      {item.icon}
                    </span>
                    <span
                      className={`min-w-0 ${item.rightElement ? 'shrink truncate' : 'flex-1 truncate'} ${item.muted ? 'text-black-clear-35-v2' : ''} ${
                        item.completed ? 'text-black-clear-45-v2 line-through' : ''
                      }`}
                    >
                      {item.label}
                    </span>
                    {item.rightElement}
                    {item.trailingElement ? (
                      <span className='ml-auto flex shrink-0 items-center'>
                        {item.trailingElement}
                      </span>
                    ) : (
                      item.time && (
                        <span className='ml-auto hidden shrink-0 text-[12px] leading-[18px] text-black-clear-35-v2 group-hover/summary-row:inline'>
                          {item.time}
                        </span>
                      )
                    )}
                  </button>
                );
                return item.tooltip ? (
                  <Tooltip key={item.key} content={item.tooltip} placement='top' delay={300}>
                    {rowButton}
                  </Tooltip>
                ) : (
                  rowButton
                );
              })}
            </div>
          )}
          {index < sections.length - 1 && (
            <div className='mx-[6px] my-[10px] h-px bg-black-clear-6-v2' />
          )}
        </div>
      ))}
    </aside>
  );
});

export const TaskListPanel = observer(function TaskListPanel({
  kanbanMode,
  containerClass,
}: {
  kanbanMode?: boolean;
  containerClass?: string;
}) {
  useLingui();
  const panelTitle = taskflowRenderStore.renderTitle;

  useEffect(() => {
    logManagerPanelDisplay('ai2ui');
  }, []);

  const canvasBg = taskflowRenderStore.canvas?.backgroundImage;

  return (
    <div
      className={`${kanbanMode ? `w-[300px] ${SIDE_PANEL_MIN_WIDTH_CLASS}` : `${SIDE_PANEL_MIN_WIDTH_CLASS} flex-none`} flex flex-col ${containerClass || PANEL_CONTAINER_CLASS}`}
    >
      <div className='flex items-center px-4 pt-3 pb-3'>
        <div className='flex items-center gap-1.5 flex-1'>
          <h2 className='text-[16px] font-semibold leading-6 text-black-clear-85-v2'>
            {panelTitle ?? <Trans>Pulse</Trans>}
          </h2>
        </div>
        <div className='flex items-center gap-2'>
          {taskflowRenderStore.hasSpec && <OutputStyleButton />}
          {taskflowRenderStore.templateCount > 0 && <OutputStyleMenu />}
        </div>
      </div>

      <div
        className={`flex-1 min-h-0 px-4 pb-4 ${kanbanMode ? 'overflow-y-auto overflow-x-hidden' : 'overflow-y-auto'}`}
        style={
          canvasBg
            ? {
                backgroundImage: `url("${canvasBg.replace(/[\\"]/g, '\\$&')}")`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                backgroundRepeat: 'no-repeat',
              }
            : undefined
        }
      >
        {taskflowRenderStore.hasSpec ? (
          <>
            <NewStyleCard />
            <TaskflowRenderHost />
          </>
        ) : (
          <TaskflowBlankState />
        )}
      </div>
    </div>
  );
});

const EmbeddedTaskPanel = observer(function EmbeddedTaskPanel({
  containerClass,
}: {
  containerClass?: string;
}) {
  const embeddedPane = appController.managerSession.embeddedSessionPane;
  const project = embeddedPane.resolvedProject;
  const workspace = embeddedPane.resolvedWorkspace;
  const session = embeddedPane.resolvedSession;

  const handleClose = useCallback(() => {
    embeddedPane.close();
    if (appViewModel.activeRightPanel === 'embedded') {
      appViewModel.setActiveRightPanel(null, { persist: false });
    }
  }, [embeddedPane]);

  useEffect(() => {
    if (appViewModel.activeRightPanel !== 'embedded') {
      return;
    }

    if (session) {
      return;
    }

    if (embeddedPane.selectedSessionId != null) {
      return;
    }

    embeddedPane.close();
    appViewModel.setActiveRightPanel(appController.getInitialActiveRightPanel(), {
      persist: false,
    });
  }, [embeddedPane, session, embeddedPane.selectedSessionId]);

  if (!project || !workspace || !session) {
    if (embeddedPane.selectedSessionId != null) {
      return (
        <div
          className={`flex-1 ${SIDE_PANEL_MIN_WIDTH_CLASS} flex h-full items-center justify-center ${containerClass || PANEL_CONTAINER_CLASS}`}
        >
          <Spinner size='sm' />
        </div>
      );
    }
    return null;
  }

  return (
    <div
      className={`flex-1 ${SIDE_PANEL_MIN_WIDTH_CLASS} flex h-full min-h-0 flex-col overflow-hidden ${containerClass || PANEL_CONTAINER_CLASS}`}
    >
      <ManagerEmbeddedSessionPane
        session={session}
        project={project}
        workspace={workspace}
        projectId={project.id}
        onClose={handleClose}
        hideTopBar={embeddedPane.hideTopBar}
      />
    </div>
  );
});

/**
 * Route any action (`cb`) into the (singleton) manager chatbox: switch the
 * Workbench main pane to the resolved manager session and invoke `cb` with the
 * bound ChatboxController, waiting for it to mount if necessary.
 *
 * Manager chat target resolution (via `workbenchModel.resolveManagerChatTarget`):
 *   1. current route is manager-session → that
 *   2. previous route is manager-session → that
 *   3. first manager session fallback
 *   4. no manager → returns false (caller decides fallback)
 *
 * Returns true if routed (callback will fire now or when the controller binds).
 */
export function runOnManagerChatbox(cb: (controller: ChatboxController) => void): boolean {
  const target = workbenchModel.resolveManagerChatTarget();
  if (!target) return false;
  workbenchModel.openMain('manager-session', { id: target.id });
  appController.managerSession.chatboxData.whenChatboxReady(cb);
  return true;
}

type ProjectStatusFilter = 'in_progress' | 'error' | 'completed';

const STATUS_FILTER_OPTIONS: {
  key: ProjectStatusFilter;
  Icon: React.FC<{ size?: number | string; className?: string }>;
  iconClass: string;
}[] = [
  { key: 'in_progress', Icon: TimeIcon, iconClass: 'text-status-info-info-v2' },
  { key: 'error', Icon: TerminalFailureFillingIcon, iconClass: 'text-status-error-error-v2' },
  {
    key: 'completed',
    Icon: TerminalCompleteFillingIcon,
    iconClass: 'text-status-success-success-v2',
  },
];

const STATUS_FILTER_LABELS: Record<ProjectStatusFilter, React.ReactNode> = {
  in_progress: <Trans>In progress</Trans>,
  error: <Trans>Failed</Trans>,
  completed: <Trans>Done</Trans>,
};

function matchesStatusFilter(project: ProjectModel, filters: Set<ProjectStatusFilter>): boolean {
  if (filters.size === 0) return true;
  if (filters.size === STATUS_FILTER_OPTIONS.length) return true;
  if (project.sessions.length === 0) return false;
  return project.sessions.some(s => {
    if (filters.has('in_progress') && (s.status === 'running' || s.status === 'pending'))
      return true;
    if (filters.has('error') && s.status === 'error') return true;
    if (filters.has('completed') && s.status === 'completed') return true;
    return false;
  });
}

function ProjectStatusFilterPopover({
  activeFilters,
  onToggle,
}: {
  activeFilters: Set<ProjectStatusFilter>;
  onToggle: (key: ProjectStatusFilter) => void;
}) {
  const isFiltered = activeFilters.size > 0 && activeFilters.size < STATUS_FILTER_OPTIONS.length;
  const activeOptions = STATUS_FILTER_OPTIONS.filter(({ key }) => activeFilters.has(key));

  return (
    <Popover placement='bottom-end'>
      <PopoverTrigger>
        {isFiltered ? (
          <button
            type='button'
            className='flex items-center gap-1 rounded-[30px] h-5 px-1 cursor-pointer text-black-clear-65-v2 hover:bg-black-clear-6-v2 transition-colors'
          >
            <span className='flex items-center pr-1'>
              {activeOptions.map(({ key, Icon, iconClass }, idx) => (
                <span key={key} style={idx > 0 ? { marginLeft: -4 } : undefined}>
                  <Icon size={14} className={iconClass} />
                </span>
              ))}
            </span>
            <span className='text-[13px] leading-[1.5] whitespace-nowrap'>
              {activeFilters.size} <Trans>Statuses</Trans>
            </span>
          </button>
        ) : (
          <IconButton icon={<ListFilterIcon />} size='sm' />
        )}
      </PopoverTrigger>
      <PopoverContent className='relative popover-dropdown min-w-[140px] p-[6px]'>
        <div className='w-full flex flex-col gap-[2px]'>
          {STATUS_FILTER_OPTIONS.map(({ key, Icon, iconClass }) => (
            <div
              key={key}
              className='flex items-center justify-between gap-[4px] h-[24px] px-[6px] py-[3px] rounded-[4px] cursor-pointer hover:bg-black-clear-4-v2 transition-colors'
              onClick={() => onToggle(key)}
            >
              <span className='flex-1 flex items-center gap-[3px]'>
                <Icon size={14} className={iconClass} />
                <span className='text-[12px] leading-[18px] text-black-clear-85-v2 whitespace-nowrap'>
                  {STATUS_FILTER_LABELS[key]}
                </span>
              </span>
              <Checkbox
                size='xs'
                isSelected={activeFilters.has(key)}
                isDisabled={activeFilters.has(key) && activeFilters.size <= 1}
                onValueChange={() => onToggle(key)}
              />
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

const INITIAL_PROJECT_COUNT = 6;

export const PROJECT_COL_PREF_KEY = 'verdent_project_panel_col_pref';
const COL_ITEM_MIN_WIDTH = 320;

function getStoredColumnPref(): 1 | 2 {
  try {
    const v = localStorage.getItem(PROJECT_COL_PREF_KEY);
    return v === '2' ? 2 : 1;
  } catch {
    return 1;
  }
}

const ProjectListPanel = observer(function ProjectListPanel({
  kanbanMode,
  containerClass,
}: {
  kanbanMode?: boolean;
  containerClass?: string;
}) {
  useLingui();
  const [visibleCount, setVisibleCount] = useState(INITIAL_PROJECT_COUNT);
  const [statusFilters, setStatusFilters] = useState<Set<ProjectStatusFilter>>(
    new Set<ProjectStatusFilter>(['in_progress', 'error', 'completed']),
  );
  const scrollRef = useRef<HTMLDivElement>(null);
  const [columnPref, setColumnPref] = useState<1 | 2>(getStoredColumnPref);
  const [canFitTwoCols, setCanFitTwoCols] = useState(false);
  const isFirstResize = useRef(true);

  useEffect(() => {
    logManagerPanelDisplay('projects');
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(entries => {
      const width = entries[0]?.contentRect.width ?? 0;
      const fits = width >= COL_ITEM_MIN_WIDTH * 2 + 12;
      setCanFitTwoCols(fits);
      if (isFirstResize.current) {
        isFirstResize.current = false;
        return;
      }
      const newPref = fits ? 2 : 1;
      setColumnPref(newPref);
      try {
        localStorage.setItem(PROJECT_COL_PREF_KEY, String(newPref));
      } catch {}
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const useTwoColumns = canFitTwoCols && columnPref === 2;

  const [createMenuOpen, setCreateMenuOpen] = useState(false);

  const handleOpenProject = () => {
    setCreateMenuOpen(false);
    void appController.addLocalProject();
  };

  const handleToggleFilter = useCallback((key: ProjectStatusFilter) => {
    setStatusFilters(prev => {
      if (prev.has(key) && prev.size <= 1) return prev;
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
    setVisibleCount(INITIAL_PROJECT_COUNT);
  }, []);

  const projects = appController.projects;
  // Access observable timestamps so MobX tracks them for re-rendering
  const _sortKey = projects.map(p => (p.lastOpenedAt ?? p.createdAt)?.getTime() ?? 0).join(',');
  const sortedProjects = useMemo(
    () =>
      [...projects].sort((left, right) => {
        const leftTime = (left.lastOpenedAt ?? left.createdAt)?.getTime() ?? 0;
        const rightTime = (right.lastOpenedAt ?? right.createdAt)?.getTime() ?? 0;
        return rightTime - leftTime;
      }),
    [],
  );

  const filteredProjects = useMemo(
    () => sortedProjects.filter(p => matchesStatusFilter(p, statusFilters)),
    [sortedProjects, statusFilters],
  );

  const visibleProjects = filteredProjects.slice(0, visibleCount);
  const hasMore = visibleCount < filteredProjects.length;

  const handleShowMore = useCallback(() => {
    setVisibleCount(filteredProjects.length);
  }, [filteredProjects.length]);

  return (
    <div
      className={`${kanbanMode ? `flex-1 ${SIDE_PANEL_MIN_WIDTH_CLASS}` : `${SIDE_PANEL_MIN_WIDTH_CLASS} flex-none`} flex h-full flex-col ${containerClass || PANEL_CONTAINER_CLASS}`}
    >
      <div className='flex items-center px-4 pt-3 pb-3'>
        <h2 className='text-[16px] font-semibold leading-6 text-black-clear-85-v2 flex-1'>
          <Trans>Projects</Trans>
        </h2>
        <div className='flex items-center gap-2'>
          <ProjectStatusFilterPopover activeFilters={statusFilters} onToggle={handleToggleFilter} />
          <Popover
            placement='bottom-end'
            isOpen={createMenuOpen}
            onOpenChange={setCreateMenuOpen}
            triggerScaleOnOpen={false}
            shouldBlockScroll={false}
          >
            <PopoverTrigger>
              <Button variant='primary' size='xs' startContent={<Folder3Icon size={14} />}>
                <Trans>Create</Trans>
              </Button>
            </PopoverTrigger>
            <PopoverContent className='p-[6px] bg-background-deck-overlay-modal-v2 border-[0.5px] border-black-clear-10-v2 rounded-[6px] shadow-[0px_4px_10px_0px_rgba(0,0,0,0.2)] min-w-[280px]'>
              <div className='flex flex-col gap-[2px] w-full'>

                <button
                  type='button'
                  onClick={handleOpenProject}
                  className='flex items-center gap-[8px] p-[6px] rounded-[4px] hover:bg-black-clear-4-v2 transition-colors cursor-pointer w-full'
                >
                  <Folder2Icon size={16} className='text-black-clear-85-v2 shrink-0' />
                  <span className='text-[12px] font-medium leading-[18px] text-black-clear-85-v2 whitespace-nowrap'>
                    <Trans>Create or open local project</Trans>
                  </span>
                </button>

              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      <div
        ref={scrollRef}
        className={`flex-1 min-h-0 px-4 pb-4 ${kanbanMode ? 'overflow-y-auto overflow-x-hidden' : 'overflow-y-auto'}`}
      >
        {filteredProjects.length === 0 ? (
          appController.projectsLoading ? (
            <div className='h-full flex items-center justify-center'>
              <Spinner size='sm' />
            </div>
          ) : sortedProjects.length === 0 ? (
            <ProjectListEmpty />
          ) : (
            <ProjectFilterEmpty />
          )
        ) : kanbanMode && useTwoColumns ? (
          <div style={{ columns: `2 ${COL_ITEM_MIN_WIDTH}px`, columnGap: '12px' }}>
            {visibleProjects.map(project => (
              <div key={project.id} className='break-inside-avoid mb-3'>
                <ProjectListCard project={project} kanbanMode statusFilters={statusFilters} />
              </div>
            ))}
          </div>
        ) : (
          <div className='flex flex-col gap-3'>
            {visibleProjects.map(project => (
              <ProjectListCard
                key={project.id}
                project={project}
                kanbanMode={kanbanMode}
                statusFilters={statusFilters}
              />
            ))}
          </div>
        )}
        {hasMore && (
          <div className='flex items-center gap-3 cursor-pointer mt-3' onClick={handleShowMore}>
            <div className='flex-1 h-0 border-t-[0.5px] border-black-clear-10-v2' />
            <div className='flex items-center gap-[6px] shrink-0'>
              <span className='text-[12px] leading-[18px] text-black-clear-45-v2 whitespace-nowrap'>
                <Trans>More Projects</Trans>
              </span>
              <ArrowDownAIcon size={12} className='text-black-clear-45-v2' />
            </div>
            <div className='flex-1 h-0 border-t-[0.5px] border-black-clear-10-v2' />
          </div>
        )}
      </div>
    </div>
  );
});

function ProjectListEmpty() {

  const handleOpenProject = () => {
    void appController.addLocalProject();
  };

  return (
    <div className='h-full flex flex-col gap-3 items-center justify-center'>
      <div className='flex flex-col items-center gap-1'>
        <Folder2Icon size={28} className='text-black-clear-25-v2' />
        <span className='text-[12px] font-medium leading-[18px] text-black-clear-45-v2'>
          <Trans>No Project</Trans>
        </span>
      </div>
      <div className='w-[280px] rounded-[6px]'>
        <div className='flex flex-col gap-[6px] p-[6px]'>

          <button
            type='button'
            onClick={handleOpenProject}
            className='flex items-center gap-2 p-2 rounded-[4px] bg-black-clear-4-v2 cursor-pointer hover:bg-black-clear-8-v2 transition-colors w-full'
          >
            <Folder2Icon size={16} className='text-black-clear-85-v2 shrink-0' />
            <span className='flex-1 text-left text-[12px] font-medium leading-[18px] text-black-clear-85-v2'>
              <Trans>Create or open local project</Trans>
            </span>
            <ArrowRightIcon size={16} className='text-black-clear-45-v2 shrink-0' />
          </button>

        </div>
      </div>
    </div>
  );
}

function ProjectFilterEmpty() {
  return (
    <div className='h-full flex flex-col items-center justify-center pb-1'>
      <div className='flex flex-col items-center gap-1'>
        <Folder2Icon size={28} className='text-black-clear-25-v2' />
        <div className='text-[12px] font-medium leading-[18px] text-black-clear-45-v2 text-center'>
          <p>
            <Trans>The filtered content is empty.</Trans>
          </p>
          <p>
            <Trans>Please reselect.</Trans>
          </p>
        </div>
      </div>
    </div>
  );
}

const DEFAULT_VISIBLE_TASKS = 5;
const LOAD_MORE_INCREMENT = 5;

const ProjectListCard = observer(function ProjectListCard({
  project,
  kanbanMode,
  statusFilters,
}: {
  project: ProjectModel;
  kanbanMode?: boolean;
  statusFilters: Set<ProjectStatusFilter>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [visibleCount, setVisibleCount] = useState(DEFAULT_VISIBLE_TASKS);
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement>(null);

  const filteredSessions = useMemo(() => {
    // Filter out multi-model child sessions, only show parent tasks
    const sessions = project.sessions.filter(s => !(s.parentSessionId && s.multiModelKey));
    const filtered =
      statusFilters.size === 0
        ? sessions
        : sessions.filter(s => {
            if (
              statusFilters.has('in_progress') &&
              (s.status === 'running' || s.status === 'pending')
            )
              return true;
            if (statusFilters.has('error') && s.status === 'error') return true;
            if (statusFilters.has('completed') && s.status === 'completed') return true;
            return false;
          });
    // Sort by most recent activity
    return [...filtered].sort((a, b) => {
      const aTime = new Date(a.runStartedAt || a.createdAt).getTime();
      const bTime = new Date(b.runStartedAt || b.createdAt).getTime();
      return bTime - aTime;
    });
  }, [project.sessions, statusFilters]);

  const count = filteredSessions.length;
  const isExpanded = kanbanMode || expanded;
  const hasMore = visibleCount < count;
  const visibleTasks: ManagerTask[] = filteredSessions.slice(0, visibleCount).map(session => ({
    taskId: session.id,
    title: session.name,
    projectName: project.name,
    projectPath: project.path,
    projectId: project.id,
    status: session.status,
  }));

  const hasMoreRef = useRef(hasMore);
  hasMoreRef.current = hasMore;
  const countRef = useRef(count);
  countRef.current = count;

  useEffect(() => {
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries[0]?.isIntersecting && hasMoreRef.current) {
          setVisibleCount(prev => Math.min(prev + LOAD_MORE_INCREMENT, countRef.current));
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [expanded]);

  const handleProjectDragStart = useCallback(
    (e: React.DragEvent) => {
      const ws = project.activeWorkspace;
      const dragData: ProjectDragData = {
        projectId: project.id,
        name: project.name,
        path: ws?.path || project.path,
        workspaceId: ws?.id,
        workspaceName: ws?.name,
        workspaceType: ws?.type,
        branch: ws?.currentBranch?.name,
      };
      e.dataTransfer.setData(DND_MIME_TYPES.PROJECT, JSON.stringify(dragData));
      e.dataTransfer.effectAllowed = 'copy';
    },
    [project],
  );

  const handleToggle = useCallback(() => {
    if (kanbanMode) {
      void openProjectTarget(project.id);
      return;
    }
    if (count === 0) {
      void openProjectTarget(project.id);
      return;
    }
    setExpanded(prev => !prev);
  }, [kanbanMode, count, project.id]);

  const handleJump = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      void openProjectTarget(project.id);
    },
    [project.id],
  );

  const handleDelete = useCallback(async () => {
    logHomeProjectClick('delete_project_panel', project.name);
    const confirmed = await showLocalProjectDeleteConfirmation(project.name);
    if (!confirmed) return;
    await appController.deleteProject(project.id, { source: project.sourceKind });
  }, [project.id, project.name, project.sourceKind]);

  return (
    <div
      className={`group/card flex flex-col rounded-[6px] px-[6px] py-[8px] border-[0.5px] border-border-clear-10-6-v2 bg-background-manger-modal-v2 ${kanbanMode ? 'w-full max-w-[712px] cursor-pointer' : ''}`}
      onClick={kanbanMode ? handleToggle : undefined}
      draggable
      onDragStart={handleProjectDragStart}
    >
      <div
        className='flex items-center gap-2 px-[6px] rounded-[4px] transition-colors hover:bg-black-clear-4-v2 sticky top-0 z-10 bg-background-manger-modal-v2'
        onClick={kanbanMode ? undefined : handleToggle}
      >
        <div className='flex-1 min-w-0 flex items-center justify-between gap-0.5 h-[28px]'>
          <Tooltip content={project.path} placement='top' delay={300}>
            <p className='text-[14px] font-semibold leading-5 text-black-clear-85-v2 truncate'>
              {project.name}
            </p>
          </Tooltip>
          <div className='flex items-center gap-[12px]'>
            <div
              className='shrink-0 opacity-0 group-hover/card:opacity-100 transition-opacity'
              onClick={e => e.stopPropagation()}
            >
              <Popover isOpen={menuOpen} onOpenChange={setMenuOpen} placement='bottom-end'>
                <PopoverTrigger>
                  <button
                    type='button'
                    className='flex items-center justify-center cursor-pointer text-black-clear-45-v2'
                  >
                    <MoreIcon size={14} />
                  </button>
                </PopoverTrigger>
                <MenuPopoverContent>
                  <MenuItem
                    label={t`Settings`}
                    onClick={() => {
                      setMenuOpen(false);
                      setSettingsVisible(true);
                    }}
                  />
                  <MenuItem
                    label={t`Delete`}
                    onClick={() => {
                      setMenuOpen(false);
                      void handleDelete();
                    }}
                  />
                </MenuPopoverContent>
              </Popover>
            </div>

            <Tooltip content={project.path} placement='top' delay={300}>
              <button
                type='button'
                onClick={handleJump}
                className='shrink-0 flex items-center justify-center cursor-pointer hover:opacity-80 transition-opacity'
              >
                <ExpandLargeWindowIcon size={12} className='text-black-clear-45-v2' />
              </button>
            </Tooltip>
          </div>
        </div>
      </div>

      {isExpanded && count > 0 && (
        <div
          ref={scrollContainerRef}
          onClick={event => event.stopPropagation()}
          className='mt-[6px]'
        >
          {visibleTasks.map(task => (
            <ColumnTaskItem key={task.taskId} task={task} />
          ))}
          {hasMore && <div ref={loadMoreSentinelRef} className='h-1' />}
        </div>
      )}
      <div onClick={e => e.stopPropagation()}>
        <ProjectSettingsModal
          project={project}
          isOpen={settingsVisible}
          onClose={() => setSettingsVisible(false)}
        />
      </div>
    </div>
  );
});
