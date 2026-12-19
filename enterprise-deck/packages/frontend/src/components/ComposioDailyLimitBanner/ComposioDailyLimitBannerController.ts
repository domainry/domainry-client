import type { AgentWorkingTreeData, ChatTurnData } from '@verdent/shared';
import { makeAutoObservable, observable } from 'mobx';

const COMPOSIO_TOOL_PREFIX = 'composio_';
const COMPOSIO_DAILY_LIMIT_ERR_CODE = 101;

export type ComposioDailyLimitTurn = Pick<ChatTurnData, 'agentWorkingTree'>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasDailyLimitError(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (
    value.err_code === COMPOSIO_DAILY_LIMIT_ERR_CODE ||
    value.err_code === String(COMPOSIO_DAILY_LIMIT_ERR_CODE)
  ) {
    return true;
  }
  return hasDailyLimitError(value.error);
}

function isDailyLimitToolResult(toolResult: string | undefined): boolean {
  if (!toolResult) return false;
  try {
    const parsed = JSON.parse(toolResult) as unknown;
    return isRecord(parsed) && parsed.ok === false && hasDailyLimitError(parsed.error);
  } catch {
    return false;
  }
}

function findInWorkingTree(tree: AgentWorkingTreeData): string | null {
  for (let index = tree.messages.length - 1; index >= 0; index -= 1) {
    const message = tree.messages[index];
    if (message.type !== 'toolCall') continue;

    if (
      message.toolStatus === 'error' &&
      message.toolName.startsWith(COMPOSIO_TOOL_PREFIX) &&
      isDailyLimitToolResult(message.toolResult)
    ) {
      return message.id;
    }

    if (message.childTree) {
      const childMatch = findInWorkingTree(message.childTree);
      if (childMatch) return childMatch;
    }
  }
  return null;
}

export function findComposioDailyLimitToolCallId(
  turn: ComposioDailyLimitTurn | undefined,
): string | null {
  return turn ? findInWorkingTree(turn.agentWorkingTree) : null;
}

export class ComposioDailyLimitBannerController {
  private readonly dismissedOccurrenceBySession = observable.map<string, string>();

  constructor() {
    makeAutoObservable<this, 'dismissedOccurrenceBySession'>(this, {
      dismissedOccurrenceBySession: false,
    });
  }

  getVisibleOccurrenceId(
    sessionId: string,
    turn: ComposioDailyLimitTurn | undefined,
    isFreeTrialUser: boolean,
  ): string | null {
    if (!isFreeTrialUser) return null;
    const toolCallId = findComposioDailyLimitToolCallId(turn);
    if (!toolCallId) return null;

    const occurrenceId = `${sessionId}:${toolCallId}`;
    return this.dismissedOccurrenceBySession.get(sessionId) === occurrenceId
      ? null
      : occurrenceId;
  }

  dismiss(sessionId: string, occurrenceId: string): void {
    this.dismissedOccurrenceBySession.set(sessionId, occurrenceId);
  }
}

export const composioDailyLimitBannerController = new ComposioDailyLimitBannerController();
