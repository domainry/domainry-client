import type {
  BatchImportResult,
  SkillData,
  SkillDetail,
  SkillImportResult,
  SkillSearchResult,
  StoreSkillSearchResult,
} from '@verdent/main/types';
import { ipcService } from '../../services/IPCService';

export interface SkillSectionDataSource {
  getSkills: () => Promise<SkillData[]>;
  searchSkills: (query: string) => Promise<SkillSearchResult[]>;
  searchStoreSkills: (query: string) => Promise<StoreSkillSearchResult[]>;
  importSkills: (paths: string[]) => Promise<BatchImportResult>;
  importSkillsFromWeb?: () => Promise<BatchImportResult | null>;
  installFromStore: (skillId: string) => Promise<SkillImportResult>;
  deleteSkill: (skillId: string) => Promise<void>;
  getSkillDetail: (skillId: string, isStore: boolean) => Promise<SkillDetail>;
}

export function createDefaultSkillSectionDataSource(ctx: {
  workspacePath?: string;
  isRemote?: boolean;
  projectId?: number;
}): SkillSectionDataSource {
  return {
    getSkills: () => ipcService.skills.getSkills(ctx),
    searchSkills: query => ipcService.skills.search(query, ctx),
    searchStoreSkills: query => ipcService.skills.searchStoreSkills(query, ctx),
    importSkills: paths => ipcService.skills.import(paths),
    installFromStore: skillId => ipcService.skills.installFromStore(skillId),
    deleteSkill: skillId => ipcService.skills.delete(skillId, ctx),
    getSkillDetail: (skillId, isStore) => ipcService.skills.getDetail(skillId, isStore, ctx),
  };
}
