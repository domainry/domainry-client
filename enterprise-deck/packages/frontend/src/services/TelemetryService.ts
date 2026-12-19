import type { ActionData } from '@verdent/log-sdk';

import { ipcService } from './IPCService';

type TelemetryLogOptions = { log_type?: number; sid?: string; user_id?: number | string };

export interface TelemetryServiceAPI {
  log(et_id: number, action: Omit<ActionData, 'source'>, options?: TelemetryLogOptions): void;
  show(action: ActionData, options?: TelemetryLogOptions): void;
  bizLog(level: string, target: string, ext?: Record<string, string | number | boolean | null>): void;
  setUserKey(key: string): void;
  unSetUserKey(): void;
}

function createDesktopTelemetryProxy(): TelemetryServiceAPI {
  return {
    log(et_id, action, options) {
      if (options) {
        ipcService.telemetry.log(et_id, action, options);
      } else {
        ipcService.telemetry.log(et_id, action);
      }
    },
    show(action, options) {
      if (options) {
        ipcService.telemetry.show(action, options);
      } else {
        ipcService.telemetry.show(action);
      }
    },
    bizLog(level, target, ext) {
      ipcService.telemetry.bizLog(level, target, ext);
    },
    setUserKey() {
      // Desktop: managed by main process TelemetryProvider
    },
    unSetUserKey() {
      // Desktop: managed by main process TelemetryProvider
    },
  };
}

export const telemetryService: TelemetryServiceAPI = createDesktopTelemetryProxy();
