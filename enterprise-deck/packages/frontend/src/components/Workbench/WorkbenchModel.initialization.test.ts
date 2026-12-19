import { afterAll, describe, expect, it, vi } from 'vitest';

const initialization = vi.hoisted(() => {
  const originalQueueMicrotask = globalThis.queueMicrotask;
  globalThis.queueMicrotask = vi.fn();
  localStorage.setItem(
    'verdent.workbench.activeRoute',
    JSON.stringify({ kind: 'manager-session', id: 'manager-1' }),
  );
  localStorage.setItem(
    'verdent.workbench.detailState',
    JSON.stringify({
      payloadByKind: {
        'extension-editor': { managerSessionId: 'manager-1' },
      },
      perRoute: {
        'manager-session:manager-1': {
          visible: true,
          activeKind: 'extension-editor',
          tabs: [],
        },
        'manager-session:manager-2': {
          visible: true,
          activeKind: 'extension-editor',
          tabs: [],
        },
      },
      recentRouteKeys: ['manager-session:manager-1', 'manager-session:manager-2'],
    }),
  );
  return { originalQueueMicrotask };
});

// Import AppController first to exercise the production circular initialization path:
// AppController -> ProjectModel -> WorkbenchModel -> AppController.
import { appController } from '../../models/AppController';
import { workbenchModel } from './WorkbenchModel';

afterAll(() => {
  globalThis.queueMicrotask = initialization.originalQueueMicrotask;
});

describe('WorkbenchModel cold-start initialization', () => {
  it('hydrates persisted detail state without reading AppController before initialization', () => {
    expect(appController).toBeDefined();
    expect(workbenchModel.explicitActiveRoute).toEqual({
      kind: 'manager-session',
      id: 'manager-1',
    });
    expect(workbenchModel.activeDetailRoute).toMatchObject({
      kind: 'extension-editor',
      managerSessionId: 'manager-1',
    });
    expect(workbenchModel.retainedManagerRoute).toEqual({
      kind: 'manager-session',
      id: 'manager-1',
    });
  });

  it('keeps the detail pane closed when switching to a route whose cached pane was open', () => {
    workbenchModel.toggleDetail();
    expect(workbenchModel.isDetailOpen).toBe(false);

    workbenchModel.openMain('manager-session', { id: 'manager-2' });
    expect(workbenchModel.isDetailOpen).toBe(false);
    expect(workbenchModel.retainedManagerRoute).toEqual({
      kind: 'manager-session',
      id: 'manager-2',
    });

    workbenchModel.openDetail('extension-editor', {});
    expect(workbenchModel.isDetailOpen).toBe(true);
  });

  it('retains one chat route per catalog and clears both on reset', () => {
    const activation = vi.spyOn(appController, 'activateSessionRef').mockReturnValue(true);
    workbenchModel.openProjectTaskRoute({
      projectId: 42,
      projectSource: 'local',
      taskId: 'project-task-1',
    });

    activation.mockRestore();
    expect(workbenchModel.retainedManagerRoute).toEqual({
      kind: 'manager-session',
      id: 'manager-2',
    });
    expect(workbenchModel.retainedProjectRoute).toEqual({
      kind: 'project-task',
      projectId: 42,
      projectSource: 'local',
      taskId: 'project-task-1',
    });

    workbenchModel.resetRoute();

    expect(workbenchModel.retainedManagerRoute).toBeNull();
    expect(workbenchModel.retainedProjectRoute).toBeNull();
  });
});
