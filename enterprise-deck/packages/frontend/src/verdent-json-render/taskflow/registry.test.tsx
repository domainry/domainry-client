import React, { useState } from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Spec } from '../core';
import { JSONUIProvider, Renderer } from '../react';
import { ALLOWED_COMPONENT_TYPES } from './catalog';

const taskflowRegistry = vi.hoisted(() => ({
  Row: () => null,
  Image: () => null,
  Link: () => null,
  Tag: () => null,
  Button: () => null,
  Board: () => null,
  Column: ({
    element,
    children,
  }: {
    element: { props?: { title?: string } };
    children?: React.ReactNode;
  }) => (
    <div>
      {element.props?.title ? <div className='border-b-[1px]'>{element.props.title}</div> : null}
      {children}
    </div>
  ),
  Card: () => null,
  Badge: () => null,
  TagList: () => null,
  ActionBar: () => null,
  Text: ({ element }: { element: { props?: { content?: string } } }) => (
    <span>{element.props?.content}</span>
  ),
  List: () => null,
  EmptyState: () => null,
  Topology: () => null,
  DataTable: () => null,
  BarChart: () => null,
  DonutChart: () => null,
  TabGroup: () => null,
  TabPanel: () => null,
  ProgressBar: () => null,
  StatCard: () => null,
  Timeline: () => null,
  Callout: () => null,
  Accordion: () => null,
  Divider: () => null,
  CodeBlock: () => null,
  LineChart: () => null,
  StackedBar: () => null,
  KeyValue: () => null,
  Gauge: () => null,
  Iframe: () => null,
}));

vi.mock('./registry', async importOriginal => {
  const actual = await importOriginal<typeof import('./registry')>();

  return {
    ...actual,
    taskflowRegistry,
  };
});

function renderSpec(spec: Spec) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  act(() => {
    root.render(
      <JSONUIProvider registry={taskflowRegistry} initialState={spec.state}>
        <Renderer spec={spec} registry={taskflowRegistry} />
      </JSONUIProvider>,
    );
  });

  return { container, root };
}

function cleanupRender(root: Root, container: HTMLDivElement) {
  act(() => {
    root.unmount();
  });
  container.remove();
}

describe('taskflowRegistry', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('registers review-critical components via taskflow registry module', () => {
    expect(taskflowRegistry).toMatchObject({
      Row: expect.any(Function),
      Image: expect.any(Function),
      Link: expect.any(Function),
      Tag: expect.any(Function),
      Button: expect.any(Function),
    });
  });

  it('keeps registry keys aligned with allowed component types', () => {
    expect(Object.keys(taskflowRegistry).sort()).toEqual([...ALLOWED_COMPONENT_TYPES].sort());
  });

  it('renders Column without header when title is absent', () => {
    const spec: Spec = {
      root: 'column',
      elements: {
        column: {
          type: 'Column',
          props: {},
          children: ['text'],
        },
        text: {
          type: 'Text',
          props: {
            content: 'Child content',
          },
        },
      },
    };

    const { root, container } = renderSpec(spec);

    expect(container.textContent).toContain('Child content');
    expect(container.querySelector('.border-b-\\[1px\\]')).toBeNull();

    cleanupRender(root, container);
  });

  it('renders Column header when title is present', () => {
    const spec: Spec = {
      root: 'column',
      elements: {
        column: {
          type: 'Column',
          props: {
            title: 'In Progress',
          },
          children: ['text'],
        },
        text: {
          type: 'Text',
          props: {
            content: 'Child content',
          },
        },
      },
    };

    const { root, container } = renderSpec(spec);

    expect(container.textContent).toContain('In Progress');
    expect(container.textContent).toContain('Child content');
    expect(container.querySelector('.border-b-\\[1px\\]')).not.toBeNull();

    cleanupRender(root, container);
  });

  it('resets local component state when the render session key changes', () => {
    const stickyRegistry = {
      Sticky: ({ element }: { element: { props?: { label?: string } } }) => {
        const [initialLabel] = useState(() => element.props?.label ?? '');
        return <span data-testid='sticky-label'>{initialLabel}</span>;
      },
    };

    const firstSpec: Spec = {
      root: 'sticky',
      elements: {
        sticky: {
          type: 'Sticky',
          props: {
            label: 'template-a',
          },
        },
      },
      state: {},
    };

    const secondSpec: Spec = {
      root: 'sticky',
      elements: {
        sticky: {
          type: 'Sticky',
          props: {
            label: 'template-b',
          },
        },
      },
      state: {},
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <JSONUIProvider key='template-a' registry={stickyRegistry} initialState={firstSpec.state}>
          <Renderer spec={firstSpec} registry={stickyRegistry} />
        </JSONUIProvider>,
      );
    });

    expect(container.querySelector('[data-testid="sticky-label"]')?.textContent).toBe('template-a');

    act(() => {
      root.render(
        <JSONUIProvider key='template-b' registry={stickyRegistry} initialState={secondSpec.state}>
          <Renderer spec={secondSpec} registry={stickyRegistry} />
        </JSONUIProvider>,
      );
    });

    expect(container.querySelector('[data-testid="sticky-label"]')?.textContent).toBe('template-b');

    cleanupRender(root, container);
  });
});
