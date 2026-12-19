export type ScheduleConfig =
  | { kind: 'weekdays'; time: string }
  | { kind: 'daily'; time: string }
  | { kind: 'weekly'; weekday: string; time: string }
  | { kind: 'cron'; expr: string }
  | { kind: 'custom'; text: string };

export interface AutomationJob {
  job_id: string;
  cron_expr: string;
  prompt: string;
  session_id: string;
  group_id: string;
  human_readable: string;
  created_at: string;
  expires_at: string | null;
  recurring: boolean;
  description: string;
  category: 'heartbeat' | 'cron';
  created_by: 'manager_schedule' | 'builtin';
  run_at: string | null;
  type: 'prompt' | 'code';
  script: string | null;
  deliver: 'manager' | 'channel';
  channel_id: string;
  enabled?: boolean;
  updated_at?: string;
  schedule_config?: ScheduleConfig;
  /**
   * 仅云端使用:任务执行时使用的 verdent workspace。空 = 用 manager session 默认 workspace。
   */
  workspace_id?: string;
  latest_status?: {
    status?: 'done' | 'failed' | 'miss' | 'pending';
  };
}

export interface AutomationExecutionRecord {
  execution_id: string;
  job_id: string;
  slot_at: string;
  trigger_type: 'scheduled' | 'manual';
  status: 'running' | 'done' | 'failed' | 'miss';
  reason?: string;
  prompt_snapshot: string;
  target: { type: 'manager_session' | 'channel'; group_id?: string; channel_id?: string };
  message?: { session_id?: string; user_message_id?: string };
  created_at: string;
  updated_at: string;
}

export interface AutomationExecutionPage {
  records: AutomationExecutionRecord[];
  has_more: boolean;
  next_cursor?: string;
}

export interface AutomationTemplate {
  id: string;
  title: string;
  description: string;
  prompt: string;
  schedule_config: ScheduleConfig;
}

export interface AutomationDraft {
  prompt: string;
  schedule_config: ScheduleConfig;
  manager_session_id: string;
  /**
   * 仅云端使用:绑定的 verdent workspace。空字符串/未传 = 自动化任务执行时使用 manager session 默认 workspace。
   */
  workspace_id?: string;
}
