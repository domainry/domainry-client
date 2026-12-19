import type { ProjectModel } from '@/models/ProjectModel';
import type { SessionLayoutModel } from '@/models/SessionLayoutModel';
import type { SessionModel } from '@/models/SessionModel';
import type { WorkspaceModel } from '@/models/WorkspaceModel';

interface EmbeddedSessionViewModels {
  projectView: ProjectModel;
  workspaceView: WorkspaceModel;
  layoutView: SessionLayoutModel;
}

/**
 * Create view-model wrappers for the embedded session pane in Manager.
 *
 * The layout methods fall through to the real workspace.layout via the
 * prototype chain, so file/diff clicks open in the Workbench DetailPane
 * editor instead of navigating to a new project window.
 */
export function createEmbeddedSessionViewModels(
  project: ProjectModel,
  workspace: WorkspaceModel,
  session: SessionModel,
): EmbeddedSessionViewModels {
  // Prototype-delegate to the real layout; no method overrides needed
  // because the Workbench DetailPane handles editor operations directly.
  const layoutView = Object.create(workspace.layout) as SessionLayoutModel;

  const workspaceView = Object.create(workspace) as WorkspaceModel;
  Object.defineProperty(workspaceView, 'layout', {
    configurable: true,
    enumerable: true,
    get: () => layoutView,
  });

  const projectView = Object.create(project) as ProjectModel;
  Object.defineProperties(projectView, {
    activeSession: {
      configurable: true,
      enumerable: true,
      get: () => session,
    },
    activeWorkspace: {
      configurable: true,
      enumerable: true,
      get: () => workspaceView,
    },
    activeSessionLayout: {
      configurable: true,
      enumerable: true,
      get: () => layoutView,
    },
  });

  return {
    projectView,
    workspaceView,
    layoutView,
  };
}
