import { describe, expect, it } from 'vitest';

import type { TeamApiKeyProvider } from '@verdent/shared';

import {
  getAvailableTeamApiKeyModelKeys,
  getTeamApiKeyAgentModels,
  getTeamApiKeyProvidersForContext,
  isTeamApiKeyProviderSelectable,
} from './teamApiKeyModels';

describe('teamApiKeyModels', () => {
  const baseProvider: TeamApiKeyProvider = {
    teamId: 'team-1',
    teamName: 'codeck-team',
    configId: 'config-prod',
    configName: 'prod',
    providerId: 'openai',
    protocol: 'openai',
    providerLabel: 'prod',
    apiKey: 'sk-team',
    baseUrl: 'https://api.openai.com/v1',
    enabled: true,
    models: [{ modelId: 'gpt-4o', displayName: 'GPT-4o', enabled: true }],
    status: 'ok',
    role: 'owner',
  };

  it('requires both api key and base url for selectable team providers', () => {
    expect(isTeamApiKeyProviderSelectable(baseProvider)).toBe(true);
    expect(getAvailableTeamApiKeyModelKeys([baseProvider])).toEqual([
      'team:team-1:config-prod:gpt-4o',
    ]);
    expect(
      getAvailableTeamApiKeyModelKeys([{ ...baseProvider, teamId: 'team-2', apiKey: '' }]),
    ).toEqual([]);
  });

  it('filters out disabled, invalid, or base-url-less team providers', () => {
    expect(
      getAvailableTeamApiKeyModelKeys([
        { ...baseProvider, enabled: false },
        { ...baseProvider, teamId: 'team-2', status: 'unauthorized' },
        { ...baseProvider, teamId: 'team-3', baseUrl: '' },
        { ...baseProvider, teamId: 'team-4', teamEnabled: false },
      ]),
    ).toEqual([]);
  });

  it('isolates team api keys to the active team context', () => {
    const teamTwoProvider = { ...baseProvider, teamId: 'team-2', teamName: 'design-team' };

    expect(
      getTeamApiKeyProvidersForContext([baseProvider, teamTwoProvider], { type: 'personal' }),
    ).toEqual([]);
    expect(
      getTeamApiKeyProvidersForContext([baseProvider, teamTwoProvider], {
        type: 'team',
        teamId: 'team-2',
        teamName: 'design-team',
      }),
    ).toEqual([teamTwoProvider]);
  });

  it('preserves resolved context and thinking capabilities on team models', () => {
    const [model] = getTeamApiKeyAgentModels(
      [
        {
          ...baseProvider,
          models: [
            {
              modelId: 'z-ai/glm-5.2:free',
              displayName: 'Z.ai: GLM 5.2 (free)',
              enabled: true,
              contextWindow: '200K',
              contextWindows: [
                { display: '200K', tokens: 200_000 },
                { display: '1M', tokens: 1_000_000 },
              ],
              reasoningLevels: [
                { level: 1, label: 'Low' },
                { level: 3, label: 'High' },
              ],
              defaultReasoningLevel: 3,
            },
          ],
        },
      ],
      { type: 'team', teamId: 'team-1', teamName: 'codeck-team' },
    );

    expect(model).toMatchObject({
      key: 'team:team-1:config-prod:z-ai/glm-5.2:free',
      contextWindow: '200K',
      contextWindows: [
        { display: '200K', tokens: 200_000 },
        { display: '1M', tokens: 1_000_000 },
      ],
      reasoningLevels: [
        { level: 1, label: 'Low' },
        { level: 3, label: 'High' },
      ],
      defaultReasoningLevel: 3,
      supportsReasoningEffort: true,
    });
  });

  it('applies the personal byok capability fallback to team models', () => {
    const models = getTeamApiKeyAgentModels(
      [
        {
          ...baseProvider,
          models: [
            { modelId: 'gpt-4o', displayName: 'GPT-4o', enabled: true },
            { modelId: 'Kimi-K3', displayName: 'Kimi-K3', enabled: true },
          ],
        },
      ],
      { type: 'team', teamId: 'team-1', teamName: 'codeck-team' },
      [
        {
          type: 'openai',
          label: 'OpenAI',
          icon: 'openai',
          models: [
            {
              modelId: 'gpt-4o',
              label: 'GPT-4o',
              icon: 'openai',
              contextWindow: '128K',
              reasoningLevels: [{ level: 2, label: 'Medium' }],
            },
          ],
        },
      ],
    );

    expect(models[0]).toMatchObject({
      key: 'team:team-1:config-prod:gpt-4o',
      contextWindow: '128K',
      isBasicAdaptation: false,
      supportsReasoningEffort: true,
    });
    expect(models[1]).toMatchObject({
      key: 'team:team-1:config-prod:Kimi-K3',
      contextWindow: '200K',
      isBasicAdaptation: true,
    });
    expect(models[1]?.supportsReasoningEffort).toBeUndefined();
    expect(models[1]?.reasoningLevels).toBeUndefined();
  });

  it('preserves provider and team source metadata for selector tooltips', () => {
    expect(
      getTeamApiKeyAgentModels([baseProvider], {
        type: 'team',
        teamId: 'team-1',
        teamName: 'codeck-team',
      }),
    ).toEqual([
      expect.objectContaining({
        providerLabel: 'prod',
        teamApiKeySource: {
          teamId: 'team-1',
          teamName: 'codeck-team',
          configName: 'prod',
        },
      }),
    ]);
  });
});
