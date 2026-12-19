import {
  FileItem,
  FileSearchResult,
  type KnowledgeDocumentPath,
  type KnowledgeScopeReference,
} from '@verdent/shared';

import { t } from '@lingui/core/macro';
import { SkillSearchResult, SubagentSearchResult } from '@verdent/main/types';
import { makeAutoObservable, observable } from 'mobx';
import type { ReactNode } from 'react';
import { appController } from '../../../models/AppController';
import { projectKey, workspaceKey } from '../../../models/projectSource';
import { ipcService } from '../../../services/IPCService';
import { planCacheService } from '../../../services/PlanCacheService';
import {
  MentionContext,
  MentionPage,
  MentionSource,
  ProjectInfo,
  TerminalInfo,
  WorkspaceInfo,
} from './MentionContext';

export type { MentionPage, MentionSource } from './MentionContext';

export interface MentionHomeOption {
  key: string;
  title: string;
}

export interface TaskSearchResult {
  id: string;
  name: string;
  score: number;
}

export interface PlanSearchResult {
  id: string;
  name: string;
  fullName: string;
  score: number;
  sessionId?: string;
  toolReqId?: string;
  path?: string;
  mtimeMs?: string;
}

export interface TerminalSearchResult {
  id: string;
  name: string;
  type: string;
  score: number;
  /** Populated at selection time with terminal buffer content */
  selectContent?: string;
}

export interface ProjectSearchResult {
  id: number;
  source: ProjectInfo['source'];
  name: string;
  path: string;
  score: number;
  workspaces: WorkspaceInfo[];
}

export interface WorkspaceSearchResult {
  id: string;
  source: ProjectInfo['source'];
  name: string;
  type: string;
  path: string;
  branch?: string;
  projectId: number;
  projectName: string;
  projectPath: string;
  score: number;
}

export interface KnowledgeScopeSearchResult {
  provider: string;
  kind: 'space' | 'folder' | 'document';
  title: string;
  breadcrumb: string[];
  path: KnowledgeDocumentPath;
  reference: KnowledgeScopeReference;
  hasChildren: boolean;
}

function normalizeTextForSearch(text: string): string {
  return text.toLowerCase().replace(/[\s_-]+/g, '');
}

interface MentionResultBase {
  key: string;
  disabled?: boolean;
  disabledReason?: string;
}

export type MentionResult =
  | (MentionResultBase & { type: 'fs'; file: FileItem; isRecent?: boolean })
  | (MentionResultBase & { type: 'subagent'; subagent: SubagentSearchResult })
  | (MentionResultBase & { type: 'task'; task: TaskSearchResult })
  | (MentionResultBase & { type: 'plan'; plan: PlanSearchResult })
  | (MentionResultBase & { type: 'skill'; skill: SkillSearchResult })
  | (MentionResultBase & { type: 'terminal'; terminal: TerminalSearchResult })
  | (MentionResultBase & { type: 'project'; project: ProjectSearchResult })
  | (MentionResultBase & { type: 'workspace'; workspace: WorkspaceSearchResult })
  | (MentionResultBase & {
      type: 'knowledge_scope';
      knowledge: KnowledgeScopeSearchResult;
    })
  | (MentionResultBase & { type: 'home'; option: MentionHomeOption })
  | (MentionResultBase & {
      type: 'action';
      action: {
        id:
          | 'pick-files'
          | 'create-image'
          | 'open-project'
          | 'create-cloud-project';
        title: string;
      };
    })
  | (MentionResultBase & { type: 'divider' })
  | (MentionResultBase & { type: 'custom'; content: ReactNode });

/**
 * Build a non-selectable separator line. Always `disabled` so keyboard
 * navigation skips it. Compose with `createMentionCustomRow` when a section
 * also needs a heading.
 */
export function createMentionDivider(key: string): MentionResult {
  return { type: 'divider', key, disabled: true };
}

/**
 * Build a non-selectable, fully custom row. The caller owns the entire row
 * content (heading text, trailing buttons, layout, click handling). Always
 * `disabled` so keyboard navigation skips the row; interactive children keep
 * their own click handling.
 */
