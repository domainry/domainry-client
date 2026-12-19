import type { AgentWorkingTreeData } from '@verdent/shared';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SubagentConversationViewport } from './SubagentConversationViewport';

const lockedScrollTops = new Map<string, number>();
const scrollController = {
  getLockedScrollTop: (id: string) => lockedScrollTops.get(id),
  isNodeLocked: (id: string) => lockedScrollTops.has(id),
  lockNodeScrollTop: (id: string, scrollTop: number) => {
    lockedScrollTops.set(id, scrollTop);
  },
  releaseNodeScrollTop: (id: string) => {
    lockedScrollTops.delete(id);
  },
};

vi.mock('../../ChatMessage/hooks/useChatMessageContext', () => ({
  useChatMessageContext: () => ({
    session: { id: 'session-1', scrollController },
  }),
}));

vi.mock(
  '../../ChatMessage/components/MessageList/assistant-message/AgentProcessSection',
  () => ({
    AgentProcessSection: () => <div data-testid='process-content' />,
  }),
);

const tree: AgentWorkingTreeData = {
  id: 'subagent-tree',
  todos: [],
  messages: [],
};

describe('SubagentConversationViewport', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers();
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    lockedScrollTops.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.useRealTimers();
  });

  it('follows streaming content until the user scrolls upward, then resumes at bottom', async () => {
    await act(async () => {
      root.render(
        <SubagentConversationViewport
          sessionId='session-1'
          toolReqId='spawn-1'
          subagentIndex={0}
          scene='subagent'
          tree={tree}
          status='running'
        />,
      );
    });

    const scroller = container.querySelector<HTMLElement>(
      '[data-testid="subagent-conversation-scroller"]',
    );
    expect(scroller).not.toBeNull();
    if (!scroller) return;
    expect(scroller.classList.contains('subagent-conversation-virtualized')).toBe(true);
    const content = scroller.querySelector<HTMLElement>(
      '[data-testid="subagent-conversation-content"]',
    );
    expect(content?.classList.contains('min-w-0')).toBe(true);
    expect(content?.classList.contains('max-w-[832px]')).toBe(true);

    let scrollHeight = 500;
    Object.defineProperty(scroller, 'scrollHeight', {
      configurable: true,
      get: () => scrollHeight,
    });
    Object.defineProperty(scroller, 'clientHeight', {
      configurable: true,
      get: () => 100,
    });

    await act(async () => {
      vi.advanceTimersByTime(20);
    });
    expect(scroller.scrollTop).toBe(400);

    scroller.scrollTop = 240;
    scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -20 }));
    scroller.dispatchEvent(new Event('scroll'));
    await act(async () => {
      vi.advanceTimersByTime(20);
    });
    expect(scroller.scrollTop).toBe(240);

    await act(async () => {
      vi.advanceTimersByTime(600);
    });
    scroller.scrollTop = 400;
    scroller.dispatchEvent(new Event('scroll'));
    scrollHeight = 620;
    await act(async () => {
      vi.advanceTimersByTime(20);
    });
    expect(scroller.scrollTop).toBe(520);
  });
});
