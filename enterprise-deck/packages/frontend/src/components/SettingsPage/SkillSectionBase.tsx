import { plural, t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { cn } from '@verdent/design';
import {
  ExpandLargeWindowIcon,
  IncreaseIcon,
  PlusAddIcon,
  SearchIcon,
  SidebarSkillsIcon,
  SkillsIcon,
} from '@verdent/design/icons';
import {
  Button,
  IconButton,
  Input,
  LoadingLottie,
  OverlayScroll,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Tooltip,
} from '@verdent/design/v2';
import type {
  SkillData,
  SkillDetail,
  SkillSearchResult,
  StoreSkillSearchResult,
} from '@verdent/main/types';
import type { UserMessageBlock } from '@verdent/shared';
import { levelToScope } from '@verdent/shared/functions';
import { useCreation, useDebounceFn } from 'ahooks';
import { makeAutoObservable, observable, runInAction } from 'mobx';
import { observer } from 'mobx-react-lite';
import path from 'path-browserify';
import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { toastController } from '@/components/Toast';
import { useScrollAnchor } from '@/hooks/useScrollAnchor';
import { viewportStore } from '@/utils/viewport';
import { appController } from '../../models/AppController';
import type { ProjectSourceKind } from '../../models/projectSource';
import { type AddToChatService, insertSkillMentionToChatbox } from '../../services/addToChat';
import { ipcService } from '../../services/IPCService';

import { translateDuplicateSkillImportError } from '../../utils/skillImportError';
import { getActiveAddToChatService } from '../AddToChat';
import type { ChatboxController } from '../Chatbox/ChatboxController';
import { homePageChatboxCache } from '../HomePage/homePageChatboxCache';
import { CatalogTabs } from '../Sidebar/CatalogTabs';
import { useTheme } from '../ThemeContext';
import { workbenchModel } from '../Workbench/WorkbenchModel';
import { ConfirmDialog } from './ConfirmDialog';
import {
  EnterpriseSkillCatalog,
  useEnterpriseSkillCatalog,
} from './EnterpriseSkillCatalog';
import { HorizontalFadeScroll } from './HorizontalFadeScroll';
import { logCreateSkillClick, logSkillAction, logSkillsDisplay } from './logSkills';
import {
  settingsCatalogTabsClassName,
  settingsSearchInputClassNames,
} from './SettingsComponents';
import { SkillCard } from './SkillCard';
import { SkillCategoryOverview } from './SkillCategoryOverview';

import { SkillDetailModal } from './SkillDetailModal';
import {
  createDefaultSkillSectionDataSource,
  type SkillSectionDataSource,
} from './skillSectionDataSource';
import { getSkillDescription } from './skillDescriptionI18n';
import './SkillSectionBase.css';
import type { ProjectSkillGroup } from './projectSkillGroups';
import { StoreSkillCard } from './StoreSkillCard';

type SkillDetailPreview = Pick<
  SkillDetail,
  'id' | 'name' | 'displayName' | 'description' | 'iconDark' | 'iconLight' | 'source'
>;

interface SkillAddToChatRoute {
  kind: string;
  projectId?: number;
  projectSource?: ProjectSourceKind;
  taskId?: string;
}

interface SkillProjectTaskRoute extends SkillAddToChatRoute {
  kind: 'project-task';
  projectId: number;
  taskId: string;
}

function isSkillProjectTaskRoute(
  route: SkillAddToChatRoute | null,
): route is SkillProjectTaskRoute {
  return (
    route?.kind === 'project-task' &&
    typeof route.projectId === 'number' &&
    typeof route.taskId === 'string'
  );
}

interface SkillAddToChatWorkbenchModel {
  activeMainRoute: SkillAddToChatRoute;
  resolveChatTarget: () => SkillAddToChatRoute | null;
  openProjectTask: (payload: {
    projectId: number;
    projectSource?: ProjectSourceKind;
    taskId: string;
  }) => void;
  openNewTask: (payload: {
    projectId?: number;
    projectSource?: ProjectSourceKind;
    workspaceId?: string;
  }) => void;
}

const defaultSkillAddToChatWorkbenchModel: SkillAddToChatWorkbenchModel = {
  get activeMainRoute() {
    return workbenchModel.activeMainRoute;
  },
  resolveChatTarget: () => workbenchModel.resolveChatTarget(),
  openProjectTask: payload => workbenchModel.openProjectTaskRoute(payload),
  openNewTask: payload => {
    appController.requestSidebarCatalogTab('projects');
    workbenchModel.openMain('new-task', payload);
  },
};

const FALLBACK_CATEGORY = 'Other';
const PRIORITY_CATEGORY = 'System';
const PERSONAL_CATEGORY = 'Personal';
const PERSONAL_CATEGORY_ANCHOR = 'Productivity';
type SkillCatalogTab = 'recommended' | 'installed';

function useSkillsDisplayTelemetry(
  loading: boolean,
  searching: boolean,
  installedSkills: SkillData[],
  storeSkills: StoreSkillSearchResult[],
) {
  const hasLoggedRef = useRef(false);

  useEffect(() => {
    if (loading || searching || hasLoggedRef.current) return;
    hasLoggedRef.current = true;
    logSkillsDisplay('skills', [...installedSkills, ...storeSkills]);
  }, [installedSkills, loading, searching, storeSkills]);
}

export type { SkillSectionDataSource } from './skillSectionDataSource';

function groupByCategory<T extends { category?: string }>(
  items: T[],
): { category: string; items: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const cat = item.category || FALLBACK_CATEGORY;
    if (!groups.has(cat)) groups.set(cat, []);
    groups.get(cat)!.push(item);
  }
  // 'system' first, Personal after Productivity, then the remaining insertion order, 'other' last.
  const result: { category: string; items: T[] }[] = [];
  const priority = groups.get(PRIORITY_CATEGORY);
  if (priority) {
    result.push({ category: PRIORITY_CATEGORY, items: priority });
  }
  for (const [cat, groupItems] of groups) {
    if (cat !== PRIORITY_CATEGORY && cat !== FALLBACK_CATEGORY) {
      result.push({ category: cat, items: groupItems });
    }
  }
  const fallback = groups.get(FALLBACK_CATEGORY);
  if (fallback) {
    result.push({ category: FALLBACK_CATEGORY, items: fallback });
  }
  const personalIndex = result.findIndex(({ category }) => category === PERSONAL_CATEGORY);
  const anchorIndex = result.findIndex(({ category }) => category === PERSONAL_CATEGORY_ANCHOR);
  if (personalIndex >= 0 && anchorIndex >= 0 && personalIndex !== anchorIndex + 1) {
    const [personalGroup] = result.splice(personalIndex, 1);
    const adjustedAnchorIndex = result.findIndex(
      ({ category }) => category === PERSONAL_CATEGORY_ANCHOR,
    );
    result.splice(adjustedAnchorIndex + 1, 0, personalGroup);
  }
  return result;
}

function getSkillCategoryLabel(category: string): string {
  const labels: Record<string, string> = {
    Design: t`Design`,
    Backend: t`Backend`,
    'Media & Files': t`Media & Files`,
    [PERSONAL_CATEGORY]: t`Personal`,
    'Media and files': t`Media & Files`,
    DevOps: t`DevOps`,
    Development: t`Development`,
    Productivity: t`Productivity`,
    Documentation: t`Documentation`,
    'AI & ML': t`AI & ML`,
    'AI and ML': t`AI & ML`,
    Communication: t`Communication`,
    Frontend: t`Frontend`,
    Security: t`Security`,
    [PRIORITY_CATEGORY]: t`System`,
    Testing: t`Testing`,
    [FALLBACK_CATEGORY]: t`Other`,
  };
  return labels[category] ?? category;
}

