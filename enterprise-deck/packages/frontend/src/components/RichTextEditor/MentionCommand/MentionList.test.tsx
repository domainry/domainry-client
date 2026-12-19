import type React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('@lingui/react', () => ({
  useLingui: () => ({}),
}));

vi.mock('@verdent/design', () => {
  const React = require('react') as typeof import('react');
  return {
    OverlayScroll: React.forwardRef(function OverlayScroll(
      { children }: { children?: React.ReactNode },
      ref: React.ForwardedRef<{ getElement: () => HTMLDivElement | null }>,
    ) {
      const elementRef = React.useRef<HTMLDivElement>(null);
      React.useImperativeHandle(ref, () => ({ getElement: () => elementRef.current }));
      return <div ref={elementRef}>{children}</div>;
    }),
    Tooltip: ({
      children,
      content,
      classNames,
      isKeyboardDismissDisabled,
      style,
    }: {
      children?: React.ReactNode;
      content?: React.ReactNode;
      classNames?: { base?: string };
      isKeyboardDismissDisabled?: boolean;
      style?: React.CSSProperties;
    }) => (
      <div
        data-testid='mention-tip-tooltip'
        data-base-class={classNames?.base}
        data-keyboard-dismiss-disabled={isKeyboardDismissDisabled}
        data-z-index={style?.zIndex}
      >
        {children}
        <div data-testid='mention-hover-content'>{content}</div>
      </div>
    ),
    Spinner: () => null,
  };
});

vi.mock('@verdent/design/icons', () => {
  const Icon = () => null;
  return {
    AddIcon: Icon,
    CloudIcon: Icon,
    Document3Icon: Icon,
    DocumentIcon: Icon,
    Folder1Icon: Icon,
    Folder2Icon: Icon,
    Folder3Icon: Icon,
    HintiLineIcon: Icon,
    PlanIcon: Icon,
    RepositoryIcon: Icon,
    RobotIcon: Icon,
    SidebarSkillsIcon: Icon,
    SkillsIcon: Icon,
    TerminalIcon: Icon,
  };
});

vi.mock('@verdent/design/v2', () => ({
  Avatar: () => null,
}));

import { MentionList } from './MentionList';

describe('MentionList home row sizing', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('keeps SubAgent at the same 30px minimum height as sibling rows', async () => {
    await act(async () => {
      root.render(
        <MentionList
          items={[
            {
              type: 'home',
              key: 'subagent',
              option: { key: 'subagent', title: 'SubAgent' },
            },
            { type: 'home', key: 'plan', option: { key: 'plan', title: 'Plan' } },
          ]}
          onSelect={vi.fn()}
        />,
      );
    });

    const subagentRow = container.querySelector('[role="option"] [role="button"]');
    const rows = container.querySelectorAll('[role="option"] [role="button"]');

    expect(rows).toHaveLength(2);
    expect(subagentRow?.className).toContain('min-h-[30px]');
    expect(rows[1]?.className).toContain('min-h-[30px]');
    expect(subagentRow?.className).not.toContain('!min-h-[24px]');
  });

  it('uses the elevated compact tip style for mention descriptions', async () => {
    await act(async () => {
      root.render(
        <MentionList
          items={[
            {
              type: 'skill',
              key: 'atlas',
              skill: {
                id: 'atlas',
                name: 'atlas',
                displayName: 'atlas',
                description: 'Control Atlas tabs, bookmarks, and history.',
                score: 1,
                highlights: [],
                source: 'project',
              },
            },
          ]}
          onSelect={vi.fn()}
        />,
      );
    });

    const tipTooltip = container.querySelector('[data-testid="mention-tip-tooltip"]');
    expect(tipTooltip?.getAttribute('data-base-class')).toContain('z-[100003]');
    expect(tipTooltip?.getAttribute('data-keyboard-dismiss-disabled')).toBe('true');
    expect(tipTooltip?.getAttribute('data-z-index')).toBe('100003');

    const hoverContent = container.querySelector('[data-testid="mention-hover-content"]');
    const description = hoverContent?.firstElementChild;
    expect(description?.textContent).toBe('Control Atlas tabs, bookmarks, and history.');
    expect(description?.className).toContain('text-[11px]');
    expect(description?.className).toContain('font-normal');
    expect(description?.className).toContain('leading-4');
  });

  it('opens Knowledge children without selecting the parent scope row', async () => {
    const onSelect = vi.fn();
    const onOpenKnowledgeChildren = vi.fn();

    await act(async () => {
      root.render(
        <MentionList
          items={[
            {
              type: 'knowledge_scope',
              key: 'knowledge:/filez/filez-main/filez-ent',
              knowledge: {
                provider: 'filez',
                sourceId: 'filez-main',
                spaceId: 'filez-ent',
                nodeId: 'filez-ent',
                scope: 'subtree',
                kind: 'space',
                title: 'filez-ent',
                breadcrumb: ['filez-ent'],
                path: {
                  value: '/filez/filez-main/filez-ent',
                  displayValue: '/filez-ent',
                  pathKey: '/filez/filez-main/filez-ent',
                  pathHash: 'a'.repeat(64),
                  version: 1,
                  status: 'ready',
                },
                reference: {
                  version: 1,
                  provider: 'filez',
                  sourceId: 'filez-main',
                  spaceId: 'filez-ent',
                  nodeId: 'filez-ent',
                  title: 'filez-ent',
                  scope: 'subtree',
                  pathKey: '/filez/filez-main/filez-ent',
                  pathHash: 'a'.repeat(64),
                  pathVersion: 1,
                  breadcrumb: ['filez-ent'],
                },
                hasChildren: true,
              },
            },
          ]}
          onSelect={onSelect}
          onOpenKnowledgeChildren={onOpenKnowledgeChildren}
        />,
      );
    });

    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('button[aria-label="Browse subfolders"]')
        ?.click();
    });

    expect(onOpenKnowledgeChildren).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();

    await act(async () => {
      container.querySelector<HTMLElement>('[role="option"]')?.click();
    });

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onOpenKnowledgeChildren).toHaveBeenCalledTimes(1);
  });
});
