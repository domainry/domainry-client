import { LogEntry } from '@/services/LogEntry';
import { telemetryService } from '@/services/TelemetryService';

export type VersionUpdateTipClickTarget = 'later' | 'install';

export function logVersionUpdateTipDisplay(updateVersion: string) {
  try {
    telemetryService.log(LogEntry.versionUpdateTip, {
      from: 'manager',
      page: 'version_update_tip',
      type: 'display',
      ext: {
        update_version: updateVersion,
      },
    });
  } catch (error) {
    console.warn('Version update tip telemetry error:', error);
  }
}

export function logVersionUpdateTipClick(
  target: VersionUpdateTipClickTarget,
  updateVersion: string,
) {
  try {
    telemetryService.log(LogEntry.versionUpdateTip, {
      from: 'manager',
      page: 'version_update_tip',
      type: 'click',
      target,
      ext: {
        update_version: updateVersion,
      },
    });
  } catch (error) {
    console.warn('Version update tip telemetry error:', error);
  }
}
