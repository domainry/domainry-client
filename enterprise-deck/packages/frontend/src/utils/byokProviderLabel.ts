import { AgentModel } from '@verdent/main/types';

export const getByokProviderLabel = (
  providerType: AgentModel['providerType'],
): string | undefined => {
  switch (providerType) {
    case 'openai':
      return 'OpenAI';
    case 'anthropic':
      return 'Anthropic';
    case 'openrouter':
      return 'OpenRouter';
    default:
      return providerType;
  }
};

export const getByokModelProviderLabel = (
  model: Pick<AgentModel, 'providerLabel' | 'providerType'>,
): string | undefined => model.providerLabel?.trim() || getByokProviderLabel(model.providerType);
