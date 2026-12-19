import { buildChatTelemetryAction } from '@/components/ChatMessage/utils/chatTelemetryAction';
import { telemetryService } from '@/services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';
import { TelemetryContext } from '@/utils/telemetryUtils';

export type ConvFinishTarget =
  | 'conv_finish_copy'
  | 'duplicate_current_workspace'
  | 'duplicate_new_workspace'
  | 'open_result_doc'
  | 'reply'
  | 'replies_top'
  | 'replies_item'
  | 'replies_bottom'
  | 'thinking_process';

export const logConvFinish = async (target: ConvFinishTarget, ctx: TelemetryContext) => {
  try {
    telemetryService.log(
      LogEntry.convFinish,
      await buildChatTelemetryAction(ctx, 'click', target),
    );
  } catch (error) {
    console.warn('Conv finish telemetry error:', error);
  }
};