function isSupportedSkillPackagePath(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase();
  return ext === '.zip' || ext === '.skill';
}

function getSupportedSkillImportPaths(paths: string[]): { valid: string[]; invalid: string[] } {
  const valid: string[] = [];
  const invalid: string[] = [];

  for (const filePath of paths) {
    if (isSupportedSkillPackagePath(filePath)) {
      valid.push(filePath);
    } else {
      invalid.push(filePath);
    }
  }

  return { valid, invalid };
}

export function translateSkillError(error: string): string {
  if (error === 'SKILL.md not found in the selected directory') {
    return t`SKILL.md not found in the selected directory`;
  }
  if (error === 'Failed to read SKILL.md') {
    return t`Failed to read SKILL.md`;
  }
  if (error === "Invalid SKILL.md: missing 'name' in frontmatter") {
    return t`Invalid SKILL.md: missing 'name' in frontmatter`;
  }
  if (error === "Invalid SKILL.md: missing 'description' in frontmatter") {
    return t`Invalid SKILL.md: missing 'description' in frontmatter`;
  }
  if (error.startsWith("Invalid skill name '") && error.includes('must be 1-64')) {
    return t`Invalid skill name: must be 1-64 lowercase alphanumeric characters with hyphens`;
  }
  if (error.startsWith("Skill name '") && error.includes('must match directory name')) {
    return t`Skill name must match directory name`;
  }
  const duplicateSkillImportError = translateDuplicateSkillImportError(error);
  if (duplicateSkillImportError) {
    return duplicateSkillImportError;
  }
  if (error.startsWith('Description exceeds maximum length')) {
    return t`Description exceeds maximum length`;
  }
  if (error === 'Cannot delete built-in skills') {
    return t`Cannot delete built-in skills`;
  }
  if (error === 'ZIP file does not contain any directories') {
    return t`ZIP file does not contain any directories`;
  }
  if (error === 'SKILL.md not found in the ZIP file') {
    return t`SKILL.md not found in the ZIP file`;
  }
  if (error.startsWith('ZIP file contains multiple skill directories:')) {
    return t`ZIP file contains multiple skill directories. Please import them one at a time.`;
  }
  if (error === 'Failed to extract ZIP file') {
    return t`Failed to extract ZIP file`;
  }
  return error;
}

class SkillSectionVM {
  skills: SkillData[] = [];
  searchResults: SkillSearchResult[] = [];
  storeSearchResults: StoreSkillSearchResult[] = [];
  loading = true;
  searching = false;
  deleteTarget: {
    id: string;
    name: string;
    level?: SkillData['level'];
    isUndeletable?: boolean;
    isBuiltin?: boolean;
    isFromStore?: boolean;
    source?: SkillDetail['source'];
  } | null = null;
  detailSkill: SkillDetail | null = null;
  detailOpen = false;
  detailLoading = false;
  importing = false;
  isDragging = false;
  searchQuery = '';
  installingSkillId: string | null = null;

  private searchGeneration = 0;
  private dragCounter = 0;
  private hasLoadedSkills = false;
  private readonly _includePluginSkills: boolean;
  private readonly dataSource: SkillSectionDataSource;

  private get includePluginSkills() {
    return this._includePluginSkills;
  }

  constructor(
    ctx: { workspacePath?: string; isRemote?: boolean; projectId?: number } = {},
    includePluginSkills = false,
    dataSource?: SkillSectionDataSource,
    initialSkills?: SkillData[],
  ) {
    this._includePluginSkills = includePluginSkills;
    this.dataSource = dataSource ?? createDefaultSkillSectionDataSource(ctx);
    this.skills = includePluginSkills
      ? (initialSkills ?? [])
      : (initialSkills ?? []).filter(skill => skill.source !== 'plugin');
    this.loading = initialSkills === undefined;
    this.hasLoadedSkills = initialSkills !== undefined;

    makeAutoObservable<SkillSectionVM, 'dataSource' | 'hasLoadedSkills'>(this, {
      skills: observable.ref,
      searchResults: observable.ref,
      storeSearchResults: observable.ref,
      deleteTarget: observable.ref,
      detailSkill: observable.ref,
      dataSource: false,
      hasLoadedSkills: false,
    });
  }

  private getNewSkills(previousIds: Set<string>): SkillData[] {
    return this.skills.filter(skill => !previousIds.has(skill.id));
  }

  setSearchQuery(query: string) {
    this.searchQuery = query;
  }

  async performSearch() {
    const query = this.searchQuery.trim();
    const generation = ++this.searchGeneration;
    const current = () => generation === this.searchGeneration && query === this.searchQuery.trim();
    this.searching = true;
    // Installed skills are local. An unavailable store must not erase or delay their results.
    const store = this.dataSource.searchStoreSkills(query).then(
      rows => runInAction(() => { if (current()) this.storeSearchResults = rows; }),
      () => runInAction(() => { if (current()) this.storeSearchResults = []; }),
    );
    try {
      const rows = await this.dataSource.searchSkills(query);
      runInAction(() => {
        if (current()) this.searchResults = this.includePluginSkills
          ? rows
          : rows.filter(skill => skill.source !== 'plugin');
      });
    } catch (error) {
      runInAction(() => { if (current()) this.searchResults = []; });
      console.error('Failed to search local skills:', error);
    } finally {
      runInAction(() => { if (generation === this.searchGeneration) this.searching = false; });
    }
    await store;
  }

  handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    this.dragCounter++;
    if (this.dragCounter === 1) {
      this.isDragging = true;
    }
  };

  handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    this.dragCounter = Math.max(this.dragCounter - 1, 0);
    if (this.dragCounter === 0) {
      this.isDragging = false;
    }
  };

  handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    this.isDragging = false;
    this.dragCounter = 0;
    void this.processDropEvent(e);
  };

  private async processDropEvent(e: React.DragEvent) {
    if (this.importing) return;

    try {
      const { praxisSelectSkillPackages } = window as Window & {
        praxisSelectSkillPackages: (files: File[]) => Promise<string[]>;
      };
      const paths = await praxisSelectSkillPackages(Array.from(e.dataTransfer.files));
      await this.importFromPaths(paths);
    } catch (error) {
      toastController.error({ title: t`Failed to import skills`, error });
    }
  }

  private async importFromPaths(paths: string[]) {
    if (this.importing || paths.length === 0) return;

    const { valid, invalid } = getSupportedSkillImportPaths(paths);
    if (valid.length === 0) {
      const description =
        invalid.length > 0
          ? invalid.map(filePath => path.basename(filePath)).join(', ')
          : undefined;
      toastController.warn({
        title: t`Select skill files (.zip, .skill)`,
        description,
      });
      return;
    }

    if (invalid.length > 0) {
      const skippedFiles = invalid.map(filePath => path.basename(filePath)).join(', ');
      toastController.warn({
        title: t`Unsupported skill files skipped`,
        description: skippedFiles,
      });
    }

    const previousIds = new Set(this.skills.map(skill => skill.id));
    try {
      this.importing = true;

      // The selected data source owns the target scope.
      const importResult = await this.dataSource.importSkills(valid);

      this.reportImportResult(importResult);

      await this.loadSkills({ silent: true });
      const importedSkills = this.getNewSkills(previousIds);

    } catch (error) {
      toastController.error({ title: t`Failed to import skills`, error });
    } finally {
      runInAction(() => {
        this.importing = false;
      });
    }
  }

  async loadSkills({ silent = this.hasLoadedSkills }: { silent?: boolean } = {}) {
    try {
      if (!silent) {
        this.loading = true;
      }
      const result = await this.dataSource.getSkills();
      runInAction(() => {
        this.skills = this.includePluginSkills
          ? result
          : result.filter(skill => skill.source !== 'plugin');
        this.hasLoadedSkills = true;
      });
    } catch (error) {
      console.error('Failed to load skills:', error);
    } finally {
      if (!silent) {
        runInAction(() => {
          this.loading = false;
        });
      }
    }
  }

  promptDeleteSkill(skill: {
    id: string;
    name: string;
    level?: SkillData['level'];
    isUndeletable?: boolean;
    isBuiltin?: boolean;
    isFromStore?: boolean;
    source?: SkillDetail['source'];
  }) {
    if (skill.isUndeletable) return;

    if (skill.isFromStore) {
      void this.deleteSkillDirectly(skill);
      return;
    }

    this.deleteTarget = skill;
  }

  closeDeleteDialog() {
    this.deleteTarget = null;
  }

  async deleteSkillDirectly(skill: {
    id: string;
    name: string;
    level?: SkillData['level'];
    isBuiltin?: boolean;
    source?: SkillData['source'];
  }): Promise<boolean> {
    try {
      await this.dataSource.deleteSkill(skill.id);

      await Promise.all([this.loadSkills({ silent: true }), this.performSearch()]);
      return true;
    } catch (error) {
      toastController.error({ title: t`Failed to delete skill`, error });
      return false;
    }
  }

  async confirmDeleteSkill(): Promise<boolean> {
    if (!this.deleteTarget) return false;

    const target = this.deleteTarget;
    try {
      await this.dataSource.deleteSkill(target.id);

    } catch (error) {
      toastController.error({ title: t`Failed to delete skill`, error });
      return false;
    }

    runInAction(() => {
      this.closeDeleteDialog();
    });

    await Promise.all([this.loadSkills({ silent: true }), this.performSearch()]);
    return true;
  }

  async importSkill() {
    if (this.importing) return;

    const result = await ipcService.file.openMultipleFilesDialog({
      title: t`Select skill files`,
      filters: [{ name: 'Skill files', extensions: ['zip', 'skill'] }],
    });

    if (!result.success || !result.data || result.data.length === 0) {
      return;
    }

    await this.importFromPaths(result.data);
  }

  async importSkillFromWeb() {
    if (this.importing) return;
    try {
      this.importing = true;
      const importResult = await this.dataSource.importSkillsFromWeb?.();

      if (!importResult) {
        return;
      }

      this.reportImportResult(importResult);
      await this.loadSkills({ silent: true });
    } catch (error) {
      toastController.error({ title: t`Failed to import skills`, error });
    } finally {
      runInAction(() => {
        this.importing = false;
      });
    }
  }

  private reportImportResult(importResult: {
    success: number;
    failed: { path: string; error: string }[];
  }) {
    if (importResult.success > 0) {
      toastController.success({
        title: plural(importResult.success, {
          one: '# skill imported successfully',
          other: '# skills imported successfully',
        }),
      });
    }

    if (importResult.failed.length > 0) {
      const failedDetails = importResult.failed
        .map(f => `${path.basename(f.path)}: ${translateSkillError(f.error)}`)
        .join('; ');
      toastController.error({
        title: plural(importResult.failed.length, {
          one: '# skill failed to import',
          other: '# skills failed to import',
        }),
        description: failedDetails,
      });
    }
  }

  async installFromStore(skillId: string): Promise<SkillData | null> {
    if (this.installingSkillId) return null;

    try {
      this.installingSkillId = skillId;
      const storeSkillBeforeInstall = this.storeSearchResults.find(s => s.id === skillId);
      // The selected data source owns the target scope.
      const result = await this.dataSource.installFromStore(skillId);

      if (result.success) {
        toastController.success({ title: t`Skill installed` });
        if (storeSkillBeforeInstall) {

        }
        await this.refresh();
        if (storeSkillBeforeInstall) {
          const installedSkill = this.skills.find(s => s.name === storeSkillBeforeInstall.name);
          return installedSkill || null;
        }
        return null;
      } else {
        toastController.error({
          title: t`Failed to install skill`,
          description: translateSkillError(result.error || ''),
        });
        return null;
      }
    } catch (error) {
      toastController.error({ title: t`Failed to install skill`, error });
      return null;
    } finally {
      runInAction(() => {
        this.installingSkillId = null;
      });
    }
  }

  async refresh() {
    await Promise.all([this.loadSkills({ silent: true }), this.performSearch()]);
  }

  async openDetail(preview: SkillDetailPreview, isStore: boolean) {
    if (this.detailLoading) return;

    this.detailOpen = true;
    this.detailLoading = true;
    this.detailSkill = {
      id: preview.id,
      name: preview.name,
      displayName: preview.displayName,
      description: preview.description,
      path: '',
      isInstalled: !isStore,
      iconDark: preview.iconDark,
      iconLight: preview.iconLight,
      markdown: '',
      source: preview.source,
      isFromStore: isStore,
    };
    try {
      const detail = await this.dataSource.getSkillDetail(preview.id, isStore);
      runInAction(() => {
        this.detailSkill = detail;
      });
    } catch (error) {
      toastController.error({ title: t`Failed to load skill detail`, error });
      runInAction(() => {
        this.detailOpen = false;
        this.detailSkill = null;
      });
    } finally {
      runInAction(() => {
        this.detailLoading = false;
      });
    }
  }

  closeDetail() {
    this.detailOpen = false;
    this.detailSkill = null;
  }
}

function cacheDraftToActiveChat(
  content: UserMessageBlock[],
  targetModel: SkillAddToChatWorkbenchModel = defaultSkillAddToChatWorkbenchModel,
): void {
  const activeService = getActiveAddToChatService();
  if (
    (targetModel.activeMainRoute.kind === 'new-task' ||
      targetModel.activeMainRoute.kind === 'project-task') &&
    activeService?.hasChatbox()
  ) {
    const block = content[0];
    const mention =
      block?.type === 'paragraph'
        ? block.content.find(c => c.type === 'mention' && c.subtype === 'skill')
        : undefined;
    if (mention && mention.type === 'mention' && mention.subtype === 'skill') {
      activeService.insertSkillMention({
        skillId: mention.skillId,
        name: mention.name,
        displayName: mention.name,
        description: mention.description ?? '',
        scope: mention.scope,
      });
      appController.events.emit('settings:close');
      return;
    }
  }

  const target =
    targetModel.activeMainRoute.kind === 'project-task' ||
    targetModel.activeMainRoute.kind === 'skills'
      ? targetModel.resolveChatTarget()
      : null;
  if (isSkillProjectTaskRoute(target)) {
    const project = appController.getProjectByRef({
      source: target.projectSource ?? 'local',
      projectId: target.projectId,
    });
    const session = project?.findSessionById(target.taskId);
    if (session) {
      session.chatboxData.cacheDraft(content, []);
      targetModel.openProjectTask({
        projectId: target.projectId,
        projectSource: target.projectSource,
        taskId: target.taskId,
      });
      appController.events.emit('settings:close');
      return;
    }
  }

  homePageChatboxCache.chatboxData.cacheDraft(content, []);
  targetModel.openNewTask({});
  appController.events.emit('settings:close');
}

interface AddSkillMenuItemProps {
  title: string;
  description: string;
  active?: boolean;
  onClick: () => void;
}

