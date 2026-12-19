import type { AgentModel } from '@verdent/main/types';
import { describe, expect, it } from 'vitest';

import {
  getUnrestrictedManagerModels,
  getManagerModelMenuOptions,
  getManagerPrimaryModelMenuOptions,
  normalizeManagerModelsConfig,
} from './managerModelOptions';

const MODELS: AgentModel[] = [
  {
    key: 'claude-opus-4-7',
    label: 'Opus 4.7',
    icon: 'claude',
    costMultiplier: 1.67,
    tagline: '',
    creditsDescription: '',
    enabled: true,
    beta: true,
  },
  {
    key: 'claude-opus-4-6',
    label: 'Opus 4.6',
    icon: 'claude',
    costMultiplier: 1,
    tagline: '',
    creditsDescription: '',
    enabled: true,
  },
  {
    key: 'gpt-5.4',
    label: 'GPT-5.4',
    icon: 'openai',
    costMultiplier: 1,
    tagline: '',
    creditsDescription: '',
    enabled: true,
  },
  {
    key: 'deepseek-v4-flash-free',
    label: 'DeepSeek V4 Flash',
    icon: 'deepseek',
    costMultiplier: 0,
    tagline: '',
    creditsDescription: '',
    enabled: true,
    isLimitFree: true,
  },
  {
    key: 'pi/verdent-glm:GLM-5-FP8',
    label: 'PI / verdent-glm:GLM-5-FP8',
    icon: 'zai',
    costMultiplier: 1,
    tagline: '',
    creditsDescription: '',
    enabled: true,
    source: 'cli',
    cliAgentDisplayName: 'PI',
  },
  {
    key: 'codex/gpt-5.4',
    label: 'Codex Model',
    icon: 'codex',
    costMultiplier: 1,
    tagline: '',
    creditsDescription: '',
    enabled: true,
    source: 'cli',
    cliAgentDisplayName: 'Codex',
  },
  {
    key: 'byok:test:gpt-4.1',
    label: 'GPT-4.1',
    icon: 'openai',
    costMultiplier: 1,
    tagline: '',
    creditsDescription: '',
    enabled: true,
    isCustom: true,
    providerType: 'openai',
  },
  {
    key: 'byok:test:claude-opus-4-6',
    label: 'Opus 4.6',
    icon: 'anthropic',
    costMultiplier: 1,
    tagline: '',
    creditsDescription: '',
    enabled: true,
    isCustom: true,
    providerType: 'anthropic',
  },
];

const CATALOG_MODELS: AgentModel[] = [
  {
    key: 'claude-opus-4-7',
    label: 'Opus 4.7',
    icon: 'claude',
    costMultiplier: 1.67,
    tagline: '',
    creditsDescription: '',
    enabled: true,
    beta: true,
  },
  {
    key: 'claude-opus-4-6',
    label: 'Opus 4.6',
    icon: 'claude',
    costMultiplier: 1,
    tagline: '',
    creditsDescription: '',
    enabled: true,
  },
];

