import type { AgentWorkingTreeData } from '@verdent/shared';

/**
 * Knowledge operations are presented through their business-result card. Model
 * narration emitted before another Knowledge tool is execution chatter, not a
 * separate assistant answer, and must not appear as a disconnected message.
 */
export function shouldHideKnowledgeProgressMessage(
  messages: AgentWorkingTreeData['messages'],
  index: number,
): boolean {
  const message = messages[index];
  if (
    message?.type !== 'view' ||
    message.textType !== 'text' ||
    message.phase === 'final'
  ) {
    return false;
  }

  return messages.slice(index + 1).some(
    candidate => candidate.type === 'toolCall' && candidate.toolName.startsWith('knowledge_'),
  );
}
