import {
  type AgentWorkingTreeData,
  type AgentWorkingTreeViewMessage,
  isInteractiveToolName,
} from '@verdent/shared';

const MODE_CHANGE_TOOL_NAMES: ReadonlySet<string> = new Set([
  'activate_plan_mode',
  'exit_plan_mode',
]);

function isModeChangeToolName(name: string): boolean {
  return MODE_CHANGE_TOOL_NAMES.has(name);
}

function shouldRenderInFeedbackTree(message: AgentWorkingTreeData['messages'][number]): boolean {
  if (message.type !== 'toolCall') return false;
  if (!isInteractiveToolName(message.toolName)) return false;
  if (isModeChangeToolName(message.toolName)) return false;
  return true;
}

export interface ProcessTreeAnalysis {
  processTree: AgentWorkingTreeData;
  feedbackTree: AgentWorkingTreeData;
  finalTree: AgentWorkingTreeData;
  finalMessageId: string | null;
  processStartTimestamp: number | null;
  endTimestamp: number | null;
}

function getTimestamp(timestamp?: string): number | null {
  if (!timestamp) return null;
  const value = new Date(timestamp).getTime();
  return Number.isNaN(value) ? null : value;
}

function getMessageStartTimestamp(
  message: AgentWorkingTreeData['messages'][number],
): number | null {
  if (message.type === 'view' || message.type === 'toolCall') {
    return getTimestamp(message.startAt);
  }
  if (message.type === 'workingInfo') {
    return message.startTimestamp ?? null;
  }
  return message.timestamp ?? null;
}

export function analyzeAgentProcessTree(
  tree: AgentWorkingTreeData,
  allowLegacyFinalInference = false,
): ProcessTreeAnalysis {
  let finalMessage: AgentWorkingTreeViewMessage | undefined;
  for (let index = tree.messages.length - 1; index >= 0; index--) {
    const message = tree.messages[index];
    if (
      message.type === 'view' &&
      message.textType === 'text' &&
      message.phase === 'final' &&
      message.parentToolUseId == null
    ) {
      finalMessage = message;
      break;
    }
  }
  if (!finalMessage && allowLegacyFinalInference) {
    for (let index = tree.messages.length - 1; index >= 0; index--) {
      const message = tree.messages[index];
      if (
        message.type === 'view' &&
        message.textType === 'text' &&
        message.parentToolUseId == null &&
        message.text.trim().length > 0
      ) {
        finalMessage = message;
        break;
      }
    }
  }
  const finalMessageId = finalMessage?.id ?? null;
  const finalIndex = finalMessage
    ? tree.messages.findIndex(message => message.id === finalMessage.id)
    : -1;
  const processMessages = finalIndex >= 0 ? tree.messages.slice(0, finalIndex) : tree.messages;
  const trailingMessages = finalIndex >= 0 ? tree.messages.slice(finalIndex + 1) : [];
  const messagesWithoutFinal = [...processMessages, ...trailingMessages];
  // Feedback tools such as plans and clarifications are user-facing cards, so
  // keep them outside the process timeline. Supabase tools use the interactive
  // path only for permission gating; after the user responds, return them to
  // their original timeline position so execution order stays visually coherent.
  const feedbackMessages = messagesWithoutFinal.filter(shouldRenderInFeedbackTree);
  const feedbackMessageIds = new Set(feedbackMessages.map(message => message.id));
  const filteredProcessMessages = messagesWithoutFinal.filter(
    message => !feedbackMessageIds.has(message.id),
  );
  const processStartTimestamp = filteredProcessMessages.reduce<number | null>(
    (earliestTimestamp, message) => {
      const timestamp = getMessageStartTimestamp(message);
      if (timestamp == null) return earliestTimestamp;
      return earliestTimestamp == null || timestamp < earliestTimestamp
        ? timestamp
        : earliestTimestamp;
    },
    null,
  );

  return {
    processTree: {
      ...tree,
      messages: filteredProcessMessages,
    },
    feedbackTree: {
      ...tree,
      messages: feedbackMessages,
    },
    finalTree: {
      ...tree,
      messages: finalMessage ? [finalMessage] : [],
    },
    finalMessageId,
    processStartTimestamp,
    endTimestamp: getTimestamp(finalMessage?.endAt ?? finalMessage?.startAt),
  };
}
