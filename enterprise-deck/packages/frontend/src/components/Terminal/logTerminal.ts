import { telemetryService } from '@/services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';
import { getSimpleTelemetryExt } from '@/utils/telemetryUtils';

export const logTerminalDisplay = () => {
  try {
    telemetryService.log(LogEntry.terminal, {
      from: 'home',
      page: 'terminal',
      type: 'display',
      ext: getSimpleTelemetryExt(),
    });
  } catch (error) {
    console.warn('[Telemetry] Terminal display log failed:', error);
  }
};

export type TerminalClickTarget =
  | 'new_terminal'
  | 'terminal_search'
  | 'kill_terminal'
  | 'hide_panel';

export const logTerminalClick = (target: TerminalClickTarget) => {
  try {
    telemetryService.log(LogEntry.terminal, {
      from: 'home',
      page: 'terminal',
      type: 'click',
      target,
      ext: getSimpleTelemetryExt(),
    });
  } catch (error) {
    console.warn('[Telemetry] Terminal click log failed:', error);
  }
};
