import type { AgentModel, UserContext } from '@verdent/main/types';
import { describe, expect, it } from 'vitest';

import {
  getContextScopedAgentModels,
  materializeBuiltinModelPreferences,
  resolveBuiltInModelEnabled,
} from './modelLookup';

const MODELS: AgentModel[] = [
  {
    key: 'gpt-5',
    label: 'GPT-5',
    icon: 'openai',
    costMultiplier: 1,
    tagline: '',
    creditsDescription: '',
    enabled: true,
  },
  {
    key: 'byok:openai:gpt-4.1',
    label: 'GPT-4.1',
    icon: 'openai',
    costMultiplier: 1,
    tagline: '',
    creditsDescription: '',
    enabled: true,
    isCustom: true,
    providerType: 'openai',
  },
];

describe('getContextScopedAgentModels', () => {
  it('filters personal custom models in team context', () => {
    const context: UserContext = {
      type: 'team',
      teamId: 'team-1',
      teamName: 'Team 1',
    };

    expect(getContextScopedAgentModels(MODELS, context).map(model => model.key)).toEqual(['gpt-5']);
  });

  it('keeps personal custom models in personal context', () => {
    const context: UserContext = {
      type: 'personal',
    };

    expect(getContextScopedAgentModels(MODELS, context).map(model => model.key)).toEqual([
      'gpt-5',
      'byok:openai:gpt-4.1',
    ]);
  });
});

describe('resolveBuiltInModelEnabled', () => {
  it('uses a saved preference before the runtime model value', () => {
    expect(resolveBuiltInModelEnabled({ key: 'gpt-5', enabled: false }, { enabled: true })).toBe(
      false,
    );
  });

  it('falls back to the runtime model and then to enabled', () => {
    expect(resolveBuiltInModelEnabled(undefined, { enabled: false })).toBe(false);
    expect(resolveBuiltInModelEnabled(undefined, { enabled: undefined })).toBe(true);
  });
});

describe('materializeBuiltinModelPreferences', () => {
  it('persists every built-in state before the first model is enabled', () => {
    const builtinModels = [
      { ...MODELS[0], enabled: false },
      {
        ...MODELS[0],
        key: 'claude-opus',
        label: 'Claude Opus',
        enabled: false,
      },
    ];

    expect(materializeBuiltinModelPreferences([], builtinModels, builtinModels)).toEqual([
      { key: 'gpt-5', enabled: false },
      { key: 'claude-opus', enabled: false },
    ]);
  });

  it('preserves existing preferences while filling missing built-in states', () => {
    const builtinModels = [
      MODELS[0],
      {
        ...MODELS[0],
        key: 'claude-opus',
        label: 'Claude Opus',
        enabled: false,
      },
    ];

    expect(
      materializeBuiltinModelPreferences(
        [{ key: 'gpt-5', enabled: false }],
        builtinModels,
        builtinModels,
      ),
    ).toEqual([
      { key: 'gpt-5', enabled: false },
      { key: 'claude-opus', enabled: false },
    ]);
  });
});
