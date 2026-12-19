import { buildChatTelemetryAction } from '@/components/ChatMessage/utils/chatTelemetryAction';
import { telemetryService } from '@/services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';
import { TelemetryContext } from '@/utils/telemetryUtils';

export type CodeSource =
  | 'home_first_welcome'
  | 'home'
  | 'chat'
  | 'home_history_list'
  | 'history_list'
  | 'home_try';

export type CodeClickTarget = 'open_in_editor' | 'open_in_editor_by_eye' | 'open_filelink_changes';

export const logCodeClick = async (
  ctx: TelemetryContext,
  target: CodeClickTarget,
  source: CodeSource = 'home',
) => {
  try {
    telemetryService.log(
      LogEntry.code,
      await buildChatTelemetryAction(ctx, 'click', target, { source }),
    );
  } catch (error) {
    console.warn('[Telemetry] Code click log failed:', error);
  }
};
