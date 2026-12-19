import { describe, expect, it } from 'vitest';
import { formatSchedule, getEditableScheduleConfig } from '../automationFormat';
import type { AutomationJob } from '../automationTypes';

function job(patch: Partial<AutomationJob>): AutomationJob {
  return {
    job_id: 'job',
    cron_expr: '',
    prompt: 'Prompt',
    session_id: 's1',
    group_id: 's1',
    human_readable: '',
    created_at: '',
    expires_at: null,
    recurring: true,
    description: '',
    category: 'cron',
    created_by: 'manager_schedule',
    run_at: null,
    type: 'prompt',
    script: null,
    deliver: 'manager',
    channel_id: '',
    ...patch,
  };
}

describe('formatSchedule', () => {
  it('uses main-provided fallback for raw cron display', () => {
    expect(formatSchedule({ kind: 'cron', expr: '*/2 * * * *' }, 'Every 2 minutes')).toBe('Every 2 minutes');
    expect(formatSchedule({ kind: 'cron', expr: '15 9 * * 1,3' }, '15 9 * * 1,3')).toBe('15 9 * * 1,3');
  });

  it('falls back to raw cron expr when there is no display fallback', () => {
    expect(formatSchedule({ kind: 'cron', expr: '*/2 * * * *' })).toBe('*/2 * * * *');
  });

  it('prefers the localized fallback over the raw cron kept in custom.text', () => {
    // `describeCronExpr` keeps the raw expression in `custom.text` so edits round-trip exactly,
    // which means the card label has to come from `human_readable`.
    expect(formatSchedule({ kind: 'custom', text: '0 10 7 8 *' }, '10:00 on day 7 in August')).toBe('10:00 on day 7 in August');
  });

  it('still shows custom text when no fallback is available', () => {
    expect(formatSchedule({ kind: 'custom', text: 'Every other Friday' })).toBe('Every other Friday');
    expect(formatSchedule({ kind: 'custom', text: '' })).toBe('Custom');
  });
});

describe('getEditableScheduleConfig', () => {
  it('keeps hydrated picker configs editable as picker configs', () => {
    expect(getEditableScheduleConfig(job({ schedule_config: { kind: 'daily', time: '09:15' } }))).toEqual({ kind: 'daily', time: '09:15' });
  });

  it('uses hydrated custom configs directly', () => {
    expect(getEditableScheduleConfig(job({ cron_expr: '*/2 * * * *', human_readable: 'Every 2 minutes', schedule_config: { kind: 'custom', text: '*/2 * * * *' } })))
      .toEqual({ kind: 'custom', text: '*/2 * * * *' });
  });

  it('uses the raw cron for legacy jobs without schedule_config', () => {
    // `human_readable` is localized prose; editing must round-trip the expression instead.
    expect(getEditableScheduleConfig(job({ cron_expr: '0 */4 * * *', human_readable: 'Every 4 hours' })))
      .toEqual({ kind: 'custom', text: '0 */4 * * *' });
  });

  it('falls back to readable text when a legacy job has no cron expression', () => {
    expect(getEditableScheduleConfig(job({ cron_expr: '', human_readable: 'Every other Friday' })))
      .toEqual({ kind: 'custom', text: 'Every other Friday' });
  });
});
