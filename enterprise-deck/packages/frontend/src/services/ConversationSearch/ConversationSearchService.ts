import type {
  ConversationSearchScope,
  ConversationTypeFilter,
} from '@verdent/core/repositories/ConversationMessageRepository';
import { debounce } from 'lodash-es';
import { makeAutoObservable, runInAction } from 'mobx';
import { appController } from '@/models/AppController';
import { isManagerProjectCandidate } from '@/models/managerProject';
import type { ModelTransport } from '@/models/modelTransport';
import type { ProjectSourceKind } from '@/models/projectSource';
import type { SessionModel } from '@/models/SessionModel';
import { ipcService } from '@/services/IPCService';
import {
  type ConversationSearchBackend,
  searchConversationBackends,
} from './searchConversationBackends';

export type ConversationSourceType = 'project' | 'manager' | 'channel';

export interface ConversationSearchItemBase {
  sourceKind: ProjectSourceKind;
  sessionId: string;
  sessionName: string;
  projectId: number;
  workspaceId?: string;
  sourceName: string;
  sourceType: ConversationSourceType;
  channelType?: string;
  channelId?: string;
  updatedAt?: number;
  session: SessionModel;
}

export interface ConversationSearchItem {
  sourceKind: ProjectSourceKind;
  resultId: string;
  resultSurface: 'project' | 'manager' | 'channel';
  msgId: number;
  sessionId: string;
  sessionName: string;
  projectId: number;
  workspaceId: string | null;
  gatewayChannelId: string | null;
  /** Message-level channel ID from metadata (for messages within the manager session) */
  channelChatId: string | null;
  /** Channel type extracted from metadata gateway handle */
  channelType: string | null;
  /** Channel target display name from metadata gateway handle */
  channelTarget: string | null;
  matchedText: string;
  matchRanges: Array<{ start: number; end: number }>;
  occurrenceIndex: number;
  feedAnchorMsgId: number | null;
  matchedRole: 'user' | 'assistant';
  timestamp: number | null;
  isThread: boolean;
  parentMsgId: number | null;
  parentMsgKind: 'task' | null;
  parentAssistantMsgId: string | null;
  showInMainFeed: boolean;
  isManager: boolean;
  managerSessionId: string | null;
  taskSessionId: string | null;
  managerAnchorMsgId: number | null;
  managerAnchorSurface: 'task-card' | null;
}

export type FilterOptionType = 'project' | 'manager' | 'channel';

export interface FilterOption {
  id: string;
  label: string;
  type: FilterOptionType;
  sourceKind: ProjectSourceKind;
  projectId?: number;
  workspaceId?: string;
  managerSessionId?: string;
  channelId?: string;
  channelType?: string;
}

export interface RoleFilterOption {
  id: string;
  label: string;
}

function toTimestamp(value: unknown): number | undefined {
  if (!value) return undefined;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string') return undefined;

  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? undefined : timestamp;
}

export class ConversationSearchService {
  visible = false;
  query = '';
  selectedFilterId: string | null = null;
  selectedConversationType: ConversationTypeFilter = 'all';
  results: ConversationSearchItem[] = [];
  isSearching = false;
  private searchId = 0;

  constructor() {
    makeAutoObservable<ConversationSearchService, 'debouncedSearch'>(this, {
      debouncedSearch: false,
    });
  }

  show(): void {
    this.invalidateSearch();
    this.debouncedSearch.cancel();
    this.visible = true;
    this.query = '';
    this.selectedFilterId = null;
    this.selectedConversationType = 'all';
    this.results = [];
    this.isSearching = false;
  }

  hide(): void {
    this.invalidateSearch();
    this.debouncedSearch.cancel();
    this.visible = false;
    this.query = '';
    this.selectedFilterId = null;
    this.selectedConversationType = 'all';
    this.results = [];
    this.isSearching = false;
  }

  setQuery(query: string): void {
    this.query = query;
    const currentSearchId = this.invalidateSearch();
    if (!query.trim() && !this.hasActiveSearchFilters) {
      this.debouncedSearch.cancel();
      this.results = [];
      this.isSearching = false;
      return;
    }
    this.results = [];
    this.isSearching = true;
    this.debouncedSearch(currentSearchId);
  }

  setFilter(filterId: string | null): void {
    this.selectedFilterId = filterId;
    if (this.isConversationTypeLockedToTask) {
      this.selectedConversationType = 'task';
    }
    this.searchNow();
  }

  setConversationType(type: ConversationTypeFilter): void {
    this.selectedConversationType = this.isConversationTypeLockedToTask ? 'task' : type;
    this.searchNow();
  }

