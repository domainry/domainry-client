import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { importSelectedSkills } from '@verdent/app-shared-ui/skill-import';
import { SearchIcon, SidebarSkillsIcon } from '@verdent/design/icons';
import { cn, Tooltip } from '@verdent/design/v2';
import type { SkillData } from '@verdent/main/types';
import type { BatchImportResult } from '@verdent/shared';
import { levelToScope } from '@verdent/shared/functions';
import fuzzysort from 'fuzzysort';
import { Loader2 } from 'lucide-react';
import { makeAutoObservable, observable, runInAction } from 'mobx';
import { observer } from 'mobx-react-lite';
import { OverlayScrollbarsComponent } from 'overlayscrollbars-react';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { BuiltinSkillBadge } from '@/components/Skill/BuiltinSkillBadge';
import { SkillsQuickActions } from '@/components/Skill/SkillsQuickActions';
import { toastController } from '@/components/Toast';
import { appController } from '../../../models/AppController';
import { insertSkillMentionToChatbox } from '../../../services/addToChat';

import { ipcService } from '../../../services/IPCService';
import { translateDuplicateSkillImportError } from '../../../utils/skillImportError';
import { isProjectSkill } from '../../SettingsPage/projectSkillGroups';
import type { ChatboxController } from '../ChatboxController';

export function filterSkillsByQuery(skills: SkillData[], query: string): SkillData[] {
  const normalizedQuery = query.trim();
  if (!normalizedQuery) return skills;

  return fuzzysort
    .go(normalizedQuery, skills, {
      keys: ['displayName', 'name', 'description'],
      threshold: -10000,
    })
    .map(result => result.obj);
}

/**
 * Lightweight view model for the skills quick-pick popover.
 *
 * Manager mode loads manager-scoped skills only. Project mode loads task
 * skills (project + global) shared with the skill settings panel.
 */
class SkillsPopoverViewModel {
  managerSkills: SkillData[] = [];
  taskSkills: SkillData[] = [];
  searchQuery = '';
  loading = true;
  importing = false;

  constructor(private readonly controller: ChatboxController) {
    makeAutoObservable(this, {
      managerSkills: observable.ref,
      taskSkills: observable.ref,
    });
  }

  get managerMode(): boolean {
    return this.controller.managerMode;
  }

  get skills(): SkillData[] {
    return this.managerMode ? this.managerSkills : this.taskSkills;
  }

  get filteredSkills(): SkillData[] {
    return filterSkillsByQuery(this.skills, this.searchQuery);
  }

  setSearchQuery(query: string): void {
    this.searchQuery = query;
  }

  private get context() {
    return {
      workspacePath: this.controller.workingDir || this.controller.projectPath || undefined,
      projectId: this.controller.projectId,
      cliAgent: this.controller.chatboxData.agentModel,
    };
  }

  private get managerSessionId(): string | undefined {
    return this.managerMode ? this.controller.managerSessionId : undefined;
  }

  private importSelectedPaths(paths: string[]) {
    const managerSessionId = this.managerSessionId;
    if (managerSessionId) {
      return ipcService.skills.importForManager(paths, managerSessionId);
    }

    return ipcService.skills.import(paths);
  }

  async load(): Promise<void> {
    runInAction(() => {
      this.loading = true;
    });

    try {
      if (this.managerMode) {
        const managerSessionId = this.managerSessionId;
        const result = managerSessionId
          ? await ipcService.skills.getManagerSkills(managerSessionId)
          : [];
        runInAction(() => {
          this.managerSkills = result;
          this.taskSkills = [];
        });
      } else {
        const result = await this.controller.projectTransport.skills.getSkills(this.context);
        runInAction(() => {
          this.taskSkills = result;
          this.managerSkills = [];
        });
      }
    } catch (error) {
      console.error('[SkillsPopover] load failed', error);
    } finally {
      runInAction(() => {
        this.loading = false;
      });
    }
  }

  private async runImport(
    importer: () => Promise<BatchImportResult | null>,
  ): Promise<SkillData[]> {
    if (this.importing) return [];

    const previousSkillIds = new Set(this.skills.map(skill => skill.id));

    try {
      runInAction(() => {
        this.importing = true;
      });
      const result = await importer();
      if (!result) return [];
      if (result.success > 0) {
        await this.load();
        const importedSkills = this.skills.filter(
          skill => !previousSkillIds.has(skill.id),
        );
        toastController.success({ title: t`Skills imported successfully` });
        return importedSkills;
      } else {
        toastController.error({
          title: t`Failed to import skills`,
          description:
            translateDuplicateSkillImportError(result.failed[0]?.error || '') ??
            result.failed[0]?.error,
        });
      }
    } catch (error) {
      toastController.error({ title: t`Failed to import skills`, error });
    } finally {
      runInAction(() => {
        this.importing = false;
      });
    }
    return [];
  }

