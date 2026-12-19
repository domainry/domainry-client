import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  mcpCacheService: {
    getMCPStatus: vi.fn(),
    getMCPAuthState: vi.fn(),
    isLoadingTools: vi.fn(),
    isAuthenticating: vi.fn(),
    isServerBeingProbed: vi.fn(),
    refreshServer: vi.fn(),
    startAuth: vi.fn(),
    logout: vi.fn(),
  },
}));

function formatMessage(strings: TemplateStringsArray, values: unknown[]): string {
  return strings.reduce(
    (result, part, index) => result + part + (index < values.length ? String(values[index]) : ''),
    '',
  );
}

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => formatMessage(strings, values),
  plural: (value: number, options: { one: string; other: string }) =>
    (value === 1 ? options.one : options.other).replace('#', String(value)),
}));

vi.mock('../../services/MCPCacheService', () => ({
  mcpCacheService: mocks.mcpCacheService,
}));

import { useMCPServerStatusViewModel } from './useMCPServerStatusViewModel';

function HookProbe(props: Parameters<typeof useMCPServerStatusViewModel>[0]) {
  const vm = useMCPServerStatusViewModel(props);
  return (
    <>
      <div data-testid='summary'>{vm.statusSummaryText}</div>
      <div data-testid='needs-auth'>{String(vm.needsAuth)}</div>
    </>
  );
}

describe('useMCPServerStatusViewModel', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mocks.mcpCacheService.getMCPAuthState.mockReturnValue(null);
    mocks.mcpCacheService.isLoadingTools.mockReturnValue(false);
    mocks.mcpCacheService.isAuthenticating.mockReturnValue(false);
    mocks.mcpCacheService.isServerBeingProbed.mockReturnValue(false);
    mocks.mcpCacheService.refreshServer.mockResolvedValue(undefined);
    mocks.mcpCacheService.startAuth.mockResolvedValue(undefined);
    mocks.mcpCacheService.logout.mockResolvedValue(undefined);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('shows remote error cause instead of generic failed summary', async () => {
    mocks.mcpCacheService.getMCPStatus.mockReturnValue({
      status: 'failed',
      tools: {},
      summary: { loaded_tools: 0, unloaded_tools: 0 },
      error: { cause: 'SSE handshake failed' },
    });

    await act(async () => {
      root.render(<HookProbe name='deepwiki' enabled serverUrl='https://mcp.deepwiki.com/sse' />);
    });

    expect(container.textContent).toContain('SSE handshake failed');
  });

  it('prefers raw backend error when cause is too generic', async () => {
    mocks.mcpCacheService.getMCPStatus.mockReturnValue({
      status: 'failed',
      tools: {},
      summary: { loaded_tools: 0, unloaded_tools: 0 },
      error: { cause: 'Connection error' },
      rawError: 'connect ECONNREFUSED 10.0.0.8:8080',
    });

    await act(async () => {
      root.render(<HookProbe name='remote-mcp' enabled serverUrl='http://10.0.0.8:8080/mcp' />);
    });

    expect(container.textContent).toContain('connect ECONNREFUSED 10.0.0.8:8080');
  });

  it('keeps local server unreachable summary for loopback connection errors', async () => {
    mocks.mcpCacheService.getMCPStatus.mockReturnValue({
      status: 'failed',
      tools: {},
      summary: { loaded_tools: 0, unloaded_tools: 0 },
      error: { cause: 'Connection error' },
      rawError: 'connect ECONNREFUSED 127.0.0.1:3845',
    });

    await act(async () => {
      root.render(<HookProbe name='local-mcp' enabled serverUrl='http://127.0.0.1:3845/mcp' />);
    });

    expect(container.textContent).toContain('Local MCP service is not running');
  });

  it('does not show auth UI for heuristic http oauth before auth is confirmed', async () => {
    mocks.mcpCacheService.getMCPStatus.mockReturnValue(null);
    mocks.mcpCacheService.getMCPAuthState.mockReturnValue({
      serverName: 'http-mcp',
      configSignature: 'sig',
      authKind: 'httpOAuth',
      supportsAuth: true,
      status: 'available',
      updatedAt: Date.now(),
    });

    await act(async () => {
      root.render(<HookProbe name='http-mcp' enabled serverUrl='https://example.com/mcp' />);
    });

    expect(container.querySelector('[data-testid="needs-auth"]')?.textContent).toBe('false');
  });

  it('shows auth UI when oauth requirement has been confirmed', async () => {
    mocks.mcpCacheService.getMCPStatus.mockReturnValue(null);
    mocks.mcpCacheService.getMCPAuthState.mockReturnValue({
      serverName: 'http-mcp',
      configSignature: 'sig',
      authKind: 'httpOAuth',
      supportsAuth: true,
      status: 'available',
      message: 'Authentication required',
      updatedAt: Date.now(),
    });

    await act(async () => {
      root.render(<HookProbe name='http-mcp' enabled serverUrl='https://example.com/mcp' />);
    });

    expect(container.querySelector('[data-testid="needs-auth"]')?.textContent).toBe('true');
    expect(container.textContent).toContain('Authentication required');
  });

  it('shows auth UI for auth-capable SSE 405 failures', async () => {
    mocks.mcpCacheService.getMCPStatus.mockReturnValue({
      status: 'failed',
      tools: {},
      summary: { loaded_tools: 0, unloaded_tools: 0 },
      error: { cause: 'SSE error: Non-200 status code (405)' },
    });
    mocks.mcpCacheService.getMCPAuthState.mockReturnValue({
      serverName: 'statsig',
      configSignature: 'sig',
      authKind: 'httpOAuth',
      supportsAuth: true,
      status: 'available',
      updatedAt: Date.now(),
    });

    await act(async () => {
      root.render(<HookProbe name='statsig' enabled serverUrl='https://api.statsig.com/v1/mcp' />);
    });

    expect(container.querySelector('[data-testid="needs-auth"]')?.textContent).toBe('true');
    expect(container.textContent).toContain('Authentication required');
  });

  it('shows auth UI immediately when server config explicitly declares oauth', async () => {
    mocks.mcpCacheService.getMCPStatus.mockReturnValue(null);
    mocks.mcpCacheService.getMCPAuthState.mockReturnValue({
      serverName: 'http-mcp',
      configSignature: 'sig',
      authKind: 'httpOAuth',
      supportsAuth: true,
      status: 'available',
      updatedAt: Date.now(),
    });

    await act(async () => {
      root.render(
        <HookProbe
          name='http-mcp'
          enabled
          serverUrl='https://example.com/mcp'
          serverConfig={{ oauth: { clientId: 'client-id' } }}
        />,
      );
    });

    expect(container.querySelector('[data-testid="needs-auth"]')?.textContent).toBe('true');
  });

  it('shows auth UI immediately when server config declares top-level scopes', async () => {
    mocks.mcpCacheService.getMCPStatus.mockReturnValue(null);
    mocks.mcpCacheService.getMCPAuthState.mockReturnValue({
      serverName: 'http-mcp',
      configSignature: 'sig',
      authKind: 'httpOAuth',
      supportsAuth: true,
      status: 'available',
      updatedAt: Date.now(),
    });

    await act(async () => {
      root.render(
        <HookProbe
          name='http-mcp'
          enabled
          serverUrl='https://example.com/mcp'
          serverConfig={{ scopes: ['read'] }}
        />,
      );
    });

    expect(container.querySelector('[data-testid="needs-auth"]')?.textContent).toBe('true');
  });
});
