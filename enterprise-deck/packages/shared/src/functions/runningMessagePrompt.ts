import type { ConversationMessageMetadata } from '../types/index.js';

export type RunningMessageMode = 'queue' | 'steer';

type RunningPromptLike = {
  mode?: string;
  initiatedByManager?: boolean;
  notification?: unknown;
  reply_to?: unknown;
  planRules?: readonly unknown[];
};

export function isOrdinaryRunningPromptMessage(
  prompt: RunningPromptLike,
  options: {
    actionType?: string;
    isManagerInitiated?: boolean;
    allowVerifiedRunningSteer?: boolean;
    isGatewayTurn?: boolean;
    metadata?: ConversationMessageMetadata | null;
  } = {},
): boolean {
  if (options.actionType !== undefined && options.actionType !== 'text') {
    return false;
  }
  if (
    options.allowVerifiedRunningSteer !== true
    && (options.isManagerInitiated === true || prompt.initiatedByManager === true)
  ) {
    return false;
  }
  if (options.isGatewayTurn === true) {
    return false;
  }
  if (
    options.metadata?.gateway ||
    options.metadata?.parentMsgId ||
    options.metadata?.parentAssistantMsgId
  ) {
    return false;
  }
  if (prompt.notification) {
    return false;
  }
  if (prompt.reply_to) {
    return false;
  }
  if (prompt.planRules?.length) {
    return false;
  }
  return prompt.mode === undefined || prompt.mode === 'normal';
}