  async importSkill(): Promise<SkillData[]> {
    return this.runImport(() =>
      importSelectedSkills(paths => this.importSelectedPaths(paths)),
    );
  }

  async getSkillCreator(): Promise<SkillData | undefined> {
    const scopedSkill = this.skills.find(
      item => item.id === 'skill-creator' || item.name === 'skill-creator',
    );
    if (scopedSkill || !this.managerMode) return scopedSkill;

    const globalSkills = await ipcService.skills.getSkills();
    return globalSkills.find(
      item => item.id === 'skill-creator' || item.name === 'skill-creator',
    );
  }
}

function SkillGlyph() {
  return (
    <SidebarSkillsIcon
      size={14}
      aria-hidden
      className='shrink-0 text-black-clear-65-v2'
    />
  );
}

function SkillRow({
  skill,
  onSelect,
  showDescriptionPreview,
}: {
  skill: SkillData;
  onSelect: (skill: SkillData) => void;
  showDescriptionPreview: boolean;
}) {
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const description = skill.description?.trim();
  const row = (
    <button
      type='button'
      data-testid={`skills-popover-skill-${skill.id}`}
      onClick={() => onSelect(skill)}
      onMouseEnter={() => setIsPreviewOpen(true)}
      onMouseLeave={() => setIsPreviewOpen(false)}
      onFocus={() => setIsPreviewOpen(true)}
      onBlur={() => setIsPreviewOpen(false)}
      className='flex h-[30px] w-full items-center gap-[4px] rounded-[8px] px-[6px] outline-none hover:bg-black-clear-4-v2'
    >
      <SkillGlyph />
      <span className='flex min-w-0 items-center gap-1'>
        <span className='min-w-0 truncate text-left text-[12px] leading-[18px] text-black-clear-85-v2'>
          {skill.displayName || skill.name}
        </span>
        {skill.isBuiltin && <BuiltinSkillBadge />}
      </span>
    </button>
  );

  if (!showDescriptionPreview || !description) return row;

  return (
    <Tooltip
      content={
        <div data-testid={`skills-popover-description-${skill.id}`}>
          {description}
        </div>
      }
      isOpen={isPreviewOpen}
      placement='right'
      triggerClassName='flex w-full'
      classNames={{ base: '!z-[100003]' }}
      style={{ zIndex: 100003 }}
    >
      {row}
    </Tooltip>
  );
}

function SkillsSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className='relative mb-[4px] shrink-0 pb-[4px]'>
      <label className='flex h-[32px] items-center gap-[8px] px-[6px]'>
        <SearchIcon size={16} aria-hidden className='shrink-0 text-black-clear-45-v2' />
        <input
          type='search'
          autoFocus
          spellCheck={false}
          aria-label={t`Search skills`}
          data-testid='skills-popover-search'
          placeholder={t`Search skills`}
          value={value}
          onChange={event => onChange(event.target.value)}
          className='bare-input min-w-0 flex-1 text-[12px] leading-[18px] text-black-clear-85-v2 placeholder:text-black-clear-45-v2'
        />
      </label>
      <span
        aria-hidden
        data-testid='skills-search-divider'
        className='absolute -right-[6px] bottom-0 -left-[6px] border-t-[0.5px] border-black-clear-6-v2'
      />
    </div>
  );
}

function SkillSectionList({
  skills,
  onSelect,
  showDescriptionPreview,
  title,
  showDivider = false,
  sectionId,
}: {
  skills: SkillData[];
  onSelect: (skill: SkillData) => void;
  showDescriptionPreview: boolean;
  title?: ReactNode;
  showDivider?: boolean;
  sectionId?: 'personal' | 'project';
}) {
  if (skills.length === 0) {
    return (
      <div className='flex h-[28px] items-center px-[6px] text-[12px] leading-[18px] text-black-clear-25-v2'>
        <Trans>No skills available</Trans>
      </div>
    );
  }
  return (
    <div data-testid='skills-section-list'>
      {showDivider && (
        <div
          aria-hidden
          data-testid={`skills-section-${sectionId}-divider`}
          className='my-1 w-full border-t-[0.5px] border-black-clear-6-v2'
        />
      )}
      {title && (
        <div
          data-testid={`skills-section-${sectionId}-title`}
          className='flex h-[24px] items-center px-[6px]'
        >
          <span className='text-[11px] leading-[16px] text-black-clear-35-v2'>{title}</span>
        </div>
      )}
      <div className='flex flex-col gap-[2px]'>
        {skills.map(skill => (
          <SkillRow
            key={skill.id}
            skill={skill}
            onSelect={onSelect}
            showDescriptionPreview={showDescriptionPreview}
          />
        ))}
      </div>
    </div>
  );
}

