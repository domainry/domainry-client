import { safeGetStorage, safeRemoveStorage, safeSetStorage } from './storage';

const STORAGE_KEY = 'verdent:workspace-state';

interface WorkspaceState {
  // key: source-qualified project key, value: activeWorkspaceId
  projects: Record<string, string | undefined>;
  // key: source-qualified workspace key, value: activeSessionId
  workspaces: Record<string, string | undefined>;
}

function loadState(): WorkspaceState {
  const state = safeGetStorage<WorkspaceState>(STORAGE_KEY, {
    projects: {},
    workspaces: {},
  });

  return state;
}

function saveState(state: WorkspaceState) {
  safeSetStorage(STORAGE_KEY, state);
}

export function loadActiveWorkspaceId(
  projectId: number | string,
  validWorkspaceIds: string[],
): string | undefined {
  const state = loadState();
  const savedId = state.projects[String(projectId)];
  if (savedId && validWorkspaceIds.includes(savedId)) {
    return savedId;
  }
  return undefined;
}

export function saveActiveWorkspaceId(projectId: number | string, workspaceId: string | undefined) {
  const state = loadState();
  const key = String(projectId);
  if (workspaceId) {
    state.projects[key] = workspaceId;
  } else {
    delete state.projects[key];
  }
  saveState(state);
}

export function loadActiveSessionId(
  workspaceId: number | string,
  validSessionIds: string[],
): string | undefined {
  const state = loadState();
  const savedId = state.workspaces[String(workspaceId)];
  if (savedId && validSessionIds.includes(savedId)) {
    return savedId;
  }
  return undefined;
}

export function saveActiveSessionId(workspaceId: number | string, sessionId: string | undefined) {
  const state = loadState();
  const key = String(workspaceId);
  if (sessionId) {
    state.workspaces[key] = sessionId;
  } else {
    delete state.workspaces[key];
  }
  saveState(state);
}

export function clearWorkspaceState() {
  safeRemoveStorage(STORAGE_KEY);
}
