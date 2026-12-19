import { AgentModel } from '@verdent/main/types';

const isEcoModelOption = (model: Pick<AgentModel, 'isEcoModel'>): boolean => {
  return model.isEcoModel === true;
};

type TeamSourceModel = {
  teamApiKeySource?: {
    teamId: string;
    teamName: string;
  };
};

const getModelSourcePriority = (
  model: Pick<AgentModel, 'isCustom' | 'cliAgentDisplayName'> & TeamSourceModel,
) => {
  if (model.isCustom) return 0;
  if (model.teamApiKeySource) return 1;
  if (model.cliAgentDisplayName) return 2;
  return 3;
};

export const sortModelsForSelector = <
  T extends Pick<AgentModel, 'isEcoModel' | 'isCustom' | 'cliAgentDisplayName'> & TeamSourceModel,
>(
  models: T[],
): T[] => {
  return [...models].sort((a, b) => {
    const aIsEco = isEcoModelOption(a);
    const bIsEco = isEcoModelOption(b);
    if (aIsEco !== bIsEco) {
      return aIsEco ? -1 : 1;
    }

    return getModelSourcePriority(a) - getModelSourcePriority(b);
  });
};