export interface SkillsPopoverProps {
  controller: ChatboxController;
  onClose: () => void;
}

export const SkillsPopover = observer(({ controller, onClose }: SkillsPopoverProps) => {
  const vm = useMemo(() => new SkillsPopoverViewModel(controller), [controller]);
  const personalSkills = vm.filteredSkills.filter(skill => !isProjectSkill(skill));
  const projectSkills = vm.filteredSkills.filter(isProjectSkill);

  useEffect(() => {
    void vm.load();
  }, [vm]);

  const applySkill = (skill: SkillData) => {
    insertSkillMentionToChatbox(controller, {
      skillId: skill.id,
      name: skill.name,
      displayName: skill.displayName,
      description: skill.description,
      scope: levelToScope(skill.level),
    });
  };

  const handleSelect = (skill: SkillData) => {
    applySkill(skill);
    onClose();
  };

  const handleImportedSkills = (skills: SkillData[]) => {
    if (skills.length === 0) return;
    for (const skill of skills) applySkill(skill);
    onClose();
  };

  const handleCreateSkill = async () => {
    const skill = await vm.getSkillCreator();
    if (!skill) {
      toastController.warn({ title: t`Skill Creator not found` });
      return;
    }
    handleSelect(skill);
  };

  const handleManageSkills = () => {
    if (vm.managerMode) {
      const managerSessionId = controller.managerSessionId;
      if (managerSessionId) {
        appController.managerSession.requestConfigure(managerSessionId, 'skills', 'installed');
      }
    } else {
      appController.openSettings({ target: 'skill', skillsTab: 'installed' });
    }
    onClose();
  };

  const handleBrowseMarketplace = () => {
    if (vm.managerMode) {
      const managerSessionId = controller.managerSessionId;
      if (managerSessionId) {
        appController.managerSession.requestConfigure(managerSessionId, 'skills', 'recommended');
      }
    } else {
      appController.openSettings({ target: 'skill', skillsTab: 'recommended' });
    }
    onClose();
  };

  return (
    <div className='flex max-h-[320px] w-full flex-col'>
      <SkillsSearch value={vm.searchQuery} onChange={query => vm.setSearchQuery(query)} />
      <OverlayScrollbarsComponent
        defer
        options={{ scrollbars: { autoHide: 'leave', autoHideDelay: 200 } }}
        className={cn('min-h-0 max-h-[218px] w-full flex-1 overflow-hidden [contain:paint]')}
      >
        {vm.loading || vm.importing ? (
          <div
            className='flex h-[64px] items-center justify-center gap-[6px] text-[12px] text-black-clear-45-v2'
            aria-live='polite'
          >
            <Loader2 className='size-4 animate-spin' />
            {vm.importing ? <Trans>Importing…</Trans> : null}
          </div>
        ) : vm.filteredSkills.length > 0 ? (
          vm.managerMode ? (
            <SkillSectionList
              skills={vm.filteredSkills}
              onSelect={handleSelect}
              showDescriptionPreview
            />
          ) : (
            <div className='flex flex-col'>
              {personalSkills.length > 0 && (
                <SkillSectionList
                  sectionId='personal'
                  title={<Trans>User</Trans>}
                  skills={personalSkills}
                  onSelect={handleSelect}
                  showDescriptionPreview
                />
              )}
              {projectSkills.length > 0 && (
                <SkillSectionList
                  sectionId='project'
                  title={controller.projectName || <Trans>Project</Trans>}
                  showDivider={personalSkills.length > 0}
                  skills={projectSkills}
                  onSelect={handleSelect}
                  showDescriptionPreview
                />
              )}
            </div>
          )
        ) : (
          <div className='flex h-[64px] items-center justify-center px-[6px] text-[12px] leading-[18px] text-black-clear-45-v2'>
            {vm.searchQuery.trim() ? <Trans>No results found</Trans> : <Trans>No skills installed</Trans>}
          </div>
        )}
      </OverlayScrollbarsComponent>
      <SkillsQuickActions
        busy={vm.importing || vm.loading}
        onImport={() => void vm.importSkill().then(handleImportedSkills)}
        onCreate={() => void handleCreateSkill()}
        onMarketplace={handleBrowseMarketplace}
        onManage={vm.managerMode || controller.projectId !== undefined ? handleManageSkills : undefined}
      />
    </div>
  );
});
