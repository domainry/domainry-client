import type { LocateIndexOptions } from '@/components/VirtualScroll';

export interface FeedLocateSearchMatch {
  messageId: number;
  role: 'user' | 'assistant';
  query: string;
  occurrenceIndex: number;
}

export type FeedLocateResult =
  | { key: number; status: 'completed' }
  | {
      key: number;
      status: 'failed';
      reason:
        | 'target-not-loaded'
        | 'target-not-rendered'
        | 'search-range-not-rendered'
        | 'target-not-visible'
        | 'superseded';
    };

interface FeedLocateRequestBase {
  key: number;
  index: number;
  scroll?: LocateIndexOptions;
  turnKey?: string;
  messageId: number;
}

export interface FeedTurnLocateRequest extends FeedLocateRequestBase {
  kind: 'turn';
  searchMatch?: never;
}

export interface FeedOccurrenceLocateRequest extends FeedLocateRequestBase {
  kind: 'occurrence';
  searchMatch: FeedLocateSearchMatch;
}

export type FeedLocateRequest = FeedTurnLocateRequest | FeedOccurrenceLocateRequest;

export type FeedLocateExecutionRequest = FeedLocateRequest;

export interface UseFeedLocateExecutionOptions<Request extends FeedLocateRequest> {
  request?: Request;
  scrollerId: string;
  loadedStart: number;
  loadedEnd: number;
  windowStart: number;
  windowEnd: number;
  isSettled: boolean;
  locateToIndex: (index: number, offsetOrOptions?: number | LocateIndexOptions) => void;
  requestOccurrenceCorrection: (scrollTop: number) => void;
  onComplete?: (result: FeedLocateResult) => void;
  onFailed?: (result: FeedLocateResult) => void;
}
