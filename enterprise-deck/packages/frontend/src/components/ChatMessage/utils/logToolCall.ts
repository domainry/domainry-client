import type { ToolUseName } from '@verdent/shared';

import {
  buildChatTelemetryExt,
  getChatTelemetryContext,
  resolveProjectForSession,
} from '@/components/Chatbox/logChatbox';
import type { SessionModel } from '@/models/SessionModel';
import { ipcService } from '@/services/IPCService';
import { telemetryService } from '../../../services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';

type ToolCallTarget = 'subagent' | 'tool' | 'mcp' | 'skill';

export const getToolCallTarget = (toolName: string): ToolCallTarget => {
  if (toolName === 'spawn_subagent') return 'subagent';
  if (toolName.startsWith('mcp_')) return 'mcp';
  if (toolName === 'skill') return 'skill';
  return 'tool';
};

/** Whether the tool originates from a plugin integration (Skill / Subagent). */
async function resolveIsIntegration(
  session: SessionModel,
  toolName: string,
  toolInput?: Record<string, unknown>,
): Promise<boolean> {
  try {
    const target = getToolCallTarget(toolName);
    const transport = resolveProjectForSession(session)?.project?.transport ?? ipcService;

    if (target === 'subagent' && typeof toolInput?.subagent_type === 'string') {
      const allSubagents = await transport.subagents.getSubagents();
      const match = allSubagents.find(s => s.name === toolInput.subagent_type);
      return match?.isPlugin === true;
    }

    if (target === 'skill' && typeof toolInput?.skill === 'string') {
      const allSkills = await transport.skills.getSkills();
      const key = toolInput.skill;
      const match = allSkills.find(s => s.name === key || s.id === key);
      return match?.source === 'plugin';
    }

    return false;
  } catch {
    return false;
  }
}

export interface LogToolCallDisplayParams {
  session: SessionModel;
  toolName: ToolUseName;
  /** For subagent: subagent_type; for skill: skill name */
  detailName?: string;
  toolInput?: Record<string, unknown>;
}

export const logToolCallDisplay = async ({
  session,
  toolName,
  detailName,
  toolInput,
}: LogToolCallDisplayParams) => {
  try {
    const target = getToolCallTarget(toolName);
    const resolvedToolName =
      (target === 'subagent' || target === 'skill') && detailName ? detailName : toolName;
    const resolved = resolveProjectForSession(session);
    const ext = await buildChatTelemetryExt({
      session,
      workspace: resolved?.workspace,
      project: resolved?.project,
    });
    const context = getChatTelemetryContext(session);
    const isIntegration = await resolveIsIntegration(session, toolName, toolInput);
    telemetryService.log(LogEntry.toolCall, {
      from: context.from,
      page: context.page,
      type: 'display',
      target,
      ext: {
        ...ext,
        tool_name: resolvedToolName,
        is_integration: isIntegration,
      },
    });
  } catch (error) {
    console.warn('[Telemetry] Tool call display log failed:', error);
  }
};

export interface LogToolCallDurationParams {
  session: SessionModel;
  toolName: string;
  /** For subagent: subagent_type; for skill: skill name */
  detailName?: string;
  startTime: number;
  endTime: number;
  isError: boolean;
  toolInput?: Record<string, unknown>;
}

export const logToolCallDuration = async ({
  session,
  toolName,
  detailName,
  startTime,
  endTime,
  isError,
  toolInput,
}: LogToolCallDurationParams) => {
  try {
    const target = getToolCallTarget(toolName);
    const resolvedToolName =
      (target === 'subagent' || target === 'skill') && detailName ? detailName : toolName;
    const durationMicroseconds = Math.max(0, (endTime - startTime) * 1000);
    const resolved = resolveProjectForSession(session);
    const ext = await buildChatTelemetryExt({
      session,
      workspace: resolved?.workspace,
      project: resolved?.project,
    });
    const context = getChatTelemetryContext(session);
    const isIntegration = await resolveIsIntegration(session, toolName, toolInput);
    telemetryService.log(LogEntry.toolCall, {
      from: context.from,
      page: context.page,
      type: 'duration',
      target,
      duration: durationMicroseconds,
      ext: {
        ...ext,
        tool_name: resolvedToolName,
        tool_status: isError ? 'error' : 'success',
        usage: session.lastUsage,
        is_integration: isIntegration,
      },
    } as unknown as Parameters<typeof telemetryService.log>[1]);
  } catch (error) {
    console.warn('[Telemetry] Tool call duration log failed:', error);
  }
};
