import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Tooltip } from '@verdent/design';
import {
  ChatInprogressLineIcon,
  CheckIcon,
  ClosureIcon,
  Folder2Icon,
  SearchIcon,
  TodoIcon,
} from '@verdent/design/icons';
import { ChevronDown } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { useEffect, useRef, useState } from 'react';

import { appViewModel } from '@/components/AppViewModel';
import { ProjectListIcon } from '@/components/common/ProjectListIcon';
import { requestOpenThreadFromFeed } from '@/components/ManagerTabs/threadOpenRequest';
import type { AvatarColor } from '@/components/SettingsPage/PresetAvatar';
import { appController } from '@/models/AppController';
import { personalizationStore } from '@/models/PersonalizationStore';
import { topicStore } from '@/models/TopicStore';
import {
  DiscordColorIcon,
  FeishuColorIcon,
  SlackColorIcon,
  TelegramColorIcon,
  VerdentAppColorIcon,
  WhatsappColorIcon,
} from '../../generated/icons';
import {
  type ConversationSearchItem,
  type ConversationSearchItemBase,
  conversationSearchService,
  type FilterOption,
} from '../../services/ConversationSearch/ConversationSearchService';
import { AssistantAvatar } from '../ChatMessage/components/MessageList/assistant-message/AssistantAvatar';
import { DingTalkColorIcon } from '../common/DingTalkColorIcon';
import { resolveGlobalSearchFeedLocateTarget } from './globalSearchFeedLocateTarget';
import {
  getGlobalSearchRecentItemType,
  getGlobalSearchResultItemType,
  logGlobalSearchClick,
  logGlobalSearchDisplay,
  logGlobalSearchListItemClick,
} from './logSearchTelemetry';
import { useGlobalConversationSearchShortcut } from './useGlobalConversationSearchShortcut';

const channelIconMap: Record<string, React.FC<{ className?: string }>> = {
  telegram: TelegramColorIcon,
  feishu: FeishuColorIcon,
  discord: DiscordColorIcon,
  slack: SlackColorIcon,
  whatsapp: WhatsappColorIcon,
  dingtalk: DingTalkColorIcon,
  verdent_app: VerdentAppColorIcon,
};

