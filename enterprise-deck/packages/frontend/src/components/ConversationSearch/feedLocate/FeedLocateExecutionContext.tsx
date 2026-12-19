import { createContext, type ReactNode, useContext } from 'react';
import type { FeedLocateResult } from './types';

interface ProjectFeedLocateRequestBase {
  key: number;
  sessionId: string;
  localTurnIndex: number;
  messageId: number;
  highlight?: boolean;
  onComplete?: (result: FeedLocateResult) => void;
  onFailed?: (result: FeedLocateResult) => void;
}

export interface ProjectMessageLocateRequest extends ProjectFeedLocateRequestBase {
  kind: 'message';
  role?: 'user' | 'assistant';
}

export interface ProjectSearchMatchLocateRequest extends ProjectFeedLocateRequestBase {
  kind: 'search-match';
  role: 'user' | 'assistant';
  query: string;
  occurrenceIndex: number;
}

export type ProjectFeedLocateRequest =
  | ProjectMessageLocateRequest
  | ProjectSearchMatchLocateRequest;

export interface FeedLocateExecutionContextValue {
  projectRequest?: ProjectFeedLocateRequest;
}

const EMPTY_FEED_LOCATE_EXECUTION_CONTEXT: FeedLocateExecutionContextValue = {};

const FeedLocateExecutionContext = createContext<FeedLocateExecutionContextValue | null>(null);

export function FeedLocateExecutionProvider({
  value,
  children,
}: {
  value: FeedLocateExecutionContextValue;
  children: ReactNode;
}) {
  return (
    <FeedLocateExecutionContext.Provider value={value}>
      {children}
    </FeedLocateExecutionContext.Provider>
  );
}

export function useFeedLocateExecutionContext(): FeedLocateExecutionContextValue {
  return useContext(FeedLocateExecutionContext) ?? EMPTY_FEED_LOCATE_EXECUTION_CONTEXT;
}
