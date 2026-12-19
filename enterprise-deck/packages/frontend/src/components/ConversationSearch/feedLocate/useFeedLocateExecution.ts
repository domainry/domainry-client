import { useEffect, useRef } from 'react';
import { FeedLocateController } from './FeedLocateController';
import type { FeedLocateRequest, UseFeedLocateExecutionOptions } from './types';

export function useFeedLocateExecution<Request extends FeedLocateRequest>(
  facts: UseFeedLocateExecutionOptions<Request>,
): void {
  const controllerRef = useRef<FeedLocateController<Request> | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new FeedLocateController<Request>();
  }

  useEffect(() => {
    controllerRef.current?.updateFacts(facts);
  }, [
    facts.request,
    facts.scrollerId,
    facts.loadedStart,
    facts.loadedEnd,
    facts.windowStart,
    facts.windowEnd,
    facts.isSettled,
    facts.locateToIndex,
    facts.requestOccurrenceCorrection,
    facts.onComplete,
    facts.onFailed,
  ]);

  useEffect(() => {
    const controller = controllerRef.current;
    return () => {
      controller?.dispose();
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    };
  }, []);
}