export function createMentionCustomRow(key: string, content: ReactNode): MentionResult {
  return { type: 'custom', key, content, disabled: true };
}

function getHomeOptionTitle(page: MentionPage): string {
  switch (page) {
    case 'fs':
      return t`Files and folders`;
    case 'subagent':
      return t`SubAgent`;
    case 'plan':
      return t`Plan`;
    case 'skill':
      return t`Skills`;
    case 'knowledge':
      return t`Knowledge`;
    case 'terminal':
      return t`Terminal`;
    case 'task':
      return t`Tasks`;
    case 'project':
      return t`Projects`;
    case 'new-project':
      return t`New project`;
    default:
      return '';
  }
}

function getHomeOptions(pages: readonly MentionPage[]): MentionHomeOption[] {
  return pages.map(page => ({ key: page, title: getHomeOptionTitle(page) }));
}

type MentionActionId =
  | 'pick-files'
  | 'create-image'
  | 'open-project'
  | 'create-cloud-project';

function getActionItem(id: MentionActionId): MentionResult {
  switch (id) {
    case 'pick-files':
      return {
        type: 'action',
        key: 'pick-files',
        action: { id: 'pick-files', title: t`Add Images or Files` },
      };
    case 'create-image':
      return {
        type: 'action',
        key: 'create-image',
        action: { id: 'create-image', title: t`Create image` },
      };
    case 'open-project':
      return {
        type: 'action',
        key: 'open-project',
        action: { id: 'open-project', title: t`Create or open local project` },
      };
    case 'create-cloud-project':
      return {
        type: 'action',
        key: 'create-cloud-project',
        action: { id: 'create-cloud-project', title: t`New Cloud project` },
      };
  }
}

interface DisabledPageInfo {
  reason?: string;
  hidden?: boolean;
}

function getHomeMentionList(
  pages: readonly MentionPage[],
  actions: readonly MentionActionId[],
  disabledPages: ReadonlyMap<MentionPage, DisabledPageInfo> = new Map(),
): MentionResult[] {
  const homeOptions = getHomeOptions(pages)
    .filter(option => !disabledPages.get(option.key as MentionPage)?.hidden)
    .map(option => {
      const info = disabledPages.get(option.key as MentionPage);
      return {
        type: 'home' as const,
        option,
        key: option.key,
        disabled: info !== undefined || undefined,
        disabledReason: info?.reason,
      };
    });
  const list: MentionResult[] = [];
  if (actions.includes('pick-files')) {
    list.push(getActionItem('pick-files'));
    if (homeOptions.length > 0) {
      list.push(createMentionDivider('divider-after-pick-files'));
    }
  }
  // Render category tabs. Insert a divider right after the "New project" tab so
  // it is visually separated from the following Projects tab.
  homeOptions.forEach((option, index) => {
    list.push(option);
    if (option.key === 'new-project' && index < homeOptions.length - 1) {
      list.push(createMentionDivider('divider-after-new-project'));
    }
  });
  if (actions.includes('create-image')) list.push(getActionItem('create-image'));
  return list;
}

interface HomeLayout {
  pages: MentionPage[];
  actions: MentionActionId[];
}

/**
 * Maps the current mode and trigger source to the home menu layout (ordered
 * categories + action buttons). Each `(mode, source)` combination is bespoke:
 * - manager + `@`    -> "Add Images or Files" button, New project tab, divider, Projects tab, Skills tab
 * - manager + plus   -> "Add Images or Files" button, New project tab, divider, Projects tab
 * - project + `@`    -> "Add Images or Files" button, Files & Folders, Subagents, Plan, Skills, Terminal
 * - project + plus   -> "Add Images or Files" button, Files & Folders, Subagents, Plan, Terminal
 * This is the single place to diverge the four combinations.
 */
