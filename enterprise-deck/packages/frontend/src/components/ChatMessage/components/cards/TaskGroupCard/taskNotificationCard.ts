import type { UserMessageBody } from '@verdent/shared';

import type { ManagerTask } from '@/models/managerTaskUtils';
import { getTaskNotificationMeta } from './parseNotification';
import type { TaskCardItem } from './types';

export function buildTaskCardItemFromNotification(params: {
  userMessage?: UserMessageBody | null;
  enabled?: boolean;
  resolveTaskSnapshot: (taskId: string) => ManagerTask | null;
}): TaskCardItem | null {
  if (!params.enabled) return null;

  const notificationTask = getTaskNotificationMeta(params.userMessage);
  if (!notificationTask) return null;

  return {
    task: params.resolveTaskSnapshot(notificationTask.taskSessionId) ?? {
      taskId: notificationTask.taskSessionId,
      title: notificationTask.taskSessionId,
      projectName: notificationTask.projectName,
      projectPath: '',
      status:
        notificationTask.status === 'success'
          ? 'completed'
          : notificationTask.status === 'error'
            ? 'error'
            : notificationTask.status === 'stop'
              ? 'error'
              : 'pending',
    },
    kind: 'referenced',
  };
}
