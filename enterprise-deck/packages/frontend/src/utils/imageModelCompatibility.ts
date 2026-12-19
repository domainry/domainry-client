import type { AgentModel } from '@verdent/main/types';

export function isByokModelKey(modelKey: string | undefined): boolean {
  return modelKey?.startsWith('byok:') === true || modelKey?.startsWith('team:') === true;
}

export function isByokTextOnlyModel(
  modelKey: string | undefined,
  models: AgentModel[] | undefined,
): boolean {
  if (!isByokModelKey(modelKey)) return false;
  return models?.find(model => model.key === modelKey)?.supportsImages === false;
}

export function findByokTextOnlyTargetModel({
  agentModel,
  selectedMultiModels,
  multiModelEnabled,
  models,
}: {
  agentModel: string | undefined;
  selectedMultiModels: string[];
  multiModelEnabled: boolean;
  models: AgentModel[] | undefined;
}): string | undefined {
  const targetModels = multiModelEnabled && selectedMultiModels.length > 1
    ? selectedMultiModels
    : [agentModel];
  return targetModels.find(modelKey => isByokTextOnlyModel(modelKey, models));
}
