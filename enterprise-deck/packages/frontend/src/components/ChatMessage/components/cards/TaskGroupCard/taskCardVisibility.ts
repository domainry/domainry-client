import type { ChatTurnData } from '@verdent/shared';

import type { ManagerTask } from '@/models/managerTaskUtils';
import type { TaskCardArtifactKind, TaskCardItem } from './types';

export function isTaskVisibleInTaskGroup(
  task: ManagerTask,
  resolveTaskSnapshot: (taskId: string) => ManagerTask | null,
  kind?: TaskCardArtifactKind,
): boolean {
  const taskId = task.taskId.trim();
  if (!taskId) return false;
  if (taskId.startsWith('pending-')) return true;

  return resolveTaskSnapshot(taskId) !== null;
}

export function getVisibleTaskCardItems(
  items: TaskCardItem[],
  resolveTaskSnapshot: (taskId: string) => ManagerTask | null,
): TaskCardItem[] {
  return items.filter(item => isTaskVisibleInTaskGroup(item.task, resolveTaskSnapshot, item.kind));
}

/**
 * Gate the whole TaskGroupCard visibility at the turn level.
 * Used by TurnItem to decide whether to render the card — Manager turns,
 * LongRun sessions, and explicit LongRun turns all show task cards.
 */
export function shouldShowTaskCards(params: {
  managerMode?: boolean;
  sessionIsLongRun?: boolean;
  turnAgentMode?: ChatTurnData['agentMode'];
  turnWip?: boolean;
}): boolean {
  if (params.turnWip) return false;

  return (
    params.managerMode === true ||
    params.sessionIsLongRun === true ||
    (params.turnAgentMode as string) === 'longrun'
  );
}
