import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ViewportCoordinator } from '../coordinator/ViewportCoordinator';
import { type UseVirtualScrollReturn, useVirtualScroll } from './useVirtualScroll';

class ResizeObserverStub {
  static instances: ResizeObserverStub[] = [];

  observed = new Set<Element>();

  constructor(private readonly callback: ResizeObserverCallback) {
    ResizeObserverStub.instances.push(this);
  }

  observe(element: Element) {
    this.observed.add(element);
  }

  unobserve(element: Element) {
    this.observed.delete(element);
  }

  disconnect() {
    this.observed.clear();
  }

  trigger(entries: ResizeObserverEntry[] = []) {
    this.callback(entries, this as unknown as ResizeObserver);
  }
}

function VirtualScrollProbe() {
  useVirtualScroll({
    scrollerId: 'virtual-scroll-test-scroller',
    totalCount: 1,
    turnKeys: ['turn-0'],
    viewKey: 'test-view',
  });

  return <div id="virtual-scroll-test-scroller" />;
}

function VirtualScrollProbeWithApi({
  onReady,
}: {
  onReady: (api: UseVirtualScrollReturn) => void;
}) {
  const api = useVirtualScroll({
    scrollerId: 'virtual-scroll-test-scroller',
    totalCount: 20,
    turnKeys: Array.from({ length: 20 }, (_, index) => `turn-${index}`),
    viewKey: 'test-view',
  });

  React.useEffect(() => {
    onReady(api);
  }, [api, onReady]);

  return (
    <div>
      <div id="virtual-scroll-test-scroller" />
      <div ref={api.contentWrapperRef} />
    </div>
  );
}

function VirtualScrollProbeWithItem() {
  const api = useVirtualScroll({
    scrollerId: 'virtual-scroll-test-scroller',
    totalCount: 1,
    turnKeys: ['turn-0'],
    viewKey: 'test-view',
  });

  return (
    <div>
      <div id="virtual-scroll-test-scroller" />
      <div data-turn-key="turn-0" ref={element => api.measureRef('turn-0', element)} />
    </div>
  );
}

function VirtualScrollProbeWithDataLocate({
  locateKey,
  locateIndex,
}: {
  locateKey: number;
  locateIndex: number;
}) {
  useVirtualScroll({
    scrollerId: 'virtual-scroll-test-scroller',
    totalCount: 20,
    turnKeys: Array.from({ length: 20 }, (_, index) => `turn-${index}`),
    viewKey: 'test-view',
    dataLocateRequest: {
      key: locateKey,
      index: locateIndex,
      scroll: { offset: 120 },
    },
  });

  return <div id="virtual-scroll-test-scroller" />;
}