function HighlightText({
  text,
  ranges,
}: {
  text: string;
  ranges: Array<{ start: number; end: number }>;
}) {
  if (ranges.length === 0) return <span>{text}</span>;
  const parts: Array<{ text: string; highlighted: boolean }> = [];
  const sortedRanges = [...ranges]
    .filter(range => range.start >= 0 && range.end > range.start && range.start < text.length)
    .sort((a, b) => a.start - b.start);
  let cursor = 0;
  for (const range of sortedRanges) {
    const start = Math.max(cursor, range.start);
    const end = Math.min(text.length, range.end);
    if (end <= start) continue;
    if (cursor < start) parts.push({ text: text.slice(cursor, start), highlighted: false });
    parts.push({ text: text.slice(start, end), highlighted: true });
    cursor = end;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), highlighted: false });

  return (
    <span>
      {parts.map((part, i) =>
        part.highlighted ? (
          <span key={i} className='text-status-success-success-v2 font-medium'>
            {part.text}
          </span>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </span>
  );
}

function getManagerDisplayName(sessionId: string | null | undefined, fallbackName?: string): string {
  if (sessionId && personalizationStore.sessionRoleNameMap.has(sessionId)) {
    return personalizationStore.getSessionRoleName(sessionId);
  }
  return fallbackName || (sessionId ? 'Manager' : personalizationStore.roleName);
}

const ManagerSessionAvatar = observer(function ManagerSessionAvatar({
  sessionId,
  fallbackName,
}: {
  sessionId?: string | null;
  fallbackName?: string;
}) {
  const avatar = sessionId ? personalizationStore.getSessionAvatar(sessionId) : undefined;
  return (
    <AssistantAvatar
      name={getManagerDisplayName(sessionId, fallbackName)}
      avatarColor={
        sessionId
          ? (avatar?.avatarColor as AvatarColor | 'custom' | undefined)
          : personalizationStore.avatarColor
      }
      customAvatar={sessionId ? avatar?.customAvatar : personalizationStore.customAvatar}
      size={14}
      showName={false}
      useWebp
    />
  );
});

function SourceIcon({ item }: { item: ConversationSearchItemBase }) {
  if (item.sourceType === 'channel' && item.channelType) {
    const Icon = channelIconMap[item.channelType];
    if (Icon) return <Icon className='size-[14px] shrink-0' />;
  }
  if (item.sourceType === 'manager') {
    return <ManagerSessionAvatar sessionId={item.sessionId} fallbackName={item.sourceName} />;
  }
  return <Folder2Icon size={14} className='text-black-clear-45-v2' />;
}

function FilterOptionIcon({ option }: { option: FilterOption }) {
  const Icon = option.channelType ? channelIconMap[option.channelType] : undefined;

  if (option.type === 'manager') {
    return <ManagerSessionAvatar sessionId={option.managerSessionId} fallbackName={option.label} />;
  }

  if (Icon) return <Icon className='size-[14px] shrink-0' />;

  if (option.type === 'project' && option.projectId !== undefined) {
    const project = appController.getProjectByRef({
      source: option.sourceKind,
      projectId: option.projectId,
    });
    const workspace = option.workspaceId
      ? project?.workspaces.find(candidate => candidate.id === option.workspaceId)
      : undefined;
    return (
      <ProjectListIcon
        sourceKind={option.sourceKind}
        projectType={project?.type}
        workspaceType={workspace?.type}
        className='size-[14px]'
      />
    );
  }

  return <Folder2Icon size={14} className='shrink-0 text-black-clear-45-v2' />;
}

/** Look up channel info from gatewayChannels by channelChatId */
function resolveChannelInfo(channelChatId: string) {
  const channel = appController.managerSession?.gatewayChannels?.find(
    ch => ch.channelId === channelChatId || ch.conversationId === channelChatId,
  );
  return channel;
}

function openEmbeddedTaskBySessionId(
  taskSessionId: string,
  options?: { locateMessageId?: number },
): void {
  for (const project of appController.projects) {
    const workspace = project.workspaces.find(candidate =>
      candidate.findSessionById(taskSessionId),
    );
    if (!workspace) continue;
    topicStore.clearReplyPanelRestore();
    appController.managerSession.embeddedSessionPane.openSessionRef(
      { source: project.sourceKind, projectId: project.id, sessionId: taskSessionId },
      { locateMessageId: options?.locateMessageId },
    );
    appViewModel.setActiveRightPanel('embedded', { persist: false });
    return;
  }
}

function requestOpenThreadFromSearchResult(item: ConversationSearchItem): void {
  if (item.parentMsgId == null) return;
  const focusKey = `${item.msgId}-${item.matchedRole === 'user' ? 'user' : 'agent'}`;
  requestOpenThreadFromFeed({
    sessionId: item.sessionId,
    parentMsgId: item.parentMsgId,
    ...(item.parentMsgKind === 'task' ? { parentMsgKind: 'task' as const } : {}),
    ...(item.parentAssistantMsgId ? { parentAssistantMsgId: item.parentAssistantMsgId } : {}),
    focusKey,
  });
}

function getSearchResultSourceLabel(item: ConversationSearchItem): string {
  const isManager =
    item.sourceKind === 'local' && appController.managerProject?.id === item.projectId;

  if (isManager) {
    const effectiveChannelId = item.channelChatId || item.gatewayChannelId;
    if (effectiveChannelId) {
      const channel = resolveChannelInfo(effectiveChannelId);
      const channelType = item.channelType || channel?.channelType;
      return item.channelTarget || channel?.target || channel?.sender || channelType || 'Channel';
    }
    return getManagerDisplayName(item.managerSessionId ?? item.sessionId, item.sessionName);
  }

  const project = appController.getProjectByRef({
    source: item.sourceKind,
    projectId: item.projectId,
  });
  if (!project) return item.sessionName;

  const workspace = item.workspaceId
    ? project.workspaces.find(w => w.id === item.workspaceId)
    : undefined;
  return workspace && workspace.type !== 'base'
    ? `${project.name} · ${workspace.name}`
    : project.name;
}

function SearchResultSourceIcon({ item }: { item: ConversationSearchItem }) {
  const isManager =
    item.sourceKind === 'local' && appController.managerProject?.id === item.projectId;
  const effectiveChannelId = item.channelChatId || item.gatewayChannelId;

  if (isManager && effectiveChannelId) {
    const channel = resolveChannelInfo(effectiveChannelId);
    const channelType = item.channelType || channel?.channelType;
    const Icon = channelType ? channelIconMap[channelType] : undefined;
    if (Icon) return <Icon className='size-[14px] shrink-0' />;
    return <Folder2Icon size={14} className='shrink-0 text-black-clear-45-v2' />;
  }

  if (isManager) {
    return (
      <ManagerSessionAvatar
        sessionId={item.managerSessionId ?? item.sessionId}
        fallbackName={item.sessionName}
      />
    );
  }

  const project = appController.getProjectByRef({
    source: item.sourceKind,
    projectId: item.projectId,
  });
  const workspace = item.workspaceId
    ? project?.workspaces.find(candidate => candidate.id === item.workspaceId)
    : undefined;
  return (
    <ProjectListIcon
      sourceKind={item.sourceKind}
      projectType={project?.type}
      workspaceType={workspace?.type}
      className='size-[14px]'
    />
  );
}

function SearchResultSourceRow({ item }: { item: ConversationSearchItem }) {
  return (
    <div className='flex min-w-0 items-center gap-[4px]'>
      <SearchResultSourceIcon item={item} />
      <span className='min-w-0 truncate text-[12px] font-semibold leading-[18px] text-black-clear-85-v2'>
        {getSearchResultSourceLabel(item)}
      </span>
    </div>
  );
}

function isManagerTaskCardResult(item: ConversationSearchItem): boolean {
  return (
    item.resultSurface === 'manager' &&
    item.taskSessionId != null &&
    item.managerAnchorMsgId != null &&
    item.managerAnchorSurface === 'task-card'
  );
}

function ConversationTypeBadge({ item }: { item: ConversationSearchItem }) {
  const showTaskBadge = isManagerTaskCardResult(item);
  if (!item.isThread && !showTaskBadge) return null;
  const Icon = item.isThread ? ChatInprogressLineIcon : TodoIcon;
  const label = item.isThread ? t`Thread` : t`Task`;

  return (
    <span className='inline-flex h-[16px] shrink-0 items-center gap-[4px] rounded-[2px] border border-black-clear-6-v2 bg-black-clear-6-v2 px-[4px] text-[11px] leading-[16px] text-black-clear-65-v2'>
      <Icon size={10} className='shrink-0 [&>path]:fill-opacity-100' />
      {label}
    </span>
  );
}

function SearchResultPreviewRow({ item }: { item: ConversationSearchItem }) {
  return (
    <div className='flex min-w-0 items-center gap-[4px] text-[12px] leading-[18px] text-black-clear-85-v2'>
      <ConversationTypeBadge item={item} />
      <span className='min-w-0 flex-1 truncate'>
        <HighlightText text={item.matchedText} ranges={item.matchRanges} />
      </span>
    </div>
  );
}

function RecentSessionRow({ item }: { item: ConversationSearchItemBase }) {
  return (
    <div className='flex min-w-0 flex-col gap-[4px]'>
      <div className='flex min-w-0 items-center gap-[4px]'>
        <SourceIcon item={item} />
        <span className='min-w-0 truncate text-[12px] font-semibold leading-[18px] text-black-clear-85-v2'>
          {item.sourceName}
        </span>
      </div>
      <span className='min-w-0 truncate text-[12px] leading-[18px] text-black-clear-85-v2'>
        {item.sessionName}
      </span>
    </div>
  );
}

function EmptySearchState({ label }: { label: string }) {
  return (
    <div className='flex h-full flex-col items-center justify-center gap-[8px]'>
      <SearchIcon size={32} className='text-black-clear-45-v2' />
      <span className='text-center text-[12px] leading-[18px] text-black-clear-45-v2'>
        {label}
      </span>
    </div>
  );
}

function isCompositionNavigationKey(event: React.KeyboardEvent): boolean {
  if (!['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key)) return false;
  const nativeEvent = event.nativeEvent;
  return nativeEvent.isComposing || nativeEvent.keyCode === 229;
}

function matchesConversationType(
  item: ConversationSearchItem,
  type: typeof conversationSearchService.selectedConversationType,
): boolean {
  if (type === 'all') return true;
  return type === 'thread' ? item.isThread : !item.isThread;
}

function matchesSourceFilter(item: ConversationSearchItem, filter: typeof conversationSearchService.selectedFilter): boolean {
  if (!filter) return true;

  if (filter.type === 'project') {
    if (item.resultSurface !== 'project') return false;
    if (item.sourceKind !== filter.sourceKind) return false;
    if (filter.projectId != null && item.projectId !== filter.projectId) return false;
    return !filter.workspaceId || item.workspaceId === filter.workspaceId;
  }

  if (filter.type === 'channel') {
    if (item.resultSurface !== 'channel') return false;
    return (
      item.gatewayChannelId === filter.channelId ||
      item.channelChatId === filter.channelId ||
      item.managerSessionId === filter.managerSessionId ||
      item.sessionId === filter.managerSessionId
    );
  }

  if (item.resultSurface !== 'manager') return false;
  return item.managerSessionId === filter.managerSessionId || item.sessionId === filter.managerSessionId;
}

interface GlobalConversationSearchWidgetProps {
  showFilters?: boolean;
}

export const GlobalConversationSearchWidget = observer(function GlobalConversationSearchWidget({
  showFilters = true,
}: GlobalConversationSearchWidgetProps) {
  useLingui();
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);
  const [conversationTypeOpen, setConversationTypeOpen] = useState(false);
  const [filterSearchQuery, setFilterSearchQuery] = useState('');
  const service = conversationSearchService;
  useGlobalConversationSearchShortcut();


  useEffect(() => {
    if (service.visible) {
      logGlobalSearchDisplay();
      inputRef.current?.focus();
      setSelectedIndex(0);
      setFilterOpen(false);
      setConversationTypeOpen(false);
      setFilterSearchQuery('');
    }
  }, [service.visible]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [service.query, service.selectedFilterId, service.selectedConversationType]);

  const conversationTypeDisabled = service.isConversationTypeLockedToTask;
  useEffect(() => {
    if (conversationTypeDisabled) {
      setConversationTypeOpen(false);
    }
  }, [conversationTypeDisabled]);

  useEffect(() => {
    if (!showFilters) {
      setFilterOpen(false);
      setConversationTypeOpen(false);
      setFilterSearchQuery('');
    }
  }, [showFilters]);

  if (!service.visible) return null;

  const hasQuery = service.query.trim() !== '';
  const hasActiveSearch = hasQuery || service.hasActiveSearchFilters;
  const results = service.results;
  const visibleResults = results.filter(
    item =>
      matchesConversationType(item, service.effectiveConversationType) &&
      matchesSourceFilter(item, service.selectedFilter),
  );
  const recentSessions = service.recentSessions;
  const filterOptions = service.filterOptions;
  const conversationTypeOptions = service.conversationTypeOptions;
  const selectedFilter = service.selectedFilter;
  const selectedFilterLabel = selectedFilter?.label ?? t`All projects`;
  const selectedConversationTypeLabel =
    service.effectiveConversationType === 'all'
      ? t`All conversation types`
      : service.selectedConversationTypeOption.label;
  const hasConversationTypeValue = service.effectiveConversationType !== 'all';
  const filterSearchText = filterSearchQuery.trim().toLocaleLowerCase();
  const visibleFilterOptions = filterSearchText
    ? filterOptions.filter(opt => opt.label.toLocaleLowerCase().includes(filterSearchText))
    : filterOptions;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (isCompositionNavigationKey(e)) return;

    const currentList = hasActiveSearch ? visibleResults : recentSessions;
    if (e.key === 'Escape') {
      service.hide();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(i => Math.min(i + 1, currentList.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(i => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (hasActiveSearch) {
        const item = visibleResults[selectedIndex];
        if (item) handleSelectResult(item);
      } else {
        const item = recentSessions[selectedIndex];
        if (item) handleSelectRecent(item);
      }
    }
  };

  const handleSelectRecent = (item: ConversationSearchItemBase) => {
    logGlobalSearchListItemClick(getGlobalSearchRecentItemType(item));
    if (item.sourceType === 'manager' || item.sourceType === 'channel') {
      appController.router?.openManagerSession?.(item.sessionId, item.channelId);
    } else {
      const project = appController.getProjectByRef({
        source: item.sourceKind,
        projectId: item.projectId,
      });
      const workspace = project?.findWorkspaceBySessionId(item.sessionId);
      appController.router?.openTask(
        item.projectId,
        item.sessionId,
        workspace?.id ?? item.workspaceId,
        item.sourceKind,
      );
    }
    service.hide();
  };

  const handleSelectResult = (item: ConversationSearchItem) => {
    logGlobalSearchListItemClick(getGlobalSearchResultItemType(item));
    const isManagerProject =
      item.sourceKind === 'local' && appController.managerProject?.id === item.projectId;
    const isManagerResult = !!item.gatewayChannelId || isManagerProject;

    if (isManagerResult) {
      const channelId = item.gatewayChannelId || item.channelChatId || null;
      const locateTarget = resolveGlobalSearchFeedLocateTarget(item);
      if (locateTarget.kind === 'unsupported') {
        service.hide();
        return;
      }

      if (locateTarget.kind === 'thread') {
        appController.managerSession.startFeedLocateTransaction({
          surface: 'main',
          sessionId: item.sessionId,
          channelId,
          targetMessageId: locateTarget.anchorMessageId,
          historyStrategy: 'around-message',
          afterLocate: () => {
            appController.managerSession.embeddedSessionPane.close();
            requestOpenThreadFromSearchResult(item);
          },
        });
      } else if (locateTarget.kind === 'task-card') {
        const taskSessionId = locateTarget.taskSessionId;
        appController.managerSession.startFeedLocateTransaction({
          surface: 'main',
          sessionId: item.sessionId,
          channelId,
          targetMessageId: locateTarget.anchorMessageId,
          surfaceHint: locateTarget.surfaceHint,
          historyStrategy: 'around-message',
          afterLocate: taskSessionId
            ? () => {
                openEmbeddedTaskBySessionId(taskSessionId, {
                  locateMessageId: locateTarget.matchMessageId,
                });
              }
            : undefined,
        });
      } else if (locateTarget.kind === 'feed') {
        appController.managerSession.startFeedLocateTransaction({
          surface: 'main',
          sessionId: item.sessionId,
          channelId,
          targetMessageId: locateTarget.anchorMessageId,
          historyStrategy: 'around-message',
        });
      }

      const isCurrentManagerFeed =
        appController.managerSession.session?.id === item.sessionId &&
        (appController.managerSession.selectedGatewayChannelId ?? null) === channelId;
      if (!isCurrentManagerFeed) {
        appController.router?.openManagerSession?.(item.sessionId, channelId);
      }
    } else {
      const project = appController.getProjectByRef({
        source: item.sourceKind,
        projectId: item.projectId,
      });
      const workspace = project?.findWorkspaceBySessionId(item.sessionId);
      appController.router?.openTask(
        item.projectId,
        item.sessionId,
        workspace?.id ?? undefined,
        item.sourceKind,
      );
      if (item.isThread && item.parentMsgId != null) {
        appViewModel.requestProjectFeedLocate({
          sessionId: item.sessionId,
          messageId: item.parentMsgId,
          afterLocate: () => {
            requestOpenThreadFromSearchResult(item);
          },
        });
      } else {
        appViewModel.requestProjectFeedLocate({
          sessionId: item.sessionId,
          messageId: item.msgId,
          role: item.matchedRole,
        });
      }
    }
    service.hide();
  };

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center'>
      <div className='absolute inset-0 bg-black/50' onClick={() => service.hide()} />
      <div
        className='relative w-[640px] max-w-[calc(100vw-48px)] rounded-[12px] border border-black-clear-6-v2 bg-background-deck-overlay-modal-v2 shadow-[0px_8px_24px_rgba(0,0,0,0.12)] backdrop-blur-[15px]'
        onKeyDown={handleKeyDown}
      >
        <div className='flex h-[48px] items-center gap-[10px] border-b-[0.5px] border-black-clear-6-v2 px-[12px]'>
          <SearchIcon size={16} className='shrink-0 text-black-clear-45-v2' />
          <input
            ref={inputRef}
            type='text'
            value={service.query}
            onChange={e => {
              if (!service.query.trim() && e.target.value.trim()) {
                logGlobalSearchClick('search');
              }
              service.setQuery(e.target.value);
            }}
            placeholder={t`Search tasks, threads, and replies`}
            className='min-w-0 flex-1 bg-transparent text-[14px] leading-[22px] text-black-clear-85-v2 outline-none placeholder:text-black-clear-45-v2'
          />
          <Tooltip content={t`Close`} placement='bottom' delay={300} closeDelay={0}>
            <button
              type='button'
              aria-label={t`Close`}
              className='flex size-[28px] shrink-0 items-center justify-center rounded-[8px] text-black-clear-45-v2 hover:bg-black-clear-4-v2 hover:text-black-clear-85-v2'
              onClick={() => service.hide()}
            >
              <ClosureIcon size={16} />
            </button>
          </Tooltip>
        </div>

        <div className='flex flex-col gap-0 px-[12px] pb-[12px] pt-[4px]'>
          {showFilters && (
          <div className='grid grid-cols-2 gap-[8px] border-b-[0.5px] border-black-clear-6-v2 pb-[4px]'>
            <div className='relative min-w-0'>
              <button
                type='button'
                className={`flex h-[28px] w-full items-center justify-between gap-[8px] rounded-[8px] px-[8px] text-left text-[12px] leading-[18px] hover:bg-black-clear-4-v2 ${
                  selectedFilter ? 'text-black-clear-85-v2' : 'text-black-clear-45-v2'
                }`}
                onClick={() => {
                  logGlobalSearchClick('project_manager_filter');
                  const nextOpen = !filterOpen;
                  setFilterOpen(nextOpen);
                  setConversationTypeOpen(false);
                  if (nextOpen) setFilterSearchQuery('');
                }}
              >
                <span className='flex min-w-0 flex-1 items-center gap-[4px] truncate'>
                  {selectedFilter && <FilterOptionIcon option={selectedFilter} />}
                  <span className='min-w-0 truncate'>{selectedFilterLabel}</span>
                </span>
                <ChevronDown size={12} className='shrink-0' />
              </button>
              {filterOpen && (
                <div className='absolute left-0 top-[32px] z-10 flex max-h-[320px] w-full flex-col gap-[6px] overflow-hidden rounded-[12px] border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 p-[6px] shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] backdrop-blur-[15px]'>
                  <div className='flex h-[30px] shrink-0 items-center gap-[4px] rounded-[8px] bg-black-clear-4-v2 px-[8px]'>
                    <SearchIcon size={12} className='shrink-0 text-black-clear-45-v2' />
                    <input
                      type='text'
                      value={filterSearchQuery}
                      onChange={event => setFilterSearchQuery(event.target.value)}
                      onKeyDown={event => {
                        if (isCompositionNavigationKey(event)) return;
                        if (['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key)) {
                          event.stopPropagation();
                        }
                      }}
                      placeholder={t`search`}
                      className='h-full min-w-0 flex-1 bg-transparent text-[12px] leading-[18px] text-black-clear-85-v2 outline-none placeholder:text-black-clear-25-v2'
                    />
                  </div>
                  <div className='flex min-h-0 flex-col gap-[2px] overflow-y-auto'>
                    <button
                      type='button'
                      className={`flex h-[30px] w-full shrink-0 items-center justify-between rounded-[8px] px-[6px] text-left hover:bg-black-clear-4-v2 ${!service.selectedFilterId ? 'bg-black-clear-4-v2' : ''}`}
                      onClick={() => {
                        setFilterOpen(false);
                        service.setFilter(null);
                      }}
                    >
                      <span className='text-[12px] leading-[18px] text-black-clear-85-v2'>
                        All
                      </span>
                      {!service.selectedFilterId && (
                        <CheckIcon size={14} className='text-black-clear-85-v2' />
                      )}
                    </button>
                  {visibleFilterOptions.map(opt => {
                    const isSelected = service.selectedFilterId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type='button'
                        className={`flex h-[30px] w-full min-w-0 shrink-0 items-center gap-[4px] rounded-[8px] px-[6px] text-left hover:bg-black-clear-4-v2 ${isSelected ? 'bg-black-clear-4-v2' : ''}`}
                        onClick={() => {
                          setFilterOpen(false);
                          service.setFilter(opt.id);
                        }}
                      >
                        <div className='flex min-w-0 flex-1 items-center gap-[4px]'>
                          <FilterOptionIcon option={opt} />
                          <span className='truncate text-[12px] leading-[18px] text-black-clear-85-v2'>
                            {opt.label}
                          </span>
                        </div>
                        {isSelected && (
                          <CheckIcon size={14} className='text-black-clear-85-v2 shrink-0' />
                        )}
                      </button>
                    );
                  })}
                  </div>
                </div>
              )}
            </div>

            <div className='relative min-w-0'>
            <button
              type='button'
              disabled={conversationTypeDisabled}
              className={`flex h-[28px] w-full items-center justify-between gap-[8px] rounded-[8px] px-[8px] text-left text-[12px] leading-[18px] ${
                conversationTypeDisabled
                  ? `cursor-not-allowed ${hasConversationTypeValue ? 'text-black-clear-85-v2' : 'text-black-clear-45-v2'}`
                  : `${hasConversationTypeValue ? 'text-black-clear-85-v2' : 'text-black-clear-45-v2'} hover:bg-black-clear-4-v2`
              }`}
              onClick={() => {
                if (conversationTypeDisabled) return;
                logGlobalSearchClick('conversation_type_filter');
                setConversationTypeOpen(!conversationTypeOpen);
                setFilterOpen(false);
              }}
            >
              <span className='min-w-0 truncate'>{selectedConversationTypeLabel}</span>
              <ChevronDown size={12} className='shrink-0' />
            </button>
            {!conversationTypeDisabled && conversationTypeOpen && (
              <div className='absolute right-0 top-[32px] z-10 flex min-w-full flex-col gap-[2px] rounded-[12px] border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 p-[6px] shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] backdrop-blur-[15px]'>
                {conversationTypeOptions.map(opt => {
                  const isSelected = service.selectedConversationType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type='button'
                      className={`flex h-[30px] w-full items-center justify-between rounded-[8px] px-[6px] text-left hover:bg-black-clear-4-v2 ${isSelected ? 'bg-black-clear-4-v2' : ''}`}
                      onClick={() => {
                        setConversationTypeOpen(false);
                        service.setConversationType(opt.id);
                      }}
                    >
                      <span className='text-[12px] leading-[18px] text-black-clear-85-v2 truncate'>
                        {opt.label}
                      </span>
                      {isSelected && (
                        <CheckIcon size={14} className='text-black-clear-85-v2 shrink-0' />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
            </div>
          </div>
          )}

          <div className={`${showFilters ? 'h-[332px]' : 'h-[368px]'} overflow-y-auto`}>
          {hasActiveSearch ? (
            service.isSearching ? (
              <EmptySearchState label={t`Searching…`} />
            ) : visibleResults.length === 0 ? (
              <EmptySearchState label={t`No results`} />
            ) : (
              <div className='flex flex-col gap-[4px] pt-[8px]'>
                {visibleResults.map((item, index) => (
                  <div
                    key={item.resultId}
                    className={`flex cursor-pointer flex-col gap-[4px] rounded-[8px] p-[6px] ${
                      index === selectedIndex ? 'bg-black-clear-4-v2' : 'hover:bg-black-clear-4-v2'
                    }`}
                    onClick={() => handleSelectResult(item)}
                    onMouseEnter={() => setSelectedIndex(index)}
                  >
                    <SearchResultSourceRow item={item} />
                    <SearchResultPreviewRow item={item} />
                  </div>
                ))}
              </div>
            )
          ) : (
            recentSessions.length === 0 ? (
              <EmptySearchState label={t`No results`} />
            ) : (
              <div className='flex flex-col gap-[4px] pt-[8px]'>
                <div className='flex h-[24px] items-center px-[6px] text-[11px] leading-[16px] text-black-clear-45-v2'>
                  {t`Recent conversations`}
                </div>
                {recentSessions.map((item, index) => (
                  <div
                    key={`${item.projectId}-${item.sessionId}-${item.channelId ?? ''}`}
                    className={`cursor-pointer rounded-[8px] p-[6px] ${
                      index === selectedIndex ? 'bg-black-clear-4-v2' : 'hover:bg-black-clear-4-v2'
                    }`}
                    onClick={() => handleSelectRecent(item)}
                    onMouseEnter={() => setSelectedIndex(index)}
                  >
                    <RecentSessionRow item={item} />
                  </div>
                ))}
              </div>
            )
          )}
          </div>
        </div>
      </div>
    </div>
  );
});
