import { computed, makeAutoObservable } from 'mobx';

import { appController } from '../../../models/AppController';
import type { ProjectModel } from '../../../models/ProjectModel';
import { toActivityTimestamp } from '../../../models/projectActivity';
import type { SessionModel } from '../../../models/SessionModel';
import type { WorkspaceModel } from '../../../models/WorkspaceModel';
import { safeGetStorage, safeSetStorage } from '../../../utils/storage';

export const MAX_VISIBLE_SESSIONS = 4;
const STORAGE_KEY = 'verdent:projects-section-settings';

type SortBy = 'updated' | 'created';
type ListView = 'expand' | 'collapse';
type Grouping = 'flat' | 'by-project';

interface ProjectsSectionSettings {
  sortBy: SortBy;
  listView: ListView;
  grouping: Grouping;
  pinnedProjectKeys?: string[];
  collapsedWorkspaceIds?: string[];
  expandedWorkspaceIds?: string[];
  showAllProjects?: boolean;
}

const DEFAULT_SETTINGS: ProjectsSectionSettings = {
  sortBy: 'updated',
  listView: 'collapse',
  grouping: 'flat',
  showAllProjects: false,
};

function loadSettings(): ProjectsSectionSettings {
  // Merge stored values on top of defaults so older records missing new keys
  // (e.g. `grouping`) still yield a fully populated settings object.
  const stored = safeGetStorage<Partial<ProjectsSectionSettings>>(STORAGE_KEY, {});
  return { ...DEFAULT_SETTINGS, ...stored };
}
interface WorkspaceGroup {
  key: string;
  project: ProjectModel;
  workspace: WorkspaceModel;
  displayName: string;
  allSessions: readonly SessionModel[];
  totalCount: number;
  unreadCount: number;
  runningCount: number;
  latestActivityTime: number;
}

interface HistoryPrefetchTarget {
  workspace: WorkspaceModel;
  session: SessionModel;
}

export function getDefaultCloudHistoryPrefetchTargets(
  groups: readonly WorkspaceGroup[],
  limit = MAX_VISIBLE_SESSIONS,
): HistoryPrefetchTarget[] {
  return groups.flatMap(group =>
    [],
  );
}

class ProjectsSectionModel {
  sortBy: SortBy;
  listView: ListView;
  grouping: Grouping;
  pinnedProjectKeys: Set<string>;
  collapsedWorkspaceIds: Set<string>;
  expandedWorkspaceIds: Set<string>;
  showAllProjects: boolean;

  constructor() {
    const settings = loadSettings();
    this.sortBy = settings.sortBy;
    this.listView = settings.listView;
    this.grouping = settings.grouping;
    this.pinnedProjectKeys = new Set(settings.pinnedProjectKeys ?? []);
    this.collapsedWorkspaceIds = new Set(settings.collapsedWorkspaceIds ?? []);
    this.expandedWorkspaceIds = new Set(settings.expandedWorkspaceIds ?? []);
    this.showAllProjects = settings.showAllProjects ?? false;

    makeAutoObservable(this, {
      projects: computed,
      workspaceGroups: computed,
      isEmpty: computed,
    });
  }

  private persistSettings() {
    safeSetStorage<ProjectsSectionSettings>(STORAGE_KEY, {
      sortBy: this.sortBy,
      listView: this.listView,
      grouping: this.grouping,
      pinnedProjectKeys: [...this.pinnedProjectKeys],
      collapsedWorkspaceIds: [...this.collapsedWorkspaceIds],
      expandedWorkspaceIds: [...this.expandedWorkspaceIds],
      showAllProjects: this.showAllProjects,
    });
  }

  setWorkspaceCollapsed(workspaceId: string, collapsed: boolean) {
    if (collapsed) {
      this.collapsedWorkspaceIds.add(workspaceId);
    } else {
      this.collapsedWorkspaceIds.delete(workspaceId);
    }
    this.persistSettings();
  }

