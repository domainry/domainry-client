import { describe, expect, it } from 'vitest';
import { ChatTurnStateMachine } from '../ChatTurnStateMachine.js';

describe('ChatTurnStateMachine plan mode transitions', () => {
  describe('activate_plan_mode tool_result', () => {
    it('sets agentMode to plan when activate_plan_mode tool_result arrives', () => {
      const sm = new ChatTurnStateMachine();
      const base = sm.getInitialState('1');

      const result = sm.reduce(base, {
        type: 'agent-stream',
        message: {
          type: 'tool_result',
          group_id: 'session-1',
          timestamp: 'now',
          body: {
            id: 'toolu_activate',
            name: 'activate_plan_mode',
            is_error: false,
            parent_tool_use_id: null,
            tool_body: { content: 'Plan mode activated' },
          },
        },
      });

      expect(result.agentMode).toBe('plan');
    });

    it('does not change agentMode when activate_plan_mode tool_result has is_error true', () => {
      const sm = new ChatTurnStateMachine();
      const base = sm.getInitialState('1');

      const result = sm.reduce(base, {
        type: 'agent-stream',
        message: {
          type: 'tool_result',
          group_id: 'session-1',
          timestamp: 'now',
          body: {
            id: 'toolu_activate',
            name: 'activate_plan_mode',
            is_error: true,
            parent_tool_use_id: null,
            tool_body: { content: 'error' },
          },
        },
      });

      expect(result.agentMode).toBe(base.agentMode);
    });
  });

  describe('exit_plan_mode tool_result', () => {
    it('sets agentMode to normal when exit_plan_mode tool_result arrives', () => {
      const sm = new ChatTurnStateMachine();
      const base = sm.getInitialState('1');

      // First enter plan mode
      const inPlan = sm.reduce(base, {
        type: 'agent-stream',
        message: {
          type: 'tool_result',
          group_id: 'session-1',
          timestamp: 'now',
          body: {
            id: 'toolu_activate',
            name: 'activate_plan_mode',
            is_error: false,
            parent_tool_use_id: null,
            tool_body: { content: 'Plan mode activated' },
          },
        },
      });

      expect(inPlan.agentMode).toBe('plan');

      // Then exit plan mode
      const exited = sm.reduce(inPlan, {
        type: 'agent-stream',
        message: {
          type: 'tool_result',
          group_id: 'session-1',
          timestamp: 'later',
          body: {
            id: 'toolu_exit',
            name: 'exit_plan_mode',
            is_error: false,
            parent_tool_use_id: null,
            tool_body: { content: 'Plan mode exited' },
          },
        },
      });

      expect(exited.agentMode).toBe('normal');
    });

    it('does NOT change agentMode when exit_plan_mode tool_result has is_error true', () => {
      const sm = new ChatTurnStateMachine();
      const base = sm.getInitialState('1');

      // Start in plan mode
      const inPlan = sm.reduce(base, {
        type: 'agent-stream',
        message: {
          type: 'tool_result',
          group_id: 'session-1',
          timestamp: 'now',
          body: {
            id: 'toolu_activate',
            name: 'activate_plan_mode',
            is_error: false,
            parent_tool_use_id: null,
            tool_body: { content: 'Plan mode activated' },
          },
        },
      });

      expect(inPlan.agentMode).toBe('plan');

      // exit_plan_mode with is_error: true (e.g. reason empty or already in agent mode)
      // must NOT flip agentMode — backend and frontend stay in sync
      const afterError = sm.reduce(inPlan, {
        type: 'agent-stream',
        message: {
          type: 'tool_result',
          group_id: 'session-1',
          timestamp: 'later',
          body: {
            id: 'toolu_exit',
            name: 'exit_plan_mode',
            is_error: true,
            parent_tool_use_id: null,
            tool_body: { content: 'Error: reason is required' },
          },
        },
      });

      // agentMode must remain 'plan' — no desync with backend
      expect(afterError.agentMode).toBe('plan');
    });

    it('sets agentMode to normal when exit_plan_mode tool_result succeeds (is_error false)', () => {
      const sm = new ChatTurnStateMachine();
      const base = sm.getInitialState('1');

      // Enter plan mode
      const inPlan = sm.reduce(base, {
        type: 'agent-stream',
        message: {
          type: 'tool_result',
          group_id: 'session-1',
          timestamp: 'now',
          body: {
            id: 'toolu_activate',
            name: 'activate_plan_mode',
            is_error: false,
            parent_tool_use_id: null,
            tool_body: { content: 'Plan mode activated' },
          },
        },
      });

      expect(inPlan.agentMode).toBe('plan');

      // Successful exit_plan_mode (is_error: false) must flip agentMode to 'normal'
      const exited = sm.reduce(inPlan, {
        type: 'agent-stream',
        message: {
          type: 'tool_result',
          group_id: 'session-1',
          timestamp: 'later',
          body: {
            id: 'toolu_exit',
            name: 'exit_plan_mode',
            is_error: false,
            parent_tool_use_id: null,
            tool_body: { content: 'Plan mode exited. Switching to agent mode.' },
          },
        },
      });

      expect(exited.agentMode).toBe('normal');
    });

    it('does not change agentMode for unrelated tool_result messages', () => {
      const sm = new ChatTurnStateMachine();
      const base = sm.getInitialState('1');

      // Enter plan mode
      const inPlan = sm.reduce(base, {
        type: 'agent-stream',
        message: {
          type: 'tool_result',
          group_id: 'session-1',
          timestamp: 'now',
          body: {
            id: 'toolu_activate',
            name: 'activate_plan_mode',
            is_error: false,
            parent_tool_use_id: null,
            tool_body: { content: 'Plan mode activated' },
          },
        },
      });

      // An unrelated tool_result should not change agentMode
      const afterOther = sm.reduce(inPlan, {
        type: 'agent-stream',
        message: {
          type: 'tool_result',
          group_id: 'session-1',
          timestamp: 'later',
          body: {
            id: 'toolu_bash',
            name: 'bash',
            is_error: false,
            parent_tool_use_id: null,
            tool_body: { content: 'output' },
          },
        },
      });

      expect(afterOther.agentMode).toBe('plan');
    });
  });
});
