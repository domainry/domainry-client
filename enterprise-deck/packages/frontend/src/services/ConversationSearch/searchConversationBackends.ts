import type {
  ConversationMessageSearchResult,
  SearchConversationMessagesOptions,
} from '@verdent/core/repositories/ConversationMessageRepository';
import type { ProjectSourceKind } from '@/models/projectSource';

type SearchMessages = (
  query: string,
  options?: SearchConversationMessagesOptions,
) => Promise<ConversationMessageSearchResult[]>;

export interface ConversationSearchBackend {
  sourceKind: ProjectSourceKind;
  searchMessages: SearchMessages;
  options?: Omit<SearchConversationMessagesOptions, 'conversationType' | 'limit'>;
}

export interface SourceConversationSearchResult {
  sourceKind: ProjectSourceKind;
  result: ConversationMessageSearchResult;
}

interface SearchConversationBackendsOptions {
  query: string;
  backends: ConversationSearchBackend[];
  conversationType: SearchConversationMessagesOptions['conversationType'];
  limit: number;
  onBackendError?: (backend: ConversationSearchBackend, error: unknown) => void;
}

export async function searchConversationBackends({
  query,
  backends,
  conversationType,
  limit,
  onBackendError,
}: SearchConversationBackendsOptions): Promise<SourceConversationSearchResult[]> {
  const rankedResults = await Promise.all(
    backends.map(async backend => {
      try {
        const results = await backend.searchMessages(query, {
          ...backend.options,
          conversationType,
          limit,
        });
        return results.map(result => ({
          sourceKind: backend.sourceKind,
          result,
        }));
      } catch (error) {
        onBackendError?.(backend, error);
        return [];
      }
    }),
  );

  return interleaveRankedResults(rankedResults);
}

/**
 * Search ranks are meaningful only within one SQLite search index. Interleave
 * backend-ranked lists so neither local nor Cloud results are hidden behind a
 * full page from the other source.
 */
function interleaveRankedResults(
  rankedResults: SourceConversationSearchResult[][],
): SourceConversationSearchResult[] {
  const merged: SourceConversationSearchResult[] = [];
  const maxLength = Math.max(0, ...rankedResults.map(results => results.length));
  for (let rank = 0; rank < maxLength; rank += 1) {
    for (const results of rankedResults) {
      const item = results[rank];
      if (item) merged.push(item);
    }
  }
  return merged;
}
