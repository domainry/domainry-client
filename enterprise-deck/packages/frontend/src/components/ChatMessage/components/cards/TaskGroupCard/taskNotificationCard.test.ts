import { describe, expect, it } from 'vitest';

import { buildTaskCardItemFromNotification } from './taskNotificationCard';

describe('buildTaskCardItemFromNotification', () => {
  it('会把 task notification 转成卡片项', () => {
    const item = buildTaskCardItemFromNotification({
      enabled: true,
      userMessage: {
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: '[Task Notification] Task "task-1" (project: Demo) is now pending',
              },
            ],
          },
        ],
        notification: {
          type: 'task',
          taskSessionId: 'task-1',
          projectName: 'Demo',
          status: 'pending',
          triggerSource: 'user',
        },
      },
      resolveTaskSnapshot: () => null,
    });

    expect(item).toEqual({
      kind: 'referenced',
      task: {
        taskId: 'task-1',
        title: 'task-1',
        projectName: 'Demo',
        projectPath: '',
        status: 'pending',
      },
    });
  });

  it('禁用时不生成卡片项', () => {
    const item = buildTaskCardItemFromNotification({
      enabled: false,
      userMessage: {
        content: [],
        notification: {
          type: 'task',
          taskSessionId: 'task-1',
          projectName: 'Demo',
          status: 'success',
          triggerSource: 'user',
        },
      },
      resolveTaskSnapshot: () => null,
    });

    expect(item).toBeNull();
  });
});
