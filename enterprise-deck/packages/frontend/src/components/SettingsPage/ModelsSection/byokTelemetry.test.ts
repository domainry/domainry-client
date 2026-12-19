import { describe, expect, it } from 'vitest';

import type { ByokProviderConfig } from '@verdent/main/types';
import { LogEntry } from '@/services/LogEntry';

import { buildByokDeleteModelTelemetryEvent, buildByokTelemetryEvent } from './byokTelemetry';

function createProvider(): ByokProviderConfig {
  return {
    id: 'provider-1',
    type: 'openai',
    displayName: 'OpenAI',
    icon: 'openai',
    enabled: true,
    addedAt: Date.now(),
    status: 'valid',
    models: [
      {
        modelId: 'gpt-5.4',
        key: 'byok:openai/gpt-5.4',
        label: 'GPT-5.4',
        icon: 'openai',
        enabled: true,
      },
      {
        modelId: 'gpt-5.4-mini',
        key: 'byok:openai/gpt-5.4-mini',
        label: 'GPT-5.4 Mini',
        icon: 'openai',
        enabled: true,
      },
    ],
  };
}

describe('buildByokTelemetryEvent', () => {
  it('builds add-api-key telemetry with LogEntry.models', () => {
    const event = buildByokTelemetryEvent({
      provider: createProvider(),
      isEditing: false,
      enableAutoValue: 1,
      ecoModeEnabled: true,
    });

    expect(event.entry).toBe(LogEntry.models);
    expect(event.action).toEqual({
      page: 'models',
      type: 'click',
      target: 'add_api_key',
      ext: {
        models_info: {
          name: 'OpenAI',
          settings: {
            agent: ['GPT-5.4', 'GPT-5.4 Mini'],
            plan: ['GPT-5.4', 'GPT-5.4 Mini'],
          },
          byok_model_supplier: 'open_ai',
          enable_auto: 1,
          enable_ecomode: 1,
        },
      },
    });
  });

  it('builds edit-api-key telemetry with LogEntry.modelsAction', () => {
    const event = buildByokTelemetryEvent({
      provider: createProvider(),
      isEditing: true,
      enableAutoValue: 0,
      ecoModeEnabled: false,
    });

    expect(event.entry).toBe(LogEntry.modelsAction);
    expect(event.action).toEqual({
      page: 'models',
      type: 'click',
      target: 'edit_api_key',
      ext: {
        models_info: {
          name: 'OpenAI',
          settings: {
            agent: ['GPT-5.4', 'GPT-5.4 Mini'],
            plan: ['GPT-5.4', 'GPT-5.4 Mini'],
          },
          byok_model_supplier: 'open_ai',
          enable_auto: 0,
          enable_ecomode: 0,
        },
      },
    });
  });

  it('builds delete-model telemetry with LogEntry.modelsAction', () => {
    const event = buildByokDeleteModelTelemetryEvent({
      provider: createProvider(),
      modelKey: 'byok:openai/gpt-5.4-mini',
      enableAutoValue: 1,
      ecoModeEnabled: true,
    });

    expect(event.entry).toBe(LogEntry.modelsAction);
    expect(event.action).toEqual({
      page: 'models',
      type: 'click',
      target: 'delete_model',
      ext: {
        models_info: {
          name: 'OpenAI',
          settings: {
            agent: ['GPT-5.4 Mini'],
            plan: ['GPT-5.4 Mini'],
          },
          byok_model_supplier: 'open_ai',
          enable_auto: 1,
          enable_ecomode: 1,
        },
      },
    });
  });
});
