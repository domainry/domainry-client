import * as Sentry from '@sentry/react';
import {
  ERROR_MONITORING_TAGS,
  installErrorMonitoringUserIdentityReporter,
  type ErrorMonitoringContext,
} from '@verdent/shared/utils';

interface BrowserSentryOptions {
  context: ErrorMonitoringContext | null;
  dsn: string;
  productShell: 'cloud' | 'desktop';
  runtimeProcess: 'browser' | 'renderer';
}

let initialized = false;
let latestUserId: string | null | undefined;

function applyUser(userId: string | null): void {
  Sentry.setTag(ERROR_MONITORING_TAGS.userId, userId ?? 'anonymous');
  Sentry.setUser(userId ? { id: userId } : null);
}

installErrorMonitoringUserIdentityReporter(userId => {
  latestUserId = userId;
  if (initialized) {
    applyUser(userId);
  }
});

export function initializeBrowserSentry({
  context,
  dsn,
  productShell,
  runtimeProcess,
}: BrowserSentryOptions): void {
  if (initialized) {
    return;
  }

  Sentry.init({
    dsn,
    sendDefaultPii: true,
    environment: context?.environment,
    release: context?.release,
    initialScope: {
      tags: {
        [ERROR_MONITORING_TAGS.deviceId]: context?.deviceId ?? 'unknown',
        [ERROR_MONITORING_TAGS.userId]: context?.userId ?? 'anonymous',
        [ERROR_MONITORING_TAGS.runtimeProcess]: runtimeProcess,
        [ERROR_MONITORING_TAGS.productShell]: productShell,
      },
    },
    integrations: integrations =>
      integrations
        .filter(integration => integration.name !== 'TryCatch')
        .map(integration => {
          if (integration.name === 'BrowserApiErrors') {
            return Sentry.browserApiErrorsIntegration({
              requestAnimationFrame: false,
              eventTarget: false,
            });
          }
          if (integration.name === 'Breadcrumbs') {
            return Sentry.breadcrumbsIntegration({ dom: false });
          }
          return integration;
        }),
  });

  initialized = true;
  applyUser(latestUserId !== undefined ? latestUserId : context?.userId ?? null);
}