const AddSkillMenuItem = ({ title, description, active, onClick }: AddSkillMenuItemProps) => {
  return (
    <div
      className={cn(
        'flex cursor-pointer items-center justify-between rounded-[8px] p-[6px] transition-colors',
        active ? 'bg-black-clear-4-v2' : 'hover:bg-black-clear-4-v2',
      )}
      onClick={onClick}
    >
      <div className='flex flex-col items-start justify-center leading-[18px]'>
        <span className='text-[12px] font-semibold text-black-clear-85-v2'>{title}</span>
        <span className='text-[12px] font-normal text-black-clear-45-v2'>{description}</span>
      </div>
    </div>
  );
};

interface SkillEmptyStateProps {
  title: React.ReactNode;
  description: React.ReactNode;
  className?: string;
}

const SkillEmptyState = ({ title, description, className }: SkillEmptyStateProps) => (
  <div
    className={cn(
      'skill-empty-state col-span-full flex flex-col items-center justify-center px-4 py-8 text-center',
      className,
    )}
  >
    <SidebarSkillsIcon size={24} className='mb-3 text-black-clear-25-v2' />
    <p className='text-[13px] leading-5 text-black-clear-45-v2'>{title}</p>
    <p className='mt-1 text-[12px] leading-[18px] text-black-clear-35-v2'>{description}</p>
  </div>
);

interface UseProjectSkillCatalogOptions {
  projectSkillGroups: ProjectSkillGroup[];
  addToChatWorkbenchModel?: SkillAddToChatWorkbenchModel;
  handleAddToChat: (skill: SkillData) => void;
  onClose?: () => void;
}

function useProjectSkillCatalog({
  projectSkillGroups,
  addToChatWorkbenchModel,
  handleAddToChat,
  onClose,
}: UseProjectSkillCatalogOptions) {
  const [selectedInstalledGroupKey, setSelectedInstalledGroupKey] = useState('personal');
  const [detailSkill, setDetailSkill] = useState<SkillDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [switchTarget, setSwitchTarget] = useState<{
    group: ProjectSkillGroup;
    skill: SkillData;
  } | null>(null);

  const openNewTask = useCallback(
    (group: ProjectSkillGroup, skill: SkillData) => {
      const project =
        appController.getProjectByRef({
          source: group.projectSource,
          projectId: group.projectId,
        }) ?? appController.getProjectByKey(group.projectKey);
      const workspace =
        project?.activeWorkspace ?? project?.baseWorkspace ?? project?.visibleWorkspaces[0];

      const content: UserMessageBlock[] = [
        {
          type: 'paragraph',
          content: [
            {
              type: 'mention',
              subtype: 'skill',
              skillId: skill.id,
              name: skill.displayName || skill.name,
              description: skill.description,
              scope: levelToScope(skill.level),
            },
            { type: 'text', text: ' ' },
          ],
        },
      ];

      const targetModel = addToChatWorkbenchModel ?? defaultSkillAddToChatWorkbenchModel;
      if (project && workspace) {
        project.selectWorkspace(workspace.id);
        workspace.deselectSession();
        workspace.setNewTaskContent(content, []);
        workspace.newTaskDraft?.whenChatboxReady(controller => controller.focus());
        targetModel.openNewTask({
          projectId: project.id,
          projectSource: project.sourceKind,
          workspaceId: workspace.id,
        });
      } else {
        homePageChatboxCache.chatboxData.cacheDraft(content, []);
        targetModel.openNewTask({
          projectId: group.projectId,
          projectSource: group.projectSource,
        });
      }
      onClose?.();
      appController.events.emit('settings:close');
    },
    [addToChatWorkbenchModel, onClose],
  );

  const addToChat = useCallback(
    (group: ProjectSkillGroup, skill: SkillData) => {
      const targetModel = addToChatWorkbenchModel ?? defaultSkillAddToChatWorkbenchModel;
      const activeRoute = targetModel.activeMainRoute;

      if (
        isSkillProjectTaskRoute(activeRoute) &&
        (activeRoute.projectId !== group.projectId ||
          (activeRoute.projectSource ?? 'local') !== group.projectSource)
      ) {
        setSwitchTarget({ group, skill });
        return;
      }

      if (isSkillProjectTaskRoute(activeRoute)) {
        handleAddToChat(skill);
        return;
      }

      openNewTask(group, skill);
    },
    [addToChatWorkbenchModel, handleAddToChat, openNewTask],
  );

  const openDetail = useCallback(
    async (group: ProjectSkillGroup, skill: SkillData) => {
      if (detailLoading) return;

      setDetailSkill({
        ...skill,
        markdown: '',
        isInstalled: true,
        source: skill.source,
      });
      setDetailLoading(true);
      try {
        setDetailSkill(await group.getSkillDetail(skill.id));
      } catch (error) {
        setDetailSkill(null);
        toastController.error({ title: t`Failed to load skill detail`, error });
      } finally {
        setDetailLoading(false);
      }
    },
    [detailLoading],
  );

  const effectiveSelectedGroupKey =
    selectedInstalledGroupKey === 'personal' ||
    projectSkillGroups.some(group => group.projectKey === selectedInstalledGroupKey)
      ? selectedInstalledGroupKey
      : 'personal';

  return {
    addToChat,
    detailLoading,
    detailSkill,
    effectiveSelectedGroupKey,
    openDetail,
    openNewTask,
    selectedInstalledGroupKey,
    setDetailSkill,
    setSelectedInstalledGroupKey,
    setSwitchTarget,
    switchTarget,
  };
}

export interface SkillSectionBaseRef {
  reload: () => void;
}

export interface SkillSectionBaseProps {
  workspacePath?: string;
  isRemote?: boolean;
  projectId?: number; // only needed for remote projects
  variant?: 'full' | 'popover';
  includePluginSkills?: boolean;
  addToChatService?: AddToChatService | null;
  addToChatController?: ChatboxController | null;
  addToChatWorkbenchModel?: SkillAddToChatWorkbenchModel;
  addToChatIcon?: React.ReactElement;
  onClose?: () => void;
  compactMode?: boolean;
  onOpenFullscreen?: () => void;

  dataSource?: SkillSectionDataSource;
  contentClassName?: string;
  initialCatalogTab?: SkillCatalogTab;
  onAddToChat?: (skill: SkillData) => void;
  onInstalledCountChange?: (count: number) => void;
  initialSkills?: SkillData[];
  projectSkillGroups?: ProjectSkillGroup[];
  projectSkillGroupsLoading?: boolean;
  groupInstalledSkillsByProject?: boolean;
}

