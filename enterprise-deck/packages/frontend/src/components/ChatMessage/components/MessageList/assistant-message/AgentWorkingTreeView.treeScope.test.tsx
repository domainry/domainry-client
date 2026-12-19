import type { AgentWorkingTreeData, AgentWorkingTreeViewMessage } from '@verdent/shared';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const testState = vi.hoisted(() => ({ lockedScrollerIds: new Set<string>() }));

vi.mock('./WorkingTreeMessageItem', async () => {
  const React = await import('react');

  return {
    WorkingTreeMessageItem: ({
      message,
      thinkingTurnScopeId,
    }: {
      message: AgentWorkingTreeViewMessage;
      thinkingTurnScopeId: string;
    }) => {
      const thinkingScope = `test-conversation-turn-${thinkingTurnScopeId}-thinking-${message.id}`;
      const thinkingScrollerId = `thinking-scroller-${thinkingScope}`;
      const [isExpanded, setIsExpanded] = React.useState(() =>
        testState.lockedScrollerIds.has(thinkingScrollerId),
      );

      return (
        <button
          type='button'
          data-testid={`thinking-block-${thinkingScope}`}
          data-scroller-id={thinkingScrollerId}
          aria-expanded={isExpanded}
          onClick={() => {
            testState.lockedScrollerIds.add(thinkingScrollerId);
            setIsExpanded(true);
          }}
        />
      );
    },
  };
});

import { AgentWorkingTreeView } from './AgentWorkingTreeView';

function thinkingTree(id: string): AgentWorkingTreeData {
  return {
    id,
    messages: [
      {
        id: 'shared-thinking-message',
        type: 'view',
        parentToolUseId: null,
        textType: 'thinking',
        status: 'finished',
        text: 'Plan the implementation',
      } as AgentWorkingTreeViewMessage,
    ],
  };
}

describe('AgentWorkingTreeView tree scope', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    testState.lockedScrollerIds.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('resets thinking expansion and scroll-lock ownership when a same-id message moves to another tree', () => {
    act(() => {
      root.render(<AgentWorkingTreeView tree={thinkingTree('tree-a')} />);
    });

    const treeAThinking = container.querySelector<HTMLButtonElement>(
      '[data-testid="thinking-block-test-conversation-turn-tree-a-thinking-shared-thinking-message"]',
    );
    expect(treeAThinking?.getAttribute('aria-expanded')).toBe('false');

    act(() => {
      treeAThinking?.click();
    });
    expect(treeAThinking?.getAttribute('aria-expanded')).toBe('true');

    act(() => {
      root.render(<AgentWorkingTreeView tree={thinkingTree('tree-b')} />);
    });

    const treeBThinking = container.querySelector<HTMLButtonElement>(
      '[data-testid="thinking-block-test-conversation-turn-tree-b-thinking-shared-thinking-message"]',
    );
    expect(container.querySelector('[data-testid*="tree-a"]')).toBeNull();
    expect(treeBThinking?.getAttribute('aria-expanded')).toBe('false');
    expect(treeBThinking?.dataset.scrollerId).toBe(
      'thinking-scroller-test-conversation-turn-tree-b-thinking-shared-thinking-message',
    );
  });
});
