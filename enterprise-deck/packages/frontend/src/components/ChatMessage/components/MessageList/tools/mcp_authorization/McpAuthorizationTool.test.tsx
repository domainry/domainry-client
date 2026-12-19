import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';

const mocks = vi.hoisted(() => ({
  mcpCacheService: {
    getMCPAuthState: vi.fn(),
    isAuthenticating: vi.fn(),
    startAuth: vi.fn(),
  },
}));

vi.mock('@/components/AppViewModel', () => ({
  appViewModel: { showErrorToast: vi.fn() },
}));

vi.mock('@/components/ChatMessage/components/MessageList/assistant-message/MCPUnauthorizedCard', () => ({
  MCPUnauthorizedCard: ({ serverName }: { serverName: string }) => (
    <div data-testid='mcp-unauthorized-card'>{serverName}</div>
  ),
}));

vi.mock('@/components/ShinyText', () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <span data-testid='shiny-text'>{children}</span>
  ),
}));

vi.mock('@/services/MCPCacheService', () => ({
  mcpCacheService: mocks.mcpCacheService,
}));

vi.mock('@lingui/react', () => ({
  useLingui: () => ({ i18n: { _: (msg: unknown) => String(msg) } }),
}));

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce(
      (acc, part, i) => acc + part + (i < values.length ? String(values[i]) : ''),
      '',
    ),
}));

vi.mock('@verdent/design/icons', () => ({
  McpIcon: ({ size, className }: { size?: number | string; className?: string }) => (
    <span data-testid='mcp-icon' data-size={size} className={className} />
  ),
}));

import McpAuthorizationTool from './McpAuthorizationTool';

type AuthToolMessage = AgentWorkingTreeToolCallMessage<string>;

function makeTool(params: {
  status: AuthToolMessage['toolStatus'];
  userPendingStatus?: AuthToolMessage['userPendingStatus'];
}): AuthToolMessage {
  return {
    id: 'tool-auth',
    toolName: 'mcp_authorization_tool',
    toolStatus: params.status,
    userPendingStatus: params.userPendingStatus,
    toolInput: { server_name: 'notion' },
    toolResult: params.status === 'error' ? 'Tool not found' : undefined,
  } as unknown as AuthToolMessage;
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function mount(tool: AuthToolMessage) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(<McpAuthorizationTool tool={tool} />);
  });
}

describe('McpAuthorizationTool', () => {
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    mocks.mcpCacheService.getMCPAuthState.mockReturnValue({ status: 'available' });
    mocks.mcpCacheService.isAuthenticating.mockReturnValue(false);
    mocks.mcpCacheService.startAuth.mockResolvedValue(undefined);
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    container?.remove();
    container = null;
    root = null;
    vi.clearAllMocks();
  });

  it('does not render an authorization card for unavailable authorization tool calls', () => {
    mount(makeTool({ status: 'error' }));

    expect(container?.querySelector('[data-testid="mcp-unauthorized-card"]')).toBeNull();
  });

  it('renders an authorization card only after agent_pending arrives', () => {
    mount(makeTool({ status: 'calling', userPendingStatus: 'pending' }));

    expect(container?.querySelector('[data-testid="mcp-unauthorized-card"]')?.textContent).toBe(
      'notion',
    );
  });

  it('uses a static tool icon and shimmer while authorization is preparing', () => {
    mount(makeTool({ status: 'calling' }));

    expect(container?.querySelector('[data-testid="mcp-icon"]')?.getAttribute('data-size')).toBe(
      '14',
    );
    expect(container?.querySelector('[data-testid="shiny-text"]')?.textContent).toContain(
      'Preparing authorization',
    );
    expect(container?.querySelector('[data-testid="loader"]')).toBeNull();
  });
});
