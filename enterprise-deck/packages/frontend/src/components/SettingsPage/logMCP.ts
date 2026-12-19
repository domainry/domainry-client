import { MCPServer } from '@verdent/main/types';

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

export interface MCPListItem {
  name: string;
  is_enabled: number;
  system_self: number;
}

export interface MCPInfo {
  name: string;
  is_enabled: number;
  system_self: number;
}

const buildMCPListItem = (name: string, config: MCPServer): MCPListItem => ({
  name,
  is_enabled: config.enabled !== false ? 1 : 0,
  system_self: 0,
});

export const logMCPDisplay = (mcpServers: Record<string, MCPServer>) => {
  try {
    const mcpList: MCPListItem[] = Object.entries(mcpServers).map(([name, config]) =>
      buildMCPListItem(name, config),
    );

    telemetryService.log(LogEntry.mcp, {
      from: 'home',
      page: 'mcp',
      type: 'display',
      ext: {
        session_id: getSessionId(),
        conversation_id: getConversationId(),
        workspace: getWorkspace(),
        mcp_list: mcpList,
      },
    });
  } catch (error) {
    console.warn('MCP display telemetry error:', error);
  }
};

export const logMCPAddNew = () => {
  try {
    telemetryService.log(LogEntry.mcpAddNew, {
      from: 'home',
      page: 'mcp',
      type: 'click',
      target: 'add_new_mcp',
      ext: {
        session_id: getSessionId(),
        conversation_id: getConversationId(),
        workspace: getWorkspace(),
      },
    });
  } catch (error) {
    console.warn('MCP add new telemetry error:', error);
  }
};

export type MCPActionTarget = 'refresh' | 'edit' | 'delete' | 'switch' | 'auth' | 'logout';

export const logMCPAction = (target: MCPActionTarget, name: string, config: MCPServer) => {
  try {
    const mcpInfo: MCPInfo = {
      name,
      is_enabled: config.enabled !== false ? 1 : 0,
      system_self: 0,
    };

    telemetryService.log(LogEntry.mcpAction, {
      from: 'home',
      page: 'mcp',
      type: 'click',
      target,
      ext: {
        session_id: getSessionId(),
        conversation_id: getConversationId(),
        workspace: getWorkspace(),
        mcp_info: mcpInfo,
      },
    });
  } catch (error) {
    console.warn('MCP action telemetry error:', error);
  }
};
