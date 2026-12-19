import { LogEntry } from '@/services/LogEntry';
import { telemetryService } from '@/services/TelemetryService';
import { getStartupLifecycleId, isManagerWindow } from '@/utils/windowRuntime';

export type ManagerStartupTelemetryStatus = 'start' | 'end' | 'error' | 'mark';

type ManagerStartupTelemetryExt = Record<string, string | number | boolean | null | undefined>;

const startupTelemetryId =
  getStartupLifecycleId() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const startupBaseMs = performance.now();
let paintTelemetryStarted = false;

const nowMs = (): number => performance.now();

const elapsedMs = (): number => Math.round(nowMs() - startupBaseMs);

const truncateValue = (value: string, maxLength: number): string =>
  value.length > maxLength ? `${value.slice(0, maxLength)}...` : value;

function getErrorExt(error: unknown): ManagerStartupTelemetryExt {
  if (error instanceof Error) {
    return {
      error_name: error.name,
      error_message: truncateValue(error.message, 200),
    };
  }
  return {
    error_message: truncateValue(String(error), 200),
  };
}

export function logManagerStartupStage(
  stage: string,
  status: ManagerStartupTelemetryStatus,
  ext: ManagerStartupTelemetryExt = {},
): void {
  if (!isManagerWindow()) return;

  try {
    telemetryService.log(LogEntry.managerPanel, {
      from: 'manager',
      page: 'manager',
      type: 'display',
      target: 'manager_startup_stage',
      ext: {
        startup_id: startupTelemetryId,
        metric_version: 2,
        stage,
        status,
        elapsed_ms: elapsedMs(),
        ...ext,
      },
    });
  } catch (error) {
    console.warn('Manager startup telemetry error:', error);
  }
}

export function startManagerStartupPaintTelemetry(): void {
  if (!isManagerWindow() || paintTelemetryStarted) return;
  paintTelemetryStarted = true;

  const reportFirstContentfulPaint = (entry: PerformanceEntry): void => {
    logManagerStartupStage('first_contentful_paint', 'mark', {
      browser_start_ms: Math.round(entry.startTime),
    });
  };

  const existingEntry = performance.getEntriesByName('first-contentful-paint', 'paint')[0];
  if (existingEntry) {
    reportFirstContentfulPaint(existingEntry);
    return;
  }

  if (!PerformanceObserver.supportedEntryTypes.includes('paint')) return;

  const observer = new PerformanceObserver(list => {
    const entry = list.getEntriesByName('first-contentful-paint')[0];
    if (!entry) return;

    observer.disconnect();
    reportFirstContentfulPaint(entry);
  });
  observer.observe({ type: 'paint', buffered: true });
}

export async function measureManagerStartupStage<T>(
  stage: string,
  operation: () => Promise<T>,
  ext: ManagerStartupTelemetryExt = {},
): Promise<T> {
  const startMs = nowMs();
  logManagerStartupStage(stage, 'start', ext);
  try {
    const result = await operation();
    logManagerStartupStage(stage, 'end', {
      ...ext,
      duration_ms: Math.round(nowMs() - startMs),
    });
    return result;
  } catch (error) {
    logManagerStartupStage(stage, 'error', {
      ...ext,
      duration_ms: Math.round(nowMs() - startMs),
      ...getErrorExt(error),
    });
    throw error;
  }
}