function resolveHomeLayout(
  isManagerMode: boolean,
  source: MentionSource,
  knowledgeEnabled: boolean,
): HomeLayout {
  const knowledgePages: MentionPage[] = knowledgeEnabled && source === 'at' ? ['knowledge'] : [];
  if (isManagerMode) {
    if (source === 'at') {
      return {
        pages: ['new-project', 'project', ...knowledgePages, 'skill'],
        actions: ['pick-files'],
      };
    }
    return { pages: ['new-project', 'project'], actions: ['pick-files'] };
  }
  if (source === 'at') {
    return {
      pages: ['fs', ...knowledgePages, 'subagent', 'plan', 'skill', 'terminal'],
      actions: ['pick-files'],
    };
  }
  return { pages: ['fs', 'subagent', 'plan', 'terminal'], actions: ['pick-files'] };
}

export class MentionController {
  page: MentionPage = 'home';

  mentionResult: MentionResult[] = [];

  isLoading = false;

  /** Track selected project when navigating to workspace selection */
  selectedProjectForWorkspace: ProjectSearchResult | null = null;

  knowledgeTrail: KnowledgeScopeSearchResult[] = [];

  constructor() {
    makeAutoObservable(this, {
      page: observable,
      mentionResult: observable.ref,
      isLoading: observable,
      selectedProjectForWorkspace: observable.ref,
      knowledgeTrail: observable.ref,
    });
    this.mentionResult = getHomeMentionList([], ['pick-files', 'create-image']);
  }

  getPageTitle(page: MentionPage) {
    if (page === 'project-workspace') {
      return this.selectedProjectForWorkspace?.name || '';
    }
    if (page === 'knowledge') {
      return this.knowledgeTrail.at(-1)?.title || getHomeOptionTitle(page);
    }
    return getHomeOptionTitle(page);
  }

  setPage(page: MentionPage) {
    if (this.page === page) return;
    this.mentionResult = [];
    this.page = page;
  }

  backHome() {
    this.setPage('home');
    this.selectedProjectForWorkspace = null;
    this.knowledgeTrail = [];
    this.mentionResult = getHomeMentionList(this.homePages, this.homeActions, this.disabledPages);
  }

  navigateToProjectWorkspaces(project: ProjectSearchResult) {
    this.selectedProjectForWorkspace = project;
    this.setPage('project-workspace');
  }

  navigateToKnowledgeChildren(node: KnowledgeScopeSearchResult) {
    this.knowledgeTrail = [...this.knowledgeTrail, node];
    this.mentionResult = [];
  }

  backPage() {
    if (this.page === 'project-workspace') {
      this.selectedProjectForWorkspace = null;
      this.setPage('project');
      return;
    }
    if (this.page === 'knowledge' && this.knowledgeTrail.length > 0) {
      this.knowledgeTrail = this.knowledgeTrail.slice(0, -1);
      this.mentionResult = [];
      return;
    }
    this.backHome();
  }

  private homePages: readonly MentionPage[] = [];
  private homeActions: readonly MentionActionId[] = [];
  private disabledPages: ReadonlyMap<MentionPage, DisabledPageInfo> = new Map();

  private isPageDisabled(page: MentionPage): boolean {
    return this.disabledPages.has(page);
  }

  private isHomePageEnabled(page: MentionPage): boolean {
    return this.homePages.includes(page);
  }

  handleKeyDown(event: KeyboardEvent | React.KeyboardEvent) {
    if (this.page === 'home') return false;
    if (event.key === 'Escape') {
      this.backPage();
      return true;
    }
    return false;
  }

