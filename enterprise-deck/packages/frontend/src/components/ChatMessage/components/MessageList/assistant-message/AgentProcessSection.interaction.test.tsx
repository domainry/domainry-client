import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import type {
  AgentWorkingTreeData,
  AgentWorkingTreeToolCallMessage,
  AgentWorkingTreeUserSteerMessage,
  AgentWorkingTreeViewMessage,
} from '@verdent/shared';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AnimationProvider } from '@/contexts/AnimationContext';
import { AgentProcessSection } from './AgentProcessSection';

vi.mock('./AgentWorkingTreeView', () => ({
  AgentWorkingTreeView: ({
    tree,
    layout = 'trace',
    showTrailingSteerLoading = false,
  }: {
    tree: AgentWorkingTreeData;
    layout?: 'trace' | 'content';
    showTrailingSteerLoading?: boolean;
  }) => (
    <div
      data-testid='tree'
      data-layout={layout}
      data-steer-loading={String(showTrailingSteerLoading)}
    >
      {tree.messages.map(message => message.id).join(',')}
    </div>
  ),
}));

vi.mock('../../../hooks/useChatMessageContext', () => ({
  useChatMessageContext: () => ({
    session: null,
    project: null,
    workspace: null,
    managerMode: false,
  }),
}));

vi.mock('./logConvFinish', () => ({
  logConvFinish: vi.fn(),
}));

function textMessage(
  id: string,
  phase?: AgentWorkingTreeViewMessage['phase'],
): AgentWorkingTreeViewMessage {
  return {
    id,
    type: 'view',
    parentToolUseId: null,
    textType: 'text',
    phase,
    status: 'finished',
    text: id,
    startAt: '2026-07-17T03:00:10.000Z',
    endAt: '2026-07-17T03:00:19.000Z',
  };
}

let activeTreeId = 'root';

function tree(messages: AgentWorkingTreeData['messages']): AgentWorkingTreeData {
  return { id: activeTreeId, messages };
}

function clarificationMessage(): AgentWorkingTreeToolCallMessage<'clarification_tool'> {
  return {
    id: 'clarification',
    type: 'toolCall',
    toolName: 'clarification_tool',
    toolInput: null,
    toolStatus: 'calling',
    userPendingStatus: 'pending',
  };
}

function toolMessage(id = 'tool'): AgentWorkingTreeToolCallMessage {
  return {
    id,
    type: 'toolCall',
    toolName: 'file_read',
    toolInput: null,
    toolStatus: 'calling',
  };
}

function thinkingMessage(text: string): AgentWorkingTreeViewMessage {
  return {
    id: 'thinking',
    type: 'view',
    parentToolUseId: null,
    textType: 'thinking',
    status: 'streaming',
    text,
    startAt: '2026-07-17T03:00:10.000Z',
  };
}

function steerMessage(): AgentWorkingTreeUserSteerMessage {
  return {
    id: 'steer',
    type: 'userSteer',
    msgId: 'steer',
    message: {
      mode: 'normal',
      content: [],
    },
  };
}

function silentSteeringMessage(): AgentWorkingTreeData['messages'][number] {
  return {
    id: 'steering',
    type: 'workingInfo',
    info: { type: 'steering' },
  };
}

