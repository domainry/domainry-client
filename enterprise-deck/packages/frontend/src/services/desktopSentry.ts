import type { VerdentIPCResponse } from '@verdent/main/types';
import { initializeBrowserSentry } from '@verdent/app-shared-ui/error-monitoring';
import type { DesktopErrorMonitoringContext } from '@verdent/shared/utils';

const SENTRY_DSN =
  'https://ba902c3c96755d613fc3c54474e278da@o4510441904013312.ingest.us.sentry.io/4511103731171328';

interface DesktopIpcWindow extends Window {
  verdentIPC: {
    invoke<T>(channel: string): Promise<VerdentIPCResponse<T>>;
  };
}

async function loadDesktopSentryContext(): Promise<DesktopErrorMonitoringContext> {
  const response = await (
    window as unknown as DesktopIpcWindow
  ).verdentIPC.invoke<DesktopErrorMonitoringContext>('verdent:client:getSentryContext');
  if (!response.success) {
    throw new Error(response.errorMessage ?? 'Failed to load desktop Sentry context');
  }
  return response.data;
}

export async function initializeDesktopSentry(enabled: boolean): Promise<void> {
  if (!enabled) return;
  let context: DesktopErrorMonitoringContext | null = null;
  try {
    context = await loadDesktopSentryContext();
  } catch (error) {
    console.warn('[Sentry] Failed to load desktop correlation context:', error);
  }

  initializeBrowserSentry({
    context,
    dsn: SENTRY_DSN,
    productShell: 'desktop',
    runtimeProcess: 'renderer',
  });
}
