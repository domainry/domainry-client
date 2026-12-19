import { SubagentData } from '@verdent/main/types';

import { appController } from '@/models/AppController';
import { telemetryService } from '@/services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';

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

export interface AgentListItem {
  name: string;
  is_enabled: number;
  system_self: number;
}

export interface AgentInfo {
  name: string;
  is_enabled: number;
  system_self: number;
}

const buildAgentListItem = (agent: SubagentData): AgentListItem => ({
  name: agent.name,
  is_enabled: agent.disabled ? 0 : 1,
  system_self: agent.isInner ? 1 : 0,
});

export const logSubagentDisplay = (subagents: SubagentData[]) => {
  try {
    const agentList: AgentListItem[] = subagents.map(buildAgentListItem);

    telemetryService.log(LogEntry.subagent, {
      from: 'home',
      page: 'subagent',
      type: 'display',
      ext: {
        session_id: getSessionId(),
        conversation_id: getConversationId(),
        workspace: getWorkspace(),
        agent_list: agentList,
      },
    });
  } catch (error) {
    console.warn('Subagent display telemetry error:', error);
  }
};

export const logSubagentCreate = () => {
  try {
    telemetryService.log(LogEntry.subagentCreate, {
      from: 'home',
      page: 'subagent',
      type: 'click',
      target: 'create_new_subagent',
      ext: {
        session_id: getSessionId(),
        conversation_id: getConversationId(),
        workspace: getWorkspace(),
      },
    });
  } catch (error) {
    console.warn('Subagent create telemetry error:', error);
  }
};

export type SubagentActionTarget = 'copy' | 'edit' | 'delete' | 'switch';

export const logSubagentAction = (target: SubagentActionTarget, agent: SubagentData) => {
  try {
    const agentInfo: AgentInfo = {
      name: agent.name,
      is_enabled: agent.disabled ? 0 : 1,
      system_self: agent.isInner ? 1 : 0,
    };

    telemetryService.log(LogEntry.subagentAction, {
      from: 'home',
      page: 'subagent',
      type: 'click',
      target,
      ext: {
        session_id: getSessionId(),
        conversation_id: getConversationId(),
        workspace: getWorkspace(),
        agent_info: agentInfo,
      },
    });
  } catch (error) {
    console.warn('Subagent action telemetry error:', error);
  }
};