export const SkillSectionBase = observer(
  React.forwardRef<SkillSectionBaseRef, SkillSectionBaseProps>(
    (
      {
        workspacePath,
        isRemote,
        projectId,
        variant = 'full',
        includePluginSkills = false,
        addToChatService,
        addToChatController,
        addToChatWorkbenchModel,
        addToChatIcon,
        onClose,
        compactMode,
        onOpenFullscreen,
        dataSource,
        contentClassName,
        initialCatalogTab = 'recommended',
        onAddToChat,
        onInstalledCountChange,
        initialSkills,
        projectSkillGroups = [],
        projectSkillGroupsLoading = false,
        groupInstalledSkillsByProject = false,
      },
      ref,
    ) => {
      const { i18n } = useLingui();
      const { theme } = useTheme();
      const ctx = useMemo(
        () => ({ workspacePath, isRemote, projectId }),
        [workspacePath, isRemote, projectId],
      );
      const vm = useCreation(
        () =>
          new SkillSectionVM(
            ctx,
            includePluginSkills,
            dataSource,
            initialSkills,
          ),
        [ctx, includePluginSkills, dataSource, initialSkills],
      );
      const categoryLabel = getSkillCategoryLabel;
      const [activeCatalogTab, setActiveCatalogTab] = useState<SkillCatalogTab>(initialCatalogTab);
      const enterpriseCatalog = useEnterpriseSkillCatalog();
      const [selectedCategory, setSelectedCategory] = useState('');
      const categoryTabRefs = useRef(new Map<string, HTMLButtonElement>());

      const { activeId, scrollContainerRef, registerAnchor, scrollTo } = useScrollAnchor<
        'installed' | 'recommended'
      >('installed');

      const installedRef = registerAnchor('installed');
      const recommendedRef = registerAnchor('recommended');
      const { run: debouncedSearch } = useDebounceFn(() => vm.performSearch(), { wait: 300 });

      const handleSearchChange = (value: string) => {
        vm.setSearchQuery(value);
        debouncedSearch();
      };

      const handleAddToChat = useCallback(
        (skill: SkillData) => {
          if (onAddToChat) {
            onAddToChat(skill);
            onClose?.();
            return;
          }

          const content: UserMessageBlock[] = [
            {
              type: 'paragraph',
              content: [
                {
                  type: 'mention',
                  subtype: 'skill',
                  skillId: skill.id,
                  name: skill.displayName || skill.name,
                  description: skill.description,
                  scope: levelToScope(skill.level),
                },
                { type: 'text', text: ' ' },
              ],
            },
          ];

          const params = {
            skillId: skill.id,
            name: skill.name,
            displayName: skill.displayName,
            description: skill.description,
            scope: levelToScope(skill.level),
          };

          const inserted = addToChatController
            ? insertSkillMentionToChatbox(addToChatController, params)
            : addToChatService?.insertSkillMention(params);

          if (!inserted) {
            cacheDraftToActiveChat(content, addToChatWorkbenchModel);
          }
          onClose?.();
        },
        [addToChatService, addToChatController, addToChatWorkbenchModel, onAddToChat, onClose],
      );

      const projectCatalog = useProjectSkillCatalog({
        projectSkillGroups,
        addToChatWorkbenchModel,
        handleAddToChat,
        onClose,
      });

      const handleInstallAndApply = useCallback(
        async (skillId: string) => {
          const installedSkill = await vm.installFromStore(skillId);
          if (installedSkill) {
            logSkillAction('install', installedSkill);
            handleAddToChat(installedSkill);
          }
        },
        [vm, handleAddToChat],
      );

      useEffect(() => {
        vm.loadSkills();
        vm.performSearch();
      }, [vm]);

      useEffect(() => {
        setActiveCatalogTab(initialCatalogTab);
        setSelectedCategory('');
      }, [initialCatalogTab]);

      useImperativeHandle(
        ref,
        () => ({
          reload: () => {
            vm.loadSkills();
            if (vm.searchQuery) {
              vm.performSearch();
            }
          },
        }),
        [vm],
      );

      const isPopover = variant === 'popover';
      const visibleInstalledSkills = vm.skills;
      const visibleInstalledSearchResults = vm.searchResults;
      const visibleStoreSearchResults = vm.storeSearchResults;
      const visiblePersonalInstalledSkills = vm.searchQuery.trim()
        ? visibleInstalledSearchResults
        : visibleInstalledSkills;
      const visibleProjectSkillGroups = useMemo(() => {
        const normalizedQuery = vm.searchQuery.trim().toLocaleLowerCase();
        if (!normalizedQuery) return projectSkillGroups;

        return projectSkillGroups.flatMap(group => {
          const skills = group.skills.filter(skill =>
            [skill.displayName, skill.name, skill.description]
              .filter(Boolean)
              .some(value => value?.toLocaleLowerCase().includes(normalizedQuery)),
          );
          return skills.length > 0 ? [{ ...group, skills }] : [];
        });
      }, [projectSkillGroups, vm.searchQuery]);
      const projectSkillsCount = visibleProjectSkillGroups.reduce(
        (count, group) => count + group.skills.length,
        0,
      );
      const effectiveSelectedInstalledGroupKey = projectCatalog.effectiveSelectedGroupKey;
      const selectedProjectSkillGroup =
        effectiveSelectedInstalledGroupKey === 'personal'
          ? undefined
          : visibleProjectSkillGroups.find(
              group => group.projectKey === effectiveSelectedInstalledGroupKey,
            );
      const selectedInstalledSkills =
        effectiveSelectedInstalledGroupKey === 'personal'
          ? visiblePersonalInstalledSkills
          : (selectedProjectSkillGroup?.skills ?? []);
      const installedSkillsCount =
        visibleInstalledSkills.length +
        projectSkillGroups.reduce((count, group) => count + group.skills.length, 0);
      const catalogTabs: readonly SkillCatalogTab[] = ['recommended', 'installed'];

      useEffect(() => {
        if (!vm.loading && !projectSkillGroupsLoading) {
          onInstalledCountChange?.(installedSkillsCount);
        }
      }, [
        installedSkillsCount,
        onInstalledCountChange,
        projectSkillGroupsLoading,
        vm.loading,
      ]);
      const groupedStoreSkills = useMemo(
        () => groupByCategory(visibleStoreSearchResults),
        [visibleStoreSearchResults],
      );
      const groupedEnterpriseSkills = useMemo(
        () => groupByCategory(enterpriseCatalog.skills),
        [enterpriseCatalog.skills],
      );
      const fullCatalogCategories = useMemo(() => {
        const groups = enterpriseCatalog.configured
          ? groupedEnterpriseSkills
          : groupedStoreSkills;
        return groups.map(group => group.category);
      }, [enterpriseCatalog.configured, groupedEnterpriseSkills, groupedStoreSkills]);
      const effectiveSelectedCategory = fullCatalogCategories.includes(selectedCategory)
        ? selectedCategory
        : '';
      const showCategoryOverview =
        !isPopover &&
        !enterpriseCatalog.configured &&
        activeCatalogTab === 'recommended' &&
        !vm.searchQuery.trim() &&
        effectiveSelectedCategory === '';
      const showCenteredInstalledEmptyState =
        !isPopover &&
        activeCatalogTab === 'installed' &&
        !projectSkillGroupsLoading &&
        (groupInstalledSkillsByProject
          ? selectedInstalledSkills.length === 0
          : vm.searchQuery.trim()
            ? visibleInstalledSearchResults.length === 0
            : visibleInstalledSkills.length === 0);

      /** On first load, land on the first tab that actually has skills. */
      const didAutoSelectCatalogTabRef = useRef(false);
      useEffect(() => {
        if (didAutoSelectCatalogTabRef.current || isPopover) return;
        if (vm.loading || vm.searching || vm.searchQuery.trim()) return;
        if (
          visibleStoreSearchResults.length === 0 &&
          visibleInstalledSkills.length === 0 &&
          enterpriseCatalog.skills.length === 0 &&
          projectSkillsCount === 0
        ) {
          return;
        }
        didAutoSelectCatalogTabRef.current = true;
        const recommendedCount = enterpriseCatalog.configured
          ? enterpriseCatalog.skills.length
          : visibleStoreSearchResults.length;
        if (activeCatalogTab === 'recommended' && recommendedCount === 0) {
          setActiveCatalogTab('installed');
        }
      }, [
        isPopover,
        vm.loading,
        vm.searching,
        vm.searchQuery,
        visibleStoreSearchResults.length,
        visibleInstalledSkills.length,
        enterpriseCatalog.skills.length,
        projectSkillsCount,
        activeCatalogTab,
      ]);

      useSkillsDisplayTelemetry(
        vm.loading,
        vm.searching,
        [...visibleInstalledSkills, ...visibleProjectSkillGroups.flatMap(group => group.skills)],
        visibleStoreSearchResults,
      );

      if (vm.loading) {
        // Match the loaded state's outer shell so switching loading → loaded
        // doesn't cause a layout/background flash. Spinner is absolutely
        // centered over the same-sized container.
        return (
          <div
            className={cn(
              'relative flex h-full flex-col rounded-lg',
              variant === 'popover' ? 'gap-[10px] border-2 border-transparent p-[12px]' : 'gap-3',
            )}
          >
            <div className='absolute inset-0 flex items-center justify-center'>
              <LoadingLottie theme={theme} className='w-6 h-6' />
            </div>
          </div>
        );
      }

      const openSkillCreatorTask = async () => {
        logCreateSkillClick();
        const globalSkills = await ipcService.skills.getSkills();
        const skill = globalSkills.find(
          s => s.id === 'skill-creator' || s.name === 'skill-creator',
        );
        if (!skill) {
          toastController.warn({ title: t`Skill Creator not found` });
          return;
        }

        handleAddToChat(skill);
      };

      const enableDragDrop = !isPopover;

      const handleCategorySelect = (category: string, scrollToTab = false) => {
        setSelectedCategory(category);
        if (!scrollToTab) return;
        window.requestAnimationFrame(() => {
          categoryTabRefs.current.get(category)?.scrollIntoView?.({
            behavior: 'smooth',
            block: 'nearest',
            inline: 'center',
          });
        });
      };

      const renderStoreSkillCard = (result: StoreSkillSearchResult) => (
        <StoreSkillCard
          key={result.id}
          skill={{
            id: result.id,
            name: result.name,
            displayName: result.displayName,
            description: result.description,
            sourcePath: result.sourcePath,
            iconDark: result.iconDark,
            iconLight: result.iconLight,
          }}
          highlights={result.highlights}
          onInstall={async () => {
            const installedSkill = await vm.installFromStore(result.id);
            if (installedSkill) {
              logSkillAction('install', installedSkill);
            }
          }}
          onInstallAndApply={() => handleInstallAndApply(result.id)}
          installing={vm.installingSkillId === result.id}
          onView={() => vm.openDetail({ ...result, source: 'verdent' }, true)}
        />
      );

      return (
        <>
          <div
            className={cn(
              'relative flex h-full flex-col rounded-lg transition-colors',
              isPopover ? 'gap-[10px] border-2 border-transparent p-[12px]' : 'gap-1',
              enableDragDrop && vm.isDragging && 'bg-black-clear-8-v2',
            )}
            onDragEnter={enableDragDrop ? vm.handleDragEnter : undefined}
            onDragLeave={enableDragDrop ? vm.handleDragLeave : undefined}
            onDragOver={enableDragDrop ? vm.handleDragOver : undefined}
            onDrop={enableDragDrop ? vm.handleDrop : undefined}
          >
            {enableDragDrop && vm.isDragging ? (
              <div className='pointer-events-none absolute inset-0 z-10 rounded-lg border-2 border-dashed border-black-clear-30-v2' />
            ) : null}
            {/* Header */}
            {isPopover ? (
              <div className='flex flex-col gap-[12px]'>
                <div className='flex items-center justify-between'>
                  <div className='flex items-center gap-[4px]'>
                    <SkillsIcon className='w-4 h-4 text-black-clear-85-v2' />
                    <span className='text-[14px] leading-[22px] font-semibold text-black-clear-85-v2'>
                      {t`Skills`}
                    </span>
                  </div>
                  <div className='flex items-center gap-2'>
                    <Input
                      placeholder={t`Search skills`}
                      data-testid='skill-section-search'
                      value={vm.searchQuery}
                      onValueChange={handleSearchChange}
                      startContent={<SearchIcon className='w-4 h-4 text-black-clear-45-v2' />}
                      className='w-[160px]'
                      classNames={{
                        inputWrapper: 'h-6 min-h-6',
                      }}
                    />
                    <Popover placement='bottom-end'>
                      <PopoverTrigger>
                        {compactMode ? (
                          <IconButton
                            icon={<IncreaseIcon className='w-[14px] h-[14px]' />}
                            size='sm'
                            className='h-6 w-6 bg-black-clear-6-v2 hover:bg-black-clear-10-v2 active:bg-black-clear-15-v2'
                          />
                        ) : (
                          <Button
                            variant='secondary'
                            size='sm'
                            startContent={<IncreaseIcon className='w-[14px] h-[14px]' />}
                          >
                            {t`Add skill`}
                          </Button>
                        )}
                      </PopoverTrigger>
                      <PopoverContent className='popover-dropdown'>
                        <div className='flex flex-col gap-[2px]'>
                          <AddSkillMenuItem
                            title={t`Import skill`}
                            description={t`Select .zip or .skill files`}
                            onClick={() => vm.importSkill()}
                          />
                          <AddSkillMenuItem
                            title={t`AI creation`}
                            description={t`Will be created using Skill Creator`}
                            onClick={openSkillCreatorTask}
                          />
                        </div>
                      </PopoverContent>
                    </Popover>
                    {isPopover && onOpenFullscreen && (
                      <Tooltip content={t`Open in settings`} placement='top'>
                        <IconButton
                          icon={<ExpandLargeWindowIcon className='w-[14px] h-[14px]' />}
                          size='sm'
                          className='h-6 w-6 bg-black-clear-6-v2 hover:bg-black-clear-10-v2 active:bg-black-clear-15-v2'
                          onPress={onOpenFullscreen}
                        />
                      </Tooltip>
                    )}
                  </div>
                </div>
                <div className='flex flex-col gap-[8px]'>
                  <div className='flex items-start gap-[16px]'>
                    <button
                      type='button'
                      className={cn(
                        'text-[12px] leading-[18px] font-semibold',
                        activeId === 'installed'
                          ? 'text-black-clear-65-v2'
                          : 'text-black-clear-45-v2',
                      )}
                      onClick={() => scrollTo('installed')}
                      data-testid='skill-section-base-button-installed'
                    >
                      <Trans>Installed</Trans>
                    </button>
                    <button
                      type='button'
                      className={cn(
                        'text-[12px] leading-[18px] font-semibold',
                        activeId === 'recommended'
                          ? 'text-black-clear-65-v2'
                          : 'text-black-clear-45-v2',
                      )}
                      onClick={() => scrollTo('recommended')}
                      data-testid='skill-section-base-button-recommended'
                    >
                      <Trans>Recommended</Trans>
                    </button>
                  </div>
                  <div className='border-b border-black-clear-10-v2' />
                </div>
              </div>
            ) : (
              <div className={cn('flex shrink-0 flex-col gap-6', contentClassName)}>
                <div className='skill-catalog-toolbar flex min-w-0 flex-col items-stretch gap-3'>
                  <CatalogTabs
                    tabs={catalogTabs}
                    active={activeCatalogTab}
                    onChange={tab => {
                      setActiveCatalogTab(tab);
                      setSelectedCategory('');
                    }}
                    labels={{
                      recommended: <Trans>Recommended</Trans>,
                      installed: <Trans>Installed</Trans>,
                    }}
                    className={cn(
                      'skill-catalog-tabs self-start',
                      settingsCatalogTabsClassName,
                    )}
                  />

                  <div className='skill-toolbar-actions flex w-full min-w-0 items-center gap-2'>
                    <Input
                      placeholder={t`Search skills`}
                      data-testid='skill-section-search'
                      value={vm.searchQuery}
                      onValueChange={handleSearchChange}
                      startContent={<SearchIcon className='w-4 h-4 text-black-clear-45-v2' />}
                      className='skill-toolbar-search min-w-0 flex-1'
                      classNames={settingsSearchInputClassNames}
                    />

                    <Popover placement='bottom-end'>
                        <PopoverTrigger>
                          <Button
                            variant='brand'
                            size='md'
                            className={cn(
                              'skill-add-button shrink-0 !font-normal [&_*]:!font-normal',
                              viewportStore.isMobile && 'px-2',
                            )}
                            endContent={<PlusAddIcon size={14} />}
                          >
                            {viewportStore.isMobile ? <Trans>Add</Trans> : <Trans>Add skill</Trans>}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className='popover-dropdown'>
                          <div className='flex flex-col gap-[2px]'>
                            <AddSkillMenuItem
                              title={t`Import skill`}
                              description={t`Select .zip or .skill files`}
                              onClick={() => vm.importSkill()}
                            />
                            <AddSkillMenuItem
                              title={t`AI creation`}
                              description={t`Will be created using Skill Creator`}
                              onClick={openSkillCreatorTask}
                            />
                          </div>
                        </PopoverContent>
                      </Popover>
                  </div>
                </div>

                {activeCatalogTab === 'recommended' && fullCatalogCategories.length > 0 ? (
                  <div
                    data-testid='skill-category-navigation'
                    className='flex w-full min-w-0 items-center gap-2'
                  >
                    <button
                      type='button'
                      ref={element => {
                        if (element) categoryTabRefs.current.set('', element);
                        else categoryTabRefs.current.delete('');
                      }}
                      aria-pressed={effectiveSelectedCategory === ''}
                      className={cn(
                        'shrink-0 px-3 py-1 text-[12px] leading-[18px] text-black-clear-85-v2',
                        effectiveSelectedCategory === ''
                          ? 'rounded-[6px] bg-black-clear-4-v2 font-semibold'
                          : 'rounded-[30px] font-normal',
                      )}
                      onClick={() => handleCategorySelect('')}
                    >
                      <Trans>All</Trans>
                    </button>
                    <span
                      data-testid='skill-category-divider'
                      aria-hidden='true'
                      className='h-4 w-px shrink-0 bg-border-clear-10-6-v2'
                    />
                    <HorizontalFadeScroll
                      data-testid='skill-category-scroll'
                      className='flex min-w-0 flex-1 items-center gap-2'
                    >
                      {fullCatalogCategories.map(category => (
                        <button
                          key={category}
                          type='button'
                          ref={element => {
                            if (element) categoryTabRefs.current.set(category, element);
                            else categoryTabRefs.current.delete(category);
                          }}
                          aria-pressed={effectiveSelectedCategory === category}
                          className={cn(
                            'shrink-0 px-3 py-1 text-[12px] leading-[18px] text-black-clear-85-v2',
                            effectiveSelectedCategory === category
                              ? 'rounded-[6px] bg-black-clear-4-v2 font-semibold'
                              : 'rounded-[30px] font-normal',
                          )}
                          onClick={() => handleCategorySelect(category)}
                        >
                          {categoryLabel(category)}
                        </button>
                      ))}
                    </HorizontalFadeScroll>
                  </div>
                ) : null}
                {groupInstalledSkillsByProject && activeCatalogTab === 'installed' ? (
                  <HorizontalFadeScroll
                    data-testid='installed-skill-group-navigation'
                    className='flex w-full min-w-0 items-center gap-2'
                  >
                    <button
                      type='button'
                      aria-pressed={effectiveSelectedInstalledGroupKey === 'personal'}
                      data-testid='installed-skill-group-tab-personal'
                      className={cn(
                        'shrink-0 px-3 py-1 text-[12px] leading-[18px] text-black-clear-85-v2',
                        effectiveSelectedInstalledGroupKey === 'personal'
                          ? 'rounded-[6px] bg-black-clear-4-v2 font-semibold'
                          : 'rounded-[30px] font-normal',
                      )}
                      onClick={() => projectCatalog.setSelectedInstalledGroupKey('personal')}
                    >
                      <Trans>Personal</Trans>
                    </button>
                    {projectSkillGroups.map(group => (
                      <button
                        key={group.projectKey}
                        type='button'
                        aria-pressed={effectiveSelectedInstalledGroupKey === group.projectKey}
                        data-testid={`installed-skill-group-tab-${group.projectKey}`}
                        className={cn(
                          'shrink-0 px-3 py-1 text-[12px] leading-[18px] text-black-clear-85-v2',
                          effectiveSelectedInstalledGroupKey === group.projectKey
                            ? 'rounded-[6px] bg-black-clear-4-v2 font-semibold'
                            : 'rounded-[30px] font-normal',
                        )}
                        onClick={() =>
                          projectCatalog.setSelectedInstalledGroupKey(group.projectKey)
                        }
                      >
                        {group.projectName}
                      </button>
                    ))}
                  </HorizontalFadeScroll>
                ) : null}
              </div>
            )}

            {showCenteredInstalledEmptyState ? (
              <SkillEmptyState
                className='min-h-0 flex-1'
                title={
                  vm.searchQuery.trim() ? (
                    <Trans>No skills match your filters</Trans>
                  ) : (
                    <Trans>No skills installed</Trans>
                  )
                }
                description={
                  vm.searchQuery.trim() ? (
                    <Trans>Try adjusting your search or scope filters</Trans>
                  ) : (
                    t`Select .zip or .skill files`
                  )
                }
              />
            ) : (
              <OverlayScroll
                ref={scrollContainerRef}
                className={cn('flex-1', isPopover && '-mx-[12px] px-[12px]')}
              >
                <div className={cn(!isPopover && 'pt-3 pb-3', !isPopover && contentClassName)}>
                  {/* Installed 区域 */}
                  <div
                    ref={installedRef}
                    className={cn(
                      'skill-grid-container skill-grid',
                      !isPopover && activeCatalogTab !== 'installed' && 'hidden',
                    )}
                  >
                  {isPopover ? (
                    <h4 className='col-span-full mb-1 text-[12px] font-normal leading-[18px] text-black-clear-45-v2'>
                      <Trans>Installed</Trans>
                    </h4>
                  ) : null}
                  {(groupInstalledSkillsByProject
                    ? effectiveSelectedInstalledGroupKey === 'personal'
                      ? visiblePersonalInstalledSkills
                      : []
                    : visiblePersonalInstalledSkills
                  ).map(skill => (
                    <SkillCard
                      key={`personal:${skill.id}`}
                      skillId={skill.id}
                      skillName={skill.name}
                      addToChatIcon={addToChatIcon}
                      name={skill.displayName}
                      description={getSkillDescription(skill, i18n)}
                      iconDark={skill.iconDark}
                      iconLight={skill.iconLight}
                      highlights={'highlights' in skill ? skill.highlights : undefined}
                      isBuiltin={skill.isBuiltin}
                      onView={() => vm.openDetail(skill, false)}
                      onAddToChat={() =>
                        handleAddToChat({
                          id: skill.id,
                          name: skill.name,
                          displayName: skill.displayName,
                          description: skill.description,
                          path: 'path' in skill ? skill.path : '',
                          level: skill.level,
                          isBuiltin: skill.isBuiltin,
                          isUndeletable: skill.isUndeletable,
                          iconDark: skill.iconDark,
                          iconLight: skill.iconLight,
                          source: skill.source,
                        })
                      }
                      clickable={isPopover}
                    />
                  ))}
                  {groupInstalledSkillsByProject && selectedProjectSkillGroup
                    ? selectedProjectSkillGroup.skills.map(skill => (
                        <SkillCard
                          key={`${selectedProjectSkillGroup.projectKey}:${skill.id}`}
                          skillId={`${selectedProjectSkillGroup.projectKey}:${skill.id}`}
                          skillName={skill.name}
                          addToChatIcon={addToChatIcon}
                          name={skill.displayName}
                          description={getSkillDescription(skill, i18n)}
                          iconDark={skill.iconDark}
                          iconLight={skill.iconLight}
                          isBuiltin={skill.isBuiltin}
                          onView={() =>
                            void projectCatalog.openDetail(selectedProjectSkillGroup, skill)
                          }
                          onAddToChat={() =>
                            projectCatalog.addToChat(selectedProjectSkillGroup, skill)
                          }
                        />
                      ))
                    : null}
                  {groupInstalledSkillsByProject && projectSkillGroupsLoading ? (
                    <div className='col-span-full flex h-10 items-center justify-center'>
                      <LoadingLottie theme={theme} className='size-4' />
                    </div>
                  ) : null}
                  {!groupInstalledSkillsByProject &&
                  vm.searchQuery.trim() &&
                  visibleInstalledSearchResults.length === 0 ? (
                    <SkillEmptyState
                      title={<Trans>No skills match your filters</Trans>}
                      description={<Trans>Try adjusting your search or scope filters</Trans>}
                    />
                  ) : null}
                  {!groupInstalledSkillsByProject &&
                  !vm.searchQuery.trim() &&
                  visibleInstalledSkills.length === 0 ? (
                    <SkillEmptyState
                      title={<Trans>No skills installed</Trans>}
                      description={
                        t`Select .zip or .skill files`
                      }
                    />
                  ) : null}
                </div>

                {/* Recommended 区域 */}
                {(enterpriseCatalog.configured || visibleStoreSearchResults.length > 0 || vm.searchQuery.trim() || !isPopover) && (
                  <div
                    ref={recommendedRef}
                    className={cn(
                      'skill-grid-container',
                      !isPopover && !showCategoryOverview && 'skill-grid',
                      isPopover && 'mt-3',
                      !isPopover && activeCatalogTab !== 'recommended' && 'hidden',
                    )}
                  >
                    {isPopover ? (
                      <h4 className='mb-1 text-[12px] font-normal leading-[18px] text-black-clear-45-v2'>
                        <Trans>Recommended</Trans>
                      </h4>
                    ) : null}
                    {enterpriseCatalog.configured ? (
                      <EnterpriseSkillCatalog
                        catalog={enterpriseCatalog}
                        searchQuery={vm.searchQuery}
                        category={effectiveSelectedCategory || undefined}
                        onInstalled={() => vm.refresh()}
                      />
                    ) : visibleStoreSearchResults.length > 0 ? (
                      showCategoryOverview ? (
                        <SkillCategoryOverview
                          groups={groupedStoreSkills}
                          getCategoryLabel={categoryLabel}
                          renderSkill={renderStoreSkillCard}
                          onViewMore={category => handleCategorySelect(category, true)}
                        />
                      ) : (
                        groupedStoreSkills
                          .filter(
                            ({ category }) =>
                              isPopover ||
                              !effectiveSelectedCategory ||
                              category === effectiveSelectedCategory,
                          )
                          .map(({ category, items }) => (
                            <div key={category} className={cn(isPopover ? 'mb-2' : 'contents')}>
                              {isPopover ? (
                                <h5 className='skill-group-label mt-2 mb-1 text-[11px] tracking-wide text-black-clear-35-v2'>
                                  {categoryLabel(category)}
                                </h5>
                              ) : null}
                              <div className={cn(isPopover ? 'skill-grid' : 'contents')}>
                                {items.map(renderStoreSkillCard)}
                              </div>
                            </div>
                          ))
                      )
                    ) : (
                      <SkillEmptyState
                        title={<Trans>No skills match your filters</Trans>}
                        description={<Trans>Try adjusting your search or scope filters</Trans>}
                      />
                    )}
                  </div>
                )}
              </div>
              </OverlayScroll>
            )}
          </div>

          <ConfirmDialog
            isOpen={Boolean(vm.deleteTarget)}
            onClose={() => vm.closeDeleteDialog()}
            title={t`Delete this item? This can't be undone.`}
            description={t`This action cannot be undone. Once deleted, the skill will be permanently removed.`}
            confirmLabel={t`Delete`}
            cancelLabel={t`Cancel`}
            onConfirm={async () => {
              const deleteTarget = vm.deleteTarget;
              const success = await vm.confirmDeleteSkill();
              if (success && deleteTarget) {
                logSkillAction('delete', deleteTarget);
              }
            }}
          />

          <ConfirmDialog
            isOpen={projectCatalog.switchTarget !== null}
            onClose={() => projectCatalog.setSwitchTarget(null)}
            title={
              projectCatalog.switchTarget
                ? t`Switch to "${projectCatalog.switchTarget.group.projectName}"?`
                : t`Switch project`
            }
            description={
              projectCatalog.switchTarget
                ? t`This skill belongs to the "${projectCatalog.switchTarget.group.projectName}" project. After switching, a new task will open in that project and "${projectCatalog.switchTarget.skill.displayName || projectCatalog.switchTarget.skill.name}" will be added to the message.`
                : ''
            }
            confirmLabel={t`Switch and use skill`}
            cancelLabel={t`Cancel`}
            confirmVariant='primary'
            onConfirm={() => {
              if (projectCatalog.switchTarget) {
                projectCatalog.openNewTask(
                  projectCatalog.switchTarget.group,
                  projectCatalog.switchTarget.skill,
                );
              }
            }}
          />

          <SkillDetailModal
            isOpen={vm.detailOpen}
            onClose={() => vm.closeDetail()}
            skill={vm.detailSkill}
            loading={vm.detailLoading}
            onInstall={async () => {
              if (vm.detailSkill) {
                const success = await vm.installFromStore(vm.detailSkill.id);
                if (success) {
                  logSkillAction('install', success);
                  vm.closeDetail();
                }
              }
            }}
            onInstallAndApply={async () => {
              if (vm.detailSkill) {
                await handleInstallAndApply(vm.detailSkill.id);
                vm.closeDetail();
              }
            }}
            onDelete={() => {
              if (vm.detailSkill) {
                const deleteTarget = vm.detailSkill;
                vm.promptDeleteSkill({
                  id: vm.detailSkill.id,
                  name: vm.detailSkill.name,
                  level: vm.detailSkill.level,
                  isUndeletable: vm.detailSkill.isUndeletable,
                  isBuiltin: vm.detailSkill.isBuiltin,
                  isFromStore: vm.detailSkill.isFromStore,
                  source: vm.detailSkill.source,
                });
                if (deleteTarget.isFromStore) {
                  logSkillAction('delete', deleteTarget);
                }
                vm.closeDetail();
              }
            }}
            onOpen={vm.detailSkill?.path ? () => {
              if (!vm.detailSkill?.path) return;
              logSkillAction('edit', vm.detailSkill);
              ipcService.file.openPath(vm.detailSkill.path);
            } : undefined}
            onTry={() => {
              if (vm.detailSkill) {
                const skill = vm.detailSkill;
                vm.closeDetail();
                handleAddToChat(skill);
              }
            }}
            installing={vm.installingSkillId === vm.detailSkill?.id}
          />

          <SkillDetailModal
            isOpen={projectCatalog.detailSkill !== null}
            onClose={() => projectCatalog.setDetailSkill(null)}
            skill={projectCatalog.detailSkill}
            loading={projectCatalog.detailLoading}
            actionPolicy={{
              hideInstalledActions: true,
              showReadOnlyDeleteAction: true,
            }}
            onDelete={() => {
              toastController.warn({
                title: t`Unable to delete`,
                description: t`Delete this skill from the project files.`,
              });
            }}
            onTry={() => {
              if (projectCatalog.detailSkill && selectedProjectSkillGroup) {
                projectCatalog.addToChat(selectedProjectSkillGroup, projectCatalog.detailSkill);
                projectCatalog.setDetailSkill(null);
              }
            }}
          />
        </>
      );
    },
  ),
);
