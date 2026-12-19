import { Trigger, findSuggestionMatch as originalFindSuggestionMatch } from '@tiptap/suggestion';

export const findSuggestionMatch = (config: Trigger) => {
  const match = originalFindSuggestionMatch({ ...config, allowSpaces: true });
  if (!match) return null;
  return match;
};
