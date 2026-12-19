import { AgentModel } from '@verdent/main/types';

import { isByokOrEcoModel, shouldAutoDisableSmartSuggestions } from './smartSuggestions';
import { sortModelsForSelector } from './sortModelsForSelector';

const createModel = (
  overrides: Partial<Pick<AgentModel, 'key' | 'isCustom' | 'isEcoModel'>> = {},
): Pick<AgentModel, 'key' | 'isCustom' | 'isEcoModel'> => ({
  key: 'claude-sonnet-4-6',
  isCustom: false,
  isEcoModel: false,
  ...overrides,
});

describe('isByokOrEcoModel', () => {
  it('returns false for regular builtin models', () => {
    expect(isByokOrEcoModel(createModel(), () => false)).toBe(false);
  });

  it('returns true for byok models', () => {
    expect(isByokOrEcoModel(createModel({ isCustom: true }), () => false)).toBe(true);
  });

  it('returns true for eco models flagged on the model', () => {
    expect(isByokOrEcoModel(createModel({ isEcoModel: true }), () => false)).toBe(true);
  });

  it('returns true for eco models identified by user state', () => {
    expect(isByokOrEcoModel(createModel({ key: 'eco-model' }), key => key === 'eco-model')).toBe(
      true,
    );
  });
});

describe('shouldAutoDisableSmartSuggestions', () => {
  it('returns false when smart suggestions are already disabled', () => {
    expect(
      shouldAutoDisableSmartSuggestions(false, createModel({ isCustom: true }), () => false),
    ).toBe(false);
  });

  it('returns false for regular builtin models when enabled', () => {
    expect(shouldAutoDisableSmartSuggestions(true, createModel(), () => false)).toBe(false);
  });

  it('returns true for byok models when enabled', () => {
    expect(
      shouldAutoDisableSmartSuggestions(true, createModel({ isCustom: true }), () => false),
    ).toBe(true);
  });

  it('returns true for eco models when enabled', () => {
    expect(
      shouldAutoDisableSmartSuggestions(
        true,
        createModel({ key: 'eco-model' }),
        key => key === 'eco-model',
      ),
    ).toBe(true);
  });
});

describe('sortModelsForSelector', () => {
  it('orders models as API keys, agents, then Verdent models', () => {
    const models = [
      { key: 'builtin', isEcoModel: false, isCustom: false, cliAgentDisplayName: undefined },
      { key: 'cli', isEcoModel: false, isCustom: false, cliAgentDisplayName: 'Claude Code' },
      { key: 'byok', isEcoModel: false, isCustom: true, cliAgentDisplayName: undefined },
    ];

    expect(sortModelsForSelector(models).map(model => model.key)).toEqual([
      'byok',
      'cli',
      'builtin',
    ]);
  });

  it('places team byok models right below regular byok models', () => {
    const models = [
      { key: 'builtin', isEcoModel: false, isCustom: false, cliAgentDisplayName: undefined },
      {
        key: 'team-byok',
        isEcoModel: false,
        isCustom: false,
        cliAgentDisplayName: undefined,
        teamApiKeySource: { teamId: 'team-1', teamName: 'codeck-team' },
      },
      { key: 'cli', isEcoModel: false, isCustom: false, cliAgentDisplayName: 'Claude Code' },
      { key: 'byok', isEcoModel: false, isCustom: true, cliAgentDisplayName: undefined },
    ];

    expect(sortModelsForSelector(models).map(model => model.key)).toEqual([
      'byok',
      'team-byok',
      'cli',
      'builtin',
    ]);
  });

  it('keeps eco models before other source groups', () => {
    const models = [
      { key: 'builtin', isEcoModel: false, isCustom: false, cliAgentDisplayName: undefined },
      { key: 'eco', isEcoModel: true, isCustom: false, cliAgentDisplayName: undefined },
      { key: 'byok', isEcoModel: false, isCustom: true, cliAgentDisplayName: undefined },
    ];

    expect(sortModelsForSelector(models).map(model => model.key)).toEqual([
      'eco',
      'byok',
      'builtin',
    ]);
  });
});
