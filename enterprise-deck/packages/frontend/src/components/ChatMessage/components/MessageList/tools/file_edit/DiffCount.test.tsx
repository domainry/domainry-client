import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DiffCount } from './DiffCount';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('DiffCount', () => {
  let container: HTMLDivElement;
  let root: Root;
  let frameId = 0;
  let frameCallbacks = new Map<number, FrameRequestCallback>();

  const flushAnimationFrame = (timestamp: number) => {
    const callbacks = [...frameCallbacks.values()];
    frameCallbacks.clear();
    callbacks.forEach(callback => callback(timestamp));
  };

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    frameId = 0;
    frameCallbacks = new Map();

    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frameId += 1;
      frameCallbacks.set(frameId, callback);
      return frameId;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      frameCallbacks.delete(id);
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it('increments a running diff before settling on the latest total', () => {
    act(() => {
      root.render(
        <DiffCount
          animate
          diff={{ insertions: 218, deletions: 0, isNew: true }}
        />,
      );
    });

    expect(container.textContent).toBe('+1');

    act(() => flushAnimationFrame(0));
    act(() => flushAnimationFrame(360));

    const intermediateValue = Number(container.textContent?.slice(1));
    expect(intermediateValue).toBeGreaterThan(1);
    expect(intermediateValue).toBeLessThan(218);

    act(() => flushAnimationFrame(720));
    expect(container.textContent).toBe('+218');
  });

  it('shows the final value immediately when the activity is complete', () => {
    act(() => {
      root.render(
        <DiffCount
          diff={{ insertions: 218, deletions: 0, isNew: true }}
        />,
      );
    });

    expect(container.textContent).toBe('+218');
    expect(frameCallbacks.size).toBe(0);
  });
});
