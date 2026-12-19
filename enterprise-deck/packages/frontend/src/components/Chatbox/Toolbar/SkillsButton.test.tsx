import type React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { openMain } = vi.hoisted(() => ({
  openMain: vi.fn(),
}));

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
  useLingui: () => ({}),
}));

vi.mock('@verdent/design/icons', () => ({
  SidebarSkillsIcon: (props: React.SVGProps<SVGSVGElement>) => <svg {...props} />,
}));

vi.mock('@verdent/design/v2', () => ({
  cn: (...classes: Array<string | false | null | undefined>) => classes.filter(Boolean).join(' '),
  Popover: ({
    children,
    placement,
    shouldFlip,
  }: {
    children?: React.ReactNode;
    placement?: string;
    shouldFlip?: boolean;
  }) => (
    <div
      data-testid='popover'
      data-placement={placement}
      data-should-flip={String(shouldFlip)}
    >
      {children}
    </div>
  ),
  PopoverTrigger: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  PopoverContent: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  Tooltip: ({ children, placement }: { children?: React.ReactNode; placement?: string }) => (
    <div data-testid='tooltip' data-placement={placement}>
      {children}
    </div>
  ),
}));

vi.mock('mobx-react-lite', () => ({
  observer: <T,>(component: T) => component,
}));

vi.mock('@/utils/viewport', () => ({
  viewportStore: { isMobile: false },
}));

vi.mock('../../Workbench/WorkbenchModel', () => ({
  workbenchModel: { openMain },
}));

vi.mock('../logChatbox', () => ({
  logInputboxClick: vi.fn(),
}));

vi.mock('./SkillsPopover', () => ({
  SkillsPopover: () => <div>Skills</div>,
}));

import { viewportStore } from '@/utils/viewport';
import type { ChatboxController } from '../ChatboxController';
import { SkillsButton } from './SkillsButton';

describe('SkillsButton', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    openMain.mockClear();
    viewportStore.isMobile = false;
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('prefers opening below and allows flipping above when space is limited', () => {
    act(() => {
      root.render(
        <SkillsButton
          controller={{} as ChatboxController}
          tooltipPlacement='top'
        />,
      );
    });

    const popover = container.querySelector('[data-testid="popover"]');
    const tooltip = container.querySelector('[data-testid="tooltip"]');

    expect(popover?.getAttribute('data-placement')).toBe('bottom-start');
    expect(popover?.getAttribute('data-should-flip')).toBe('true');
    expect(tooltip?.getAttribute('data-placement')).toBe('top-start');
  });

  it('uses the owning surface action when one is provided', () => {
    const onClick = vi.fn();

    act(() => {
      root.render(
        <SkillsButton
          controller={{} as ChatboxController}
          onClick={onClick}
        />,
      );
    });
    act(() => container.querySelector('button')?.click());

    expect(onClick).toHaveBeenCalledOnce();
    expect(openMain).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="popover"]')).toBeNull();
  });

  it('keeps the mobile project navigation when no override is provided', () => {
    viewportStore.isMobile = true;

    act(() => {
      root.render(<SkillsButton controller={{} as ChatboxController} />);
    });
    act(() => container.querySelector('button')?.click());

    expect(openMain).toHaveBeenCalledWith('skills', {});
  });

  it('hides the label when the composer is compact', () => {
    act(() => {
      root.render(<SkillsButton controller={{} as ChatboxController} isCompact />);
    });

    const trigger = container.querySelector('button[aria-label="Skills"]');
    const visibleTrigger = trigger?.querySelector('[data-toolbar-left-visible]');
    expect(visibleTrigger?.textContent).not.toContain('Skills');
    expect(visibleTrigger?.querySelector('svg')).not.toBeNull();
  });
});
