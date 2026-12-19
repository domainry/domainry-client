import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';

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
  McpIcon: () => <span data-testid='mcp-icon' />,
}));

const mocks = vi.hoisted(() => ({
  getMCPAuthState: vi.fn(() => null),
  skipAuth: vi.fn(),
}));

vi.mock('@/services/MCPCacheService', () => ({
  mcpCacheService: {
    getMCPAuthState: mocks.getMCPAuthState,
    skipAuth: mocks.skipAuth,
  },
}));

vi.mock('../../assistant-message/MCPUnauthorizedCard', () => ({
  MCPUnauthorizedCard: ({
    serverName,
    onSkip,
  }: {
    serverName: string;
    onSkip?: () => void | Promise<void>;
  }) => (
    <button data-testid='mcp-unauthorized-card' onClick={() => void onSkip?.()}>
      {serverName}
    </button>
  ),
}));

vi.mock('../default/DefaultTool', () => ({
  default: ({
    renderLabel,
    renderResult,
    hideParameters,
    hideResultLabel,
  }: {
    renderLabel: (expanded: boolean) => string;
    renderResult: () => React.ReactNode;
    hideParameters?: boolean;
    hideResultLabel?: boolean;
  }) => (
    <div
      data-testid='default-tool'
      data-hide-parameters={String(Boolean(hideParameters))}
      data-hide-result-label={String(Boolean(hideResultLabel))}
    >
      <span>{renderLabel(false)}</span>
      {renderResult()}
    </div>
  ),
}));

vi.mock('../ToolMediaFileList', () => ({
  ToolMediaFileList: ({ files }: { files: Array<{ fileName?: string }> }) => (
    <div data-testid='tool-media-files'>{files.map(file => file.fileName).join(',')}</div>
  ),
}));

import MCPTool from './MCPTool';

type McpToolMessage = AgentWorkingTreeToolCallMessage<string>;

function makeTool(result: string, status: McpToolMessage['toolStatus'] = 'error'): McpToolMessage {
  return {
    id: 'mcp-1',
    toolName: 'mcp_linear_list_issues',
    toolStatus: status,
    toolInput: { id: 'VER-1' },
    toolResult: result,
  } as unknown as McpToolMessage;
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function mount(tool: McpToolMessage) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(<MCPTool tool={tool} />);
  });
}

describe('MCPTool authorization result rendering', () => {
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    mocks.getMCPAuthState.mockReturnValue(null);
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    container?.remove();
    container = null;
    root = null;
  });

  it('renders the MCP authorization card for UNAUTHORIZED tool results', () => {
    mount(
      makeTool(
        JSON.stringify({
          error: 'UNAUTHORIZED',
          server_name: 'linear',
          message: 'Authorization has been requested by the host',
        }),
      ),
    );

    expect(container?.querySelector('[data-testid="mcp-unauthorized-card"]')?.textContent).toBe(
      'linear',
    );
  });

  it('renders the MCP authorization card while an MCP tool waits for user auth', () => {
    mocks.getMCPAuthState.mockReturnValue({
      serverName: 'linear',
      configSignature: 'sig',
      authKind: 'httpOAuth',
      supportsAuth: true,
      status: 'available',
      updatedAt: 1,
    });

    mount(makeTool('', 'calling'));

    expect(container?.querySelector('[data-testid="mcp-unauthorized-card"]')?.textContent).toBe(
      'linear',
    );
  });

  it('notifies the backend auth waiter when inline auth is skipped', () => {
    mocks.getMCPAuthState.mockReturnValue({
      serverName: 'linear',
      configSignature: 'sig',
      authKind: 'httpOAuth',
      supportsAuth: true,
      status: 'available',
      updatedAt: 1,
    });

    mount(makeTool('', 'calling'));

    act(() => {
      container
        ?.querySelector<HTMLButtonElement>('[data-testid="mcp-unauthorized-card"]')
        ?.click();
    });

    expect(mocks.skipAuth).toHaveBeenCalledWith('linear');
  });

  it('shows only a human-readable completed result in the shared disclosure module', () => {
    const tool = {
      ...makeTool(
        'Error getting document info: Not connected to Figma. Attempting to connect...',
        'success',
      ),
      toolName: 'mcp_TalkToFigma_get_document_info',
    } as McpToolMessage;

    mount(tool);

    const module = container?.querySelector('[data-testid="default-tool"]');
    expect(module?.getAttribute('data-hide-parameters')).toBe('true');
    expect(module?.getAttribute('data-hide-result-label')).toBe('true');
    expect(module?.textContent).toContain(
      'Couldn’t read document info from Talk To Figma',
    );
    expect(module?.textContent).toContain(
      'Figma isn’t connected, so document info couldn’t be read.',
    );
    expect(module?.textContent).not.toContain('get_document_info');
    expect(module?.textContent).not.toContain('Error getting document info');
  });

  it('renders MCP image results as files instead of inline images', () => {
    const tool = {
      ...makeTool('Search completed', 'success'),
      toolName: 'mcp_web_search',
      toolResultImages: [{ data: 'image-data', mimeType: 'image/png' }],
    } as McpToolMessage;

    mount(tool);

    expect(container?.querySelector('[data-testid="tool-media-files"]')?.textContent).toBe(
      'mcp-image-1.png',
    );
    expect(container?.querySelector('img')).toBeNull();
    expect(container?.querySelector('video')).toBeNull();
  });
});
