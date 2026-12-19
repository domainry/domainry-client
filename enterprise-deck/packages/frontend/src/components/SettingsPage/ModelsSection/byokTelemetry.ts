import type { ByokProviderConfig } from '@verdent/main/types';

import { LogEntry } from '@/services/LogEntry';

type ByokTelemetryEventParams = {
  provider: ByokProviderConfig;
  isEditing: boolean;
  enableAutoValue: number;
  ecoModeEnabled: boolean;
};

type ByokDeleteModelTelemetryEventParams = {
  provider: ByokProviderConfig;
  modelKey: string;
  enableAutoValue: number;
  ecoModeEnabled: boolean;
};

const getByokModelSupplier = (providerType: ByokProviderConfig['type']): string => {
  switch (providerType) {
    case 'openai':
      return 'open_ai';
    case 'anthropic':
      return 'anthropic';
    case 'openrouter':
      return 'openrouter';
    default:
      return '';
  }
};

export function buildByokTelemetryEvent({
  provider,
  isEditing,
  enableAutoValue,
  ecoModeEnabled,
}: ByokTelemetryEventParams) {
  const modelLabels = provider.models.filter(model => model.enabled).map(model => model.label);

  return {
    entry: isEditing ? LogEntry.modelsAction : LogEntry.models,
    action: {
      page: 'models',
      type: 'click' as const,
      target: isEditing ? 'edit_api_key' : 'add_api_key',
      ext: {
        models_info: {
          name: provider.displayName,
          settings: {
            agent: modelLabels,
            plan: modelLabels,
          },
          byok_model_supplier: getByokModelSupplier(provider.type),
          enable_auto: enableAutoValue,
          enable_ecomode: ecoModeEnabled ? 1 : 0,
        },
      },
    },
  };
}

export function buildByokDeleteModelTelemetryEvent({
  provider,
  modelKey,
  enableAutoValue,
  ecoModeEnabled,
}: ByokDeleteModelTelemetryEventParams) {
  const deletedModel = provider.models.find(model => model.key === modelKey);
  const modelLabels = deletedModel ? [deletedModel.label] : [];

  return {
    entry: LogEntry.modelsAction,
    action: {
      page: 'models',
      type: 'click' as const,
      target: 'delete_model',
      ext: {
        models_info: {
          name: provider.displayName,
          settings: {
            agent: modelLabels,
            plan: modelLabels,
          },
          byok_model_supplier: getByokModelSupplier(provider.type),
          enable_auto: enableAutoValue,
          enable_ecomode: ecoModeEnabled ? 1 : 0,
        },
      },
    },
  };
}
