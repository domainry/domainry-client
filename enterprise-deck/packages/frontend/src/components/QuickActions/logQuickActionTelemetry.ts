import { LogEntry } from '@/services/LogEntry';
import { telemetryService } from '@/services/TelemetryService';

export type QuickActionTelemetryContext = {
  from: 'manager' | 'verdent' | 'cloud_agent';
  page: 'manager' | 'task' | 'worker' | 'reply';
  position: 'above_input' | 'below_input';
};

export function logQuickActionClick(
  id: string,
  buttonLabel: string,
  buttonLevel: 1 | 2 | 3,
  rootTarget: string,
  context: QuickActionTelemetryContext,
): void {
  try {
    telemetryService.log(LogEntry.quickAction, {
      from: context.from,
      page: context.page,
      type: 'click',
      target: id,
      ext: {
        position: context.position,
        button_label: buttonLabel,
        button_level: buttonLevel,
        root_target: rootTarget,
      },
    });
  } catch (error) {
    console.warn('Quick action click telemetry error:', error);
  }
}
