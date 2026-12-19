import { describe, expect, it } from 'vitest';

import { getSimplifiedToolActionText, getToolActionText } from './tools';

describe('getSimplifiedToolActionText', () => {
  describe('exit_plan_mode', () => {
    it('does not return "Plan submitted" for exit_plan_mode', () => {
      const result = getSimplifiedToolActionText('exit_plan_mode', { reason: 'User approved the plan' });
      expect(result).not.toBe('Plan submitted');
      expect(result).not.toContain('Plan submitted');
    });

    it('returns exit-related text for exit_plan_mode', () => {
      const result = getSimplifiedToolActionText('exit_plan_mode', { reason: 'User approved the plan' });
      expect(result.toLowerCase()).toContain('exit');
    });

    it('returns stable fallback when reason is empty', () => {
      const result = getSimplifiedToolActionText('exit_plan_mode', { reason: '' });
      expect(result.toLowerCase()).toContain('exit');
      expect(result).not.toContain('Plan submitted');
    });

    it('returns stable fallback when input has no reason field', () => {
      const result = getSimplifiedToolActionText('exit_plan_mode', {});
      expect(result.toLowerCase()).toContain('exit');
      expect(result).not.toContain('Plan submitted');
    });
  });

  describe('submit_plan', () => {
    it('returns plan-related text for submit_plan with plan content', () => {
      const result = getSimplifiedToolActionText('submit_plan', { plan: 'My detailed plan' });
      // submit_plan should still work correctly — not regressed
      expect(result).toBeTruthy();
      expect(result.toLowerCase()).not.toContain('exit');
    });

    it('returns "Plan submitted" for submit_plan with empty plan', () => {
      const result = getSimplifiedToolActionText('submit_plan', { plan: '' });
      expect(result).toBe('Plan submitted');
    });
  });

  describe('browser tools', () => {
    it('describes browser screenshots without exposing the raw tool name', () => {
      expect(getSimplifiedToolActionText('browser_screenshot', { tab_id: 1 })).toBe(
        'Capturing browser screenshot',
      );
    });

    it('describes the browser input action without exposing typed text', () => {
      expect(
        getSimplifiedToolActionText('browser_input', {
          action: 'type',
          text: 'secret',
        }),
      ).toBe('Typing on page');
    });

    it('summarizes multi-step browser control', () => {
      expect(
        getSimplifiedToolActionText('browser_input', {
          actions: [{ action: 'click' }, { action: 'type', text: 'secret' }],
        }),
      ).toBe('Performing 2 browser actions');
    });
  });

  describe('streaming Verdent file tools', () => {
    it('shows only the real action before file_write input starts streaming', () => {
      expect(getSimplifiedToolActionText('file_write')).toBe('Writing');
    });

    it('does not invent a generic file target while file_write path has not streamed yet', () => {
      expect(
        getSimplifiedToolActionText('file_write', {
          content: '<html>draft</html>',
        }),
      ).toBe('Writing');
    });

    it('shows the Verdent file target once file_path arrives', () => {
      expect(
        getSimplifiedToolActionText('file_write', {
          file_path: '/workspace/snake-game/index.html',
          content: '<html>draft</html>',
        }),
      ).toBe('Writing index.html');
    });
  });
});

describe('getToolActionText', () => {
  describe('exit_plan_mode', () => {
    it('does not return "Submit plan:" prefix for exit_plan_mode', () => {
      const result = getToolActionText('exit_plan_mode', { reason: 'User approved the plan' });
      expect(result).not.toMatch(/^Submit plan:/i);
    });

    it('includes reason in detail text when reason is provided', () => {
      const result = getToolActionText('exit_plan_mode', { reason: 'User approved the plan' });
      expect(result).toContain('User approved the plan');
    });

    it('truncates long reason to 40 chars', () => {
      const longReason = 'A'.repeat(60);
      const result = getToolActionText('exit_plan_mode', { reason: longReason });
      // Should be truncated: 40 chars + "..."
      expect(result).toContain('...');
      expect(result.length).toBeLessThan(longReason.length + 20);
    });

    it('returns stable fallback when reason is empty', () => {
      const result = getToolActionText('exit_plan_mode', { reason: '' });
      expect(result.toLowerCase()).toContain('exit');
      expect(result).not.toMatch(/^Submit plan:/i);
    });

    it('does not read input.plan field', () => {
      // exit_plan_mode has no plan field; passing one should not affect output
      const withPlan = getToolActionText('exit_plan_mode', { plan: 'some plan', reason: '' });
      const withoutPlan = getToolActionText('exit_plan_mode', { reason: '' });
      expect(withPlan).toBe(withoutPlan);
    });
  });

  describe('submit_plan', () => {
    it('returns "Submit plan:" prefix for submit_plan', () => {
      const result = getToolActionText('submit_plan', { plan: 'My plan content' });
      expect(result).toMatch(/^Submit plan:/i);
    });

    it('submit_plan is not affected by exit_plan_mode changes', () => {
      const result = getToolActionText('submit_plan', { plan: 'Step 1: do something' });
      expect(result).toContain('Step 1: do something');
    });
  });
});
