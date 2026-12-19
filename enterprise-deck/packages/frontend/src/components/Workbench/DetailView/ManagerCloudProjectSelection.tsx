import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';

import { safeGetStorage, safeSetStorage } from '../../../utils/storage';

const STORAGE_KEY = 'verdent:manager-cloud-project-tabs';

interface ManagerCloudProjectTabState {
  activeProjectKey: string | null;
  openProjectKeys: string[] | null;
}

const DEFAULT_STATE: ManagerCloudProjectTabState = {
  activeProjectKey: null,
  openProjectKeys: null,
};

function legacyCloudProjectKey(projectId: number): string {
  return `cloud:project:${projectId}`;
}

function normalizeProjectKey(value: unknown): string | null {
  if (typeof value === 'string' && value.length > 0) return value;
  if (typeof value === 'number' && Number.isFinite(value)) return legacyCloudProjectKey(value);
  return null;
}

function loadPersistedState(): ManagerCloudProjectTabState {
  const stored = safeGetStorage<unknown>(STORAGE_KEY, DEFAULT_STATE);
  if (!stored || typeof stored !== 'object') return DEFAULT_STATE;
  const candidate = stored as Partial<ManagerCloudProjectTabState>;
  const legacyCandidate = stored as { activeProjectId?: unknown; openProjectIds?: unknown };
  const activeProjectKey =
    normalizeProjectKey(candidate.activeProjectKey) ??
    normalizeProjectKey(legacyCandidate.activeProjectId);
  const rawOpenProjectKeys = Array.isArray(candidate.openProjectKeys)
    ? candidate.openProjectKeys
    : Array.isArray(legacyCandidate.openProjectIds)
      ? legacyCandidate.openProjectIds
      : null;
  const openProjectKeys = rawOpenProjectKeys
    ? [
        ...new Set(
          rawOpenProjectKeys.flatMap(key => {
            const normalized = normalizeProjectKey(key);
            return normalized ? [normalized] : [];
          }),
        ),
      ]
    : null;
  return { activeProjectKey, openProjectKeys };
}

interface ManagerCloudProjectSelectionValue {
  activeProjectKey: string | null;
  openProjectKeys: readonly string[] | null;
  setActiveProjectKey: (projectKey: string | null) => void;
  setOpenProjectKeys: (projectKeys: readonly string[]) => void;
}

const ManagerCloudProjectSelectionContext =
  createContext<ManagerCloudProjectSelectionValue | null>(null);

export function ManagerCloudProjectSelectionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(loadPersistedState);
  const updateState = useCallback(
    (update: (current: ManagerCloudProjectTabState) => ManagerCloudProjectTabState) => {
      setState(current => {
        const next = update(current);
        if (next === current) return current;
        safeSetStorage(STORAGE_KEY, next);
        return next;
      });
    },
    [],
  );
  const setActiveProjectKey = useCallback(
    (activeProjectKey: string | null) => {
      updateState(current =>
        current.activeProjectKey === activeProjectKey
          ? current
          : { ...current, activeProjectKey },
      );
    },
    [updateState],
  );
  const setOpenProjectKeys = useCallback(
    (projectKeys: readonly string[]) => {
      const openProjectKeys = [...new Set(projectKeys)];
      updateState(current =>
        current.openProjectKeys?.length === openProjectKeys.length &&
        current.openProjectKeys.every((key, index) => key === openProjectKeys[index])
          ? current
          : { ...current, openProjectKeys },
      );
    },
    [updateState],
  );
  const value = useMemo(
    () => ({ ...state, setActiveProjectKey, setOpenProjectKeys }),
    [setActiveProjectKey, setOpenProjectKeys, state],
  );

  return (
    <ManagerCloudProjectSelectionContext.Provider value={value}>
      {children}
    </ManagerCloudProjectSelectionContext.Provider>
  );
}

export function useManagerCloudProjectSelection(): ManagerCloudProjectSelectionValue | null {
  return useContext(ManagerCloudProjectSelectionContext);
}