describe('AgentProcessSection interaction', () => {
  let container: HTMLDivElement;
  let root: Root;
  let treeSequence = 0;

  beforeEach(() => {
    activeTreeId = `root-${++treeSequence}`;
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-17T03:00:10.000Z'));
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    window.sessionStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    window.sessionStorage.clear();
    vi.useRealTimers();
  });

  const renderSection = async (
    messages: AgentWorkingTreeData['messages'],
    status: 'running' | 'success' | 'pending' | 'error' | 'stopped',
    subject?: 'task-updates',
  ) => {
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <AnimationProvider enabled={false}>
            <AgentProcessSection
              tree={tree(messages)}
              status={status}
              startTimestamp={new Date('2026-07-17T03:00:00.000Z').getTime()}
              subject={subject}
            />
          </AnimationProvider>
        </I18nProvider>,
      );
    });
  };

  it('auto-collapses process messages when final output arrives', async () => {
    await renderSection([textMessage('process')], 'running');
    expect(container.textContent).toContain('process');

    await renderSection(
      [textMessage('process'), textMessage('final', 'final')],
      'running',
    );

    expect(container.textContent).not.toContain('process');
    expect(container.textContent).toContain('final');
    expect(container.textContent).toContain('Worked');
  });

  it('waits for the first process event instead of showing a separate running timer', async () => {
    await renderSection([], 'running');

    expect(container.textContent).toBe('');
    expect(container.querySelector('button')).toBeNull();
  });

  it('starts the running timer when the first visible process event arrives', async () => {
    await renderSection([], 'running');
    vi.setSystemTime(new Date('2026-07-17T03:00:48.000Z'));

    await renderSection([toolMessage()], 'running');

    expect(container.textContent).toContain('Working for 1s');
    expect(container.textContent).not.toContain('Working for 48s');
  });

  it('uses task-update review copy for Manager task notifications', async () => {
    await renderSection([], 'running', 'task-updates');

    expect(container.textContent).toContain('Reviewing task updates for');
    expect(container.textContent).not.toContain('Working for');
  });

  it('keeps the running timer when the process section remounts', async () => {
    await renderSection([toolMessage()], 'running');
    expect(window.sessionStorage.length).toBe(1);

    await act(async () => {
      vi.advanceTimersByTime(41_000);
    });
    expect(container.textContent).toContain('Working for 41s');

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <AnimationProvider enabled={false}>
            <AgentProcessSection
              key='after-menu-switch'
              tree={tree([toolMessage()])}
              status='running'
              startTimestamp={new Date('2026-07-17T03:00:00.000Z').getTime()}
            />
          </AnimationProvider>
        </I18nProvider>,
      );
    });

    expect(container.textContent).toContain('Working for 41s');
  });

  it('restores the running timer from session storage after a page reload', async () => {
    const startTimestamp = new Date('2026-07-17T03:00:00.000Z').getTime();
    window.sessionStorage.setItem(
      `verdent:running-process-timer:${activeTreeId}:${startTimestamp}`,
      String(new Date('2026-07-17T03:00:10.000Z').getTime()),
    );
    vi.setSystemTime(new Date('2026-07-17T03:00:51.000Z'));

    await renderSection([toolMessage()], 'running');

    expect(container.textContent).toContain('Working for 41s');
  });

  it('does not count time before streaming thinking becomes renderable', async () => {
    await renderSection([thinkingMessage('')], 'running');

    expect(container.textContent).toBe('');
    expect(container.querySelector('button')).toBeNull();

    vi.setSystemTime(new Date('2026-07-17T03:00:48.000Z'));
    await renderSection([thinkingMessage('Inspecting the current implementation')], 'running');

    expect(container.textContent).toContain('Working for 1s');
    expect(container.textContent).not.toContain('Working for 38s');
    expect(container.textContent).toContain('thinking');
  });

  it('keeps the running timer header above process events', async () => {
    await renderSection([textMessage('process')], 'running');

    const processTree = container.querySelector('[data-testid="tree"]');
    expect(container.textContent).toContain('Working for');
    expect(processTree?.parentElement?.classList.contains('pt-3')).toBe(true);
    expect(processTree?.closest('.agent-process-expandable')).not.toBeNull();
  });

  it('does not invent a reply before a tool when the model did not provide one', async () => {
    await renderSection([toolMessage()], 'running');

    expect(container.textContent).toContain('tool');
  });

  it('keeps the model reply inside the collapsible process summary', async () => {
    await renderSection(
      [textMessage('prelude'), toolMessage(), textMessage('final', 'final')],
      'success',
    );

    expect(container.textContent).not.toContain('prelude');
    expect(container.textContent).toContain('Worked');
    expect(container.textContent).toContain('final');

    await act(async () => {
      container.querySelector('button')?.click();
    });

    const processTree = [...container.querySelectorAll('[data-testid="tree"]')].find(
      element => element.textContent === 'prelude,tool',
    );
    expect(processTree).toBeDefined();
  });

  it('keeps a 16px gap below the collapsed summary divider when final output is visible', async () => {
    await renderSection(
      [textMessage('process'), textMessage('final', 'final')],
      'success',
    );

    const finalTree = [...container.querySelectorAll('[data-testid="tree"]')].find(
      element => element.textContent === 'final',
    );
    expect(finalTree?.parentElement?.classList.contains('pt-4')).toBe(true);
    expect(finalTree?.parentElement?.classList.contains('pt-8')).toBe(false);
    expect(finalTree?.getAttribute('data-layout')).toBe('content');
  });

  it('keeps spacing between expanded process messages and final output', async () => {
    await renderSection(
      [textMessage('process'), textMessage('final', 'final')],
      'success',
    );

    await act(async () => {
      container.querySelector('button')?.click();
    });

    const processTree = [...container.querySelectorAll('[data-testid="tree"]')].find(
      element => element.textContent === 'process',
    );
    const finalTree = [...container.querySelectorAll('[data-testid="tree"]')].find(
      element => element.textContent === 'final',
    );

    expect(processTree).toBeDefined();
    expect(processTree?.getAttribute('data-layout')).toBe('trace');
    expect(finalTree?.parentElement?.classList.contains('pt-4')).toBe(true);
    expect(finalTree?.parentElement?.classList.contains('pt-8')).toBe(false);
  });

  it('starts historical successful turns collapsed', async () => {
    await renderSection(
      [textMessage('process'), textMessage('final', 'final')],
      'success',
    );

    expect(container.textContent).not.toContain('process');
    expect(container.textContent).toContain('final');
  });

  it('reopens process messages if the turn errors after final output', async () => {
    const messages = [textMessage('process'), textMessage('final', 'final')];
    await renderSection(messages, 'success');
    expect(container.textContent).not.toContain('process');

    await renderSection(messages, 'error');

    expect(container.textContent).toContain('process');
    expect(container.textContent).toContain('Work failed');
    expect(container.textContent).not.toContain('after 9s');
  });

  it('shows the opening reply and processed summary while waiting for user input', async () => {
    await renderSection([textMessage('process'), clarificationMessage()], 'pending');

    expect(container.textContent).toContain('process');
    expect(container.textContent).toContain('clarification');
    expect(container.textContent).not.toContain('Waiting for input');
    expect(container.textContent).toContain('Worked');
    expect(container.querySelector('button')?.disabled).toBe(false);
  });

  it('keeps the opening reply visible when a feedback card appears', async () => {
    await renderSection([textMessage('process')], 'running');
    expect(container.textContent).toContain('process');
    expect(container.textContent).toContain('Working for');

    await renderSection([textMessage('process'), clarificationMessage()], 'running');

    expect(container.textContent).toContain('process');
    expect(container.textContent).toContain('clarification');
    expect(container.textContent).toContain('Worked');
    expect(container.querySelector('button')?.disabled).toBe(false);
  });

  it('uses steer messages as boundaries between independently collapsible process sections', async () => {
    await renderSection(
      [textMessage('before-steer'), steerMessage(), textMessage('after-steer')],
      'running',
    );

    expect(container.textContent).not.toContain('before-steer');
    expect(container.textContent).toContain('steer');
    expect(container.textContent).toContain('after-steer');
    expect(container.textContent).toContain('Worked');
    expect(container.textContent).toContain('Working');

    const summaryButtons = [...container.querySelectorAll('button')];
    expect(summaryButtons).toHaveLength(2);
    expect(summaryButtons[0]?.getAttribute('aria-expanded')).toBe('false');
    expect(summaryButtons[1]?.getAttribute('aria-expanded')).toBe('true');

    await act(async () => {
      summaryButtons[0]?.click();
    });

    expect(container.textContent).toContain('before-steer');
    expect(container.textContent).toContain('after-steer');
    expect(summaryButtons[0]?.getAttribute('aria-expanded')).toBe('true');
  });

  it('marks only a trailing running steer as live loading feedback', async () => {
    await renderSection([textMessage('before-steer'), steerMessage()], 'running');

    const steerTree = [...container.querySelectorAll('[data-testid="tree"]')].find(
      element => element.textContent === 'steer',
    );
    expect(steerTree?.getAttribute('data-steer-loading')).toBe('true');

    await renderSection(
      [textMessage('before-steer'), steerMessage(), textMessage('after-steer')],
      'running',
    );

    const historicalSteerTree = [...container.querySelectorAll('[data-testid="tree"]')].find(
      element => element.textContent === 'steer',
    );
    expect(historicalSteerTree?.getAttribute('data-steer-loading')).toBe('false');
  });

  it('keeps a steer loading while the runtime only emits a silent steering marker', async () => {
    await renderSection(
      [textMessage('before-steer'), steerMessage(), silentSteeringMessage()],
      'running',
    );

    const renderedTrees = [...container.querySelectorAll('[data-testid="tree"]')];
    const steerTree = renderedTrees.find(element => element.textContent === 'steer');
    expect(steerTree?.getAttribute('data-steer-loading')).toBe('true');
    expect(renderedTrees.some(element => element.textContent === 'steering')).toBe(false);
  });

  it('does not show a process summary when only a feedback card is present', async () => {
    await renderSection([clarificationMessage()], 'pending');

    expect(container.textContent).toContain('clarification');
    expect(container.textContent).not.toContain('Worked');
    expect(container.textContent).not.toContain('Working');
    expect(container.querySelector('button')).toBeNull();
  });

  it('keeps the same process duration when a completed turn remounts', async () => {
    const processMessage = {
      ...textMessage('process'),
      startAt: '2026-07-17T03:00:10.000Z',
      endAt: '2026-07-17T03:00:12.000Z',
    };
    const finalMessage = {
      ...textMessage('final', 'final'),
      startAt: '2026-07-17T03:00:16.000Z',
      endAt: '2026-07-17T03:00:16.000Z',
    };

    await renderSection([processMessage, finalMessage], 'success');

    expect(container.textContent).toContain('Worked for 6s');
    expect(container.textContent).not.toContain('16s');
  });

  it('keeps the visible duration when completion time predates the visible start', async () => {
    const processMessage = {
      ...textMessage('process'),
      startAt: '2026-07-17T03:00:00.000Z',
    };
    await renderSection([processMessage], 'running');
    expect(container.textContent).toContain('Working for');

    const finalMessage = {
      ...textMessage('final', 'final'),
      startAt: '2026-07-17T03:00:08.000Z',
      endAt: '2026-07-17T03:00:08.000Z',
    };
    await renderSection([processMessage, finalMessage], 'success');

    expect(container.textContent).toContain('Worked for 1s');
    expect(container.textContent).not.toContain('Worked for 8s');
  });
});
