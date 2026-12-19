import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ComponentRenderProps } from '../../react';
import { JSONUIProvider, Renderer, type ComponentRegistry } from '../../react';
import { Button } from './Button';
import { Card } from './Card';
import { DataTable } from './DataTable';
import { LineChart } from './LineChart';
import { Tag } from './Tag';

vi.mock('./taskflowScript', () => ({
  useTaskflowScriptClickHandler: () => vi.fn(),
  wrapWithTaskflowTooltip: (node: unknown) => node,
  stripTagPrefix: (label: unknown) => label,
}));

vi.mock('../../../components/HomePage/taskFlowScripts', () => ({
  getTaskFlowScriptIssue: () => null,
}));

// jsdom does not provide ResizeObserver
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

function renderNode(node: React.ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  act(() => {
    root.render(node);
  });

  return { container, root };
}

function cleanupRender(root: Root, container: HTMLDivElement) {
  act(() => {
    root.unmount();
  });
  container.remove();
}

describe('taskflow high-priority props', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('renders Button with secondary sm variant classes', () => {
    const props: ComponentRenderProps = {
      element: {
        type: 'Button',
        props: {
          label: 'Inspect',
          variant: 'secondary',
          size: 'sm',
        },
      },
      spec: { root: 'button', elements: {} },
      emit: () => {},
      on: () => ({ emit: () => {}, shouldPreventDefault: false, bound: false }),
    };

    const { root, container } = renderNode(<Button {...props} />);
    const button = container.querySelector('button');

    expect(button).not.toBeNull();
    expect(button?.className).toContain('bg-black-clear-6-v2');
    expect(button?.className).toContain('h-5');
    expect(button?.textContent).toBe('Inspect');

    cleanupRender(root, container);
  });

  it('renders Card footer and lg padding', () => {
    const props: ComponentRenderProps = {
      element: {
        type: 'Card',
        props: {
          title: 'Card title',
          footer: 'Updated 2m ago',
          padding: 'lg',
        },
      },
      children: <div>Body content</div>,
      spec: { root: 'card', elements: {} },
      emit: () => {},
      on: () => ({ emit: () => {}, shouldPreventDefault: false, bound: false }),
    };

    const { root, container } = renderNode(<Card {...props} />);
    const card = container.firstElementChild as HTMLElement | null;

    expect(card?.className).toContain('px-[16px]');
    expect(card?.className).toContain('py-[12px]');
    expect(container.textContent).toContain('Updated 2m ago');

    cleanupRender(root, container);
  });

  it('renders Card headerExtra, footer children, and configurable gap', () => {
    const registry: ComponentRegistry = {
      Card: Card as unknown as ComponentRegistry[string],
      Tag: Tag as unknown as ComponentRegistry[string],
    };
    const spec = {
      root: 'card',
      elements: {
        card: {
          type: 'Card',
          props: {
            title: 'Card title',
            gap: 'lg',
            headerExtra: ['run-btn'],
            footer: ['footer-action'],
          },
          children: ['body'],
        },
        body: { type: 'Tag', props: { label: 'Body content' } },
        'run-btn': { type: 'Tag', props: { label: 'Run' } },
        'footer-action': { type: 'Tag', props: { label: 'Footer action' } },
      },
    };

    const { root, container } = renderNode(
      <JSONUIProvider registry={registry}>
        <Renderer spec={spec} registry={registry} />
      </JSONUIProvider>,
    );
    const card = container.firstElementChild as HTMLElement | null;

    expect(card?.className).toContain('gap-5');
    expect(container.textContent).toContain('Run');
    expect(container.textContent).toContain('Footer action');

    cleanupRender(root, container);
  });

  it('renders DataTable empty state and rich cells', () => {
    const emptyProps: ComponentRenderProps = {
      element: {
        type: 'DataTable',
        props: {
          columns: [{ key: 'status', label: 'Status' }],
          rows: [],
          emptyMessage: 'Nothing here',
        },
      },
      spec: { root: 'table', elements: {} },
      emit: () => {},
      on: () => ({ emit: () => {}, shouldPreventDefault: false, bound: false }),
    };

    const emptyRender = renderNode(<DataTable {...emptyProps} />);

    expect(emptyRender.container.textContent).toContain('Nothing here');

    cleanupRender(emptyRender.root, emptyRender.container);

    const richProps: ComponentRenderProps = {
      element: {
        type: 'DataTable',
        props: {
          columns: [
            { key: 'name', label: 'Name' },
            { key: 'status', label: 'Status' },
          ],
          columnWidth: {
            name: '200px',
          },
          rows: [
            {
              name: 'Agent',
              status: {
                text: 'Healthy',
                variant: 'success',
              },
            },
          ],
        },
      },
      spec: { root: 'table', elements: {} },
      emit: () => {},
      on: () => ({ emit: () => {}, shouldPreventDefault: false, bound: false }),
    };

    const { root, container } = renderNode(<DataTable {...richProps} />);
    const header = container.querySelector('th');
    const richCell = container.querySelector('td span span');

    expect(header?.getAttribute('style')).toContain('width: 200px');
    expect(richCell?.className).toContain('text-status-success-success-v2');
    expect(richCell?.textContent).toBe('Healthy');

    cleanupRender(root, container);
  });

  it('uses custom LineChart height', () => {
    const props: ComponentRenderProps = {
      element: {
        type: 'LineChart',
        props: {
          labels: ['Mon', 'Tue'],
          height: 180,
          series: [
            {
              label: 'Load',
              data: [1, 2],
            },
          ],
        },
      },
      spec: { root: 'chart', elements: {} },
      emit: () => {},
      on: () => ({ emit: () => {}, shouldPreventDefault: false, bound: false }),
    };

    const { root, container } = renderNode(<LineChart {...props} />);
    const svg = container.querySelector('svg');

    expect(svg?.getAttribute('height')).toBe('180');
    expect(svg?.getAttribute('viewBox')).toBe('0 0 280 180');

    cleanupRender(root, container);
  });
});