  async handleQuery(q: string, context: MentionContext, source: MentionSource = 'at') {
    const query = q.trim().replace(/\s+/g, '');
    // File/project matching historically uses a compact query, but Knowledge
    // titles are user-visible names where whitespace is significant. Passing
    // the compact form (for example `CUA上线手册`) to the Catalog makes a
    // perfectly valid title such as `CUA 上线手册` impossible to find.
    const knowledgeQuery = q.trim().replace(/\s+/g, ' ');
    const disabledList = context.getDisabledMentionPages?.() ?? [];
    this.disabledPages = new Map(
      disabledList.map(d => [d.page, { reason: d.reason, hidden: d.hidden }]),
    );
    const homeLayout = resolveHomeLayout(
      context.isManagerMode?.() ?? false,
      source,
      context.isKnowledgeScopeEnabled?.() ?? false,
    );
    this.homePages = homeLayout.pages;
    this.homeActions = homeLayout.actions;

    if (this.page === 'home') {
      if (query === '') {
        const recentFiles =
          !this.isHomePageEnabled('fs') || this.isPageDisabled('fs')
            ? []
            : this.getRecentFileResults(context);
        this.mentionResult = [
          ...recentFiles,
          ...getHomeMentionList(this.homePages, this.homeActions, this.disabledPages),
        ];
        return;
      }
      const homeOptionsMatches = this.matchHomeOptions(query);
      if (homeOptionsMatches.length > 0) {
        this.mentionResult = homeOptionsMatches;
        return;
      }
      const [files, subagents, tasks, skills, knowledge] = await Promise.all([
        !this.isHomePageEnabled('fs') || this.isPageDisabled('fs')
          ? Promise.resolve([])
          : this.searchFiles(query, context),
        !this.isHomePageEnabled('subagent') || this.isPageDisabled('subagent')
          ? Promise.resolve([])
          : this.searchSubagents(query),
        this.isHomePageEnabled('task') && !this.isPageDisabled('task')
          ? this.searchTasks(query)
          : Promise.resolve([]),
        !this.isHomePageEnabled('skill') || this.isPageDisabled('skill')
          ? Promise.resolve([])
          : this.searchSkills(query, context),
        !this.isHomePageEnabled('knowledge') || this.isPageDisabled('knowledge')
          ? Promise.resolve([])
          : this.searchKnowledge(knowledgeQuery, context, source),
      ]);
      const plans =
        this.isHomePageEnabled('plan') && !this.isPageDisabled('plan')
          ? await this.searchPlans(query, context)
          : [];
      const terminals =
        this.isHomePageEnabled('terminal') && !this.isPageDisabled('terminal')
          ? this.searchTerminals(query, context)
          : [];
      const projects =
        this.isHomePageEnabled('project') && !this.isPageDisabled('project')
          ? this.searchProjects(query, context)
          : [];
      const results = [
        ...files.map(file => ({ type: 'fs', file, key: file.filepath })),
        ...subagents.map(subagent => ({ type: 'subagent', subagent, key: subagent.id })),
        ...tasks.map(task => ({ type: 'task', task, key: task.id })),
        ...plans.map(plan => ({ type: 'plan', plan, key: plan.id })),
        ...skills,
        ...knowledge,
        ...terminals.map(terminal => ({ type: 'terminal', terminal, key: terminal.id })),
        ...projects.map(project => ({
          type: 'project',
          project,
          key: projectKey({ source: project.source, projectId: project.id }),
        })),
      ] as MentionResult[];

      results.sort((a, b) => {
        const getScore = (item: MentionResult): number => {
          switch (item.type) {
            case 'fs':
              return item.file.score || 0;
            case 'subagent':
              return item.subagent.score;
            case 'task':
              return item.task.score;
            case 'plan':
              return item.plan.score;
            case 'skill':
              return item.skill.score;
            case 'terminal':
              return item.terminal.score;
            case 'project':
              return item.project.score;
            case 'knowledge_scope':
              return 70;
            default:
              return 0;
          }
        };
        return getScore(b) - getScore(a);
      });

      this.mentionResult = results;
    }

    if (this.page === 'fs') {
      if (this.isPageDisabled('fs')) {
        this.mentionResult = [];
        return;
      }
      if (query === '') {
        const recentFiles = this.getRecentFileResults(context);
        if (recentFiles.length > 0) {
          this.mentionResult = recentFiles;
          return;
        }
      }
      const files = await this.searchFiles(query, context);
      this.mentionResult = files.map(file => ({ type: 'fs', file, key: file.filepath }));
    }

    if (this.page === 'subagent') {
      if (this.isPageDisabled('subagent')) {
        this.mentionResult = [];
        return;
      }
      const subagents = await this.searchSubagents(query);
      this.mentionResult = subagents.map(subagent => ({
        type: 'subagent',
        subagent,
        key: subagent.id,
      }));
    }

    if (this.page === 'task') {
      if (this.isPageDisabled('task')) {
        this.mentionResult = [];
        return;
      }
      const tasks = await this.searchTasks(query);
      this.mentionResult = tasks.map(task => ({
        type: 'task',
        task,
        key: task.id,
      }));
    }

    if (this.page === 'plan') {
      if (this.isPageDisabled('plan')) {
        this.mentionResult = [];
        return;
      }
      const plans = await this.searchPlans(query, context);
      this.mentionResult = plans.map(plan => ({
        type: 'plan',
        plan,
        key: plan.id,
      }));
    }

    if (this.page === 'skill') {
      if (this.isPageDisabled('skill')) {
        this.mentionResult = [];
        return;
      }
      this.mentionResult = await this.searchSkills(query, context);
    }

    if (this.page === 'knowledge') {
      if (this.isPageDisabled('knowledge')) {
        this.mentionResult = [];
        return;
      }
      this.mentionResult = await this.searchKnowledge(knowledgeQuery, context, source);
    }

    if (this.page === 'terminal') {
      if (this.isPageDisabled('terminal')) {
        this.mentionResult = [];
        return;
      }
      const terminals = this.searchTerminals(query, context);
      this.mentionResult = terminals.map(terminal => ({
        type: 'terminal',
        terminal,
        key: terminal.id,
      }));
    }

    if (this.page === 'project') {
      if (this.isPageDisabled('project')) {
        this.mentionResult = [];
        return;
      }
      const projects = this.searchProjects(query, context);
      this.mentionResult = projects.map(project => ({
        type: 'project',
        project,
        key: projectKey({ source: project.source, projectId: project.id }),
      }));
    }

    if (this.page === 'new-project') {
      const actions: MentionResult[] = [];

      actions.push(getActionItem('open-project'));

      this.mentionResult = actions;
    }

    if (this.page === 'project-workspace') {
      const project = this.selectedProjectForWorkspace;
      if (!project) {
        this.mentionResult = [];
        return;
      }
      const workspaces = this.searchWorkspaces(query, project);
      this.mentionResult = workspaces.map(workspace => ({
        type: 'workspace',
        workspace,
        key: workspaceKey({
          source: workspace.source,
          projectId: workspace.projectId,
          workspaceId: workspace.id,
        }),
      }));
    }
  }