  /** All available filter options */
  get filterOptions(): FilterOption[] {
    const options: FilterOption[] = [];
    const managerProjectId = appController.managerProject?.id;

    // Regular projects — per workspace
    for (const project of [...appController.projects,]) {
      if (isManagerProjectCandidate(project, managerProjectId)) continue;
      for (const workspace of project.workspaces) {
        const label = workspace.type !== 'base'
          ? `${project.name} · ${workspace.name}`
          : project.name;
        options.push({
          id: `${project.sourceKind}-workspace-${workspace.id}`,
          label,
          type: 'project',
          sourceKind: project.sourceKind,
          projectId: project.id,
          workspaceId: workspace.id,
        });
      }
    }

    return options;
  }

  get selectedFilter(): FilterOption | null {
    if (!this.selectedFilterId) return null;
    return this.filterOptions.find(o => o.id === this.selectedFilterId) ?? null;
  }

  get isConversationTypeLockedToTask(): boolean {
    return this.selectedFilter?.type === 'project';
  }

  get effectiveConversationType(): ConversationTypeFilter {
    return this.isConversationTypeLockedToTask ? 'task' : this.selectedConversationType;
  }

  get hasActiveSearchFilters(): boolean {
    return this.selectedFilterId !== null || this.effectiveConversationType !== 'all';
  }

  get conversationTypeOptions(): Array<{ id: ConversationTypeFilter; label: string }> {
    if (this.isConversationTypeLockedToTask) {
      return [{ id: 'task', label: 'Task' }];
    }
    return [
      { id: 'all', label: 'All' },
      { id: 'task', label: 'Task' },
      { id: 'thread', label: 'Thread' },
    ];
  }

  get selectedConversationTypeOption(): { id: ConversationTypeFilter; label: string } {
    return (
      this.conversationTypeOptions.find(option => option.id === this.selectedConversationType) ??
      this.conversationTypeOptions[0]
    );
  }

  private debouncedSearch = debounce((searchId: number) => {
    void this.performSearch(searchId);
  }, 250);

  private searchNow(): void {
    this.debouncedSearch.cancel();
    void this.performSearch(this.invalidateSearch());
  }

  private invalidateSearch(): number {
    this.searchId += 1;
    return this.searchId;
  }

  private async performSearch(currentSearchId: number): Promise<void> {
    if (currentSearchId !== this.searchId) return;
    const q = this.query.trim();
    if (!q && !this.hasActiveSearchFilters) {
      runInAction(() => {
        if (currentSearchId === this.searchId) {
          this.results = [];
          this.isSearching = false;
        }
      });
      return;
    }

    const filter = this.selectedFilter;
    const conversationType = this.effectiveConversationType;
    runInAction(() => {
      if (currentSearchId === this.searchId) {
        this.results = [];
        this.isSearching = true;
      }
    });

    try {
      const rawResults = await searchConversationBackends({
        query: q,
        backends: this.getSearchBackends(filter),
        conversationType,
        limit: 100,
        onBackendError: (backend, error) => {
          console.error(`[ConversationSearch] ${backend.sourceKind} search failed:`, error);
        },
      });

      if (currentSearchId !== this.searchId) return;

      const excludedManagerProjectIds = this.getExcludedManagerProjectIds();
      const projectResults = rawResults.filter(
        ({ result }) =>
          result.resultSurface === 'project' &&
          !excludedManagerProjectIds.has(result.projectId),
      );

      runInAction(() => {
        this.results = projectResults.map(({ sourceKind, result: r }) => {
          return {
            sourceKind,
            resultId: `${sourceKind}:${r.resultId}`,
            resultSurface: r.resultSurface,
            msgId: r.msgId,
            sessionId: r.sessionId,
            sessionName: r.sessionName,
            projectId: r.projectId,
            workspaceId: r.workspaceId,
            gatewayChannelId: r.gatewayChannelId,
            channelChatId: r.channelChatId,
            channelType: r.channelType,
            channelTarget: r.channelTarget,
            matchedRole: r.role,
            matchedText: r.matchedText,
            matchRanges: r.matchRanges,
            occurrenceIndex: r.occurrenceIndex,
            feedAnchorMsgId: r.feedAnchorMsgId,
            timestamp: toTimestamp(r.timestamp) ?? null,
            isThread: r.isThread,
            parentMsgId: r.parentMsgId,
            parentMsgKind: r.parentMsgKind,
            parentAssistantMsgId: r.parentAssistantMsgId,
            showInMainFeed: r.showInMainFeed,
            isManager: r.isManager,
            managerSessionId: r.managerSessionId,
            taskSessionId: r.taskSessionId,
            managerAnchorMsgId: r.managerAnchorMsgId,
            managerAnchorSurface: r.managerAnchorSurface,
          };
        });
        this.isSearching = false;
      });
    } catch (error) {
      console.error('[ConversationSearch] search failed:', error);
      if (currentSearchId === this.searchId) {
        runInAction(() => {
          this.results = [];
          this.isSearching = false;
        });
      }
    }
  }

