import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SettingsPageViewModel } from './SettingsPageViewModel';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const mocks = vi.hoisted(() => ({
  syncStatusFromMain: vi.fn().mockResolvedValue(undefined),
  getMCPStatus: vi.fn(),
  getMCPAuthState: vi.fn(),
}));

vi.mock('@lingui/react', () => ({
  useLingui: () => ({}),
  Trans: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce(
      (result, part, index) => result + part + (index < values.length ? String(values[index]) : ''),
      '',
    ),
  plural: (value: number, forms: { one: string; other: string }) =>
    (value === 1 ? forms.one : forms.other).replace('#', String(value)),
}));

vi.mock('@verdent/design', () => ({
  Button: ({ children }: { children?: React.ReactNode }) => <button type='button'>{children}</button>,
  Card: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  CardBody: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  Switch: () => null,
  Textarea: () => null,
  Tooltip: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  cn: (...classes: Array<string | undefined | false>) => classes.filter(Boolean).join(' '),
}));

vi.mock('../../services/MCPCacheService', () => ({
  mcpCacheService: {
    syncStatusFromMain: mocks.syncStatusFromMain,
    getMCPStatus: mocks.getMCPStatus,
    getMCPAuthState: mocks.getMCPAuthState,
    isLoadingTools: vi.fn(() => false),
    isAuthenticating: vi.fn(() => false),
    isServerBeingProbed: vi.fn(() => false),
  },
}));

vi.mock('./logMCP', () => ({
  logMCPAction: vi.fn(),
  logMCPAddNew: vi.fn(),
  logMCPDisplay: vi.fn(),
}));

vi.mock('./ConfirmDialog', () => ({
  ConfirmDialog: () => null,
}));

import { MCPSection } from './MCPSection';

function createSettingsPageViewModel(): SettingsPageViewModel {
  return {
    addMCPServerRequest: false,
    mcpConfig: { mcpServers: {} },
    mcpEditing: {
      mode: 'list',
      editingServer: null,
      editingConfig: '',
      showDiscardConfirm: false,
    },
    getVisibleUserMCPServers: () => [],
  } as unknown as SettingsPageViewModel;
}

describe('MCPSection', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    mocks.syncStatusFromMain.mockClear();
    mocks.getMCPStatus.mockReset();
    mocks.getMCPAuthState.mockReset();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('requests the latest MCP status when the page opens', async () => {
    await act(async () => {
      root.render(<MCPSection settingsPageVM={createSettingsPageViewModel()} />);
    });

    expect(mocks.syncStatusFromMain).toHaveBeenCalledOnce();
  });

  it('keeps a same-named user MCP active when an integration is installed', async () => {
    mocks.getMCPStatus.mockReturnValue({
      status: 'success',
      tools: {
        get_issue: {
          name: 'get_issue',
          description: 'Get a GitHub issue',
        },
      },
      error: null,
      summary: {
        loaded_tools: 1,
        unloaded_tools: 0,
      },
    });
    const viewModel = {
      ...createSettingsPageViewModel(),
      mcpConfig: {
        mcpServers: {
          github: { url: 'https://user.github.example/mcp' },
        },
      },
      getVisibleUserMCPServers: () => [
        ['github', { url: 'https://user.github.example/mcp' }],
      ],
      isOverriddenByPlugin: () => true,
      isExpanded: () => false,
    } as unknown as SettingsPageViewModel;

    await act(async () => {
      root.render(<MCPSection settingsPageVM={viewModel} />);
    });

    expect(container.textContent).toContain('1 tool enabled');
    expect(container.textContent).not.toContain('Overridden by integration');
  });

  it('keeps the Connect action for a standalone HTTPS MCP that requires OAuth', async () => {
    mocks.getMCPAuthState.mockReturnValue({
      status: 'available',
      authKind: 'httpOAuth',
      supportsAuth: true,
      message: 'Authentication required',
    });
    const viewModel = {
      ...createSettingsPageViewModel(),
      mcpConfig: {
        mcpServers: {
          linear: { url: 'https://mcp.linear.example/mcp' },
        },
      },
      getVisibleUserMCPServers: () => [
        ['linear', { url: 'https://mcp.linear.example/mcp' }],
      ],
      isExpanded: () => false,
    } as unknown as SettingsPageViewModel;

    await act(async () => {
      root.render(<MCPSection settingsPageVM={viewModel} />);
    });

    expect(container.textContent).toContain('Connect');
  });
});
