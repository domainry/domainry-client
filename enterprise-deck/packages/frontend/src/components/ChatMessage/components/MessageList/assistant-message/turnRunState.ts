import type { SessionStatus } from '@verdent/main/types';
import type { StatusMessageCode } from '@verdent/shared';

export type TurnProcessStatus = 'running' | 'success' | 'pending' | 'error' | 'stopped';

interface TurnStreamingStateInput {
  turnWip: boolean;
  turnResultStatus?: StatusMessageCode;
  sessionStatus: SessionStatus;
  sessionStopping: boolean;
}

interface TurnRunStateInput extends TurnStreamingStateInput {
  isActiveTurn: boolean;
  hasNewerPendingTurn: boolean;
}

export function isTurnActivelyStreaming({
  turnWip,
  turnResultStatus,
  sessionStatus,
  sessionStopping,
}: TurnStreamingStateInput): boolean {
  return (
    turnWip &&
    turnResultStatus == null &&
    sessionStatus === 'running' &&
    !sessionStopping
  );
}

export function resolveTurnProcessStatus(input: TurnRunStateInput): TurnProcessStatus {
  switch (input.turnResultStatus) {
    case 'success':
      return 'success';
    case 'pending':
      return 'pending';
    case 'stop':
    case 'interrupt':
      return 'stopped';
    default:
      if (input.turnResultStatus != null) {
        return 'error';
      }
  }

  if (isTurnActivelyStreaming(input)) {
    return 'running';
  }
  if (input.sessionStopping) {
    return 'stopped';
  }
  switch (input.sessionStatus) {
    case 'pending':
      return 'pending';
    case 'completed':
      return 'success';
    case 'error':
      return 'error';
    case 'running':
      return isTurnActivelyStreaming(input) ||
        (input.isActiveTurn && !input.hasNewerPendingTurn)
        ? 'running'
        : 'error';
  }
}

export function hasRenderableThinkingContent(content: string): boolean {
  return content.trim().length > 0;
}
