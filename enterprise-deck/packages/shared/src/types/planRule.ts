export interface BuiltinPlanRule {
  id: string;
  name: string;
  description: string;
  prompt: string;
  isBuiltin: true;
}

export interface PlanRuleStoreData {
  id: string;
  name: string;
  description: string;
  prompt: string;
  disabled: boolean;
  isBuiltin?: false;
}

export interface PlanRuleMarkdownData {
  name: string;
  description: string;
  prompt: string;
  filePath?: string;
}

export type PlanRuleData = {
  id: string;
  name: string;
  description: string;
  prompt: string;
  disabled: boolean;
  isBuiltin: boolean;
  filePath?: string;
};

export interface UsedPlanRule {
  id: string;
  type: 'builtin' | 'custom';
  name: string;
}

export interface PlanRulesJsonData {
  planRules: PlanRuleStoreData[];
}

export interface PlanRuleUpsertData {
  name: string;
  description: string;
  prompt: string;
}

export interface PlanRuleSearchResult {
  id: string;
  name: string;
  description: string;
  isBuiltin: boolean;
}
