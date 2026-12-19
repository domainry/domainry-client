import { buildChatTelemetryAction } from '@/components/ChatMessage/utils/chatTelemetryAction';
import { telemetryService } from '@/services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';
import { TelemetryContext } from '@/utils/telemetryUtils';

export type NextActionTrigger = 'pre_turn' | 'post_turn';

export type NextActionClickTarget =
  | 'next_action'
  | 'next_action_edit'
  | 'code_review'
  | 'code_review_edit'
  | 'skill'
  | 'skill_edit'
  | 'task_changes'
  | 'integration'
  | 'ask_user_confirmation';

export const logNextActionDisplay = async (
  ctx: TelemetryContext,
  nextActionList: string[],
  actionTypes?: string[],
  trigger: NextActionTrigger = 'post_turn',
) => {
  try {
    telemetryService.log(
      LogEntry.nextAction,
      await buildChatTelemetryAction(ctx, 'display', 'next_action', {
        trigger,
        next_action_list: nextActionList,
        action_types: actionTypes,
      }),
    );
  } catch (error) {
    console.warn('Next action display telemetry error:', error);
  }
};

export const logNextActionClick = async (
  ctx: TelemetryContext,
  target: NextActionClickTarget,
  prompt: string,
  trigger: NextActionTrigger = 'post_turn',
) => {
  try {
    telemetryService.log(
      LogEntry.nextAction,
      await buildChatTelemetryAction(ctx, 'click', target, {
        trigger,
        input: prompt,
      }),
    );
  } catch (error) {
    console.warn('Next action click telemetry error:', error);
  }
};