  private getRecentFileResults(context: MentionContext): MentionResult[] {
    const recentFiles = context.getRecentFiles?.() ?? [];
    return recentFiles.map(file => ({
      type: 'fs' as const,
      key: file.filepath,
      file,
      isRecent: true,
    }));
  }

  private matchHomeOptions(query: string) {
    const results: MentionResult[] = [];
    const homeMentionList = getHomeMentionList(
      this.homePages,
      this.homeActions,
      this.disabledPages,
    );
    for (const item of homeMentionList) {
      if (item.type !== 'home') continue;
      if (item.disabled) continue;
      if (item.option.title.toLowerCase().startsWith(query.toLowerCase())) {
        results.push(item);
      }
    }
    return results;
  }

  private async searchFiles(query: string, context: MentionContext): Promise<FileItem[]> {
    try {
      const projectId = context.getProjectId();

      if (projectId === undefined) {
        console.warn('No project path or project ID available for file search');
        return [];
      }

      const transport = context.getTransport?.() ?? ipcService;
      const response = await transport.file.searchFiles(projectId, {
        projectPath: context.getWorkingDir(),
        query,
        limit: 50,
        includeDirectories: true,
        fileExtensions: [],
      });

      const files = response.result
        .sort((a, b) => b.score - a.score)
        .map((result: FileSearchResult) => ({
          key: result.path,
          title: result.name,
          filename: result.name,
          filepath: result.path,
          isDirectory: result.isDirectory,
          highlights: result.highlights,
          score: result.score,
        }));
      return files;
    } catch (error) {
      console.error('Error searching files:', error);
      return [];
    }
  }

