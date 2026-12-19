import { PERFORMANCE_PROFILE_POLICY } from '@verdent/shared/constants';
import { afterEach, expect, it, vi } from 'vitest';

const { reportEventLoopDelay } = vi.hoisted(() => ({
  reportEventLoopDelay: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../IPCService' , () => ({
  ipcService: { performanceProfiles: { reportEventLoopDelay } },
}));

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('does not let warning throttling hide a capture signal', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-09-09T00:00:00.000Z'));
  let observerCallback: PerformanceObserverCallback | undefined;
  class FakePerformanceObserver {
    static supportedEntryTypes = ['longtask'];
    constructor(callback: PerformanceObserverCallback) {
      observerCallback = callback;
    }
    observe() {}
  }
  vi.stubGlobal('PerformanceObserver', FakePerformanceObserver);
  const { startRendererEventLoopMonitor } = await import('./rendererEventLoopMonitor');

  startRendererEventLoopMonitor();
  const policy = PERFORMANCE_PROFILE_POLICY;
  await vi.advanceTimersByTimeAsync(50);
  expect(reportEventLoopDelay).not.toHaveBeenCalled();
  observerCallback?.({
    getEntries: () => [{ duration: 80 }, { duration: 200 }, { duration: 600 }],
  } as unknown as PerformanceObserverEntryList, {} as PerformanceObserver);

  expect(reportEventLoopDelay).toHaveBeenCalledTimes(2);
  expect(reportEventLoopDelay).toHaveBeenNthCalledWith(1, expect.objectContaining({
    delayMs: 200,
    source: 'longtask',
  }));
  expect(reportEventLoopDelay).toHaveBeenNthCalledWith(2, expect.objectContaining({
    delayMs: 600,
    sampleIntervalMs: policy.detection.rendererHeartbeatIntervalMs,
    source: 'longtask',
  }));
});
