import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Spec } from '../core';
import {
  JSONUIProvider,
  Renderer,
  type ComponentRegistry,
  type ComponentRenderProps,
} from './renderer';

const renderedProps: Array<Record<string, unknown>> = [];

function ProbeComponent({ element }: ComponentRenderProps) {
  renderedProps.push(element.props as Record<string, unknown>);
  return null;
}

const registry: ComponentRegistry = {
  probe: ProbeComponent,
};

function renderSpec(spec: Spec) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  act(() => {
    root.render(
      <JSONUIProvider registry={registry} initialState={spec.state}>
        <Renderer spec={spec} registry={registry} />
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

describe('Renderer repeat prop resolution', () => {
  afterEach(() => {
    renderedProps.length = 0;
    document.body.innerHTML = '';
  });

  it('resolves $item props inside repeat scope', () => {
    const spec: Spec = {
      root: 'list',
      state: {
        items: [{ title: 'Alpha' }, { title: 'Beta' }],
      },
      elements: {
        list: {
          type: 'probe',
          repeat: { statePath: '/items' },
          props: {
            title: { $item: 'title' },
          },
        },
      },
    };

    const { root, container } = renderSpec(spec);

    expect(renderedProps).toEqual([{ title: 'Alpha' }, { title: 'Beta' }]);

    cleanupRender(root, container);
  });

  it('supports inline repeat items and keeps $item binding working', () => {
    const spec: Spec = {
      root: 'list',
      elements: {
        list: {
          type: 'probe',
          repeat: {
            items: [{ title: 'Inline Alpha' }, { title: 'Inline Beta' }],
          },
          props: {
            title: { $item: 'title' },
          },
        },
      },
    };

    const { root, container } = renderSpec(spec);

    expect(renderedProps).toEqual([{ title: 'Inline Alpha' }, { title: 'Inline Beta' }]);

    cleanupRender(root, container);
  });

  it('does not create writable bindings for inline repeat items', () => {
    const spec: Spec = {
      root: 'list',
      elements: {
        list: {
          type: 'probe',
          repeat: {
            items: [{ title: 'Inline Alpha' }],
          },
          props: {
            value: { $bindItem: 'title' },
          },
        },
      },
    };

    const { root, container } = renderSpec(spec);

    expect(renderedProps).toEqual([{ value: undefined }]);

    cleanupRender(root, container);
  });

  it('returns null when repeat has neither items nor statePath', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const spec: Spec = {
      root: 'list',
      elements: {
        list: {
          type: 'probe',
          repeat: {},
          props: {
            title: 'unused',
          },
        },
      },
    };

    const { root, container } = renderSpec(spec);

    expect(renderedProps).toEqual([]);

    cleanupRender(root, container);
    errorSpy.mockRestore();
  });

  it('keeps non-repeat prop resolution unchanged', () => {
    const spec: Spec = {
      root: 'single',
      state: {
        title: 'Standalone',
      },
      elements: {
        single: {
          type: 'probe',
          props: {
            title: { $state: '/title' },
          },
        },
      },
    };

    const { root, container } = renderSpec(spec);

    expect(renderedProps).toEqual([{ title: 'Standalone' }]);

    cleanupRender(root, container);
  });
});
