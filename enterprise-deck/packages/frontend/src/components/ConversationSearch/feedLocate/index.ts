export {
  computeScrollDeltaForRange,
  findFeedSearchRanges,
  getFeedSearchElement,
  getFeedSearchElements,
  getFeedSearchOccurrenceRange,
  isSameRangeBoundary,
} from './feedSearchDom';
export type { FeedSearchOccurrenceDescriptor, RectLike } from './feedSearchDom';
export {
  FeedLocateExecutionProvider,
  useFeedLocateExecutionContext,
} from './FeedLocateExecutionContext';
export { FeedLocateController } from './FeedLocateController';
export type { FeedLocateControllerFacts } from './FeedLocateController';
export type {
  FeedLocateExecutionContextValue,
  ProjectFeedLocateRequest,
  ProjectSearchMatchLocateRequest,
} from './FeedLocateExecutionContext';
export {
  isFeedLocateTargetRendered,
  resolveMessageLocateReadiness,
} from './resolveMessageLocateReadiness';
export { resolveSearchOccurrenceReadiness } from './resolveSearchOccurrenceReadiness';
export { useFeedLocateExecution } from './useFeedLocateExecution';
export type {
  FeedLocateExecutionRequest,
  FeedLocateRequest,
  FeedLocateResult,
  FeedLocateSearchMatch,
  UseFeedLocateExecutionOptions,
} from './types';