  private async searchKnowledge(
    query: string,
    _context: MentionContext,
    _source: MentionSource,
  ): Promise<MentionResult[]> {
    this.isLoading = true;
    try {
      const parent = this.page === 'knowledge' ? this.knowledgeTrail.at(-1) : undefined;
      const nodes = await ipcService.enterpriseKnowledge.catalog({
        ...(parent
          ? {
              sourceId: parent.reference.sourceId,
              spaceId: parent.reference.spaceId,
              parentPathKey: parent.reference.pathKey,
            }
          : {}),
        ...(query ? { query } : {}),
        limit: 100,
      });
      return nodes.map(node => ({
        type: 'knowledge_scope' as const,
        key: `knowledge:${node.path.pathKey}`,
        knowledge: node,
      }));
    } catch (error) {
      console.error('Error searching Knowledge Catalog:', error);
      return [];
    } finally {
      this.isLoading = false;
    }
  }

  private async searchSubagents(query: string): Promise<SubagentSearchResult[]> {
    try {
      const subagents = await ipcService.subagents.search(query);
      return subagents.sort((a, b) => b.score - a.score);
    } catch (error) {
      console.error('Error searching subagents:', error);
      return [];
    }
  }

  private searchTasks(query: string): TaskSearchResult[] {
    try {
      const project = appController.activeProject;
      if (!project) {
        return [];
      }

      const sessions = project.sessions;
      const queryLower = query.toLowerCase();

      const results: TaskSearchResult[] = [];
      for (const session of sessions) {
        const name = session.name;
        const nameLower = name.toLowerCase();

        let score = 0;
        if (query === '') {
          score = 1;
        } else if (nameLower === queryLower) {
          score = 100;
        } else if (nameLower.startsWith(queryLower)) {
          score = 80;
        } else if (nameLower.includes(queryLower)) {
          score = 60;
        } else {
          continue;
        }

        results.push({
          id: session.id,
          name: session.name,
          score,
        });
      }

      return results.sort((a, b) => b.score - a.score).slice(0, 20);
    } catch (error) {
      console.error('Error searching tasks:', error);
      return [];
    }
  }

  private async searchPlans(query: string, context: MentionContext): Promise<PlanSearchResult[]> {
    const projectId = context.getProjectId();
    if (projectId === undefined) {
      return [];
    }

    const source = context.getProjectSource?.() ?? 'local';
    const transport = context.getTransport?.() ?? ipcService;
    await planCacheService.ensureLoaded({ source, transport });
    const plans = planCacheService.getPlans(projectId, source);

    if (!query) {
      return plans.map((plan, index) => ({
        id: plan.id,
        name: plan.name,
        fullName: plan.fullName,
        score: 100 - index,
        sessionId: plan.sessionId,
        toolReqId: plan.toolReqId,
        path: plan.path,
        mtimeMs: plan.mtimeMs,
      }));
    }

    const queryLower = query.toLowerCase();
    const queryNormalized = normalizeTextForSearch(query);
    return plans
      .filter(plan => {
        const nameLower = plan.name.toLowerCase();
        const nameNormalized = normalizeTextForSearch(plan.name);
        return nameLower.includes(queryLower) || nameNormalized.includes(queryNormalized);
      })
      .map((plan, index) => {
        const nameLower = plan.name.toLowerCase();
        const nameNormalized = normalizeTextForSearch(plan.name);
        let score = 0;
        if (nameLower === queryLower) {
          score = 100;
        } else if (nameNormalized === queryNormalized) {
          score = 90;
        } else if (nameLower.startsWith(queryLower)) {
          score = 80;
        } else if (nameNormalized.startsWith(queryNormalized)) {
          score = 70;
        } else if (nameLower.includes(queryLower)) {
          score = 60;
        } else if (nameNormalized.includes(queryNormalized)) {
          score = 50;
        }
        return {
          id: plan.id,
          name: plan.name,
          fullName: plan.fullName,
          score: score - index * 0.1,
          sessionId: plan.sessionId,
          toolReqId: plan.toolReqId,
          path: plan.path,
          mtimeMs: plan.mtimeMs,
        };
      })
      .sort((a, b) => b.score - a.score);
  }

