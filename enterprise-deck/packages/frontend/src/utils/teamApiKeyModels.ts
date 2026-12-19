import type { TeamApiKeyProvider } from '@verdent/shared';
import type {
  AgentModel,
  AgentModelIcon,
  ByokCatalogModel,
  ByokCatalogState,
  UserContext,
} from '@verdent/main/types';
import { applyAdaptationCapabilities } from './byokModelAdaptation';
import { inferIconFromModelId } from './modelIconMapping';

function inferTeamModelIcon(modelId: string): AgentModelIcon {
  return inferIconFromModelId(modelId);
}

export function getTeamApiKeyProvidersForContext(
  providers: TeamApiKeyProvider[],
  context: UserContext,
): TeamApiKeyProvider[] {
  if (context.type !== 'team') {
    return [];
  }

  return providers.filter(provider => provider.teamId === context.teamId);
}

export function isTeamApiKeyProviderSelectable(provider: TeamApiKeyProvider): boolean {
  return (
    provider.teamEnabled !== false &&
    provider.enabled &&
    provider.status === 'ok' &&
    provider.apiKey.trim().length > 0 &&
    provider.baseUrl.trim().length > 0
  );
}

export function getTeamApiKeyCatalogModels(
  provider: TeamApiKeyProvider,
  catalog: ByokCatalogState['providers'],
): ByokCatalogModel[] {
  const protocol = provider.protocol?.trim().toLowerCase();
  const protocolCatalog = protocol ? catalog.find(entry => entry.type === protocol) : undefined;
  return protocolCatalog?.models ?? catalog.flatMap(entry => entry.models);
}

function buildTeamModelKey(provider: TeamApiKeyProvider, modelId: string): string {
  return provider.configId
    ? `team:${provider.teamId}:${provider.configId}:${modelId}`
    : `team:${provider.teamId}:${modelId}`;
}

export function getAvailableTeamApiKeyModelKeys(providers: TeamApiKeyProvider[]): string[] {
  return providers.flatMap(provider => {
    if (!isTeamApiKeyProviderSelectable(provider)) {
      return [];
    }

    return provider.models
      .filter(model => model.enabled)
      .map(model => buildTeamModelKey(provider, model.modelId));
  });
}

/**
 * Convert team-API-key models into AgentModel records so they can be merged
 * into the agent model registry consumed by selectors that don't know about
 * the team-byok dispatcher (manager picker, preset picker, etc.).
 */
export function getTeamApiKeyAgentModels(
  providers: TeamApiKeyProvider[],
  context: UserContext,
  catalog: ByokCatalogState['providers'] = [],
): AgentModel[] {
  const visibleProviders = getTeamApiKeyProvidersForContext(providers, context);
  const result: AgentModel[] = [];
  for (const provider of visibleProviders) {
    if (!isTeamApiKeyProviderSelectable(provider)) continue;
    const catalogModels = getTeamApiKeyCatalogModels(provider, catalog);
    for (const model of provider.models) {
      if (!model.enabled) continue;
      const icon = inferTeamModelIcon(model.modelId);
      const hasResolvedCapabilities =
        model.contextWindow !== undefined ||
        model.contextWindows !== undefined ||
        model.rawContextWindow !== undefined ||
        model.maxInputTokens !== undefined ||
        model.defaultMaxOutputTokens !== undefined ||
        model.allowThinking !== undefined ||
        model.reasoningLevels !== undefined ||
        model.defaultReasoningLevel !== undefined ||
        model.effortLevels !== undefined ||
        model.defaultEffortLevel !== undefined ||
        model.supportsAdaptiveThinking !== undefined ||
        model.defaultThinkingEnabled !== undefined;
      const adaptedModel = hasResolvedCapabilities
        ? {
            modelId: model.modelId,
            label: model.displayName,
            icon,
            isCustom: true,
            contextWindow: model.contextWindow,
            rawContextWindow: model.rawContextWindow,
            maxInputTokens: model.maxInputTokens,
            defaultMaxOutputTokens: model.defaultMaxOutputTokens,
            allowThinking: model.allowThinking,
            reasoningLevels: model.reasoningLevels,
            defaultReasoningLevel: model.defaultReasoningLevel,
            effortLevels: model.effortLevels,
            defaultEffortLevel: model.defaultEffortLevel,
            supportsAdaptiveThinking: model.supportsAdaptiveThinking,
            defaultThinkingEnabled: model.defaultThinkingEnabled,
          }
        : applyAdaptationCapabilities(
            {
              modelId: model.modelId,
              label: model.displayName,
              icon,
              isCustom: true,
            },
            catalogModels,
          );
      const reasoningLevels = adaptedModel.reasoningLevels;
      result.push({
        key: buildTeamModelKey(provider, model.modelId),
        label: model.displayName,
        icon,
        description: adaptedModel.description,
        contextWindow: adaptedModel.contextWindow,
        contextWindows: model.contextWindows,
        costMultiplier: 1,
        tagline: '',
        creditsDescription: '',
        enabled: true,
        supportsImages: adaptedModel.isMultimodal !== false,
        source: 'byok',
        isCustom: true,
        isBasicAdaptation: adaptedModel.isBasicAdaptation === true,
        providerLabel: provider.configName ?? provider.providerLabel,
        teamApiKeySource: {
          teamId: provider.teamId,
          teamName: provider.teamName,
          configName: provider.configName,
        },
        status: 'valid',
        ...(reasoningLevels?.length
          ? { reasoningLevels, supportsReasoningEffort: true }
          : {}),
        ...(adaptedModel.defaultReasoningLevel !== undefined
          ? { defaultReasoningLevel: adaptedModel.defaultReasoningLevel }
          : {}),
        ...(adaptedModel.effortLevels?.length
          ? { effortLevels: adaptedModel.effortLevels }
          : {}),
        ...(adaptedModel.defaultEffortLevel !== undefined
          ? { defaultEffortLevel: adaptedModel.defaultEffortLevel }
          : {}),
        ...(adaptedModel.supportsAdaptiveThinking !== undefined
          ? { supportsAdaptiveThinking: adaptedModel.supportsAdaptiveThinking }
          : {}),
        ...(adaptedModel.defaultThinkingEnabled !== undefined
          ? { defaultThinkingEnabled: adaptedModel.defaultThinkingEnabled }
          : {}),
      });
    }
  }
  return result;
}
