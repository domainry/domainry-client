import { appController } from '@/models/AppController';
import { telemetryService } from '@/services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';

const getSessionId = (): string => {
  return appController.activeProject?.activeSessionId || '';
};

const getConversationId = (): string => {
  return appController.activeProject?.activeSession?.lastTurn?.agentSessionId || '';
};

const getWorkspace = (): string => {
  return (
    appController.activeProject?.activeSession?.workingDir ||
    appController.activeProject?.path ||
    ''
  );
};

export const logFeedbackDisplay = () => {
  try {
    telemetryService.log(LogEntry.feedback, {
      from: 'home',
      page: 'feedback',
      type: 'display',
      ext: {
        session_id: getSessionId(),
        conversation_id: getConversationId(),
        workspace: getWorkspace(),
      },
    });
  } catch (error) {
    console.warn('Feedback display telemetry error:', error);
  }
};

export interface FeedbackInfo {
  imgs: string[];
  text: string;
}

export const logFeedbackSubmit = (feedbackInfo: FeedbackInfo) => {
  try {
    telemetryService.log(LogEntry.feedbackSubmit, {
      from: 'home',
      page: 'feedback',
      type: 'click',
      target: 'submit',
      ext: {
        feedback_info: feedbackInfo,
        session_id: getSessionId(),
        conversation_id: getConversationId(),
        workspace: getWorkspace(),
      },
    });
  } catch (error) {
    console.warn('Feedback submit telemetry error:', error);
  }
};