  private searchTerminals(query: string, context: MentionContext): TerminalSearchResult[] {
    const terminals = context.getTerminals?.() ?? [];
    const queryLower = query.toLowerCase();

    return terminals
      .map((terminal: TerminalInfo, index: number) => {
        let score = 0;
        if (query === '') {
          score = 100 - index;
        } else {
          const nameLower = terminal.name.toLowerCase();
          if (nameLower === queryLower) {
            score = 100;
          } else if (nameLower.startsWith(queryLower)) {
            score = 80;
          } else if (nameLower.includes(queryLower)) {
            score = 60;
          } else {
            return null;
          }
        }
        return { id: terminal.id, name: terminal.name, type: terminal.type, score };
      })
      .filter((t): t is TerminalSearchResult => t !== null)
      .sort((a, b) => b.score - a.score);
  }

  private async searchSkills(query: string, context: MentionContext): Promise<MentionResult[]> {
    try {
      const isManager = context.isManagerMode?.() ?? false;
      if (isManager) {
        const managerSessionId = appController.managerSession.session?.id;
        const managerSkills = managerSessionId
          ? await ipcService.skills.searchManagerSkills(query, managerSessionId)
          : [];
        if (managerSkills.length === 0) {
          return [];
        }
        return managerSkills.map(skill => ({
          type: 'skill' as const,
          skill,
          key: `mgr-${skill.id}`,
        }));
      }
      const workspacePath = context.getWorkingDir() || undefined;

      const projectId = context.getProjectId();
      const transport = context.getTransport?.() ?? ipcService;
      const skills = await transport.skills.search(query, { workspacePath, projectId, cliAgent: context.getCliAgent?.() });
      return skills.map(skill => ({ type: 'skill' as const, skill, key: skill.id }));
    } catch (error) {
      console.error('Error searching skills:', error);
      return [];
    }
  }

  private searchProjects(query: string, context: MentionContext): ProjectSearchResult[] {
    const projects = context.getProjects?.() ?? [];
    const queryLower = query.toLowerCase();

    return projects
      .map((project: ProjectInfo, index: number) => {
        let score = 0;
        if (query === '') {
          score = 100 - index;
        } else {
          const nameLower = project.name.toLowerCase();
          if (nameLower === queryLower) {
            score = 100;
          } else if (nameLower.startsWith(queryLower)) {
            score = 80;
          } else if (nameLower.includes(queryLower)) {
            score = 60;
          } else {
            return null;
          }
        }
        return {
          id: project.id,
          source: project.source,
          name: project.name,
          path: project.path,
          score,
          workspaces: project.workspaces,
        };
      })
      .filter((p): p is ProjectSearchResult => p !== null)
      .sort((a, b) => b.score - a.score);
  }

  private searchWorkspaces(query: string, project: ProjectSearchResult): WorkspaceSearchResult[] {
    const queryLower = query.toLowerCase();

    return project.workspaces
      .map((ws: WorkspaceInfo, index: number) => {
        let score = 0;
        if (query === '') {
          score = 100 - index;
        } else {
          const nameLower = ws.name.toLowerCase();
          if (nameLower === queryLower) {
            score = 100;
          } else if (nameLower.startsWith(queryLower)) {
            score = 80;
          } else if (nameLower.includes(queryLower)) {
            score = 60;
          } else {
            return null;
          }
        }
        return {
          id: ws.id,
          source: project.source,
          name: ws.name,
          type: ws.type,
          path: ws.path,
          ...(ws.branch ? { branch: ws.branch } : {}),
          projectId: project.id,
          projectName: project.name,
          projectPath: project.path,
          score,
        } as WorkspaceSearchResult;
      })
      .filter((w): w is WorkspaceSearchResult => w !== null)
      .sort((a, b) => b.score - a.score);
  }
}
