import type { PreviewTaskItem, PreviewTaskStatus } from '@verdent/main/types';
import { computed, makeAutoObservable } from 'mobx';

import { ipcService } from '../services/IPCService';
import { taskflowRenderStore } from '../verdent-json-render/taskflow/store';

export type TaskFlowStatus = PreviewTaskStatus;
export type TaskFlowItem = PreviewTaskItem;

export interface TaskFlowList {
  items: TaskFlowItem[];
}

export class TaskFlowStore {
  constructor() {
    makeAutoObservable(this, { items: computed });
  }

  // Data source: derived from taskflowRenderStore.spec.state.tasks (MobX computed)
  get items(): TaskFlowItem[] {
    const tasks = taskflowRenderStore.spec?.state?.tasks;
    if (!Array.isArray(tasks)) return [];
    return tasks as TaskFlowItem[];
  }

  get list(): TaskFlowList {
    return { items: this.items.slice() };
  }

  removeItem(id: string) {
    const templateId = taskflowRenderStore.templateId;
    if (templateId) {
      // Template mode: delegate to removeTask which resolves the index safely from data.json
      void ipcService.taskflowRender.removeTask(templateId, id);
      return;
    }
    // __live__ mode (no templateId): apply RFC 6902 test+remove patches directly to live render
    const tasks = taskflowRenderStore.spec?.state?.tasks;
    if (!Array.isArray(tasks)) return;
    const index = (tasks as unknown[]).findIndex(
      (t): t is Record<string, unknown> =>
        typeof t === 'object' && t !== null && (t as Record<string, unknown>).id === id,
    );
    if (index === -1) return;
    void ipcService.taskflowRender.applyPatchLive([
      { op: 'test', path: `/tasks/${index}/id`, value: id },
      { op: 'remove', path: `/tasks/${index}` },
    ]);
  }

  getItem(id: string): TaskFlowItem | undefined {
    return this.items.find(i => i.id === id);
  }
}

export const taskFlowStore = new TaskFlowStore();
