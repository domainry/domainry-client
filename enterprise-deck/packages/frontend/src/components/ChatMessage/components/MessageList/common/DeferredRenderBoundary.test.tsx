import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DeferredRenderBoundary } from './DeferredRenderBoundary';
import {
  FeedLayoutReadinessProvider,
  useFeedLayoutReadiness,
} from './FeedLayoutReadiness';

describe('DeferredRenderBoundary', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers();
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
    vi.restoreAllMocks();
  });

  it('renders a previously revealed boundary immediately after remount', async () => {
    await act(async () => {
      root.render(
        <DeferredRenderBoundary boundaryKey="remembered-key" idle idleDelayMs={10}>
          <span data-testid="content">content</span>
        </DeferredRenderBoundary>,
      );
    });

    expect(container.querySelector('[data-testid="content"]')).toBeNull();

    await act(async () => {
      vi.runAllTimers();
    });

    expect(container.querySelector('[data-testid="content"]')).not.toBeNull();

    await act(async () => {
      root.render(null);
    });

    await act(async () => {
      root.render(
        <DeferredRenderBoundary boundaryKey="remembered-key" idle idleDelayMs={10}>
          <span data-testid="content">content</span>
        </DeferredRenderBoundary>,
      );
    });

    expect(container.querySelector('[data-testid="content"]')).not.toBeNull();
  });

  it('does not remember revealed boundaries when keepMountedAfterReveal is false', async () => {
    await act(async () => {
      root.render(
        <DeferredRenderBoundary
          boundaryKey="not-remembered-key"
          idle
          idleDelayMs={10}
          keepMountedAfterReveal={false}
        >
          <span data-testid="content">content</span>
        </DeferredRenderBoundary>,
      );
    });

    await act(async () => {
      vi.runAllTimers();
    });

    expect(container.querySelector('[data-testid="content"]')).not.toBeNull();

    await act(async () => {
      root.render(null);
    });

    await act(async () => {
      root.render(
        <DeferredRenderBoundary
          boundaryKey="not-remembered-key"
          idle
          idleDelayMs={10}
          keepMountedAfterReveal={false}
        >
          <span data-testid="content">content</span>
        </DeferredRenderBoundary>,
      );
    });

    expect(container.querySelector('[data-testid="content"]')).toBeNull();
  });

  it('reports layout ready only after deferred boundaries render', async () => {
    function TestFeed() {
      const { layoutReady, providerValue } = useFeedLayoutReadiness('view-1');
      return (
        <FeedLayoutReadinessProvider value={providerValue}>
          <span data-testid="ready">{layoutReady ? 'ready' : 'pending'}</span>
          <DeferredRenderBoundary boundaryKey="pending-key" idle idleDelayMs={10}>
            <span data-testid="content">content</span>
          </DeferredRenderBoundary>
        </FeedLayoutReadinessProvider>
      );
    }

    await act(async () => {
      root.render(<TestFeed />);
    });

    expect(container.querySelector('[data-testid="ready"]')?.textContent).toBe('pending');
    expect(container.querySelector('[data-testid="content"]')).toBeNull();

    await act(async () => {
      vi.runAllTimers();
    });
    await act(async () => {});

    expect(container.querySelector('[data-testid="content"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="ready"]')?.textContent).toBe('ready');
  });

});
