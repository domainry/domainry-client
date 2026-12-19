import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import type {
  AgentWorkingTreeData,
  AgentWorkingTreeToolCallMessage,
  AgentWorkingTreeViewMessage,
} from '@verdent/shared';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../tools/ToolExpandDisplay', () => ({
  ToolExpandDisplay: ({
    tool,
    forceLoading,
  }: {
    tool: AgentWorkingTreeToolCallMessage;
    forceLoading?: boolean;
  }) => (
    <div data-testid={`tool-${tool.id}`} data-force-loading={forceLoading || undefined}>
      {`${tool.id}:${tool.toolStatus}:${String(
        (tool.toolInput as { file_path?: string } | null)?.file_path ?? '',
      )}`}
    </div>
  ),
}));

vi.mock('@/components/ShinyText', () => ({
  default: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

vi.mock('@/components/ChatMessage/hooks/useChatMessageContext', () => ({
  useChatMessageContext: () => ({
    project: {},
    workspace: { path: '/workspace' },
    session: {},
    managerMode: false,
  }),
}));

vi.mock('./ThinkingBlock', () => ({
  ThinkingBlock: ({
    content,
    embedded,
    status,
  }: {
    content: string;
    embedded?: boolean;
    status?: AgentWorkingTreeViewMessage['status'];
  }) => (
    <div data-testid='thinking-block' data-status={status}>
      {embedded ? content : 'collapsed thinking'}
    </div>
  ),
}));

import { AgentWorkingTreeView } from './AgentWorkingTreeView';

function tool(
  id: string,
  toolName: string,
  toolStatus: AgentWorkingTreeToolCallMessage['toolStatus'],
  toolInput: AgentWorkingTreeToolCallMessage['toolInput'] = null,
): AgentWorkingTreeToolCallMessage {
  return {
    id,
    type: 'toolCall',
    toolName,
    toolInput,
    toolStatus,
  };
}

function thinking(
  id: string,
  text: string,
  status: AgentWorkingTreeViewMessage['status'] = 'streaming',
): AgentWorkingTreeViewMessage {
  return {
    id,
    type: 'view',
    textType: 'thinking',
    text,
    status,
  };
}

function tree(messages: AgentWorkingTreeData['messages']): AgentWorkingTreeData {
  return {
    id: 'live-tree',
    messages,
  };
}

describe('AgentWorkingTreeView live process grouping', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  const renderTree = (messages: AgentWorkingTreeData['messages'], live = true) => {
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <AgentWorkingTreeView tree={tree(messages)} live={live} />
        </I18nProvider>,
      );
    });
  };

  it('shows the current tool in a stable collapsed activity group', () => {
    renderTree([tool('read', 'file_read', 'success'), tool('bash', 'bash', 'calling')]);

    expect(container.textContent).not.toContain('read:success');
    expect(container.textContent).toContain('Running Command');
    expect(container.querySelector('[data-testid="readonly-tool-group"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="tool-bash"]')).toBeNull();
  });

  it('keeps a lone completed tool standalone while live work may continue', () => {
    renderTree([
      tool('write', 'file_write', 'success', {
        file_path: 'src/app.ts',
        content: 'export {};',
      }),
    ]);

    expect(container.querySelector('[data-testid="readonly-tool-group"]')).toBeNull();
    expect(
      container.querySelector('[data-testid="tool-write"]')?.getAttribute('data-force-loading'),
    ).toBe('true');

    renderTree(
      [
        tool('write', 'file_write', 'success', {
          file_path: 'src/app.ts',
          content: 'export {};',
        }),
      ],
      false,
    );

    expect(container.querySelector('[data-testid="readonly-tool-group"]')).toBeNull();
    expect(
      container.querySelector('[data-testid="tool-write"]')?.getAttribute('data-force-loading'),
    ).toBeNull();
  });

  it('keeps the latest tool label shimmering inside a completed live aggregate', () => {
    renderTree([
      tool('read', 'file_read', 'success'),
      tool('bash', 'bash', 'success'),
    ]);

    expect(container.textContent).toContain('Running Command');
    expect(container.textContent).not.toContain('Generating');
    expect(container.textContent).not.toContain('Read 1 file · Ran 1 command');
    expect(container.querySelectorAll('[data-testid="readonly-tool-group"]')).toHaveLength(1);
  });

  it('uses a readable live label for an MCP call', () => {
    renderTree([
      tool('read', 'file_read', 'success'),
      tool('mcp', 'mcp_figma_get_document_info', 'calling'),
    ]);

    expect(container.textContent).toContain('Using a connected tool');
    expect(container.textContent).not.toContain('mcp_figma_get_document_info');
  });

  it('switches the visible row when the current tool changes', () => {
    renderTree([tool('read', 'file_read', 'success'), tool('bash', 'bash', 'calling')]);

    renderTree([
      tool('read', 'file_read', 'success'),
      tool('bash', 'bash', 'success'),
      tool('web', 'web_search', 'calling'),
    ]);

    expect(container.textContent).not.toContain('read:success');
    expect(container.textContent).not.toContain('bash:success');
    expect(container.textContent).toContain('Searching Web');
    expect(container.querySelectorAll('[data-testid="readonly-tool-group"]')).toHaveLength(1);
  });

  it('keeps the same group expanded while the current tool changes', () => {
    renderTree([tool('read', 'file_read', 'success'), tool('bash', 'bash', 'calling')]);

    const group = container.querySelector('[data-testid="readonly-tool-group"]');
    const header = group?.firstElementChild?.firstElementChild;
    act(() => {
      header?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container.textContent).toContain('read:success');
    expect(container.textContent).toContain('bash:calling');
    expect(
      container.querySelector('[data-testid="tool-bash"]')?.getAttribute('data-force-loading'),
    ).toBe('true');

    renderTree([
      tool('read', 'file_read', 'success'),
      tool('bash', 'bash', 'success'),
      tool('web', 'web_search', 'calling'),
    ]);

    expect(container.textContent).toContain('read:success');
    expect(container.textContent).toContain('bash:success');
    expect(container.textContent).toContain('web:calling');
    expect(
      container.querySelector('[data-testid="tool-web"]')?.getAttribute('data-force-loading'),
    ).toBe('true');
  });

  it('keeps the live expand indicator visible after the activity label', () => {
    renderTree([tool('read', 'file_read', 'success'), tool('bash', 'bash', 'calling')]);

    const group = container.querySelector('[data-testid="readonly-tool-group"]');
    const reservedSlot = group?.querySelector('.expand-indicator-slot');
    expect(reservedSlot).not.toBeNull();
    expect(reservedSlot?.querySelector('.expand-indicator')).not.toBeNull();
    expect(group?.querySelector('.expand-indicator-slot')).toBe(reservedSlot);
    expect(reservedSlot?.previousElementSibling?.classList.contains('label-text')).toBe(true);
  });

  it('keeps a single completed tool standalone', () => {
    renderTree([tool('read', 'file_read', 'success')], false);

    expect(container.querySelector('[data-testid="readonly-tool-group"]')).toBeNull();
    expect(container.querySelector('[data-testid="tool-read"]')).not.toBeNull();
  });

  it('keeps current thinking inside the stable live tool group', () => {
    renderTree([
      tool('read', 'file_read', 'success'),
      tool('bash', 'bash', 'success'),
      thinking('thinking', 'Inspecting the current implementation'),
    ]);

    expect(container.textContent).not.toContain('Inspecting the current implementation');
    expect(container.textContent).toContain('Running Command');
    expect(container.querySelector('[data-testid="readonly-tool-group"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="thinking-block"]')).toBeNull();
  });

  it('switches one live group to the current tool after a stale thinking row', () => {
    renderTree([
      tool('read', 'file_read', 'success'),
      tool('web', 'web_search', 'success'),
      thinking('thinking', '', 'streaming'),
      tool('edit', 'file_edit', 'calling', {
        file_path: 'worldcup/app.js',
        old_string: 'before',
        new_string: 'after',
      }),
    ]);

    expect(container.querySelectorAll('[data-testid="readonly-tool-group"]')).toHaveLength(1);
    expect(container.textContent).toContain('Editing Files');
    expect(container.textContent).not.toContain('Read 1 file · Searched the web');
    expect(container.querySelector('[data-testid="thinking-block"]')).toBeNull();
    expect(container.querySelector('[data-testid="tool-edit"]')).toBeNull();
  });

  it('finishes a stale standalone thinking row after newer output arrives', () => {
    const textMessage: AgentWorkingTreeViewMessage = {
      id: 'answer',
      type: 'view',
      textType: 'text',
      text: 'Moving on to the next step',
      status: 'streaming',
    };

    renderTree([
      thinking('thinking', 'Inspecting the current implementation', 'streaming'),
      textMessage,
    ]);

    expect(
      container.querySelector('[data-testid="thinking-block"]')?.getAttribute('data-status'),
    ).toBe('finished');
  });

  it('finishes historical thinking inside an expanded live group', () => {
    renderTree([
      tool('read', 'file_read', 'success'),
      thinking('thinking', 'Inspecting the current implementation', 'streaming'),
      tool('edit', 'file_edit', 'calling', {
        file_path: 'worldcup/app.js',
        old_string: 'before',
        new_string: 'after',
      }),
    ]);

    const group = container.querySelector('[data-testid="readonly-tool-group"]');
    const header = group?.firstElementChild?.firstElementChild;
    act(() => {
      header?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(
      container.querySelector('[data-testid="thinking-block"]')?.getAttribute('data-status'),
    ).toBe('finished');
  });

  it('merges adjacent file actions when the second action starts', () => {
    renderTree([
      tool('write', 'file_write', 'calling', {
        content: '<html />',
      }),
    ]);

    expect(container.querySelector('[data-testid="readonly-tool-group"]')).toBeNull();
    expect(container.querySelector('[data-testid="tool-write"]')).not.toBeNull();

    renderTree([
      tool('write', 'file_write', 'calling', {
        file_path: '/workspace/snake-game/index.html',
        content: '<html />',
      }),
      tool('write-next', 'file_write', 'calling', {
        file_path: '/workspace/snake-game/style.css',
        content: 'body {}',
      }),
    ]);

    expect(container.querySelector('[data-testid="readonly-tool-group"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="tool-write"]')).toBeNull();
    expect(container.querySelector('[data-testid="tool-write-next"]')).toBeNull();
  });
});
