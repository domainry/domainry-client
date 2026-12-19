import type { ActionData } from '@verdent/log-sdk';
import { LogEntry } from '@/services/LogEntry';
import { telemetryService } from '@/services/TelemetryService';
import type { TelemetryPage } from '@/components/ChatMessage/context/ChatMessageContext';
import type {
  ConversationSearchItem,
  ConversationSearchItemBase,
} from '@/services/ConversationSearch/ConversationSearchService';

const FROM = 'manager';

export type FeedSearchTelemetryPage = 'manager' | 'task' | 'worker' | 'reply';

type GlobalSearchListItemType = 'manager' | 'reply' | 'task' | 'project' | 'prompt';

function safeLog(etId: LogEntry, action: Omit<ActionData, 'source'>): void {
  try {
    telemetryService.log(etId, action);
  } catch (error) {
    console.warn('[SearchTelemetry] telemetry error:', error);
  }
}

export function logGlobalSearchDisplay(): void {
  safeLog(LogEntry.globalSearch, {
    from: FROM,
    page: 'search',
    type: 'display',
  });
}

export function logGlobalSearchClick(
  target: 'search' | 'project_manager_filter' | 'conversation_type_filter',
): void {
  safeLog(LogEntry.globalSearch, {
    from: FROM,
    page: 'search',
    type: 'click',
    target,
  });
}

export function logGlobalSearchListItemClick(itemType: GlobalSearchListItemType): void {
  safeLog(LogEntry.globalSearch, {
    from: FROM,
    page: 'search',
    type: 'click',
    target: 'list_item',
    ext: {
      item_type: itemType,
    },
  });
}

export function logFeedSearchDisplay(page: FeedSearchTelemetryPage): void {
  safeLog(LogEntry.feedSearch, {
    from: FROM,
    page,
    type: 'display',
  });
}

export function logFeedSearchClick(
  page: FeedSearchTelemetryPage,
  target: 'search' | 'up_button' | 'down_button',
): void {
  safeLog(LogEntry.feedSearch, {
    from: FROM,
    page,
    type: 'click',
    target,
  });
}

export function mapTelemetryPageToFeedSearchPage(
  page: TelemetryPage | FeedSearchTelemetryPage | undefined,
): FeedSearchTelemetryPage {
  if (page === 'manager' || page === 'task' || page === 'reply') return page;
  return 'worker';
}

export function getGlobalSearchRecentItemType(
  item: ConversationSearchItemBase,
): GlobalSearchListItemType {
  if (item.sourceType === 'project') return 'project';
  return 'manager';
}

export function getGlobalSearchResultItemType(
  item: ConversationSearchItem,
): GlobalSearchListItemType {
  if (item.isThread) return 'reply';
  if (item.resultSurface === 'project') return 'task';
  if (item.taskSessionId || item.managerAnchorSurface === 'task-card') return 'task';
  return 'manager';
}
