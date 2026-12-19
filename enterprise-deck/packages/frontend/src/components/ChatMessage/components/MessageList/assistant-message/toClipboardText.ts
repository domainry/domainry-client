import type { ChatTurnData, ManagerTaskResponseContext } from '@verdent/shared';
import { analyzeAgentProcessTree } from './analyzeAgentProcessTree';
import { normalizeAssistantViewText } from './normalizeAssistantViewText';

export function toClipboardText(
  chatTurnData: ChatTurnData,
  managerTaskResponseContext?: ManagerTaskResponseContext,
): string {
  const analysis = analyzeAgentProcessTree(
    chatTurnData.agentWorkingTree,
    chatTurnData.turnResult?.statusCode === 'success',
  );
  const finalMessage = analysis.finalTree.messages[0];
  if (finalMessage?.type !== 'view') return '';
  return normalizeAssistantViewText(finalMessage.text, managerTaskResponseContext);
}
