import { setupI18n } from '@lingui/core';
import { AUTOMATION_PROMPT_MAX_CHARS } from '../automationLimits';
import { getAutomationTemplates } from '../templates';

const automationTemplates = getAutomationTemplates(setupI18n({ locale: 'en' }));

describe('automationTemplates', () => {
  const workGuardrailSchedules = {
    'follow-up-unanswered-important-emails': { kind: 'weekly', weekday: 'friday', time: '16:30' },
    'emails-awaiting-your-reply': { kind: 'weekdays', time: '09:00' },
    'meeting-briefing': { kind: 'weekdays', time: '08:30' },
    'meeting-decisions-task-candidates': { kind: 'weekdays', time: '17:15' },
    'weekly-report-draft': { kind: 'weekly', weekday: 'friday', time: '16:00' },
    'customer-pain-point-radar': { kind: 'weekly', weekday: 'monday', time: '10:00' },
    'dependency-change-alerts': { kind: 'weekdays', time: '08:00' },
  } as const;

  it('includes the seven work guardrail templates with their intended schedules', () => {
    expect(automationTemplates).toHaveLength(10);

    for (const [id, schedule_config] of Object.entries(workGuardrailSchedules)) {
      expect(automationTemplates.find(template => template.id === id)?.schedule_config).toEqual(schedule_config);
    }
  });

  it('makes every work guardrail template read-only and status-explicit', () => {
    for (const id of Object.keys(workGuardrailSchedules)) {
      const template = automationTemplates.find(candidate => candidate.id === id);

      expect(template?.prompt).toContain('all external systems are READ ONLY');
      expect(template?.prompt).toContain('SUCCESS, NO_ACTION, PARTIAL, BLOCKED_DATA, or NEEDS_REVIEW');
    }
  });

  it('keeps templates within the scheduler prompt limit', () => {
    for (const id of Object.keys(workGuardrailSchedules)) {
      expect(automationTemplates.find(template => template.id === id)?.prompt.length).toBeLessThanOrEqual(AUTOMATION_PROMPT_MAX_CHARS);
    }
  });

  it('reports task candidates as partial when task deduplication is unavailable', () => {
    expect(automationTemplates.find(template => template.id === 'meeting-decisions-task-candidates')?.prompt)
      .toContain('return PARTIAL regardless of candidates');
  });
});