describe('useVirtualScroll programmatic scroll guard', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers();
    ResizeObserverStub.instances = [];
    vi.stubGlobal('ResizeObserver', ResizeObserverStub);
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback =>
      window.setTimeout(() => callback(performance.now()), 16),
    );
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(id => {
      window.clearTimeout(id);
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
    vi.unstubAllGlobals();
  });

  it('coalesces multiple scroll events into one user-scroll transaction per frame', async () => {
    const dispatchSpy = vi.spyOn(ViewportCoordinator.prototype, 'dispatch');
    await act(async () => {
      root.render(<VirtualScrollProbe />);
    });
    dispatchSpy.mockClear();

    const scroller = document.getElementById('virtual-scroll-test-scroller')!;
    vi.spyOn(scroller, 'clientHeight', 'get').mockImplementation(() => 500);
    vi.spyOn(scroller, 'scrollHeight', 'get').mockImplementation(() => 5000);

    act(() => {
      scroller.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      scroller.scrollTop = 100;
      scroller.dispatchEvent(new Event('scroll', { bubbles: true }));
      scroller.scrollTop = 260;
      scroller.dispatchEvent(new Event('scroll', { bubbles: true }));
    });

    expect(dispatchSpy).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'user-scroll' }));

    await act(async () => {
      vi.advanceTimersByTime(16);
    });

    const userScrollCalls = dispatchSpy.mock.calls.filter(([tx]) => tx.type === 'user-scroll');
    expect(userScrollCalls).toHaveLength(1);
    expect(userScrollCalls[0][0]).toMatchObject({
      type: 'user-scroll',
      scrollTop: 260,
      viewportHeight: 500,
      direction: 'down',
    });
    const intentCalls = dispatchSpy.mock.calls.filter(([tx]) => tx.type === 'user-scroll-intent');
    expect(intentCalls).toHaveLength(1);
    expect(intentCalls[0][0]).toMatchObject({
      type: 'user-scroll-intent',
      scrollTop: 260,
      viewportHeight: 500,
      direction: 'down',
      source: 'scroll',
    });
  });

  it('does not treat unarmed native scroll events as user scroll intent', async () => {
    const dispatchSpy = vi.spyOn(ViewportCoordinator.prototype, 'dispatch');
    await act(async () => {
      root.render(<VirtualScrollProbe />);
    });
    dispatchSpy.mockClear();

    const scroller = document.getElementById('virtual-scroll-test-scroller')!;
    vi.spyOn(scroller, 'clientHeight', 'get').mockImplementation(() => 500);
    vi.spyOn(scroller, 'scrollHeight', 'get').mockImplementation(() => 5000);

    act(() => {
      scroller.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      scroller.dispatchEvent(new Event('pointerup', { bubbles: true }));
      scroller.scrollTop = 260;
      scroller.dispatchEvent(new Event('scroll', { bubbles: true }));
    });

    await act(async () => {
      vi.advanceTimersByTime(16);
    });

    expect(dispatchSpy).not.toHaveBeenCalledWith(expect.objectContaining({
      type: 'user-scroll-intent',
    }));
    expect(dispatchSpy).not.toHaveBeenCalledWith(expect.objectContaining({
      type: 'user-scroll',
    }));
  });

  it('coalesces multiple wheel events into one latest user-scroll-intent transaction per frame', async () => {
    const dispatchSpy = vi.spyOn(ViewportCoordinator.prototype, 'dispatch');
    await act(async () => {
      root.render(<VirtualScrollProbe />);
    });
    dispatchSpy.mockClear();

    const scroller = document.getElementById('virtual-scroll-test-scroller')!;
    vi.spyOn(scroller, 'clientHeight', 'get').mockImplementation(() => 500);
    vi.spyOn(scroller, 'scrollHeight', 'get').mockImplementation(() => 5000);
    scroller.scrollTop = 100;

    act(() => {
      scroller.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 100 }));
      scroller.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 300 }));
    });

    expect(dispatchSpy).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'user-scroll-intent' }));

    await act(async () => {
      vi.advanceTimersByTime(16);
    });

    const intentCalls = dispatchSpy.mock.calls.filter(([tx]) => tx.type === 'user-scroll-intent');
    expect(intentCalls).toHaveLength(1);
    expect(intentCalls[0][0]).toMatchObject({
      type: 'user-scroll-intent',
      scrollTop: 400,
      viewportHeight: 500,
      direction: 'down',
      source: 'wheel',
    });
  });

  it('drops guarded scroll events instead of replaying them as user scroll', async () => {
    const dispatchSpy = vi.spyOn(ViewportCoordinator.prototype, 'dispatch');
    let api: UseVirtualScrollReturn | null = null;
    await act(async () => {
      root.render(<VirtualScrollProbeWithApi onReady={nextApi => { api = nextApi; }} />);
    });

    const scroller = document.getElementById('virtual-scroll-test-scroller')!;
    vi.spyOn(scroller, 'clientHeight', 'get').mockImplementation(() => 500);
    vi.spyOn(scroller, 'scrollHeight', 'get').mockImplementation(() => 5000);
    dispatchSpy.mockClear();

    await act(async () => {
      api!.requestOccurrenceCorrection(40);
    });

    expect(dispatchSpy).toHaveBeenCalledWith(expect.objectContaining({
      type: 'request-occurrence-correction',
      scrollTop: 40,
    }));
    dispatchSpy.mockClear();

    act(() => {
      scroller.scrollTop = 400;
      scroller.dispatchEvent(new Event('scroll', { bubbles: true }));
    });

    expect(dispatchSpy).not.toHaveBeenCalledWith(expect.objectContaining({
      type: 'user-scroll',
    }));

    await act(async () => {
      vi.advanceTimersByTime(16);
    });

    expect(dispatchSpy).not.toHaveBeenCalledWith(expect.objectContaining({
      type: 'user-scroll',
    }));

    await act(async () => {
      vi.advanceTimersByTime(16);
    });

    expect(dispatchSpy).not.toHaveBeenCalledWith(expect.objectContaining({
      type: 'user-scroll',
    }));
  });

  it('scroller ResizeObserver skips initial observe and dispatches viewport metrics on later size changes', async () => {
    const dispatchSpy = vi.spyOn(ViewportCoordinator.prototype, 'dispatch');

    await act(async () => {
      root.render(<VirtualScrollProbe />);
    });

    const scroller = document.getElementById('virtual-scroll-test-scroller')!;
    const viewportObserver = ResizeObserverStub.instances.find(observer => observer.observed.has(scroller));
    expect(viewportObserver).toBeDefined();
    expect(dispatchSpy.mock.calls.some(([tx]) => tx.type === 'viewport-metrics-changed')).toBe(false);

    let width = 320;
    const height = 480;
    vi.spyOn(scroller, 'clientWidth', 'get').mockImplementation(() => width);
    vi.spyOn(scroller, 'clientHeight', 'get').mockImplementation(() => height);
    scroller.scrollTop = 123;

    act(() => {
      viewportObserver!.trigger();
    });

    expect(dispatchSpy).toHaveBeenCalledWith({
      type: 'viewport-metrics-changed',
      scrollTop: 123,
      viewportHeight: 480,
      scrollMargin: 0,
      bottomMargin: 0,
    });

    dispatchSpy.mockClear();
    act(() => {
      viewportObserver!.trigger();
    });
    expect(dispatchSpy).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'viewport-metrics-changed' }));

    width = 360;
    act(() => {
      viewportObserver!.trigger();
    });
    expect(dispatchSpy).toHaveBeenCalledWith(expect.objectContaining({
      type: 'viewport-metrics-changed',
      viewportHeight: 480,
    }));
  });

  it('item ResizeObserver still dispatches ordinary item height measurements', async () => {
    const dispatchSpy = vi.spyOn(ViewportCoordinator.prototype, 'dispatch');

    await act(async () => {
      root.render(<VirtualScrollProbeWithItem />);
    });
    dispatchSpy.mockClear();

    const item = document.querySelector('[data-turn-key="turn-0"]')!;
    const itemObserver = ResizeObserverStub.instances.find(observer => observer.observed.has(item));
    expect(itemObserver).toBeDefined();

    act(() => {
      itemObserver!.trigger([
        {
          target: item,
          borderBoxSize: [{ blockSize: 180 }],
        } as unknown as ResizeObserverEntry,
      ]);
    });

    expect(dispatchSpy).toHaveBeenCalledWith({
      type: 'item-heights-measured',
      entries: [{ key: 'turn-0', height: 180, measurementEpoch: 1 }],
    });
    expect(dispatchSpy).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'viewport-metrics-changed' }));
  });

  it('dispatches a data locate request again when the resolved index changes for the same key', async () => {
    const dispatchSpy = vi.spyOn(ViewportCoordinator.prototype, 'dispatch');

    await act(async () => {
      root.render(<VirtualScrollProbeWithDataLocate locateKey={7} locateIndex={12} />);
    });

    expect(dispatchSpy).toHaveBeenCalledWith({
      type: 'request-locate-index',
      key: 7,
      index: 12,
      offset: 120,
    });
    const initialLocateCount = dispatchSpy.mock.calls.filter(
      ([tx]) => tx.type === 'request-locate-index',
    ).length;

    await act(async () => {
      root.render(<VirtualScrollProbeWithDataLocate locateKey={7} locateIndex={12} />);
    });

    expect(dispatchSpy.mock.calls.filter(([tx]) => tx.type === 'request-locate-index')).toHaveLength(
      initialLocateCount,
    );

    await act(async () => {
      root.render(<VirtualScrollProbeWithDataLocate locateKey={7} locateIndex={11} />);
    });

    expect(dispatchSpy).toHaveBeenCalledWith({
      type: 'request-locate-index',
      key: 7,
      index: 11,
      offset: 120,
    });
  });

});
