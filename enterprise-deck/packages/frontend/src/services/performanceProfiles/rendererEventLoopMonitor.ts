import {
  PERFORMANCE_PROFILE_POLICY,
} from '@verdent/shared/constants';
import { ipcService } from '../IPCService';

let started = false;

export function startRendererEventLoopMonitor(): void {
  if (started) return;
  started = true;

  const samplingPolicy = PERFORMANCE_PROFILE_POLICY;
  let expectedAt = performance.now() +
    samplingPolicy.detection.rendererHeartbeatIntervalMs;
  let lastWarningReportedAt = 0;
  let lastSignalReportedAt = 0;
  let heartbeatTimer: number | undefined;

  const report = (delayMs: number, source: 'heartbeat' | 'longtask') => {
    const { detection } = samplingPolicy;
    const now = Date.now();
    if (document.visibilityState !== 'visible') return;
    if (delayMs < detection.rendererReportThresholdMs) return;
    const isCaptureSignal = delayMs >= samplingPolicy.admission.rendererSignalThresholdMs;
    const lastReportedAt = isCaptureSignal ? lastSignalReportedAt : lastWarningReportedAt;
    if (now - lastReportedAt < detection.rendererMinReportIntervalMs) return;
    if (isCaptureSignal) lastSignalReportedAt = now;
    else lastWarningReportedAt = now;
    void ipcService.performanceProfiles
      .reportEventLoopDelay({
        observedAt: now,
        delayMs: Math.round(delayMs),
        sampleIntervalMs: detection.rendererHeartbeatIntervalMs,
        source,
        visibilityState: document.visibilityState,
      })
      .catch(() => undefined);
  };

  const heartbeat = () => {
    const { detection } = samplingPolicy;
    const now = performance.now();
    if (document.visibilityState === 'visible') {
      report(Math.max(0, now - expectedAt), 'heartbeat');
    }
    expectedAt = now + detection.rendererHeartbeatIntervalMs;
    heartbeatTimer = window.setTimeout(heartbeat, detection.rendererHeartbeatIntervalMs);
  };

  const resetHeartbeat = () => {
    if (heartbeatTimer !== undefined) window.clearTimeout(heartbeatTimer);
    const { rendererHeartbeatIntervalMs } = samplingPolicy.detection;
    expectedAt = performance.now() + rendererHeartbeatIntervalMs;
    heartbeatTimer = window.setTimeout(heartbeat, rendererHeartbeatIntervalMs);
  };
  resetHeartbeat();

  document.addEventListener('visibilitychange', () => {
    resetHeartbeat();
  });

  if (
    typeof PerformanceObserver !== 'undefined' &&
    PerformanceObserver.supportedEntryTypes.includes('longtask')
  ) {
    const observer = new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        report(entry.duration, 'longtask');
      }
    });
    observer.observe({ entryTypes: ['longtask'] });
  }
}
