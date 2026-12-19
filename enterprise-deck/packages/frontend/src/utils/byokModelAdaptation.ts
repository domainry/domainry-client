import type { ByokCatalogModel } from '@verdent/main/types';

const BASIC_ADAPTATION_CONTEXT_WINDOW = '200K';
const BASIC_ADAPTATION_CONTEXT_WINDOW_TOKENS = 200_000;

function byokModelMatchKey(modelId: string): string {
  const trimmed = modelId
    .trim()
    .toLowerCase()
    .replace(/\s+custom$/, '');
  const segments = trimmed.split('/').filter(Boolean);
  const baseId = segments[segments.length - 1] ?? trimmed;
  return baseId
    .replace(/:(?:free|batch)$/, '')
    .replace(/-\d{8}$/, '')
    .replace(/-(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])$/, '')
    .replace(/-latest$/, '')
    .replace(/[._]/g, '-');
}

export function matchCatalogModel(
  catalogModels: ByokCatalogModel[],
  modelId: string,
): ByokCatalogModel | undefined {
  const exact = catalogModels.find(model => model.modelId === modelId);
  if (exact) return exact;
  const matchKey = byokModelMatchKey(modelId);
  return catalogModels.find(model => byokModelMatchKey(model.modelId) === matchKey);
}

export function applyBasicAdaptationCapabilities(model: ByokCatalogModel): ByokCatalogModel {
  return {
    ...model,
    isBasicAdaptation: true,
    contextWindow: BASIC_ADAPTATION_CONTEXT_WINDOW,
    rawContextWindow: BASIC_ADAPTATION_CONTEXT_WINDOW_TOKENS,
    allowThinking: false,
    availableThinkLevel: [],
    reasoningLevels: [],
  };
}

export function applyAdaptationCapabilities(
  model: ByokCatalogModel,
  catalogModels: ByokCatalogModel[],
): ByokCatalogModel {
  if (model.isBasicAdaptation) {
    return applyBasicAdaptationCapabilities(model);
  }
  const sources = model.capabilitySources;
  const hasProviderReportedCapabilities =
    sources?.contextWindow === 'provider-api' ||
    sources?.maxInputTokens === 'provider-api' ||
    sources?.maxOutputTokens === 'provider-api' ||
    sources?.supportsThinking === 'provider-api' ||
    sources?.reasoningLevels === 'provider-api';
  if (hasProviderReportedCapabilities) {
    return { ...model, isBasicAdaptation: undefined };
  }
  const catalogModel = matchCatalogModel(catalogModels, model.modelId);
  if (catalogModel) {
    return {
      ...model,
      ...catalogModel,
      modelId: model.modelId,
      label: model.label,
      isCustom: model.isCustom,
      isBasicAdaptation: undefined,
    };
  }
  return applyBasicAdaptationCapabilities(model);
}

export function getBasicAdaptationModelIds(
  models: ByokCatalogModel[],
  catalogModels: ByokCatalogModel[],
): Set<string> {
  return new Set(
    models
      .filter(
        model => applyAdaptationCapabilities(model, catalogModels).isBasicAdaptation === true,
      )
      .map(model => model.modelId),
  );
}
