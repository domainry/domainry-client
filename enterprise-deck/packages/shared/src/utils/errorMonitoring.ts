export const ERROR_MONITORING_TAGS = {
  deviceId: 'device_id',
  userId: 'user_id',
  runtimeProcess: 'runtime_process',
  productShell: 'product_shell',
} as const;

export type ErrorMonitoringEnvironment = 'development' | 'production' | 'staging';

export interface ErrorMonitoringContext {
  deviceId: string;
  userId: string | null;
  release: string;
  environment: ErrorMonitoringEnvironment;
}

export type DesktopErrorMonitoringContext = ErrorMonitoringContext;

type ErrorMonitoringUserIdentityReporter = (userId: string | null) => void;

let latestUserId: string | null | undefined;
let userIdentityReporter: ErrorMonitoringUserIdentityReporter | undefined;

export function reportErrorMonitoringUserIdentity(userId: string | null): void {
  latestUserId = userId;
  userIdentityReporter?.(userId);
}

export function installErrorMonitoringUserIdentityReporter(
  reporter: ErrorMonitoringUserIdentityReporter,
): () => void {
  userIdentityReporter = reporter;
  if (latestUserId !== undefined) {
    reporter(latestUserId);
  }

  return () => {
    if (userIdentityReporter === reporter) {
      userIdentityReporter = undefined;
    }
  };
}
