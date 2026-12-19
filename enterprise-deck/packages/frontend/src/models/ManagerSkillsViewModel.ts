import { t } from '@lingui/core/macro';
import type { SkillData, SkillDetail, StoreSkillData } from '@verdent/main/types';
import { makeAutoObservable, runInAction } from 'mobx';

import { toastController } from '@/components/Toast';
import { ipcService } from '@/services/IPCService';
import { translateDuplicateSkillImportError } from '@/utils/skillImportError';

export class ManagerSkillsViewModel {
  skills: SkillData[] = [];
  storeSkills: StoreSkillData[] = [];
  allStoreSkills: StoreSkillData[] = [];
  search = '';
  storeSearch = '';
  activeCategory = 'All';
  loading = true;
  storeLoading = false;
  importing = false;
  dialogOpen = false;
  importMenuOpen = false;
  detailOpen = false;
  detailLoading = false;
  detailSkill: SkillDetail | null = null;
  deleteTarget: SkillData | null = null;
  installingSkillId: string | null = null;
  installedStoreSkillIds = new Set<string>();
  deletingSkillId: string | null = null;

  constructor(readonly managerSessionId: string) {
    makeAutoObservable(this, {}, { autoBind: true });
  }

  get filteredSkills() {
    const query = this.search.trim().toLowerCase();
    if (!query) return this.skills;
    return this.skills.filter(skill =>
      [skill.displayName, skill.name, skill.description].some(value =>
        (value || '').toLowerCase().includes(query),
      ),
    );
  }

  get categories() {
    const categories = new Set<string>();
    for (const skill of this.storeSkills) {
      if (skill.category) categories.add(skill.category);
    }
    return ['All', ...Array.from(categories)];
  }

  get visibleStoreSkills() {
    if (this.activeCategory === 'All') return this.storeSkills;
    return this.storeSkills.filter(skill => skill.category === this.activeCategory);
  }

  get recommendedStoreSkills() {
    return this.allStoreSkills.filter(skill => !this.isInstalled(skill)).slice(0, 3);
  }

  private skillKeys(skill: Pick<SkillData | StoreSkillData, 'id' | 'name'> & { sourcePath?: string }) {
    return [
      skill.id,
      skill.name,
      skill.sourcePath?.split('/').filter(Boolean).at(-1),
    ].filter(Boolean);
  }

  private markStoreSkillInstalled(storeSkillId: string) {
    this.installedStoreSkillIds.add(storeSkillId);
  }

  private syncInstalledStoreSkills() {
    const installedStoreSkillIds = new Set<string>();
    for (const storeSkill of this.allStoreSkills) {
      if (this.matchesInstalledSkill(storeSkill)) installedStoreSkillIds.add(storeSkill.id);
    }
    this.installedStoreSkillIds = installedStoreSkillIds;
  }

  private matchesInstalledSkill(storeSkill: StoreSkillData) {
    const storeKeys = new Set(this.skillKeys(storeSkill));
    return this.skills.some(skill => this.skillKeys(skill).some(key => storeKeys.has(key)));
  }

  isInstalled(storeSkill: StoreSkillData) {
    return this.installedStoreSkillIds.has(storeSkill.id) || this.matchesInstalledSkill(storeSkill);
  }

  setSearch(value: string) {
    this.search = value;
  }

  setStoreSearch(value: string) {
    this.storeSearch = value;
    void this.loadStoreSkills();
  }

  setActiveCategory(value: string) {
    this.activeCategory = value;
  }

  openDialog() {
    this.dialogOpen = true;
    void this.loadStoreSkills();
  }

  closeDialog() {
    this.dialogOpen = false;
    this.importMenuOpen = false;
  }

  openImportMenu() {
    this.importMenuOpen = true;
  }

  closeImportMenu() {
    this.importMenuOpen = false;
  }

  async runImportMenuAction(action: () => void | Promise<void>) {
    this.importMenuOpen = false;
    await action();
  }

  toggleImportMenu() {
    this.importMenuOpen = !this.importMenuOpen;
  }

  async openDetail(
    preview: Pick<SkillData | StoreSkillData, 'id' | 'name' | 'displayName' | 'description' | 'iconDark' | 'iconLight'>,
    isStore: boolean,
  ) {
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
      source: isStore ? 'verdent' : 'project',
      isFromStore: isStore,
      level: 'manager',
    };