  setWorkspaceExpanded(workspaceId: string, expanded: boolean) {
    if (expanded) {
      this.expandedWorkspaceIds.add(workspaceId);
    } else {
      this.expandedWorkspaceIds.delete(workspaceId);
    }
    this.persistSettings();
  }

  setShowAllProjects(showAllProjects: boolean) {
    this.showAllProjects = showAllProjects;
    this.persistSettings();
  }

  isProjectPinned(project: ProjectModel) {
    return this.pinnedProjectKeys.has(project.key);
  }

  setProjectPinned(project: ProjectModel, pinned: boolean) {
    if (pinned) {
      this.pinnedProjectKeys.add(project.key);
    } else {
      this.pinnedProjectKeys.delete(project.key);
    }
    this.persistSettings();
  }

  setSortBy(value: SortBy) {
    this.sortBy = value;
    this.persistSettings();
  }

  setListView(value: ListView) {
    this.listView = value;
    this.persistSettings();
  }

  setGrouping(value: Grouping) {
    this.grouping = value;
    this.persistSettings();
  }

  get projects(): ProjectModel[] {
    const managerProjectId = appController.managerProject?.id;
    const localProjects =
      managerProjectId == null
        ? appController.projects
        : appController.projects.filter(p => p.id !== managerProjectId);
    return [...localProjects,];
  }

  get workspaceGroups(): WorkspaceGroup[] {
    const buckets: WorkspaceGroup[][] = [];
    for (const project of this.projects) {
      const workspaces = project.visibleWorkspaces.filter(w => !w.isVirtual);
      const projectGroups: WorkspaceGroup[] = [];
      for (const workspace of workspaces) {
        const sidebarSummary = workspace.projectSidebar.getSummary(this.sortBy);
        // Include archived sessions in activity time calculation to prevent
        // project reordering when archiving a session.
        const latestActivityTime =
          workspace.sessions.length > 0
            ? sidebarSummary.latestActivityTime
            : toActivityTimestamp(workspace.createdAt);
        projectGroups.push({
          key: workspace.key,
          project,
          workspace,
          displayName:
            workspace.type !== 'base' ? `${project.name} · ${workspace.name}` : project.name,
          allSessions: sidebarSummary.sessions,
          totalCount: sidebarSummary.sessions.length,
          unreadCount: sidebarSummary.unreadCount,
          runningCount: sidebarSummary.runningCount,
          latestActivityTime,
        });
      }
      const isCloud = false;
      const visibleGroups = projectGroups.filter(
        g => g.totalCount > 0 || g.workspace.archivedSessions.length === 0
      );
      if (visibleGroups.length > 0) buckets.push(visibleGroups);
    }

    if (this.grouping === 'by-project') {
      // Keep every worktree of the same project adjacent: base workspace first,
      // siblings by latestActivityTime desc; projects themselves ordered by
      // the most recently active workspace inside them.
      const orderedBuckets = buckets.map(groups => {
        const sorted = [...groups].sort((a, b) => {
          const aBase = a.workspace.type === 'base' ? 1 : 0;
          const bBase = b.workspace.type === 'base' ? 1 : 0;
          if (aBase !== bBase) return bBase - aBase;
          return b.latestActivityTime - a.latestActivityTime;
        });
        const maxActivity = sorted.reduce((m, g) => Math.max(m, g.latestActivityTime), 0);
        return { sorted, maxActivity };
      });
      orderedBuckets.sort((a, b) => b.maxActivity - a.maxActivity);
      return orderedBuckets.flatMap(b => b.sorted);
    }

    const flat = buckets.flat();
    flat.sort((a, b) => b.latestActivityTime - a.latestActivityTime);
    return flat;
  }

  get isEmpty(): boolean {
    if (this.projects.length === 0) return true;
    return this.projects.every(p => p.visibleWorkspaces.filter(w => !w.isVirtual).length === 0);
  }
}

export type { Grouping, HistoryPrefetchTarget, ListView, SortBy, WorkspaceGroup };
export { ProjectsSectionModel };
