import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import type React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function formatMessage(strings: TemplateStringsArray, values: unknown[]): string {
  return strings.reduce(
    (result, part, index) => result + part + (index < values.length ? String(values[index]) : ''),
    '',
  );
}

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => formatMessage(strings, values),
}));

vi.mock('@lingui/react', () => ({
  Trans: ({ children }: { children: React.ReactNode }) => children,
  useLingui: () => ({}),
}));

vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('@verdent/design/icons', () => ({
  McpIcon: () => <span data-testid='mcp-icon' />,
  ReviseIcon: () => <span data-testid='revise-icon' />,
  SearchIcon: () => <span data-testid='search-icon' />,
  ConnectorsIcon: () => <span data-testid='plugin-fallback-icon' />,
}));

vi.mock('@/components/CodeBlock', () => ({
  CodeBlock: ({ code }: { code: string }) => <pre>{code}</pre>,
}));

vi.mock('../../common', () => ({
  LoadingIcon: () => <span data-testid='loading-icon' />,
}));

vi.mock('../../common/ExpandableWithHeader', () => ({
  ExpandableWithHeader: ({
    defaultIcon,
    iconAfterDisclosure,
    renderLabel,
    expanded,
    onExpandChange,
    children,
  }: {
    defaultIcon: React.ReactNode;
    iconAfterDisclosure?: React.ReactNode;
    renderLabel: (expanded: boolean) => React.ReactNode;
    expanded: boolean;
    onExpandChange: (expanded: boolean) => void;
    children?: React.ReactNode;
  }) => (
    <section>
      <button type='button' onClick={() => onExpandChange(!expanded)}>
        {defaultIcon}
        {iconAfterDisclosure ? (
          <span data-testid='icon-after-disclosure'>{iconAfterDisclosure}</span>
        ) : null}
        <span data-testid='tool-label'>{renderLabel(expanded)}</span>
      </button>
      {expanded ? children : null}
    </section>
  ),
}));

vi.mock('../../common/SolidToolWrapper', () => ({
  SolidToolWrapper: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const mocks = vi.hoisted(() => ({
  load: vi.fn(async () => undefined),
  catalog: [
    {
      toolkitSlug: 'notion',
      displayName: 'Notion',
      logo: 'https://cdn.example.com/notion.png',
    },
  ],
}));

vi.mock('@/models/AppController', () => ({
  appController: {
    user: {
      userId: 'user-1',
    },
  },
}));

vi.mock('@/models/IntegrationCatalogModel', () => ({
  getIntegrationCatalogModel: () => ({
    catalog: mocks.catalog,
    load: mocks.load,
  }),
}));

vi.mock('@/components/SettingsPage/pluginConstants', () => ({
  getPluginIcon: (plugin: { logo?: string }) => plugin.logo ?? '',
}));

vi.mock('@/components/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light' }),
}));

import { DynamicToolInvoke, DynamicToolSearch } from './DynamicTool';

function makeTool(
  toolName: string,
  toolInput: Record<string, unknown>,
  toolStatus: AgentWorkingTreeToolCallMessage['toolStatus'],
  toolResult = '',
): AgentWorkingTreeToolCallMessage {
  return {
    id: `${toolName}-${toolStatus}`,
    type: 'toolCall',
    toolName,
    toolInput,
    toolStatus,
    toolResult,
  } as unknown as AgentWorkingTreeToolCallMessage;
}

describe('DynamicTool feed renderers', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    mocks.load.mockClear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it.each([
    [['composio'], 'calling', 'Searching connector tools'],
    [['composio'], 'success', 'Searched connector tools'],
    [['mcp'], 'calling', 'Searching MCP tools'],
    [['mcp'], 'success', 'Searched MCP tools'],
    [undefined, 'calling', 'Searching connector and MCP tools'],
    [['mcp', 'composio'], 'success', 'Searched connector and MCP tools'],
  ] as const)('renders the source-aware search label for %j in %s', (sources, status, label) => {
    const input = sources ? { query: 'notion', sources: [...sources] } : { query: 'notion' };

    act(() => {
      root.render(<DynamicToolSearch tool={makeTool('tool_search', input, status)} />);
    });

    expect(container.querySelector('[data-testid="tool-label"]')?.textContent).toBe(label);
  });

  it('renders the cached plugin icon and friendly target while preserving expansion content', () => {
    const tool = makeTool(
      'tool_invoke',
      {
        tool_name: 'composio_notion_notion_fetch_all_block_contents',
        arguments_json: '{"page_id":"page-1"}',
      },
      'calling',
      '{"ok":true}',
    );

    act(() => {
      root.render(<DynamicToolInvoke tool={tool} />);
    });

    expect(container.querySelector('[data-testid="tool-label"]')?.textContent).toBe(
      'Notion · Fetch all block contents',
    );
    expect(container.querySelector('img')?.getAttribute('src')).toBe(
      'https://cdn.example.com/notion.png',
    );
    expect(container.querySelector('img')?.classList.contains('size-3')).toBe(true);
    expect(container.querySelector('[data-testid="icon-after-disclosure"]')).toBeNull();
    expect(container.querySelector('[data-testid="loading-icon"]')).toBeNull();
    expect(mocks.load).toHaveBeenCalledOnce();

    act(() => {
      container.querySelector('button')?.click();
    });

    const codeBlocks = [...container.querySelectorAll('pre')].map(element => element.textContent);
    expect(JSON.parse(codeBlocks[0] ?? '')).toEqual(tool.toolInput);
    expect(codeBlocks[1]).toBe('{"ok":true}');
  });

  it('uses the lifecycle display name when runtime resolution replaced the invoke envelope input', () => {
    const tool = {
      ...makeTool(
        'tool_invoke',
        {
          page_url: 'https://app.notion.com/p/page-1',
          recursive: true,
          max_depth: 5,
        },
        'success',
        '{"ok":true}',
      ),
      displayName: 'composio_notion_notion_fetch_all_block_contents',
    };

    act(() => {
      root.render(<DynamicToolInvoke tool={tool} />);
    });

    expect(container.querySelector('[data-testid="tool-label"]')?.textContent).toBe(
      'Notion · Fetch all block contents',
    );
    expect(container.querySelector('img')?.getAttribute('src')).toBe(
      'https://cdn.example.com/notion.png',
    );
  });

  it('restores plugin presentation from a persisted canonical tool name', () => {
    const tool = makeTool(
      'composio_notion_notion_fetch_all_block_contents',
      {
        page_url: 'https://app.notion.com/p/page-1',
        recursive: true,
        max_depth: 5,
      },
      'success',
      '{"ok":true}',
    );

    act(() => {
      root.render(<DynamicToolInvoke tool={tool} />);
    });

    expect(container.querySelector('[data-testid="tool-label"]')?.textContent).toBe(
      'Notion · Fetch all block contents',
    );
    expect(container.querySelector('img')?.getAttribute('src')).toBe(
      'https://cdn.example.com/notion.png',
    );
    expect(container.querySelector('[data-testid="icon-after-disclosure"]')).toBeNull();
  });

  it('renders the MCP icon and a readable MCP target', () => {
    act(() => {
      root.render(
        <DynamicToolInvoke
          tool={makeTool(
            'tool_invoke',
            {
              tool_name: 'mcp_linear_list_issues',
              arguments_json: '{}',
            },
            'success',
          )}
        />,
      );
    });

    expect(container.querySelector('[data-testid="mcp-icon"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="tool-label"]')?.textContent).toBe(
      'Linear list issues',
    );
  });
});
