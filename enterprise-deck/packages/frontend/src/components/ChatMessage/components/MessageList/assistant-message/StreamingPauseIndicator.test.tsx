import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import type {
  AgentWorkingTreeData,
  AgentWorkingTreeToolCallMessage,
  AgentWorkingTreeViewMessage,
  AgentWorkingTreeWorkingInfoMessage,
} from '@verdent/shared';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AnimationProvider } from '@/contexts/AnimationContext';
import {
  hasActiveInlineLoadingFeedback,
  hasEmbeddedPauseFeedback,
  STREAMING_PAUSE_DELAY_MS,
  StreamingPauseIndicator,
} from './StreamingPauseIndicator';
import {
  StreamingSegmentTimelineProvider,
  StreamingTimelineReveal,
} from './StreamingTextSegments';

vi.mock('@/components/ShinyText', () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <span data-testid='shiny-text'>{children}</span>
  ),
}));

function textMessage(text: string): AgentWorkingTreeViewMessage {
  return {
    id: 'message',
    type: 'view',
    parentToolUseId: null,
    textType: 'text',
    status: 'streaming',
    text,
  };
}

function thinkingMessage(
  text: string,
  status: AgentWorkingTreeViewMessage['status'] = 'streaming',
): AgentWorkingTreeViewMessage {
  return {
    id: 'thinking',
    type: 'view',
    parentToolUseId: null,
    textType: 'thinking',
    status,
    text,
  };
}

function toolMessage(
  toolStatus: AgentWorkingTreeToolCallMessage['toolStatus'],
  childTree?: AgentWorkingTreeData,
  id = 'tool',
  toolName = 'file_read',
): AgentWorkingTreeToolCallMessage {
  return {
    id,
    type: 'toolCall',
    parentToolUseId: null,
    toolName,
    toolInput: null,
    toolStatus,
    childTree,
  };
}

function workingInfoMessage(
  infoType: AgentWorkingTreeWorkingInfoMessage['info']['type'],
): AgentWorkingTreeWorkingInfoMessage {
  return {
    id: 'working',
    type: 'workingInfo',
    info: { type: infoType },
  };
}

function tree(messages: AgentWorkingTreeData['messages']): AgentWorkingTreeData {
  return { id: 'root', messages, todos: [] };
}

