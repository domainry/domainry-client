export type FeedScrollIntentSource = 'wheel' | 'touch' | 'scroll';

export type FeedInitialNavigationCancelReason = `user-${FeedScrollIntentSource}`;

export function getFeedInitialNavigationCancelReason(
  source: FeedScrollIntentSource,
): FeedInitialNavigationCancelReason {
  return `user-${source}`;
}
