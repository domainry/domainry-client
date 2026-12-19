import type {
  AgentWorkingTreeData,
  AgentWorkingTreeToolCallMessage,
  AgentWorkingTreeViewMessage,
  AgentWorkingTreeWorkingInfoMessage,
} from '@verdent/shared';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('./WorkingTreeMessageItem', () => ({
  WorkingTreeMessageItem: ({ message }: { message: AgentWorkingTreeViewMessage }) => (
    <div data-testid='assistant-text'>{message.text}</div>
  ),
}));

vi.mock('../tools/ToolExpandDisplay', () => ({
  ToolExpandDisplay: ({ tool }: { tool: AgentWorkingTreeToolCallMessage }) => (
    <>
      <div data-testid='tool-row' style={{ paddingBlock: 'var(--tool-row-block-padding, 4px)' }}>
        {tool.toolName}
      </div>
      <div data-testid='tool-card' style={{ padding: '10px 12px' }}>
        permission
      </div>
    </>
  ),
}));

vi.mock('./WorkingInfoItem', () => ({
  WorkingInfoItem: ({ message }: { message: AgentWorkingTreeWorkingInfoMessage }) => (
    <div
      data-testid='working-info-row'
      style={{ paddingBlock: 'var(--tool-row-block-padding, 4px)' }}
    >
      {message.info.type}
    </div>
  ),
}));

import { AgentWorkingTreeView } from './AgentWorkingTreeView';

function tree(messages?: AgentWorkingTreeData['messages']): AgentWorkingTreeData {
  return {
    id: 'tree',
    messages: messages ?? [
      {
        id: 'text',
        type: 'view',
        parentToolUseId: null,
        textType: 'text',
        status: 'finished',
        text: 'Process text',
      },
    ],
    todos: [],
  };
}

describe('AgentWorkingTreeView spacing', () => {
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

  it('uses 6px row padding without an extra trace stack gap', () => {
    act(() => {
      root.render(<AgentWorkingTreeView tree={tree()} layout='trace' />);
    });

    const text = container.querySelector('[data-testid="assistant-text"]');
    expect(container.querySelector('[data-agent-working-tree]')).not.toBeNull();
    const row = text?.closest('[data-activity-row]') as HTMLElement | null;
    const trace = row?.parentElement;
    expect(row?.style.paddingBlock).toBe('var(--tool-row-block-padding, 4px)');
    expect(trace?.classList.contains('gap-1')).toBe(false);
    expect(trace?.classList.contains('gap-2')).toBe(false);
    expect(trace?.style.getPropertyValue('--tool-row-block-padding')).toBe('6px');
  });

  it('uses one shared 8px stack gap for final content modules', () => {
    act(() => {
      root.render(
        <AgentWorkingTreeView
          tree={tree([
            {
              id: 'text',
              type: 'view',
              parentToolUseId: null,
              textType: 'text',
              status: 'finished',
              text: 'Process text',
            },
            {
              id: 'tool',
              type: 'toolCall',
              toolName: 'spawn_subagent',
              toolInput: {},
              toolStatus: 'success',
            },
          ])}
          layout='content'
        />,
      );
    });

    const text = container.querySelector('[data-testid="assistant-text"]');
    expect(text?.parentElement?.classList.contains('py-1')).toBe(false);
    expect(text?.parentElement?.parentElement?.classList.contains('gap-1')).toBe(false);
    const row = text?.closest('[data-activity-row]') as HTMLElement | null;
    expect(row?.style.paddingBlock).toBe('0');
    expect(row?.parentElement?.classList.contains('gap-2')).toBe(true);
    expect(row?.parentElement?.style.getPropertyValue('--tool-row-item-gap')).toBe('8px');
    const tool = container.querySelector('[data-testid="tool-row"]');
    const toolActivityRow = tool?.closest('[data-activity-row]') as HTMLElement | null;
    expect(toolActivityRow?.style.paddingBlock).toBe('0');
    expect(document.head.textContent).toContain('--tool-row-block-padding:0px');
  });

  it('does not stack row and child padding for consecutive content status messages', () => {
    act(() => {
      root.render(
        <AgentWorkingTreeView
          tree={tree([
            {
              id: 'network-retry',
              type: 'workingInfo',
              info: { type: 'retry_by_network' },
            },
            {
              id: 'model-retry',
              type: 'workingInfo',
              info: { type: 'retry_by_err' },
            },
          ])}
          layout='content'
        />,
      );
    });

    const content = container.querySelector('[data-agent-working-tree]');
    const rows = Array.from(content?.querySelectorAll('[data-activity-row]') ?? []);
    const statusMessages = Array.from(
      content?.querySelectorAll('[data-testid="working-info-row"]') ?? [],
    );

    expect(content?.classList.contains('gap-2')).toBe(true);
    expect(rows.map(row => (row as HTMLElement).style.paddingBlock)).toEqual(['0', '0']);
    expect(
      statusMessages.map(message => (message as HTMLElement).style.paddingBlock),
    ).toEqual([
      'var(--tool-row-block-padding, 4px)',
      'var(--tool-row-block-padding, 4px)',
    ]);
    expect(document.head.textContent).toContain('--tool-row-block-padding:0px');
  });

  it('keeps mixed trace rows in one gapless stack', () => {
    act(() => {
      root.render(
        <AgentWorkingTreeView
          tree={tree([
            {
              id: 'text',
              type: 'view',
              parentToolUseId: null,
              textType: 'text',
              status: 'finished',
              text: 'Process text',
            },
            {
              id: 'tool',
              type: 'toolCall',
              toolName: 'todo_update',
              toolInput: {},
              toolStatus: 'success',
            },
            {
              id: 'working',
              type: 'workingInfo',
              info: { type: 'steering' },
            },
          ])}
          layout='trace'
        />,
      );
    });

    const trace = container.querySelector('[data-agent-working-tree]');
    expect(
      Array.from(trace?.children ?? []).map(child =>
        child.querySelector('[data-testid]')?.getAttribute('data-testid'),
      ),
    ).toEqual(['assistant-text', 'tool-row', 'working-info-row']);
    expect(trace?.classList.contains('gap-1')).toBe(false);
    expect(trace?.classList.contains('gap-2')).toBe(false);
    expect(trace?.style.getPropertyValue('--tool-row-block-padding')).toBe('6px');
    expect(trace?.style.getPropertyValue('--tool-row-item-gap')).toBe('12px');
    const toolRow = trace?.querySelector('[data-testid="tool-row"]') as HTMLElement | null;
    expect(toolRow?.style.paddingBlock).toBe('var(--tool-row-block-padding, 4px)');
    expect(document.head.textContent).toContain('--tool-row-block-padding:0px');
    const toolCard = trace?.querySelector('[data-testid="tool-card"]') as HTMLElement | null;
    expect(toolCard ? getComputedStyle(toolCard).paddingTop : undefined).toBe('10px');
    expect(toolCard ? getComputedStyle(toolCard).paddingBottom : undefined).toBe('10px');
    expect(
      Array.from(trace?.querySelectorAll('[data-activity-row]') ?? []).map(
        row => (row as HTMLElement).style.paddingBlock,
      ),
    ).toEqual([
      'var(--tool-row-block-padding, 4px)',
      'var(--tool-row-block-padding, 4px)',
      'var(--tool-row-block-padding, 4px)',
    ]);
  });
});
