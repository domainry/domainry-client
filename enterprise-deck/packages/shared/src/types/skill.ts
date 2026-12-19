// Skill domain types. Lives in shared so both @verdent/core and @verdent/main
// can reference these without crossing the package boundary at the value level.

export type SkillSource = 'agents' | 'verdent' | 'project' | 'projectAgents' | 'plugin';
export type SkillLevel = 'global' | 'manager' | 'project';

export interface SkillData {
  id: string;
  name: string;
  displayName: string;
  description: string;
  version?: string;
  path: string;
  source: SkillSource;
  isBuiltin?: boolean;
  isUndeletable?: boolean;
  iconDark?: string;
  iconLight?: string;
  isFromStore?: boolean;
  level?: SkillLevel;
  category?: string;
}

export interface SkillSearchResult {
  id: string;
  name: string;
  displayName: string;
  description: string;
  version?: string;
  score: number;
  highlights: [number, number][];
  source: SkillSource;
  isBuiltin?: boolean;
  isUndeletable?: boolean;
  iconDark?: string;
  iconLight?: string;
  isFromStore?: boolean;
  level?: SkillLevel;
  category?: string;
}

export interface SkillImportResult {
  success: boolean;
  error?: string;
  skill?: SkillData;
}

export interface BatchImportResult {
  total: number;
  success: number;
  failed: { path: string; error: string }[];
}

export interface ExternalSkillSource {
  id: string;
  type: 'cursor' | 'claude' | 'codex';
  path: string;
  skillCount: number;
  skillPaths: string[];
}

export interface StoreSkillData {
  id: string;
  name: string;
  displayName: string;
  description: string;
  sourcePath: string;
  iconDark?: string;
  iconLight?: string;
  defaultPrompt?: string;
  category?: string;
}

export interface StoreSkillSearchResult {
  id: string;
  name: string;
  displayName: string;
  description: string;
  sourcePath: string;
  score: number;
  highlights: [number, number][];
  iconDark?: string;
  iconLight?: string;
  defaultPrompt?: string;
  category?: string;
}

export interface SkillDetailMetadata {
  version?: string;
  author?: string;
  license?: string;
}

export interface SkillDetail {
  id: string;
  name: string;
  displayName: string;
  description: string;
  path: string;
  source: SkillSource;
  isBuiltin?: boolean;
  isUndeletable?: boolean;
  isInstalled: boolean;
  iconDark?: string;
  iconLight?: string;
  markdown: string;
  metadata?: SkillDetailMetadata;
  isFromStore?: boolean;
  level?: SkillLevel;
  category?: string;
}

export interface SkillProjectScope {
  projectId?: number;
  projectPath?: string;
}
