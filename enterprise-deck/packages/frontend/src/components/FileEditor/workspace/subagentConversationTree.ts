import type { AgentWorkingTreeData } from '@verdent/shared';

interface CreateSubagentConversationTreeOptions {
  parentToolReqId: string;
  subagentIndex?: number;
  filterBySubagentIndex?: boolean;
}

function stripSubagentResultLabel(result: string): string {
  return result.replace(/^\s*\[[^\]\n]+\]\s*/, '').trim();
}

export function createSubagentResultFallbackTree({
  toolReqId,
  toolResult,
  subagentIndex = 0,
}: {
  toolReqId: string;
  toolResult?: string;
  subagentIndex?: number;
}): AgentWorkingTreeData | undefined {
  if (!toolResult?.trim()) return undefined;

  const results = toolResult
    .split(/\n\s*---\s*\n/)
    .map(stripSubagentResultLabel)
    .filter(Boolean);
  const result =
    results[subagentIndex] ??
    (subagentIndex === 0 ? stripSubagentResultLabel(toolResult) : undefined);
  if (!result) return undefined;

  const messageId = `${toolReqId}:${subagentIndex}:final-fallback`;
  return {
    id: `${toolReqId}:${subagentIndex}:result`,
    todos: [],
    messages: [
      {
        id: messageId,
        type: 'view',
        parentToolUseId: null,
        subagentIndex,
        textType: 'text',
        phase: 'final',
        status: 'finished',
        text: result,
      },
    ],
  };
}

export function ensureSubagentFinalResult(
  tree: AgentWorkingTreeData | undefined,
  fallbackTree: AgentWorkingTreeData | undefined,
): AgentWorkingTreeData | undefined {
  if (!tree) return fallbackTree;
  if (!fallbackTree) return tree;

  const hasFinalOutput = tree.messages.some(
    message =>
      message.type === 'view' &&
      message.textType === 'text' &&
      message.phase === 'final' &&
      message.status === 'finished',
  );
  if (hasFinalOutput) return tree;

  return {
    ...tree,
    messages: [...tree.messages, ...fallbackTree.messages],
  };
}

export function createSubagentConversationTree(
  tree: AgentWorkingTreeData,
  {
    parentToolReqId,
    subagentIndex,
    filterBySubagentIndex = false,
  }: CreateSubagentConversationTreeOptions,
): AgentWorkingTreeData {
  const selectedMessages =
    filterBySubagentIndex && subagentIndex !== undefined
      ? tree.messages.filter(
          message =>
            (message.type === 'view' || message.type === 'toolCall') &&
            'subagentIndex' in message &&
            message.subagentIndex === subagentIndex,
        )
      : tree.messages;

  return {
    ...tree,
    messages: selectedMessages.map(message => {
      if (
        (message.type === 'view' || message.type === 'toolCall') &&
        message.parentToolUseId === parentToolReqId
      ) {
        return {
          ...message,
          parentToolUseId: null,
        };
      }
      return message;
    }),
  };
}