    try {
      const detail = await ipcService.skills.getManagerDetail(
        preview.id,
        isStore,
        this.managerSessionId,
      );
      runInAction(() => {
        this.detailSkill = detail;
      });
    } catch (error) {
      toastController.error({ title: t`Failed to load skill detail` });
      console.error('[ManagerSkillsViewModel] openDetail failed', error);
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

  promptDeleteSkill(skill: SkillData) {
    if (skill.isUndeletable) return;
    if (skill.isFromStore) {
      void this.deleteSkill(skill.id);
      return;
    }
    this.deleteTarget = skill;
  }

  closeDeleteDialog() {
    this.deleteTarget = null;
  }

  async confirmDeleteSkill() {
    const target = this.deleteTarget;
    if (!target) return;
    await this.deleteSkill(target.id);
    runInAction(() => {
      this.deleteTarget = null;
      if (this.detailSkill?.id === target.id) this.closeDetail();
    });
  }

  async loadSkills() {
    this.loading = true;
    try {
      const skills = await ipcService.skills.getManagerSkills(this.managerSessionId);
      runInAction(() => {
        this.skills = skills;
        this.syncInstalledStoreSkills();
      });
    } catch (error) {
      toastController.error({ title: t`Failed to load skills` });
      console.error('[ManagerSkillsViewModel] loadSkills failed', error);
    } finally {
      runInAction(() => {
        this.loading = false;
      });
    }
  }

  async loadStoreSkills() {
    this.storeLoading = true;
    try {
      const query = this.storeSearch.trim();
      const [allSkills, visibleSkills] = await Promise.all([
        this.allStoreSkills.length > 0
          ? Promise.resolve(this.allStoreSkills)
          : ipcService.skills.getManagerStoreSkills(this.managerSessionId),
        query
          ? ipcService.skills.searchManagerStoreSkills(query, this.managerSessionId)
          : ipcService.skills.getManagerStoreSkills(this.managerSessionId),
      ]);
      runInAction(() => {
        this.allStoreSkills = allSkills;
        this.storeSkills = visibleSkills;
        this.syncInstalledStoreSkills();
        if (!this.categories.includes(this.activeCategory)) this.activeCategory = 'All';
      });
    } catch (error) {
      toastController.error({ title: t`Failed to load new skills` });
      console.error('[ManagerSkillsViewModel] loadStoreSkills failed', error);
    } finally {
      runInAction(() => {
        this.storeLoading = false;
      });
    }
  }

  async installFromStore(skillId: string) {
    if (this.installingSkillId) return;
    this.installingSkillId = skillId;
    try {
      const result = await ipcService.skills.installFromStoreForManager(skillId, this.managerSessionId);
      if (!result.success) {
        toastController.error({ title: t`Failed to install skill`, description: result.error });
        return;
      }
      await this.loadSkills();
      runInAction(() => {
        this.markStoreSkillInstalled(skillId);
      });
      toastController.success({ title: t`Skill installed` });
    } catch (error) {
      toastController.error({ title: t`Failed to install skill` });
      console.error('[ManagerSkillsViewModel] installFromStore failed', error);
    } finally {
      runInAction(() => {
        this.installingSkillId = null;
      });
    }
  }

  async importSkill() {
    if (this.importing) return;
    this.importMenuOpen = false;

    const result = await ipcService.file.openMultipleFilesDialog({
      title: t`Select skill files`,
      filters: [{ name: 'Skill Files', extensions: ['zip', 'skill'] }],
    });

    if (!result.success || !result.data || result.data.length === 0) return;

    this.importing = true;
    try {
      const importResult = await ipcService.skills.importForManager(
        result.data,
        this.managerSessionId,
      );
      if (importResult.success > 0) {
        await this.loadSkills();
        runInAction(() => {
          this.dialogOpen = false;
        });
        toastController.success({ title: t`Skills imported` });
        return;
      }
      const firstError = importResult.failed[0]?.error;
      toastController.error({
        title: t`Failed to import skills`,
        description: translateDuplicateSkillImportError(firstError || '') ?? firstError,
      });
    } catch (error) {
      toastController.error({ title: t`Failed to import skills` });
      console.error('[ManagerSkillsViewModel] importSkill failed', error);
    } finally {
      runInAction(() => {
        this.importing = false;
      });
    }
  }

  async deleteSkill(skillId: string) {
    if (this.deletingSkillId) return;
    this.deletingSkillId = skillId;
    try {
      await ipcService.skills.deleteForManager(skillId, this.managerSessionId);
      await Promise.all([this.loadSkills(), this.loadStoreSkills()]);
      runInAction(() => {
        if (this.detailSkill?.id === skillId) this.closeDetail();
      });
      toastController.success({ title: t`Skill removed` });
    } catch (error) {
      toastController.error({ title: t`Failed to remove skill` });
      console.error('[ManagerSkillsViewModel] deleteSkill failed', error);
    } finally {
      runInAction(() => {
        this.deletingSkillId = null;
      });
    }
  }
}
