import type { AutomationExecutionRecord, AutomationJob, ScheduleConfig } from './automationTypes';

export function stripPromptDecorations(prompt: string): string {
  return prompt
    .replace(/^\[description]\s*.*\n?/i, '')
    .replace(/^\[prompt_file]\s*.*\n?/im, '')
    .trim();
}

export function formatSchedule(config?: ScheduleConfig, fallback?: string): string {
  if (!config) return fallback || '';
  if (config.kind === 'daily') return `Daily ${config.time}`;
  if (config.kind === 'weekdays') return `Weekdays ${config.time}`;
  if (config.kind === 'weekly') return `Weekly ${capitalize(config.weekday)} ${config.time}`;
  if (config.kind === 'cron') return fallback || config.expr;
  // `custom.text` holds the raw cron for jobs that came from a cron expression, so prefer the
  // localized `human_readable` fallback and only fall back to the raw text when it is missing.
  return fallback || config.text || 'Custom';
}

export function getEditableScheduleConfig(job: AutomationJob): ScheduleConfig {
  // Legacy jobs have no `schedule_config`; prefer the raw cron over `human_readable`, which is
  // localized prose that would be re-parsed as the schedule on save.
  return job.schedule_config ?? { kind: 'custom', text: job.cron_expr || job.human_readable || '' };
}

export function visibleStatus(job: AutomationJob): 'done' | 'failed' | 'miss' | undefined {
  const status = job.latest_status?.status;
  if (status === 'done' || status === 'failed' || status === 'miss') return status;
  return undefined;
}

export function canRun(job: AutomationJob): boolean {
  return visibleStatus(job) === 'miss';
}

export function formatExecutionTime(value: string): string {
  const date = new Date(value);
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  const hour = date.getHours();
  const minute = pad2(date.getMinutes());
  const meridiem = hour < 12 ? '上午' : '下午';
  return `${year}.${month}.${day} ${meridiem}${pad2(hour)}:${minute}`;
}

export function getExecutionDisplay(record: AutomationExecutionRecord, job?: AutomationJob | null) {
  const sessionId = record.message?.session_id;
  const userMessageId = record.message?.user_message_id;
  return {
    canOpen: Boolean(sessionId),
    canLocateMessage: Boolean(sessionId && userMessageId),
    dotClass: record.status === 'failed' || record.status === 'miss' ? 'bg-status-error-error-v2' : 'bg-black-clear-25-v2',
    sessionId,
    text: record.status === 'done'
      ? job?.description || stripPromptDecorations(record.prompt_snapshot)
      : record.reason || stripPromptDecorations(record.prompt_snapshot),
  };
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function capitalize(value: string): string {
  return value.slice(0, 1).toUpperCase() + value.slice(1).toLowerCase();
}
