import { AgentModel } from '@verdent/main/types';

export const isByokModel = (
  model: Pick<AgentModel, 'key' | 'isCustom'> | undefined,
): boolean => {
  if (!model) return false;
  return model.isCustom === true;
};

export const shouldAutoDisableSmartSuggestions = (
  smartSuggestionsEnabled: boolean,
  model: Pick<AgentModel, 'key' | 'isCustom'> | undefined,
): boolean => {
  if (!smartSuggestionsEnabled) return false;
  return isByokModel(model);
};