describe('StreamingPauseIndicator', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers();
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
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

  const renderIndicator = async (value: AgentWorkingTreeData, active: boolean) => {
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <AnimationProvider enabled={false}>
            <StreamingPauseIndicator tree={value} active={active} />
          </AnimationProvider>
        </I18nProvider>,
      );
    });
  };

  it('does not show before the stream has produced content', async () => {
    await renderIndicator(tree([]), true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(STREAMING_PAUSE_DELAY_MS);
    });

    expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).toBeNull();
  });

  it('shows a shiny generating hint after active streaming pauses', async () => {
    await renderIndicator(tree([textMessage('partial')]), true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(STREAMING_PAUSE_DELAY_MS - 1);
    });
    expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="shiny-text"]')).not.toBeNull();
  });

  it('hides immediately when new streamed content arrives', async () => {
    await renderIndicator(tree([textMessage('partial')]), true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(STREAMING_PAUSE_DELAY_MS);
    });
    expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).not.toBeNull();

    await renderIndicator(tree([textMessage('partial update')]), true);

    expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).toBeNull();
  });

  it('removes the hint when streaming completes', async () => {
    const activeTree = tree([textMessage('partial')]);
    await renderIndicator(activeTree, true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(STREAMING_PAUSE_DELAY_MS);
    });
    expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).not.toBeNull();

    await renderIndicator(activeTree, false);

    expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).toBeNull();
  });

  it('keeps the generic hint mutually exclusive with visible thinking feedback', async () => {
    const value = tree([thinkingMessage('I am checking the project')]);
    expect(hasActiveInlineLoadingFeedback(value)).toBe(true);

    await renderIndicator(value, true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(STREAMING_PAUSE_DELAY_MS * 2);
    });

    expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).toBeNull();
  });

  it('lets a trailing steer header own the loading feedback', async () => {
    const value = tree([
      {
        id: 'steer',
        type: 'userSteer',
        msgId: 'steer',
        message: { mode: 'normal', content: [] },
      },
    ]);
    expect(hasActiveInlineLoadingFeedback(value)).toBe(true);

    await renderIndicator(value, true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(STREAMING_PAUSE_DELAY_MS * 2);
    });

    expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).toBeNull();
  });

  it('waits for locally scheduled streaming reveals before starting the pause fallback', async () => {
    const value = tree([textMessage('partial')]);
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <AnimationProvider enabled>
            <StreamingSegmentTimelineProvider>
              {Array.from({ length: 20 }, (_, index) => (
                <StreamingTimelineReveal key={index} preserveOrder>
                  segment {index}
                </StreamingTimelineReveal>
              ))}
              <StreamingPauseIndicator tree={value} active />
            </StreamingSegmentTimelineProvider>
          </AnimationProvider>
        </I18nProvider>,
      );
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(STREAMING_PAUSE_DELAY_MS);
    });
    expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).not.toBeNull();
  });

  it.each(['streaming', 'calling'] as const)(
    'keeps the generic hint mutually exclusive with a %s tool',
    async toolStatus => {
      const value = tree([toolMessage(toolStatus)]);
      expect(hasActiveInlineLoadingFeedback(value)).toBe(true);

      await renderIndicator(value, true);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(STREAMING_PAUSE_DELAY_MS * 2);
      });

      expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).toBeNull();
    },
  );

  it('shows the generic hint when an active todo row has no shimmer feedback', async () => {
    const value = tree([toolMessage('calling', undefined, 'todo', 'todo_update')]);
    expect(hasActiveInlineLoadingFeedback(value)).toBe(false);

    await renderIndicator(value, true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_199);
    });
    expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });

    expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).not.toBeNull();
    expect(container.textContent).toContain('Generating');
    expect(container.textContent).not.toContain('Generating...');
  });

  it('recognizes a force-loaded file row as existing inline feedback', async () => {
    const value = tree([toolMessage('success', undefined, 'write', 'file_write')]);
    expect(hasActiveInlineLoadingFeedback(value)).toBe(true);

    await renderIndicator(value, true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(STREAMING_PAUSE_DELAY_MS * 2);
    });

    expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).toBeNull();
  });

  it('detects specialized loading feedback in a nested subagent tree', () => {
    const childTree = tree([thinkingMessage('Inspecting the implementation')]);
    const value = tree([toolMessage('success', childTree)]);

    expect(hasActiveInlineLoadingFeedback(value)).toBe(true);
  });

  it('keeps the generic hint mutually exclusive with runtime progress feedback', async () => {
    const value = tree([workingInfoMessage('retrying')]);
    expect(hasActiveInlineLoadingFeedback(value)).toBe(true);

    await renderIndicator(value, true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(STREAMING_PAUSE_DELAY_MS * 2);
    });

    expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).toBeNull();
  });

  it('lets a live aggregate own the pause feedback instead of adding a second row', async () => {
    const value = tree([
      toolMessage('success', undefined, 'read', 'file_read'),
      toolMessage('success', undefined, 'command', 'bash'),
    ]);
    expect(hasEmbeddedPauseFeedback(value)).toBe(true);

    await renderIndicator(value, true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(STREAMING_PAUSE_DELAY_MS * 2);
    });

    expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).toBeNull();
  });

  it('does not treat historical runtime progress as a current loading indicator', async () => {
    const value = tree([workingInfoMessage('retrying'), textMessage('stream resumed')]);
    expect(hasActiveInlineLoadingFeedback(value)).toBe(false);

    await renderIndicator(value, true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(STREAMING_PAUSE_DELAY_MS);
    });

    expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).not.toBeNull();
  });

  it('starts a fresh pause delay after specialized feedback finishes', async () => {
    await renderIndicator(tree([thinkingMessage('Checking')]), true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(STREAMING_PAUSE_DELAY_MS * 2);
    });
    expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).toBeNull();

    await renderIndicator(tree([thinkingMessage('Checking', 'finished')]), true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(STREAMING_PAUSE_DELAY_MS - 1);
    });
    expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(container.querySelector('[data-testid="streaming-pause-indicator"]')).not.toBeNull();
  });
});