describe('managerModelOptions', () => {
  it('excludes restricted models before normalizing saved manager and auto worker configuration', () => {
    const unrestrictedModels = getUnrestrictedManagerModels(MODELS, ['claude-opus-4-7']);

    expect(unrestrictedModels.map(model => model.key)).not.toContain('claude-opus-4-7');
    expect(
      normalizeManagerModelsConfig(
        {
          primaryModel: 'claude-opus-4-7',
          workerAllowedModels: ['claude-opus-4-7', 'gpt-5.4'],
          workerMode: 'auto',
        },
        unrestrictedModels,
        true,
      ),
    ).toMatchObject({
      primaryModel: 'claude-opus-4-6',
      workerAllowedModels: ['gpt-5.4'],
      workerMode: 'auto',
    });
  });

  it('keeps external transport models available for worker selection', () => {
    expect(getManagerModelMenuOptions(MODELS, true).map(model => model.key)).toEqual([
      'byok:test:gpt-4.1',
      'byok:test:claude-opus-4-6',
      'pi/verdent-glm:GLM-5-FP8',
      'codex/gpt-5.4',
      'claude-opus-4-7',
      'claude-opus-4-6',
      'gpt-5.4',
      'deepseek-v4-flash-free',
    ]);
  });

  it('attaches provider labels to byok models', () => {
    const byokOpus = getManagerModelMenuOptions(MODELS, true).find(
      model => model.key === 'byok:test:claude-opus-4-6',
    );
    expect(byokOpus?.providerLabel).toBe('Anthropic');
  });

  it('without catalog, exposes configured BYOK models', () => {
    expect(getManagerPrimaryModelMenuOptions(MODELS, true).map(model => model.key)).toEqual([
      'byok:test:gpt-4.1',
    'byok:test:claude-opus-4-6',
      'claude-opus-4-7',
      'claude-opus-4-6',
      'deepseek-v4-flash-free',
    ]);
  });

  it('keeps configured BYOK models available with a catalog', () => {
    expect(
      getManagerPrimaryModelMenuOptions(MODELS, true, false, CATALOG_MODELS).map(
        model => model.key,
      ),
    ).toEqual([
      'byok:test:gpt-4.1',
    'byok:test:claude-opus-4-6',
      'claude-opus-4-7',
      'claude-opus-4-6',
      'deepseek-v4-flash-free',
    ]);
  });

  it('keeps the Free model selectable and preserves it as manager primary in manual mode', () => {
    expect(
      getManagerPrimaryModelMenuOptions(MODELS, true, false, CATALOG_MODELS).map(
        model => model.key,
      ),
    ).toContain('deepseek-v4-flash-free');

    expect(
      normalizeManagerModelsConfig(
        {
          primaryModel: 'deepseek-v4-flash-free',
          managerAllowedModels: ['deepseek-v4-flash-free'],
          workerAllowedModels: ['deepseek-v4-flash-free'],
          workerMode: 'manual',
        },
        MODELS,
        true,
        false,
        CATALOG_MODELS,
      ),
    ).toEqual({
      primaryModel: 'deepseek-v4-flash-free',
      managerAllowedModels: ['deepseek-v4-flash-free'],
      workerAllowedModels: ['deepseek-v4-flash-free'],
      workerMode: 'manual',
    });
  });

  it('preserves a selected byok opus 4.6 manager primary model when it is available', () => {
    expect(
      normalizeManagerModelsConfig(
        {
          primaryModel: 'byok:test:claude-opus-4-6',
          managerAllowedModels: ['byok:test:claude-opus-4-6'],
          workerAllowedModels: ['gpt-5.4'],
          workerMode: 'manual',
        },
        MODELS,
        true,
      ),
    ).toEqual({
      primaryModel: 'byok:test:claude-opus-4-6',
      managerAllowedModels: ['byok:test:claude-opus-4-6'],
      workerAllowedModels: ['gpt-5.4'],
      workerMode: 'manual',
    });
  });

  it('preserves the full ordered worker candidate pool', () => {
    const result = normalizeManagerModelsConfig(
      {
        primaryModel: 'claude-opus-4-6',
        workerAllowedModels: ['gpt-5.4', 'claude-opus-4-6'],
      },
      MODELS,
      true,
    );
    expect(result.workerAllowedModels).toEqual(['gpt-5.4', 'claude-opus-4-6']);
  });

  it('filters out unavailable models from worker pool', () => {
    const result = normalizeManagerModelsConfig(
      {
        primaryModel: 'claude-opus-4-6',
        workerAllowedModels: ['nonexistent', 'gpt-5.4', 'also-missing'],
      },
      MODELS,
      true,
    );
    expect(result.workerAllowedModels).toEqual(['gpt-5.4']);
  });

  it('defaults to auto when config has no workerMode', () => {
    const result = normalizeManagerModelsConfig(
      {
        primaryModel: 'claude-opus-4-6',
        workerAllowedModels: ['gpt-5.4'],
      },
      MODELS,
      true,
    );
    expect(result.workerMode).toBe('auto');
  });

  it('uses default workerMode (auto) when config is null', () => {
    const result = normalizeManagerModelsConfig(null, MODELS, true);
    expect(result.workerMode).toBe('auto');
  });

  it('preserves explicit workerMode from config', () => {
    const result = normalizeManagerModelsConfig(
      {
        primaryModel: 'claude-opus-4-6',
        workerAllowedModels: ['gpt-5.4'],
        workerMode: 'auto',
      },
      MODELS,
      true,
    );
    expect(result.workerMode).toBe('auto');
  });

  it('excludes CLI agent models from primary options when unlocked', () => {
    expect(getManagerPrimaryModelMenuOptions(MODELS, true, true).map(m => m.key)).toEqual([
      'byok:test:gpt-4.1',
      'byok:test:claude-opus-4-6',
      'claude-opus-4-7',
      'claude-opus-4-6',
      'gpt-5.4',
      'deepseek-v4-flash-free',
    ]);
  });

  it('excludes CLI agent models from primary candidates in normalizeManagerModelsConfig when unlocked', () => {
    const result = normalizeManagerModelsConfig(
      { primaryModel: 'pi/verdent-glm:GLM-5-FP8' },
      MODELS,
      true,
      true,
    );
    // unlocked mode includes all non-CLI models, but auto still prefers Opus.
    expect(result.primaryModel).toBe('claude-opus-4-7');
  });

  it('allows builtin and byok models as primary when unlocked in manual mode', () => {
    const result = normalizeManagerModelsConfig(
      { primaryModel: 'gpt-5.4', workerMode: 'manual' },
      MODELS,
      true,
      true,
    );
    expect(result.primaryModel).toBe('gpt-5.4');
  });

  it('resets non-Opus primary to catalog default when auto mode is enabled', () => {
    const result = normalizeManagerModelsConfig(
      { primaryModel: 'gpt-5.4', workerMode: 'auto' },
      MODELS,
      true,
      true,
      CATALOG_MODELS,
    );
    expect(result.primaryModel).toBe('claude-opus-4-7');
  });

  it('upgrades saved opus 4.6 primary to opus 4.7 in auto mode when available', () => {
    const result = normalizeManagerModelsConfig(
      { primaryModel: 'claude-opus-4-6', workerMode: 'auto' },
      MODELS,
      true,
      true,
      CATALOG_MODELS,
    );
    expect(result.primaryModel).toBe('claude-opus-4-7');
  });

  it('defaults to opus 4.7 as primary model when available without catalog', () => {
    const result = normalizeManagerModelsConfig(null, MODELS, true);
    expect(result.primaryModel).toBe('claude-opus-4-7');
  });

  it('falls back to opus 4.6 as primary model when opus 4.7 is unavailable', () => {
    const result = normalizeManagerModelsConfig(
      null,
      MODELS.filter(model => model.key !== 'claude-opus-4-7'),
      true,
    );
    expect(result.primaryModel).toBe('claude-opus-4-6');
  });

  it('defaults to opus 4.7 as primary model when catalog includes it', () => {
    const result = normalizeManagerModelsConfig(null, MODELS, true, false, CATALOG_MODELS);
    expect(result.primaryModel).toBe('claude-opus-4-7');
  });

  it('prefers opus 4.7 even if catalog order lists opus 4.6 first', () => {
    const result = normalizeManagerModelsConfig(
      null,
      MODELS,
      true,
      false,
      [...CATALOG_MODELS].reverse(),
    );
    expect(result.primaryModel).toBe('claude-opus-4-7');
  });

  it('falls back to opus 4.6 when catalog only has opus 4.6', () => {
    const catalogOnly46 = CATALOG_MODELS.filter(m => m.key === 'claude-opus-4-6');
    const result = normalizeManagerModelsConfig(null, MODELS, true, false, catalogOnly46);
    expect(result.primaryModel).toBe('claude-opus-4-6');
  });

  it('keeps the user selected primary model when catalog is missing', () => {
    // Catalog fetch failed / offline; user already selected Opus 4.7.
    const result = normalizeManagerModelsConfig({ primaryModel: 'claude-opus-4-7' }, MODELS, true);
    expect(result.primaryModel).toBe('claude-opus-4-7');
  });

  it('exposes the user selected primary model in menu options when catalog is missing', () => {
    // No catalog. Without currentPrimaryKey, Opus 4.7 would be filtered out;
    // passing currentPrimaryKey keeps it visible so the user does not lose their choice.
    const keys = getManagerPrimaryModelMenuOptions(
      MODELS,
      true,
      false,
      undefined,
      'claude-opus-4-7',
    ).map(m => m.key);
    expect(keys).toContain('claude-opus-4-7');
    expect(keys).toContain('claude-opus-4-6');
  });

  it('still hides non-selected non-catalog models when catalog is missing', () => {
    // Sanity: passing currentPrimaryKey only opens the door for that one key,
    // GPT-5.4 (unrelated to user selection) stays filtered out.
    const keys = getManagerPrimaryModelMenuOptions(
      MODELS,
      true,
      false,
      undefined,
      'claude-opus-4-7',
    ).map(m => m.key);
    expect(keys).not.toContain('gpt-5.4');
  });

  it('does not preserve a selected CLI transport model as manager primary when catalog is missing', () => {
    const result = normalizeManagerModelsConfig({ primaryModel: 'codex/gpt-5.4' }, MODELS, true);
    expect(result.primaryModel).toBe('claude-opus-4-7');
  });

  it('does not expose a selected CLI transport model in primary menu options when catalog is missing', () => {
    const keys = getManagerPrimaryModelMenuOptions(
      MODELS,
      true,
      false,
      undefined,
      'codex/gpt-5.4',
    ).map(m => m.key);
    expect(keys).not.toContain('codex/gpt-5.4');
    expect(keys).toContain('byok:test:claude-opus-4-6');
    expect(keys).toContain('claude-opus-4-6');
  });

  it('picks BYOK opus as primary when no builtin opus is available (auto mode)', () => {
    const byokOnlyModels: AgentModel[] = [
      {
        key: 'gpt-5.4',
        label: 'GPT-5.4',
        icon: 'openai',
        costMultiplier: 1,
        tagline: '',
        creditsDescription: '',
        enabled: true,
      },
      {
        key: 'byok:anthropic:claude-opus-4-7',
        label: 'BYOK Opus 4.7',
        icon: 'anthropic',
        costMultiplier: 1,
        tagline: '',
        creditsDescription: '',
        enabled: true,
        isCustom: true,
        providerType: 'anthropic',
      },
    ];
    const result = normalizeManagerModelsConfig(null, byokOnlyModels, true);
    expect(result.primaryModel).toBe('byok:anthropic:claude-opus-4-7');
  });

  describe('catalog-driven defaults', () => {
    const MODELS_WITH_48: AgentModel[] = [
      {
        key: 'claude-opus-4-8',
        label: 'Opus 4.8',
        icon: 'claude',
        costMultiplier: 2,
        tagline: '',
        creditsDescription: '',
        enabled: true,
      },
      ...MODELS,
    ];

    it('prefers catalog primary default over hardcoded ordering in auto mode', () => {
      const result = normalizeManagerModelsConfig(
        { primaryModel: '', workerMode: 'auto' },
        MODELS_WITH_48,
        true,
        false,
        null,
        { primaryModel: 'claude-opus-4-8' },
      );
      expect(result.primaryModel).toBe('claude-opus-4-8');
    });

    it('uses catalog worker pool as default worker list when user has none', () => {
      const result = normalizeManagerModelsConfig(
        { primaryModel: 'claude-opus-4-8', workerMode: 'auto' },
        MODELS_WITH_48,
        true,
        false,
        null,
        { primaryModel: 'claude-opus-4-8', workerAllowedModels: ['claude-opus-4-6', 'gpt-5.4'] },
      );
      expect(result.workerAllowedModels).toEqual(['claude-opus-4-6', 'gpt-5.4']);
    });

    it('prepends single catalog default_worker over the hardcoded fallback chain', () => {
      const result = normalizeManagerModelsConfig(
        { primaryModel: 'claude-opus-4-8', workerMode: 'auto' },
        MODELS_WITH_48,
        true,
        false,
        null,
        { primaryModel: 'claude-opus-4-8', workerAllowedModels: ['claude-opus-4-8'] },
      );
      // catalog default first, then the available hardcoded fallback chain (deduped)
      expect(result.workerAllowedModels).toEqual(['claude-opus-4-8', 'gpt-5.4', 'claude-opus-4-6']);
    });

    it('honors user customized worker list over catalog worker pool', () => {
      const result = normalizeManagerModelsConfig(
        {
          primaryModel: 'claude-opus-4-8',
          workerAllowedModels: ['gpt-5.4'],
          workerMode: 'auto',
        },
        MODELS_WITH_48,
        true,
        false,
        null,
        { workerAllowedModels: ['claude-opus-4-6'] },
      );
      expect(result.workerAllowedModels).toEqual(['gpt-5.4']);
    });

    it('treats persisted legacy default worker pool as default, not user custom', () => {
      const result = normalizeManagerModelsConfig(
        {
          primaryModel: 'claude-opus-4-8',
          workerAllowedModels: [
            'claude-sonnet-4-6',
            'claude-opus-4-6',
            'gpt-5.4',
            'gpt-5.3-codex',
            'gemini-3.1-pro-preview',
            'gemini-3-flash-preview',
            'claude-haiku-4-5@20251001',
          ],
          workerMode: 'auto',
        },
        MODELS_WITH_48,
        true,
        false,
        null,
        { workerAllowedModels: ['claude-opus-4-8'] },
      );
      expect(result.workerAllowedModels).toEqual(['claude-opus-4-8', 'gpt-5.4', 'claude-opus-4-6']);
    });

    it('respects user explicit manual primary even when catalog default differs', () => {
      const result = normalizeManagerModelsConfig(
        { primaryModel: 'claude-opus-4-7', workerMode: 'manual' },
        MODELS_WITH_48,
        true,
        false,
        null,
        { primaryModel: 'claude-opus-4-8' },
      );
      expect(result.primaryModel).toBe('claude-opus-4-7');
    });

    it('falls back to hardcoded ordering when catalog default unavailable', () => {
      const result = normalizeManagerModelsConfig(
        { primaryModel: '', workerMode: 'auto' },
        MODELS,
        true,
        false,
        null,
        { primaryModel: 'claude-opus-4-9' },
      );
      expect(result.primaryModel).toBe('claude-opus-4-7');
    });
  });
});