  private getSearchBackends(filter: FilterOption | null): ConversationSearchBackend[] {
    const scope = this.buildScope(filter);

    const backends: ConversationSearchBackend[] = [
      this.createSearchBackend('local', ipcService, { scope }),
    ];
    if (filter) return backends;

    const seenTransports = new Set<ModelTransport>();

    return backends;
  }

  private createSearchBackend(
    sourceKind: ProjectSourceKind,
    transport: ModelTransport,
    options?: ConversationSearchBackend['options'],
  ): ConversationSearchBackend {
    return {
      sourceKind,
      searchMessages: (query, searchOptions) =>
        transport.sessions.searchMessages(query, searchOptions),
      options,
    };
  }

  private buildScope(filter: FilterOption | null): ConversationSearchScope | undefined {
    if (!filter) {
      return {
        type: 'projects',
        excludedProjectIds: [...this.getExcludedManagerProjectIds()],
      };
    }
    if (filter.type === 'project' && filter.projectId !== undefined && filter.workspaceId) {
      return { type: 'workspace', projectId: filter.projectId, workspaceId: filter.workspaceId };
    }
    const managerProjectId = appController.managerProject?.id;
    const managerSessionId = filter.managerSessionId ?? appController.managerSession.session?.id;
    if (!managerProjectId || !managerSessionId) return undefined;
    if (filter.type === 'manager') {
      return { type: 'manager', managerProjectId, managerSessionId };
    }
    if (filter.type === 'channel' && filter.channelId) {
      return { type: 'channel', managerProjectId, managerSessionId, channelId: filter.channelId };
    }
    return undefined;
  }

  /** Recent sessions for default (no query) state */
  get recentSessions(): ConversationSearchItemBase[] {
    const projectItems: ConversationSearchItemBase[] = [];
    const managerProjectId = appController.managerProject?.id;

    for (const project of [...appController.projects,]) {
      if (isManagerProjectCandidate(project, managerProjectId)) continue;
      for (const workspace of project.workspaces) {
        for (const session of workspace.sessions) {
          if (session.archived) continue;
          if (session.orchestratorSessionId || session.parentSessionId) continue;
          projectItems.push({
            sourceKind: project.sourceKind,
            sessionId: session.id,
            sessionName: session.name,
            projectId: project.id,
            workspaceId: workspace.id,
            sourceName: workspace.type !== 'base'
              ? `${project.name} · ${workspace.name}`
              : project.name,
            sourceType: 'project',
            updatedAt: toTimestamp(session.updatedAt),
            session,
          });
        }
      }
    }

    projectItems.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
    const items = projectItems;

    if (this.effectiveConversationType === 'thread') {
      return [];
    }

    // Apply filter
    const filter = this.selectedFilter;
    if (filter) {
      const filtered = items.filter(item => {
        if (filter.type === 'project') {
          if (filter.workspaceId) {
            return (
              item.sourceType === 'project' &&
              item.sourceKind === filter.sourceKind &&
              item.workspaceId === filter.workspaceId
            );
          }
          return (
            item.sourceType === 'project' &&
            item.sourceKind === filter.sourceKind &&
            item.projectId === filter.projectId
          );
        }
        if (filter.type === 'manager') {
          return item.sourceType === 'manager' && item.sessionId === filter.managerSessionId;
        }
        if (filter.type === 'channel') {
          return item.sourceType === 'channel' && item.channelId === filter.channelId;
        }
        return true;
      });
      return filtered.slice(0, 10);
    }

    return items.slice(0, 10);
  }

  private getExcludedManagerProjectIds(): Set<number> {
    const managerProjectId = appController.managerProject?.id;
    const projectIds = new Set<number>();
    if (managerProjectId != null) {
      projectIds.add(managerProjectId);
    }
    for (const project of appController.projects) {
      if (isManagerProjectCandidate(project, managerProjectId)) {
        projectIds.add(project.id);
      }
    }
    return projectIds;
  }
}

export const conversationSearchService = new ConversationSearchService();
