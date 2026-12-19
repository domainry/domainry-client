import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  startAuth: vi.fn(),
  skipAuth: vi.fn(),
  resolveApiOrigin: vi.fn(),
  resolveContainerProxyOrigin: vi.fn(),
  toastError: vi.fn(),
  toastWarn: vi.fn(),
  ipcEventHandlers: {} as Record<string, (...args: unknown[]) => void>,
}));

vi.mock('./IPCService', () => ({
  ipcEvent: {
    on: vi.fn((eventName: string, callback: (...args: unknown[]) => void) => {
      mocks.ipcEventHandlers[eventName] = callback;
      return vi.fn();
    }),
  },
  ipcService: {
    mcp: {
      startAuth: mocks.startAuth,
      skipAuth: mocks.skipAuth,
    },
  },
}));

vi.mock('../components/Toast', () => ({
  toastController: {
    error: mocks.toastError,
    warn: mocks.toastWarn,
  },
}));

vi.mock('./orchestratorApiConfig', () => ({
  resolveApiOrigin: mocks.resolveApiOrigin,
  resolveContainerProxyOrigin: mocks.resolveContainerProxyOrigin,
}));

vi.mock('./ContainerStatus', () => ({
  getContainerStatusStore: () => ({
    containerId: 'local',
    waitForReady: vi.fn(),
  }),
}));

vi.mock('../utils/mcpConfigLoader', () => ({
  loadMCPConfig: vi.fn(),
  getEnabledServers: vi.fn(() => []),
}));

vi.mock('../utils/logger', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

const authState = {
  serverName: 'vercel',
  authKind: 'httpOAuth',
  supportsAuth: true,
  status: 'pending',
  message: undefined,
  updatedAt: 1,
  configSignature: 'sig',
};

async function loadService() {
  vi.resetModules();
  const mod = await import('./MCPCacheService');
  return mod.mcpCacheService;
}

function stubLocation(url: string) {
  const parsed = new URL(url);
  vi.stubGlobal('location', {
    href: parsed.href,
    origin: parsed.origin,
    hostname: parsed.hostname,
    port: parsed.port,
    protocol: parsed.protocol,
  });
}

describe('MCPCacheService.startAuth', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const key of Object.keys(mocks.ipcEventHandlers)) {
      delete mocks.ipcEventHandlers[key];
    }
    mocks.resolveApiOrigin.mockReturnValue(undefined);
    mocks.resolveContainerProxyOrigin.mockReturnValue(undefined);
    mocks.startAuth.mockResolvedValue({
      started: true,
      state: authState,
      authUrl: undefined,
    });
    mocks.skipAuth.mockResolvedValue({ ok: true });
    vi.spyOn(window, 'open').mockReturnValue(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('ignores authentication changes for a different server or invalid state', async () => {
    const service = await loadService();
    const changed = mocks.ipcEventHandlers['mcp:auth-changed'];
    changed?.({}, 'vercel', { ...authState, serverName: 'other' });
    changed?.({}, 'vercel', { ...authState, status: 'failed', message: 1 });
    expect(service.getMCPAuthState('vercel')).toBeFalsy();
    expect(mocks.toastError).not.toHaveBeenCalled();
  });

  it('shows the main-process failure reason when auth state changes to failed', async () => {
    const service = await loadService();
    const failureReason = 'Token exchange failed: fetch failed';

    mocks.ipcEventHandlers['mcp:auth-changed']?.(
      {},
      'vercel',
      {
        ...authState,
        status: 'failed',
        message: failureReason,
        updatedAt: 2,
      },
    );

    expect(service.getMCPAuthState('vercel')?.status).toBe('failed');
    expect(mocks.toastError).toHaveBeenCalledWith({
      title: 'MCP authorization failed',
      description: failureReason,
      timeout: 8000,
    });
  });

  it('shows the default timeout message when auth state changes to timed_out', async () => {
    const service = await loadService();
    const timeoutReason = 'Authorization timed out waiting for OAuth callback';

    mocks.ipcEventHandlers['mcp:auth-changed']?.(
      {},
      'vercel',
      {
        ...authState,
        status: 'timed_out',
        message: timeoutReason,
        updatedAt: 2,
      },
    );

    expect(service.getMCPAuthState('vercel')?.status).toBe('timed_out');
    expect(mocks.toastWarn).toHaveBeenCalledWith({
      title: 'MCP authorization timed out',
      description: 'Authorization for "vercel" timed out. Please try again.',
      timeout: 8000,
    });
  });

  it('notifies the main process when auth is skipped', async () => {
    const service = await loadService();

    await service.skipAuth('linear');

    expect(mocks.skipAuth).toHaveBeenCalledWith('linear');
  });
});

describe('MCPCacheService.getToolsCount', () => {
  it('does not count disabled tools when falling back to the tools map', async () => {
    const service = await loadService();
    const status = {
      status: 'success',
      tools: {
        enabled: { name: 'enabled', description: 'Enabled tool' },
        disabled: {
          name: 'disabled',
          description: 'Disabled tool',
          disabled: true,
          disabled_reason: 'Invalid MCP tool name',
        },
      },
      error: null,
      summary: { loaded_tools: 0, unloaded_tools: 1 },
    };

    (
      service as unknown as {
        mcpStatus: Map<string, typeof status>;
      }
    ).mcpStatus.set('linear', status);

    expect(service.getToolsCount('linear')).toBe(1);
  });
});
