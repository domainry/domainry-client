import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HorizontalFadeScroll } from './HorizontalFadeScroll';

describe('HorizontalFadeScroll', () => {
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

  it('fades only the edges that still have offscreen content', async () => {
    await act(async () =>
      root.render(
        <HorizontalFadeScroll data-testid='category-scroll'>
          <button type='button'>All</button>
          <button type='button'>Developer Tools</button>
          <button type='button'>Analytics</button>
        </HorizontalFadeScroll>,
      ),
    );

    const scroll = container.querySelector(
      '[data-testid="category-scroll"]',
    ) as HTMLDivElement;
    Object.defineProperties(scroll, {
      clientWidth: { configurable: true, value: 400 },
      scrollWidth: { configurable: true, value: 600 },
      scrollLeft: { configurable: true, value: 0, writable: true },
    });

    await act(async () => scroll.dispatchEvent(new Event('scroll', { bubbles: true })));
    expect(scroll.dataset.horizontalScrollFade).toBe('end');
    expect(scroll.style.maskImage).toContain('calc(100% - 64px)');
    expect(scroll.style.maskImage).toContain('transparent 100%');
    expect(container.querySelector('button[aria-label="Scroll categories right"]')).not.toBeNull();

    scroll.scrollLeft = 100;
    await act(async () => scroll.dispatchEvent(new Event('scroll', { bubbles: true })));
    expect(scroll.dataset.horizontalScrollFade).toBe('both');
    expect(container.querySelector('button[aria-label="Scroll categories left"]')).not.toBeNull();
    expect(container.querySelector('button[aria-label="Scroll categories right"]')).not.toBeNull();

    scroll.scrollLeft = 200;
    await act(async () => scroll.dispatchEvent(new Event('scroll', { bubbles: true })));
    expect(scroll.dataset.horizontalScrollFade).toBe('start');
    expect(scroll.style.maskImage).toContain('black 64px');
    expect(scroll.style.maskImage).toContain('transparent 0');
    expect(container.querySelector('button[aria-label="Scroll categories right"]')).toBeNull();
    expect(container.querySelector('button[aria-label="Scroll categories left"]')).not.toBeNull();
  });

  it('scrolls in both directions by a mouse-friendly page', async () => {
    await act(async () =>
      root.render(
        <HorizontalFadeScroll data-testid='category-scroll'>
          <button type='button'>All</button>
          <button type='button'>Developer Tools</button>
          <button type='button'>Analytics</button>
        </HorizontalFadeScroll>,
      ),
    );

    const scroll = container.querySelector(
      '[data-testid="category-scroll"]',
    ) as HTMLDivElement;
    const scrollBy = vi.fn();
    Object.defineProperties(scroll, {
      clientWidth: { configurable: true, value: 400 },
      scrollWidth: { configurable: true, value: 600 },
      scrollLeft: { configurable: true, value: 0, writable: true },
      scrollBy: { configurable: true, value: scrollBy },
    });

    await act(async () => scroll.dispatchEvent(new Event('scroll', { bubbles: true })));
    const forwardButton = container.querySelector(
      'button[aria-label="Scroll categories right"]',
    ) as HTMLButtonElement;
    await act(async () => forwardButton.click());

    expect(scrollBy).toHaveBeenCalledWith({ left: 300, behavior: 'smooth' });

    scroll.scrollLeft = 100;
    await act(async () => scroll.dispatchEvent(new Event('scroll', { bubbles: true })));
    const backwardButton = container.querySelector(
      'button[aria-label="Scroll categories left"]',
    ) as HTMLButtonElement;
    await act(async () => backwardButton.click());

    expect(scrollBy).toHaveBeenCalledWith({ left: -300, behavior: 'smooth' });
  });
});
