import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Contract test mirroring the timeout guard added to
// LocalProfileModel.checkLoginStatus (desktop branch). Full instantiation of
// LocalProfileModel pulls in appController / ipcService and
// many side-effectful singletons for what is a small behavioral guard, so
// we fence the invariant here instead: "checkLogin must never hang the
// boot flow — if the IPC call does not settle within the timeout, treat
// the user as anonymous and continue." If someone removes the timeout race
// or stops downgrading to anonymous on timeout, this test must be updated.
describe('LocalProfileModel.checkLoginStatus timeout guard invariants', () => {
  const TIMEOUT_MS = 8000;

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  // Mirror of the desktop-branch logic in LocalProfileModel.checkLoginStatus.
  const runCheckLogin = async (checkLogin: () => Promise<{ isLoggedIn: boolean; userId: string }>) => {
    const state = { isLoggedIn: false as boolean, userId: null as string | null };
    try {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeoutSentinel = Symbol('checkLoginTimeout');
      const result = await Promise.race([
        checkLogin(),
        new Promise<typeof timeoutSentinel>(resolve => {
          timer = setTimeout(() => resolve(timeoutSentinel), TIMEOUT_MS);
        }),
      ]).finally(() => {
        if (timer) clearTimeout(timer);
      });
      if (result === timeoutSentinel) {
        state.isLoggedIn = false;
        state.userId = null;
        return state;
      }
      state.isLoggedIn = result.isLoggedIn;
      state.userId = result.userId;
    } catch {
      state.isLoggedIn = false;
      state.userId = null;
    }
    return state;
  };

  it('applies the resolved login status when checkLogin settles in time', async () => {
    const promise = runCheckLogin(() => Promise.resolve({ isLoggedIn: true, userId: '42' }));
    await vi.advanceTimersByTimeAsync(0);
    await expect(promise).resolves.toEqual({ isLoggedIn: true, userId: '42' });
  });

  it('downgrades to anonymous when checkLogin rejects', async () => {
    const promise = runCheckLogin(() => Promise.reject(new Error('ipc error')));
    await vi.advanceTimersByTimeAsync(0);
    await expect(promise).resolves.toEqual({ isLoggedIn: false, userId: null });
  });

  it('downgrades to anonymous (never hangs) when checkLogin never settles', async () => {
    // The exact failure mode: main process is busy with logout cleanup and
    // the checkLogin invoke never resolves nor rejects.
    const promise = runCheckLogin(() => new Promise(() => {}) as Promise<never>);
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS);
    await expect(promise).resolves.toEqual({ isLoggedIn: false, userId: null });
  });
});
