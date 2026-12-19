import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PreviewLoadingState } from './PreviewLoadingState';

describe('PreviewLoadingState', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      media: '(prefers-reduced-motion: reduce)',
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    vi.restoreAllMocks();
    container.remove();
  });

  it('does not paint an opaque background behind the skeleton', () => {
    act(() => {
      root.render(<PreviewLoadingState />);
    });

    const skeleton = container.querySelector<HTMLElement>('.verdent-preview-skeleton');
    expect(skeleton).toBeTruthy();
    expect(skeleton?.style.backgroundColor).toBe('');
  });

  it('keeps error copy visible without a background fill', () => {
    act(() => {
      root.render(<PreviewLoadingState state='error' message='Preview failed to start' />);
    });

    const skeleton = container.querySelector<HTMLElement>('.verdent-preview-skeleton');
    expect(skeleton?.style.backgroundColor).toBe('');
    expect(container.textContent).toContain('Preview failed to start');
  });

  it('can show a friendly loading message without switching to error state', () => {
    act(() => {
      root.render(<PreviewLoadingState message='Preview is still being prepared.' />);
    });

    const skeleton = container.querySelector<HTMLElement>('.verdent-preview-skeleton');
    expect(skeleton?.dataset.state).toBe('loading');
    expect(container.textContent).toContain('Preview is still being prepared.');
  });

  it('shows the default building copy in building state', () => {
    act(() => {
      root.render(<PreviewLoadingState state='building' />);
    });

    const skeleton = container.querySelector<HTMLElement>('.verdent-preview-skeleton');
    expect(skeleton?.dataset.state).toBe('building');
    expect(container.textContent).toContain('Building your app...');
  });
});
