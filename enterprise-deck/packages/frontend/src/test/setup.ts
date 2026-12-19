import { vi } from 'vitest';
import { i18n } from '@lingui/core';

// Stub the monaco-worker entry globally: it uses Vite-specific `?worker`
// imports that vitest cannot resolve. Any test whose module graph transitively
// pulls it in (e.g. via WorkbenchModel / FileEditor) would otherwise fail at
// transform time with `Failed to resolve import "monaco-editor/.../editor.worker?worker"`.
vi.mock('@/monaco-worker', () => ({}));

// Activate English locale with empty messages for test environment.
// This allows Lingui `t` macro calls to work without loading real catalogs.
i18n.loadAndActivate({ locale: 'en', messages: {} });

function createMemoryStorage(): Storage {
  const values = new Map<string, string>();

  return {
    get length() {
      return values.size;
    },
    clear() {
      values.clear();
    },
    getItem(key: string) {
      return values.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(values.keys())[index] ?? null;
    },
    removeItem(key: string) {
      values.delete(key);
    },
    setItem(key: string, value: string) {
      values.set(key, value);
    },
  };
}

function ensureStorage(name: 'localStorage' | 'sessionStorage'): void {
  const storage = createMemoryStorage();
  Object.defineProperty(globalThis, name, {
    value: storage,
    configurable: true,
    writable: true,
  });

  if (typeof window !== 'undefined' && window !== globalThis) {
    Object.defineProperty(window, name, {
      value: storage,
      configurable: true,
      writable: true,
    });
  }
}

ensureStorage('localStorage');
ensureStorage('sessionStorage');

// Stub `window.verdentEvent` in jsdom test environment. Preload injects it in
// production, but tests never load preload; without this stub, any module that
// eagerly calls `ipcEvent.on(...)` at import time (e.g. MCPCacheService's
// module-level singleton) will throw and take down the entire test file.
function ensureVerdentEvent(): void {
  if (typeof window === 'undefined') return;
  if ((window as unknown as { verdentEvent?: unknown }).verdentEvent) return;

  const stub = {
    on: () => () => {},
    removeAllListeners: () => {},
    eventNames: () => [] as string[],
  };
  Object.defineProperty(window, 'verdentEvent', {
    value: stub,
    configurable: true,
    writable: true,
  });
}

ensureVerdentEvent();

// Stub `window.verdentIPC` in jsdom test environment. Same rationale as
// `verdentEvent` above: production ships this via preload, but tests do not
// load preload. Lingering MobX autoruns from other test files (e.g. the
// `WorkbenchModel.setSidebarVibrancy` reaction) may fire during unrelated
// tests and call `window.verdentIPC.invoke(...)`, producing unhandled
// rejections that fail the suite in CI's sequential ordering.
function ensureVerdentIPC(): void {
  if (typeof window === 'undefined') return;
  if ((window as unknown as { verdentIPC?: unknown }).verdentIPC) return;

  // `IPCService.invoke` reads `response.success` on the returned value, so
  // stubbing invoke to resolve `undefined` would immediately re-throw
  // `Cannot read properties of undefined (reading 'success')`. Return a
  // well-formed no-op VerdentIPCResponse instead.
  const stub = {
    invoke: async () => ({ success: true, data: undefined }),
    send: () => {},
    on: () => () => {},
    removeAllListeners: () => {},
  };
  Object.defineProperty(window, 'verdentIPC', {
    value: stub,
    configurable: true,
    writable: true,
  });
}

ensureVerdentIPC();
