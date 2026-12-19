import { telemetryService } from '@/services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';

export const SKILL_NAME = 'edit-pulse-style';

export const logAi2uiClick = (target: string, ext?: Record<string, unknown>) => {
  try {
    telemetryService.log(LogEntry.managerPanel, {
      from: 'manager',
      page: 'ai2ui',
      type: 'click',
      target,
      ext,
    });
  } catch (error) {
    console.warn('AI2UI click telemetry error:', error);
  }
};
