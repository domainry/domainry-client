import { describe, expect, it } from 'vitest';

import {
  EXTERNAL_AGENT_MODEL_PREFIXES,
  getExternalRestrictedMentionPages,
  isExternalAgentModelKey,
  normalizeChatboxStateForExternalAgentModel,
} from './externalAgentModel';

describe('isExternalAgentModelKey', () => {
  it('matches external transport model keys', () => {
    expect(isExternalAgentModelKey(`${EXTERNAL_AGENT_MODEL_PREFIXES.codex}/gpt-5.4`)).toBe(true);
    expect(isExternalAgentModelKey(`${EXTERNAL_AGENT_MODEL_PREFIXES.claudeCode}/claude-code`)).toBe(
      true,
    );
    expect(
      isExternalAgentModelKey(
        `${EXTERNAL_AGENT_MODEL_PREFIXES.pi}/anthropic:claude-sonnet-4-20250514`,
      ),
    ).toBe(true);
  });

  it('returns false for non-external model keys', () => {
    expect(isExternalAgentModelKey('gpt-5.4')).toBe(false);
    expect(isExternalAgentModelKey(undefined)).toBe(false);
  });
});

describe('normalizeChatboxStateForExternalAgentModel', () => {
  it('forces external agent chatbox state back to normal single-model mode', () => {
    const normalized = normalizeChatboxStateForExternalAgentModel(
      'pi/anthropic:claude-sonnet-4-20250514',
      {
        mode: 'plan',
        multiModel: true,
        selectedMultiModels: ['gpt-5.4', 'claude-sonnet-4-6'],
        selectedPlanRulesCount: 2,
      },
    );

    expect(normalized).toEqual({
      mode: 'normal',
      multiModel: false,
      selectedMultiModels: [],
      clearMultiModelThinkLevels: true,
      clearPlanRules: true,
    });
  });

  it('preserves LongRun mode for external agent transports', () => {
    const normalized = normalizeChatboxStateForExternalAgentModel(
      'codex/gpt-5.4',
      {
        mode: 'longrun',
        multiModel: false,
        selectedMultiModels: [],
        selectedPlanRulesCount: 0,
      },
    );

    expect(normalized.mode).toBe('longrun');
  });

  it('preserves Manager mode for external agent transports', () => {
    const normalized = normalizeChatboxStateForExternalAgentModel(
      'codex/gpt-5.4',
      {
        mode: 'manager',
        multiModel: false,
        selectedMultiModels: [],
        selectedPlanRulesCount: 0,
      },
    );

    expect(normalized.mode).toBe('manager');
  });
});

describe('getExternalRestrictedMentionPages', () => {
  it('disables Verdent-specific mention pages for external agent conversations', () => {
    expect(getExternalRestrictedMentionPages()).toEqual([
      'fs',
      'subagent',
      'task',
      'plan',
      'skill',
      'terminal',
      'project',
      'project-workspace',
    ]);
  });
});
