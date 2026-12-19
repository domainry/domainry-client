import type { UserMessageBody } from '@verdent/shared';
import { messageSerializer } from '@verdent/shared/functions';
import { useCallback, useEffect } from 'react';

import type { TelemetryPage } from '@/components/ChatMessage/context/ChatMessageContext';
import type { ProjectModel } from '@/models/ProjectModel';
import type { SessionModel } from '@/models/SessionModel';
import type { WorkspaceModel } from '@/models/WorkspaceModel';
import { LogEntry } from '@/services/LogEntry';
import { telemetryService } from '@/services/TelemetryService';
import { stripGatewayPrefix } from '@/utils/parseGatewayHeader';

const QUEUE_STEER_INPUT_MAX_CHARS = 4096;

type QueueSteerTelemetryFrom = 'verdent' | 'manager';

interface QueueSteerTelemetryParams {
  session: SessionModel;
  project: ProjectModel;
  workspace?: WorkspaceModel;
  page: TelemetryPage;
  queueCount: number;
}

interface QueueSteerClickTelemetryParams extends QueueSteerTelemetryParams {
  inputMessage?: UserMessageBody;
}

interface QueueSteerTelemetryHookParams {
  session?: SessionModel;
  project: ProjectModel;
  workspace?: WorkspaceModel;
  page: TelemetryPage;
  canSteer: (messageId: string) => boolean;
}

function truncateInput(input: string): string {
  if (input.length <= QUEUE_STEER_INPUT_MAX_CHARS) return input;
  return `${input.slice(0, QUEUE_STEER_INPUT_MAX_CHARS)}... [truncated ${
    input.length - QUEUE_STEER_INPUT_MAX_CHARS
  } chars]`;
}

function resolveFrom(session: SessionModel): QueueSteerTelemetryFrom {
  return session.getCurrentTelemetryContext().from === 'manager' ? 'manager' : 'verdent';
}

function buildQueueSteerExt({
  session,
  project,
  workspace,
  queueCount,
  inputMessage,
}: QueueSteerClickTelemetryParams) {
  const input = inputMessage
    ? truncateInput(messageSerializer.userMessageToText(inputMessage))
    : undefined;
  return {
    session_id: session.id,
    conversation_id: session.lastTurn?.agentSessionId ?? session.agentSessionId ?? '',
    workspace: workspace?.path ?? project.path ?? '',
    project_id: project.id,
    project_path: project.path,
    workspace_id: workspace?.id,
    queue_count: queueCount,
    ...(input !== undefined ? { input } : {}),
  };
}

export function logQueueSteerDisplay(params: QueueSteerTelemetryParams): void {
  try {
    telemetryService.log(LogEntry.chatbox, {
      from: resolveFrom(params.session),
      page: params.page,
      type: 'display',
      ext: buildQueueSteerExt(params),
    });
  } catch (error) {
    console.warn('[Telemetry] Queue steer display log failed:', error);
  }
}

export function logQueueSteerClick(params: QueueSteerClickTelemetryParams): void {
  try {
    telemetryService.log(LogEntry.chatbox, {
      from: resolveFrom(params.session),
      page: params.page,
      type: 'click',
      target: 'steer',
      ext: buildQueueSteerExt(params),
    });
  } catch (error) {
    console.warn('[Telemetry] Queue steer click log failed:', error);
  }
}

export function useQueueSteerTelemetry({
  session,
  project,
  workspace,
  page,
  canSteer,
}: QueueSteerTelemetryHookParams): (messageId: string) => void {
  const queueCount = session?.messageQueue.messages.length ?? 0;
  const steerableQueueKey = session
    ? session.messageQueue.messages
        .filter(item => canSteer(item.id))
        .map(item => item.id)
        .join('|')
    : '';

  useEffect(() => {
    if (!session || !steerableQueueKey) return;
    logQueueSteerDisplay({
      session,
      project,
      workspace,
      page,
      queueCount,
    });
  }, [page, project, queueCount, session, steerableQueueKey, workspace]);

  return useCallback(
    (messageId: string) => {
      if (!session) return;
      const queuedMessage = session.messageQueue.messages.find(item => item.id === messageId);
      logQueueSteerClick({
        session,
        project,
        workspace,
        page,
        queueCount: session.messageQueue.messages.length,
        inputMessage: queuedMessage ? stripGatewayPrefix(queuedMessage.message) : undefined,
      });
    },
    [page, project, session, workspace],
  );
}
