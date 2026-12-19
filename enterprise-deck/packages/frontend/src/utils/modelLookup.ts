import { defaultAgentModels } from '@verdent/core/services/Configuration/defaultConfig';
import type { AgentModel, UserContext } from '@verdent/main/types';

type ModelPreference = { key: string; enabled: boolean };

export const resolveBuiltInModelEnabled = (
  preference: ModelPreference | undefined,
  model: Pick<AgentModel, 'enabled'>,
): boolean => preference?.enabled ?? model.enabled ?? true;

const defaultBuiltinModelKeys = new Set(defaultAgentModels.map(model => model.key));

const getManagedBuiltinModelKeys = (runtimeModels: AgentModel[] = []): Set<string> => {
  const runtimeBuiltinKeys = runtimeModels
    .filter(model => model.isEcoModel !== true && model.isCustom !== true)
    .map(model => model.key);

  return new Set([...defaultBuiltinModelKeys, ...runtimeBuiltinKeys]);
};

export const getBuiltinModelPreferencesMap = (
  preferences: ModelPreference[] = [],
  runtimeModels: AgentModel[] = [],
): Map<string, ModelPreference> => {
  const builtinModelKeys = getManagedBuiltinModelKeys(runtimeModels);
  const builtinPreferences = preferences.filter(preference => builtinModelKeys.has(preference.key));
  const preferenceMap = new Map<string, ModelPreference>();

  for (const preference of builtinPreferences) {
    if (!preferenceMap.has(preference.key)) {
      preferenceMap.set(preference.key, preference);
    }
  }

  return preferenceMap;
};

export const getBuiltinModelPreferences = (
  preferences: ModelPreference[] = [],
  runtimeModels: AgentModel[] = [],
): ModelPreference[] => {
  return Array.from(getBuiltinModelPreferencesMap(preferences, runtimeModels).values());
};

export const materializeBuiltinModelPreferences = (
  preferences: ModelPreference[],
  runtimeModels: AgentModel[],
  builtinModels: Array<Pick<AgentModel, 'key' | 'enabled'>>,
): ModelPreference[] => {
  const preferenceMap = new Map(
    getBuiltinModelPreferences(preferences, runtimeModels).map(preference => [
      preference.key,
      preference,
    ]),
  );

  for (const model of builtinModels) {
    if (!preferenceMap.has(model.key)) {
      preferenceMap.set(model.key, {
        key: model.key,
        enabled: model.enabled ?? false,
      });
    }
  }

  return Array.from(preferenceMap.values());
};

export const findPreferredModelByKey = (
  models: AgentModel[],
  modelKey: string,
  preferEco: boolean,
): AgentModel | undefined => {
  const matchedModels = models.filter(model => model.key === modelKey);

  if (matchedModels.length === 0) {
    return undefined;
  }

  if (preferEco) {
    return (
      matchedModels.find(model => model.isEcoModel === true) ??
      matchedModels.find(model => model.isEcoModel !== true) ??
      matchedModels[0]
    );
  }

  return (
    matchedModels.find(model => model.isEcoModel !== true) ??
    matchedModels.find(model => model.isEcoModel === true) ??
    matchedModels[0]
  );
};

export const getMergedAgentModels = (
  runtimeModels: AgentModel[],
  preferences: ModelPreference[] = [],
): AgentModel[] => {
  const preferencesMap = getBuiltinModelPreferencesMap(preferences, runtimeModels);
  const runtimeBuiltinModels = runtimeModels.filter(
    model => model.isEcoModel !== true && model.isCustom !== true,
  );
  const builtinBaseModels =
    runtimeBuiltinModels.length > 0 ? runtimeBuiltinModels : defaultAgentModels;
  const builtinModels = builtinBaseModels.map(model => {
    const preference = preferencesMap.get(model.key);

    return {
      ...model,
      enabled: resolveBuiltInModelEnabled(preference, model),
    };
  });

  const builtinKeys = new Set(builtinModels.map(model => model.key));
  const extraRuntimeModels = runtimeModels.filter(
    model => model.isEcoModel === true || model.isCustom === true || !builtinKeys.has(model.key),
  );

  return [...builtinModels, ...extraRuntimeModels];
};

export const getDisplayAgentModels = (models: AgentModel[], preferEco: boolean): AgentModel[] => {
  const hasBuiltinVariant = new Set(
    models.filter(model => model.isEcoModel !== true).map(model => model.key),
  );
  const ecoModelsByKey = new Map(
    models.filter(model => model.isEcoModel === true).map(model => [model.key, model]),
  );

  return models.flatMap(model => {
    if (model.isEcoModel === true) {
      if (!preferEco) {
        return [];
      }

      return hasBuiltinVariant.has(model.key) ? [] : [model];
    }

    if (!preferEco) {
      return [model];
    }

    const ecoReplacement = ecoModelsByKey.get(model.key);
    return ecoReplacement ? [ecoReplacement] : [model];
  });
};

export const getContextScopedAgentModels = (
  models: AgentModel[],
  context: UserContext,
): AgentModel[] => {
  return context.type === 'team' ? models.filter(model => model.isCustom !== true) : models;
};
