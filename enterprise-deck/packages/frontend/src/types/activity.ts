export type ActivityStatus = 'now' | 'reviewing' | 'view result' | 'unknown';

export const DEFAULT_ACTIVITY_URL = 'https://www.verdent.ai/events/build-sprint-2';

export interface ActivityInfo {
  show: boolean;
  activityId: number;
  activityStatus: ActivityStatus;
  activityEndTime: number;
  serverNow?: number;
  hasSubmitted: boolean;
  activityUrl: string;
}
