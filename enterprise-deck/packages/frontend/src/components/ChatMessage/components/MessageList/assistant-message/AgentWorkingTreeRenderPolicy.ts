import {
  type AgentWorkingTreeData,
  type ChatTurnData,
  isInteractiveToolName,
} from '@verdent/shared';
import { isAssistantViewTextEmpty } from './normalizeAssistantViewText';

const MIN_MESSAGES_FOR_DEFERRED_TRACE = 24;

export type AgentWorkingTreeRenderPolicy =
  | { mode: 'full' }
  | {
      mode: 'deferred-trace';
      visibleMessageIds: ReadonlySet<string>;
    };

export const FULL_WORKING_TREE_RENDER_POLICY: AgentWorkingTreeRenderPolicy = { mode: 'full' };

export function hasActiveWorkingTreeSignal(tree: AgentWorkingTreeData): boolean {
  return tree.messages.some(message => {
    if (message.type === 'toolCall') {
      return (
        message.toolStatus === 'streaming' ||
        message.toolStatus === 'calling' ||
        message.userPendingStatus === 'pending'
      );
    }
    if (message.type === 'view') {
      return message.status === 'streaming';
    }
    return false;
  });
}

export function shouldUseDeferredTraceRenderPolicy({
  managerMode,
  isLastTurn,
  turn,
}: {
  managerMode: boolean;
  isLastTurn: boolean;
  turn: ChatTurnData;
}): boolean {
  if (managerMode || isLastTurn) return false;
  if (turn.turnResult?.statusCode === 'pending') return false;
  if (turn.wip && hasActiveWorkingTreeSignal(turn.agentWorkingTree)) return false;
  return true;
}

export function createDeferredTraceRenderPolicy(
  tree: AgentWorkingTreeData,
): AgentWorkingTreeRenderPolicy {
  if (tree.messages.length < MIN_MESSAGES_FOR_DEFERRED_TRACE) {
    return FULL_WORKING_TREE_RENDER_POLICY;
  }

  const visibleMessageIds = new Set<string>();
  let finalTextMessageId: string | null = null;

  for (const message of tree.messages) {
    if (
      message.type === 'view' &&
      message.textType === 'text' &&
      !isAssistantViewTextEmpty(message.text)
    ) {
      finalTextMessageId = message.id;
    }
  }

  if (finalTextMessageId) {
    visibleMessageIds.add(finalTextMessageId);
  }

  for (const message of tree.messages) {
    if (message.type === 'toolCall') {
      const isInteractive = isInteractiveToolName(message.toolName);
      const isPending = message.toolStatus === 'streaming' || message.toolStatus === 'calling';
      const needsUserAction = message.userPendingStatus === 'pending';
      const isError = message.toolStatus === 'error';
      if (isInteractive || isPending || needsUserAction || isError) {
        visibleMessageIds.add(message.id);
      }
    } else if (message.type === 'view') {
      if (message.status === 'streaming') {
        visibleMessageIds.add(message.id);
      }
    }
  }

  if (visibleMessageIds.size === 0) {
    return FULL_WORKING_TREE_RENDER_POLICY;
  }

  const hasDeferredMessages = tree.messages.some(message => !visibleMessageIds.has(message.id));
  if (!hasDeferredMessages) {
    return FULL_WORKING_TREE_RENDER_POLICY;
  }

  return {
    mode: 'deferred-trace',
    visibleMessageIds,
  };
}
