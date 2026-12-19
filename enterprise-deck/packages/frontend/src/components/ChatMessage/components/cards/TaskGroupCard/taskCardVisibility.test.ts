import { describe, expect, it } from 'vitest';

import type { TaskCardItem } from './types';
import { getVisibleTaskCardItems, isTaskVisibleInTaskGroup } from './taskCardVisibility';

const existingTask = {
  taskId: 'task-existing',
  title: 'Existing Task',
  projectName: 'Demo',
  projectPath: '/demo',
  status: 'running' as const,
};

const deletedTask = {
  taskId: 'task-deleted',
  title: 'Deleted Task',
  projectName: 'Demo',
  projectPath: '/demo',
  status: 'running' as const,
};

describe('taskCardVisibility', () => {
  it('hides tasks whose session no longer exists', () => {
    expect(
      isTaskVisibleInTaskGroup(deletedTask, taskId =>
        taskId === existingTask.taskId ? existingTask : null,
      ),
    ).toBe(false);
  });

  it('keeps pending placeholder tasks visible', () => {
    expect(
      isTaskVisibleInTaskGroup(
        {
          taskId: 'pending-1',
          title: 'Pending Task',
          projectName: 'Demo',
          projectPath: '/demo',
          status: 'pending',
        },
        () => null,
      ),
    ).toBe(true);
  });

  it('hides tasks with empty taskId', () => {
    expect(
      isTaskVisibleInTaskGroup(
        {
          taskId: '   ',
          title: 'Empty Task',
          projectName: 'Demo',
          projectPath: '/demo',
          status: 'pending',
        },
        () => null,
      ),
    ).toBe(false);
  });

  it('filters task card items and preserves remaining order', () => {
    const items: TaskCardItem[] = [
      { task: deletedTask, kind: 'created' },
      { task: existingTask, kind: 'referenced' },
      {
        task: {
          taskId: 'pending-2',
          title: 'Pending Task',
          projectName: 'Demo',
          projectPath: '/demo',
          status: 'pending',
        },
        kind: 'created',
      },
    ];

    const visibleItems = getVisibleTaskCardItems(items, taskId => {
      if (taskId === existingTask.taskId) return existingTask;
      return null;
    });

    expect(visibleItems).toEqual([items[1], items[2]]);
  });
});
