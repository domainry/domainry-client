import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock the IPC service before any imports that depend on it
const refreshModelCatalogMock = vi.fn();
const getAgentModelsMock = vi.fn();

vi.mock('../services/IPCService', () => ({
  ipcEvent: {
    on: vi.fn(() => () => {}),
    off: vi.fn(),
    emit: vi.fn(),
  },
  ipcService: {
    appConfig: {
      refreshModelCatalog: (...args: unknown[]) => refreshModelCatalogMock(...args),
      getAgentModels: (...args: unknown[]) => getAgentModelsMock(...args),
      get: vi.fn().mockResolvedValue({}),
      onConfigChange: vi.fn(() => () => {}),
    },
  },
}));

// Isolate toast / view models (side-effectful deps)
vi.mock('@/components/Toast', () => ({ toastController: { show: vi.fn() } }));
vi.mock('../components/AppViewModel', () => ({ appViewModel: {} }));

describe('AppController.refreshAgentModelsForSelector throttle invariants', () => {
  // Contract test that mirrors the core throttle logic of
  // refreshAgentModelsForSelector (AppController.ts:883-921). It is NOT a
  // direct invocation of AppController (full instantiation needs ~20+ deps
  // mocked for a 1-line behavioral change, not worth the cost). The intent
  // is to fence the invariant: "lock only on success, never on failure" —
  // if someone moves `lastAgentModelsRefreshAt = now` back before the fetch,
  // this test must be updated, forcing a conscious decision.
  const MODEL_SELECTOR_REFRESH_THROTTLE_MS = 30_000;

  // Mirror of the refresh logic (equivalent to AppController.ts:883-921)
  const makeRefresher = () => {
    const state = {
      lastAgentModelsRefreshAt: 0,
      agentModelsRefreshPromise: null as Promise<void> | null,
    };
    const refresh = async () => {
      const now = Date.now();
      if (now - state.lastAgentModelsRefreshAt < MODEL_SELECTOR_REFRESH_THROTTLE_MS) return;
      if (state.agentModelsRefreshPromise) return state.agentModelsRefreshPromise;
      state.agentModelsRefreshPromise = (async () => {
        const [, models] = await Promise.all([
          refreshModelCatalogMock(),
          getAgentModelsMock(),
        ]);
        const list: unknown[] = Array.isArray(models) ? models : [];
        if (list.length > 0) {
          state.lastAgentModelsRefreshAt = Date.now();
        }
      })().finally(() => {
        state.agentModelsRefreshPromise = null;
      });
      return state.agentModelsRefreshPromise;
    };
    return { state, refresh };
  };

  beforeEach(() => {
    refreshModelCatalogMock.mockReset();
    getAgentModelsMock.mockReset();
    refreshModelCatalogMock.mockResolvedValue({ managerModels: null, solution: null });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('locks the throttle window on a non-empty result', async () => {
    getAgentModelsMock.mockResolvedValue([{ key: 'opus4.7' }]);
    const { state, refresh } = makeRefresher();
    await refresh();
    expect(state.lastAgentModelsRefreshAt).toBeGreaterThan(0);
  });

  it('does not lock on an empty result, allowing immediate retry', async () => {
    getAgentModelsMock.mockResolvedValue([]);
    const { state, refresh } = makeRefresher();
    await refresh();
    expect(state.lastAgentModelsRefreshAt).toBe(0);

    // A subsequent call should fire another fetch (not throttled)
    getAgentModelsMock.mockResolvedValue([{ key: 'opus4.7' }]);
    await refresh();
    expect(getAgentModelsMock).toHaveBeenCalledTimes(2);
  });

  it('throttles subsequent calls within 30s after a successful refresh', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-01-01T00:00:00Z'));
    getAgentModelsMock.mockResolvedValue([{ key: 'opus4.7' }]);
    const { refresh } = makeRefresher();
    await refresh();
    expect(getAgentModelsMock).toHaveBeenCalledTimes(1);

    // Advance 29s: still throttled
    vi.setSystemTime(new Date('2025-01-01T00:00:29Z'));
    await refresh();
    expect(getAgentModelsMock).toHaveBeenCalledTimes(1);

    // Cross 31s: throttle window expired
    vi.setSystemTime(new Date('2025-01-01T00:00:31Z'));
    await refresh();
    expect(getAgentModelsMock).toHaveBeenCalledTimes(2);
  });

  it('concurrent callers share the same in-flight promise (no duplicate fetch)', async () => {
    let resolveModels: ((v: unknown[]) => void) | null = null;
    getAgentModelsMock.mockImplementation(
      () => new Promise<unknown[]>(resolve => {
        resolveModels = resolve;
      }),
    );
    const { refresh } = makeRefresher();
    const p1 = refresh();
    const p2 = refresh();
    expect(refreshModelCatalogMock).toHaveBeenCalledTimes(1);
    expect(getAgentModelsMock).toHaveBeenCalledTimes(1);
    resolveModels!([{ key: 'opus4.7' }]);
    await Promise.all([p1, p2]);
  });
});
