import { appController } from '@/models/AppController';
import { telemetryService } from '@/services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';

interface PlanRuleInfo {
  name: string;
  isBuiltin?: boolean;
}

const getSessionId = (): string => {
  return appController.activeProject?.activeSessionId || '';
};

const getConversationId = (): string => {
  return appController.activeProject?.activeSession?.lastTurn?.agentSessionId || '';
};

const getWorkspace = (): string => {
  return (
    appController.activeProject?.activeSession?.workingDir ||
    appController.activeProject?.path ||
    ''
  );
};

export interface PlanRuleItem {
  rules_name: string;
  is_system: number;
}

export interface RuleListForDisplay {
  user_rules: { is_created: number };
  project_rules: { is_created: number };
  plan_rules: PlanRuleItem[];
}

export interface RuleListForAction {
  user_rules: { is_created: number };
  project_rules: { is_created: number };
  plan_rules: { rules_name: string; is_system: number };
}

export const logRulesDisplay = (params: {
  userRulesCreated: boolean;
  projectRulesCreated: boolean;
  planRules: PlanRuleInfo[];
}) => {
  try {
    const ruleList: RuleListForDisplay = {
      user_rules: { is_created: params.userRulesCreated ? 1 : 0 },
      project_rules: { is_created: params.projectRulesCreated ? 1 : 0 },
      plan_rules: params.planRules.map(rule => ({
        rules_name: rule.name,
        is_system: rule.isBuiltin ? 1 : 0,
      })),
    };

    telemetryService.log(LogEntry.rules, {
      from: 'home',
      page: 'rules',
      type: 'display',
      ext: {
        session_id: getSessionId(),
        conversation_id: getConversationId(),
        workspace: getWorkspace(),
        rule_list: ruleList,
      },
    });
  } catch (error) {
    console.warn('Rules display telemetry error:', error);
  }
};

export type RulesActionTarget =
  | 'user_add'
  | 'user_update'
  | 'user_delete'
  | 'project_add'
  | 'project_update'
  | 'project_delete'
  | 'plan_add'
  | 'plan_update'
  | 'plan_delete'
  | 'plan_copy';

export const logRulesAction = (params: {
  page: 'rules' | 'chat';
  target: RulesActionTarget;
  userRulesCreated: boolean;
  projectRulesCreated: boolean;
  planRule?: { name: string; isBuiltin?: boolean };
}) => {
  try {
    const ruleList: RuleListForAction = {
      user_rules: { is_created: params.userRulesCreated ? 1 : 0 },
      project_rules: { is_created: params.projectRulesCreated ? 1 : 0 },
      plan_rules: {
        rules_name: params.planRule?.name || '',
        is_system: params.planRule?.isBuiltin ? 1 : 0,
      },
    };

    telemetryService.log(LogEntry.rulesAction, {
      from: 'home',
      page: params.page,
      type: 'click',
      target: params.target,
      ext: {
        session_id: getSessionId(),
        conversation_id: getConversationId(),
        workspace: getWorkspace(),
        rule_list: ruleList,
      },
    });
  } catch (error) {
    console.warn('Rules action telemetry error:', error);
  }
};
