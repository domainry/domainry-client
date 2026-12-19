import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import type { AgentWorkingTreeToolCallMessage, AgentWorkingTreeViewMessage } from '@verdent/shared';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExplorationGroupMember } from './groupConsecutiveReadonlyTools';
import { ReadonlyGroupContent } from './ReadonlyGroupCard';

vi.mock('@/components/ShinyText', () => ({
  default: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

vi.mock('../common/ExpandableWithHeader', () => ({
  ExpandableWithHeader: ({
    children,
    defaultIcon,
    expanded,
    onExpandChange,
    renderLabel,
  }: {
    children: React.ReactNode;
    defaultIcon: React.ReactNode;
    expanded: boolean;
    onExpandChange: (expanded: boolean) => void;
    renderLabel: (expanded: boolean) => React.ReactNode;
  }) => (
    <section>
      <span data-testid='summary-icon'>{defaultIcon}</span>
      <span data-testid='summary-label'>{renderLabel(expanded)}</span>
      <button data-testid='expand-group' type='button' onClick={() => onExpandChange(!expanded)}>
        expand
      </button>
      {children}
    </section>
  ),
}));

vi.mock('../tools/ToolExpandDisplay', () => ({
  ToolExpandDisplay: () => (
    <>
      <div data-testid='tool' style={{ paddingBlock: 'var(--tool-row-block-padding, 4px)' }}>
        tool
      </div>
      <div data-testid='tool-card' style={{ padding: '11px 12px' }}>
        authorization
      </div>
    </>
  ),
}));

vi.mock('./ThinkingBlock', () => ({
  ThinkingBlock: () => <div>thinking</div>,
}));

describe('ReadonlyGroupContent spacing', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it('uses compact activity density inside an expanded tool group', async () => {
    const tool = {
      id: 'read',
      type: 'toolCall',
      toolName: 'file_read',
      toolInput: { file_path: 'src/example.ts' },
      toolStatus: 'success',
    } as AgentWorkingTreeToolCallMessage;
    const members: ExplorationGroupMember[] = [{ type: 'tool', message: tool }];

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ReadonlyGroupContent members={members} thinkingTurnScopeId='turn-a' />
        </I18nProvider>,
      );
    });

    const content = container.querySelector('section > div');
    expect(content?.classList.contains('readonly-tool-group-content')).toBe(true);
    expect((content as HTMLElement | null)?.style.paddingTop).toBe('3px');
    expect(
      (content as HTMLElement | null)?.style.getPropertyValue('--tool-row-block-padding'),
    ).toBe('3px');
    expect((content as HTMLElement | null)?.style.getPropertyValue('--tool-row-item-gap')).toBe(
      '6px',
    );
    expect(content?.querySelector('.flex.flex-col')).not.toBeNull();
    expect(content?.querySelector('.flex.flex-col.gap-1')).toBeNull();
    const row = container.querySelector('[data-activity-row]') as HTMLElement | null;
    expect(row?.style.paddingBlock).toBe('var(--tool-row-block-padding, 4px)');
    expect(row?.style.paddingBottom).toBe('0px');
    const toolRow = row?.querySelector('[data-testid="tool"]') as HTMLElement | null;
    expect(toolRow?.style.paddingBlock).toBe('var(--tool-row-block-padding, 4px)');
    expect(document.head.textContent).toContain('--tool-row-block-padding:0px');
    const toolCard = row?.querySelector('[data-testid="tool-card"]') as HTMLElement | null;
    expect(toolCard ? getComputedStyle(toolCard).paddingTop : undefined).toBe('11px');
    expect(toolCard ? getComputedStyle(toolCard).paddingBottom : undefined).toBe('11px');
  });

  it('caps expanded content independently of the top-level tool count', async () => {
    const members: ExplorationGroupMember[] = [
      {
        type: 'tool',
        message: {
          id: 'compound-command',
          type: 'toolCall',
          toolName: 'run_shell_command',
          toolInput: { command: 'rg foo src && rg bar src && rg baz src' },
          toolStatus: 'success',
        } as AgentWorkingTreeToolCallMessage,
      },
    ];

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ReadonlyGroupContent members={members} thinkingTurnScopeId='turn-a' />
        </I18nProvider>,
      );
    });

    const scrollContainer = container.querySelector(
      '[data-testid="readonly-tool-group-scroll"]',
    ) as HTMLElement | null;
    expect(scrollContainer?.style.maxHeight).toBe('195px');
  });

  it('anchors to the first row when the list finishes without being expanded', async () => {
    const members: ExplorationGroupMember[] = Array.from({ length: 7 }, (_, index) => ({
      type: 'tool',
      message: {
        id: `read-${index}`,
        type: 'toolCall',
        toolName: 'file_read',
        toolInput: { file_path: `src/example-${index}.ts` },
        toolStatus: 'success',
      } as AgentWorkingTreeToolCallMessage,
    }));

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ReadonlyGroupContent members={members} isLive thinkingTurnScopeId='turn-a' />
        </I18nProvider>,
      );
    });

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ReadonlyGroupContent members={members} thinkingTurnScopeId='turn-a' />
        </I18nProvider>,
      );
    });

    const scrollContainer = container.querySelector(
      '[data-testid="readonly-tool-group-scroll"]',
    ) as HTMLElement;
    Object.defineProperty(scrollContainer, 'scrollHeight', {
      configurable: true,
      get: () => 400,
    });
    scrollContainer.scrollTop = 240;

    const expandButton = container.querySelector<HTMLElement>('[data-testid="expand-group"]');
    await act(async () => expandButton?.click());

    expect(scrollContainer.scrollTop).toBe(0);

    await act(async () => expandButton?.click());
    await act(async () => expandButton?.click());

    expect(scrollContainer.scrollTop).toBe(400);
  });

  it('anchors a live expanded list to the latest row before paint', async () => {
    const members: ExplorationGroupMember[] = Array.from({ length: 7 }, (_, index) => ({
      type: 'tool',
      message: {
        id: `read-${index}`,
        type: 'toolCall',
        toolName: 'file_read',
        toolInput: { file_path: `src/example-${index}.ts` },
        toolStatus: 'success',
      } as AgentWorkingTreeToolCallMessage,
    }));

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ReadonlyGroupContent members={members} isLive />
        </I18nProvider>,
      );
    });

    const scrollContainer = container.querySelector(
      '[data-testid="readonly-tool-group-scroll"]',
    ) as HTMLElement;
    let scrollHeight = 400;
    Object.defineProperty(scrollContainer, 'scrollHeight', {
      configurable: true,
      get: () => scrollHeight,
    });

    await act(async () => {
      container.querySelector<HTMLElement>('[data-testid="expand-group"]')?.click();
    });

    expect(scrollContainer.scrollTop).toBe(400);

    scrollHeight = 520;
    const nextMembers: ExplorationGroupMember[] = [
      ...members,
      {
        type: 'tool',
        message: {
          id: 'read-latest',
          type: 'toolCall',
          toolName: 'file_read',
          toolInput: { file_path: 'src/latest.ts' },
          toolStatus: 'success',
        } as AgentWorkingTreeToolCallMessage,
      },
    ];

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ReadonlyGroupContent members={nextMembers} isLive thinkingTurnScopeId='turn-a' />
        </I18nProvider>,
      );
    });

    expect(scrollContainer.scrollTop).toBe(520);
  });

  it('stops following the latest row after the user interacts with the expanded list', async () => {
    const members: ExplorationGroupMember[] = Array.from({ length: 7 }, (_, index) => ({
      type: 'tool',
      message: {
        id: `read-${index}`,
        type: 'toolCall',
        toolName: 'file_read',
        toolInput: { file_path: `src/example-${index}.ts` },
        toolStatus: 'success',
      } as AgentWorkingTreeToolCallMessage,
    }));

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ReadonlyGroupContent members={members} isLive thinkingTurnScopeId='turn-a' />
        </I18nProvider>,
      );
    });

    const scrollContainer = container.querySelector(
      '[data-testid="readonly-tool-group-scroll"]',
    ) as HTMLElement;
    let scrollHeight = 400;
    Object.defineProperty(scrollContainer, 'scrollHeight', {
      configurable: true,
      get: () => scrollHeight,
    });

    await act(async () => {
      container.querySelector<HTMLElement>('[data-testid="expand-group"]')?.click();
    });

    expect(scrollContainer.scrollTop).toBe(400);

    scrollContainer.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    scrollHeight = 520;

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ReadonlyGroupContent
            isLive
            members={[
              ...members,
              {
                type: 'tool',
                message: {
                  id: 'read-latest',
                  type: 'toolCall',
                  toolName: 'file_read',
                  toolInput: { file_path: 'src/latest.ts' },
                  toolStatus: 'success',
                } as AgentWorkingTreeToolCallMessage,
              },
            ]}
            thinkingTurnScopeId='turn-a'
          />
        </I18nProvider>,
      );
    });

    expect(scrollContainer.scrollTop).toBe(400);
  });

  it('summarizes a mixed known and unknown shell script as commands', async () => {
    const tool = {
      id: 'mixed',
      type: 'toolCall',
      toolName: 'run_shell_command',
      toolInput: { command: 'rg foo src && custom-cli check' },
      toolStatus: 'success',
    } as AgentWorkingTreeToolCallMessage;

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ReadonlyGroupContent
            members={[{ type: 'tool', message: tool }]}
            thinkingTurnScopeId='turn-a'
          />
        </I18nProvider>,
      );
    });

    expect(container.querySelector('[data-testid="summary-label"]')?.textContent).toBe(
      'Ran commands',
    );
  });

  it('omits thinking counts from the summary while keeping thinking blocks', async () => {
    const tool = {
      id: 'read-with-thinking',
      type: 'toolCall',
      toolName: 'file_read',
      toolInput: { file_path: 'src/example.ts' },
      toolStatus: 'success',
    } as AgentWorkingTreeToolCallMessage;
    const thinking = {
      id: 'thinking',
      type: 'view',
      textType: 'thinking',
      text: 'Checking the implementation',
      status: 'finished',
      startAt: '2026-08-05T00:00:00.000Z',
      endAt: '2026-08-05T00:00:07.000Z',
    } as AgentWorkingTreeViewMessage;

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ReadonlyGroupContent
            members={[
              { type: 'tool', message: tool },
              { type: 'thinking', message: thinking },
            ]}
            thinkingTurnScopeId='turn-a'
          />
        </I18nProvider>,
      );
    });

    const summary = container.querySelector('[data-testid="summary-label"]')?.textContent;
    expect(summary).toBe('Explored files');
    expect(summary).not.toMatch(/Thought|thinking|time/i);
    expect(container.textContent).toContain('thinking');
  });
});
