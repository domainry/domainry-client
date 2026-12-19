import React, { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDeferredMeasurement } from './useDeferredMeasurement';

function MeasurementProbe({
  defer,
  trigger,
  onMeasure,
  requestCount = 1,
}: {
  defer: boolean;
  trigger: number;
  onMeasure: () => void;
  requestCount?: number;
}) {
  const scheduleMeasurement = useDeferredMeasurement({
    defer,
    measure: onMeasure,
  });

  useEffect(() => {
    for (let index = 0; index < requestCount; index++) {
      scheduleMeasurement();
    }
  }, [requestCount, scheduleMeasurement, trigger]);

  return null;
}

describe('useDeferredMeasurement', () => {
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

  it('holds measurement while deferred and flushes once after defer ends', async () => {
    const onMeasure = vi.fn();

    await act(async () => {
      root.render(<MeasurementProbe defer trigger={1} onMeasure={onMeasure} />);
    });
    await act(async () => {
      vi.runAllTimers();
    });

    expect(onMeasure).not.toHaveBeenCalled();

    await act(async () => {
      root.render(<MeasurementProbe defer={false} trigger={1} onMeasure={onMeasure} />);
    });
    await act(async () => {
      vi.runAllTimers();
    });

    expect(onMeasure).toHaveBeenCalledTimes(1);
  });

  it('coalesces multiple measurement requests into one frame', async () => {
    const onMeasure = vi.fn();

    await act(async () => {
      root.render(
        <MeasurementProbe defer={false} trigger={1} onMeasure={onMeasure} requestCount={3} />,
      );
    });
    await act(async () => {
      vi.runAllTimers();
    });

    expect(onMeasure).toHaveBeenCalledTimes(1);
  });
});
