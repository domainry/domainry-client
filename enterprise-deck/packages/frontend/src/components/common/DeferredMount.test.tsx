import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DeferredMount } from './DeferredMount';

describe('DeferredMount', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers();
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback =>
      window.setTimeout(() => callback(performance.now()), 0),
    );
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(handle => {
      window.clearTimeout(handle);
    });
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

  it('mounts children after the deferred frame', async () => {
    await act(async () => {
      root.render(
        <DeferredMount deferKey='first'>
          <span data-testid='content'>content</span>
        </DeferredMount>,
      );
    });

    expect(container.querySelector('[data-testid="content"]')).toBeNull();

    await act(async () => {
      vi.runAllTimers();
    });

    expect(container.querySelector('[data-testid="content"]')?.textContent).toBe('content');
  });

  it('defers again when the key changes', async () => {
    const renderChild = vi.fn((label: string) => <span data-testid='content'>{label}</span>);

    await act(async () => {
      root.render(
        <DeferredMount deferKey='first'>
          <RenderedChild label='first' renderChild={renderChild} />
        </DeferredMount>,
      );
    });

    expect(renderChild).not.toHaveBeenCalled();

    await act(async () => {
      vi.runAllTimers();
    });

    expect(renderChild).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="content"]')?.textContent).toBe('first');

    await act(async () => {
      root.render(
        <DeferredMount deferKey='second'>
          <RenderedChild label='second' renderChild={renderChild} />
        </DeferredMount>,
      );
    });

    expect(renderChild).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="content"]')).toBeNull();

    await act(async () => {
      vi.runAllTimers();
    });

    expect(renderChild).toHaveBeenCalledTimes(2);
    expect(container.querySelector('[data-testid="content"]')?.textContent).toBe('second');
  });

  it('animates mounted content only when animation is enabled', async () => {
    await act(async () => {
      root.render(
        <DeferredMount
          deferKey='animated'
          delayMs={10}
          animation={{ direction: 'from-right', fade: true }}
        >
          <span data-testid='content'>content</span>
        </DeferredMount>,
      );
    });

    await act(async () => {
      vi.advanceTimersByTime(0);
    });

    expect(container.querySelector('[data-testid="content"]')).toBeNull();

    await act(async () => {
      vi.advanceTimersByTime(10);
    });

    const content = container.querySelector('[data-testid="content"]');
    expect(content?.parentElement).toBe(container);
    expect((content as HTMLElement | null)?.style.opacity).toBe('0');
    expect((content as HTMLElement | null)?.style.transform).toBe('translate3d(8px,0,0)');
    expect((content as HTMLElement | null)?.style.transition).toContain('transform');
    expect((content as HTMLElement | null)?.style.transition).toContain('opacity');
    expect((content as HTMLElement | null)?.style.transition).not.toContain('max-width');
    expect((content as HTMLElement | null)?.style.transition).not.toContain('max-height');

    await act(async () => {
      vi.advanceTimersByTime(0);
    });

    expect((content as HTMLElement | null)?.style.opacity).toBe('1');
    expect((content as HTMLElement | null)?.style.transform).toBe('translate3d(0,0,0)');
  });
});

function RenderedChild({
  label,
  renderChild,
}: {
  label: string;
  renderChild: (label: string) => React.ReactNode;
}) {
  return renderChild(label);
}
