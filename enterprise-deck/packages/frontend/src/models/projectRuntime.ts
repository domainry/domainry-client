import { ipcService } from '../services/IPCService';
import type {
  ModelEventSource,
  ModelSourceOptions,
  ModelTransport,
  SessionHistoryCache,
} from './modelTransport';
import { localModelEventSource } from './modelTransport';
import { type ProjectSourceKind, projectKey, workspaceKey } from './projectSource';

export interface ProjectRuntime {
  readonly source: ProjectSourceKind;
  readonly projectId: number;
  readonly projectKey: string;
  readonly transport: ModelTransport;
  readonly eventSource: ModelEventSource;

  readonly historyCache?: SessionHistoryCache;
  createWorkspaceRuntime(workspaceId: string, workingDir: string): WorkspaceRuntime;
}

export interface WorkspaceRuntime {
  readonly source: ProjectSourceKind;
  readonly projectId: number;
  readonly projectKey: string;
  readonly workspaceId: string;
  readonly workspaceKey: string;
  readonly workingDir: string;
  readonly transport: ModelTransport;
  readonly eventSource: ModelEventSource;

  readonly historyCache?: SessionHistoryCache;
}

export function createProjectRuntime(
  projectId: number,
  options: ModelSourceOptions = {},
): ProjectRuntime {
  const source = options.source ?? 'local';
  if (source !== 'local') throw new Error('Cloud projects are no longer supported');
  const runtimeProjectKey = projectKey({ source, projectId });
  const transport = options.transport ?? ipcService;
  const eventSource = options.eventSource ?? localModelEventSource;

  const historyCache = options.historyCache;

  return {
    source,
    projectId,
    projectKey: runtimeProjectKey,
    transport,
    eventSource,
    historyCache,
    createWorkspaceRuntime(workspaceId, workingDir) {
      return {
        source,
        projectId,
        projectKey: runtimeProjectKey,
        workspaceId,
        workspaceKey: workspaceKey({ source, projectId, workspaceId }),
        workingDir,
        transport,
        eventSource,
        historyCache,
      };
    },
  };
}

export function createWorkspaceRuntime(
  projectId: number,
  workspaceId: string,
  workingDir: string,
  options: ModelSourceOptions = {},
): WorkspaceRuntime {
  return createProjectRuntime(projectId, options).createWorkspaceRuntime(workspaceId, workingDir);
}
